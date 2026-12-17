import { env } from '../config/env';
import type { FitnessGoal, FitnessLevel, Gender, NutritionPrediction, WorkoutAIExercise } from '../types/domain';

export interface NutritionAIRequest {
  tinggi_badan: number;
  berat_badan: number;
  usia: number;
  gender: 0 | 1; // 0 = Pria, 1 = Wanita
}

export interface WorkoutAIRequest {
  user_profile: {
    age: number | null;
    gender: string | null;
    weight: number | null;
    height: number | null;
    fitness_level: FitnessLevel;
    fitness_goal: FitnessGoal;
  };
  history: Array<{
    focus_muscle: string;
    completed_at: string;
  }>;
  start_date?: string | null;
}

export interface WorkoutAIDayPlan {
  date: string;
  title: string;
  focus_muscle: string | null;
  status: string;
  exercises: WorkoutAIExercise[];
}

export interface WorkoutAIResponse {
  week_start: string;
  days: WorkoutAIDayPlan[];
}

async function fetchJson<T>(url: string, init?: RequestInit): Promise<T> {
  const res = await fetch(url, {
    ...init,
    signal: AbortSignal.timeout(env.aiTimeoutMs),
    headers: {
      'Content-Type': 'application/json',
      ...(init?.headers || {}),
    },
  });

  if (!res.ok) {
    const body = await res.text().catch(() => '');
    throw new Error(`AI service ${url} returned ${res.status}: ${body.slice(0, 200)}`);
  }

  return (await res.json()) as T;
}

export async function predictNutrition(input: NutritionAIRequest): Promise<NutritionPrediction> {
  const data = await fetchJson<NutritionPrediction>(`${env.nutritionAiUrl}/predict`, {
    method: 'POST',
    body: JSON.stringify(input),
  });
  return { ...data, source: 'live' };
}

/** Rule-based BMI fallback if Nutrition AI is cold-starting/unreachable so onboarding never fails. */
export function fallbackNutritionPrediction(weightKg: number, heightCm: number): NutritionPrediction {
  const heightM = heightCm / 100;
  const bmi = weightKg / (heightM * heightM);

  if (bmi >= 25) {
    return {
      prediction: 'Defisit (Fat Loss)',
      class_index: 0,
      probabilities: { 'Defisit (Fat Loss)': 0.75, Maintenance: 0.2, 'Surplus (Bulking)': 0.05 },
      warnings: ['Menggunakan estimasi BMI cadangan karena Nutrition AI sedang tidak merespons.'],
      source: 'fallback',
    };
  }

  if (bmi < 18.5) {
    return {
      prediction: 'Surplus (Bulking)',
      class_index: 2,
      probabilities: { 'Defisit (Fat Loss)': 0.05, Maintenance: 0.2, 'Surplus (Bulking)': 0.75 },
      warnings: ['Menggunakan estimasi BMI cadangan karena Nutrition AI sedang tidak merespons.'],
      source: 'fallback',
    };
  }

  return {
    prediction: 'Maintenance',
    class_index: 1,
    probabilities: { 'Defisit (Fat Loss)': 0.1, Maintenance: 0.8, 'Surplus (Bulking)': 0.1 },
    warnings: ['Menggunakan estimasi BMI cadangan karena Nutrition AI sedang tidak merespons.'],
    source: 'fallback',
  };
}

export function mapPredictionToGoal(prediction: string): FitnessGoal {
  const lower = prediction.toLowerCase();
  if (lower.includes('defisit') || lower.includes('loss') || lower.includes('fat')) return 'lose';
  if (lower.includes('surplus') || lower.includes('bulk') || lower.includes('gain')) return 'gain';
  return 'healthy';
}

export function mapGenderToNutritionCode(gender: Gender): 0 | 1 {
  return gender === 'male' ? 0 : 1;
}

export async function generateWorkoutPlan(input: WorkoutAIRequest): Promise<WorkoutAIResponse> {
  return fetchJson<WorkoutAIResponse>(`${env.workoutAiUrl}/generate-workout-plan`, {
    method: 'POST',
    body: JSON.stringify(input),
  });
}

function addDaysIso(startDate: string, offsetDays: number): string {
  const base = new Date(`${startDate}T00:00:00Z`).getTime();
  return new Date(base + offsetDays * 86_400_000).toISOString().slice(0, 10);
}

/** Rule-based 7-day fallback plan if Workout AI is cold-starting or unreachable. */
export function fallbackWorkoutPlan(
  profile: { fitness_level: FitnessLevel; fitness_goal: FitnessGoal },
  startDate: string,
): WorkoutAIResponse {
  const sets = profile.fitness_level === 'intermediate' ? 4 : 3;
  const restSeconds = profile.fitness_goal === 'lose' ? 65 : profile.fitness_goal === 'gain' ? 95 : 80;
  const note =
    'Gunakan beban yang menantang di 2 repetisi terakhir dengan form tetap terjaga, lalu catat beban di kartu latihan.';

  const makeEx = (
    name: string,
    target: string,
    muscle_group: string,
    equipment: string,
    reps: number,
  ): WorkoutAIExercise => ({
    name,
    target,
    muscle_group,
    equipment,
    sets,
    reps,
    rest_seconds: restSeconds,
    progression_note: note,
  });

  const template: Array<Omit<WorkoutAIDayPlan, 'date'>> = [
    {
      title: 'Legs + Abs',
      focus_muscle: 'legs,abs',
      status: 'pending',
      exercises: [
        makeEx('barbell bench front squat', 'quads', 'legs', 'barbell', 9),
        makeEx('lever seated leg curl', 'hamstrings', 'legs', 'leverage machine', 8),
        makeEx('barbell romanian deadlift', 'hamstrings', 'legs', 'barbell', 10),
        makeEx('weighted crunch', 'abs', 'abs', 'body weight', 15),
        makeEx('plank hold', 'core', 'abs', 'body weight', 45),
      ],
    },
    {
      title: 'Back + Biceps',
      focus_muscle: 'back,biceps',
      status: 'pending',
      exercises: [
        makeEx('cable cross-over lateral pulldown', 'lats', 'back', 'cable', 10),
        makeEx('barbell bent over row', 'upper back', 'back', 'barbell', 8),
        makeEx('ez barbell curl', 'biceps', 'biceps', 'barbell', 10),
        makeEx('dumbbell hammer curl', 'brachialis', 'biceps', 'dumbbell', 12),
      ],
    },
    {
      title: 'Pemulihan Aktif (Rest Day)',
      focus_muscle: null,
      status: 'rest',
      exercises: [],
    },
    {
      title: 'Chest + Triceps',
      focus_muscle: 'chest,triceps',
      status: 'pending',
      exercises: [
        makeEx('barbell bench press', 'pectorals', 'chest', 'barbell', 8),
        makeEx('cable fly', 'pectorals', 'chest', 'cable', 12),
        makeEx('cable triceps pushdown', 'triceps', 'triceps', 'cable', 12),
        makeEx('dumbbell overhead triceps extension', 'triceps', 'triceps', 'dumbbell', 10),
      ],
    },
    {
      title: 'Shoulders + Abs',
      focus_muscle: 'shoulders,abs',
      status: 'pending',
      exercises: [
        makeEx('barbell overhead press', 'delts', 'shoulders', 'barbell', 8),
        makeEx('cable lateral raise', 'side delts', 'shoulders', 'cable', 12),
        makeEx('lying leg raise', 'lower abs', 'abs', 'body weight', 12),
        makeEx('bicycle crunch', 'obliques', 'abs', 'body weight', 16),
      ],
    },
    {
      title: 'Full Body Conditioning',
      focus_muscle: 'cardio,legs,chest',
      status: 'pending',
      exercises: [
        makeEx('smith machine squat', 'quads', 'legs', 'leverage machine', 12),
        makeEx('standard push-up', 'pectorals', 'chest', 'body weight', 12),
        makeEx('mountain climber', 'core', 'cardio', 'body weight', 24),
        makeEx('jumping jack', 'cardiovascular', 'cardio', 'body weight', 30),
      ],
    },
    {
      title: 'Pemulihan Aktif (Rest Day)',
      focus_muscle: null,
      status: 'rest',
      exercises: [],
    },
  ];

  return {
    week_start: startDate,
    days: template.map((day, idx) => ({
      ...day,
      date: addDaysIso(startDate, idx),
    })),
  };
}

export async function warmupAiServices(): Promise<{ nutrition: boolean; workout: boolean }> {
  const ping = async (url: string) => {
    try {
      const res = await fetch(url, { signal: AbortSignal.timeout(env.aiTimeoutMs) });
      return res.ok;
    } catch {
      return false;
    }
  };

  const [nutrition, workout] = await Promise.all([
    ping(`${env.nutritionAiUrl}/`),
    ping(`${env.workoutAiUrl}/health`),
  ]);

  return { nutrition, workout };
}
