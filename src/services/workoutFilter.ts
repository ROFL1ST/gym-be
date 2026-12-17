import type { LocationMode, WorkoutAIExercise, WorkoutDayExercise } from '../types/domain';

interface HomeAlternative {
  name: string;
  target: string;
  muscle_group: string;
  equipment: 'body weight' | 'dumbbell' | 'band' | 'pull_up_bar' | 'kettlebell';
}

// shortcut: curated home substitution pool covers primary muscle groups; expand or move into Workout AI service when it supports location_mode filtering.
const HOME_EXERCISE_POOL: Record<string, HomeAlternative[]> = {
  legs: [
    { name: 'dumbbell goblet squat', target: 'quads', muscle_group: 'legs', equipment: 'dumbbell' },
    { name: 'dumbbell romanian deadlift', target: 'hamstrings', muscle_group: 'legs', equipment: 'dumbbell' },
    { name: 'kettlebell goblet squat', target: 'quads', muscle_group: 'legs', equipment: 'kettlebell' },
    { name: 'band squat to press', target: 'quads', muscle_group: 'legs', equipment: 'band' },
    { name: 'bulgarian split squat', target: 'quads', muscle_group: 'legs', equipment: 'body weight' },
    { name: 'glute bridge', target: 'glutes', muscle_group: 'legs', equipment: 'body weight' },
    { name: 'reverse lunge', target: 'quads', muscle_group: 'legs', equipment: 'body weight' },
    { name: 'single leg calf raise', target: 'calves', muscle_group: 'legs', equipment: 'body weight' },
    { name: 'wall sit', target: 'quads', muscle_group: 'legs', equipment: 'body weight' },
  ],
  abs: [
    { name: 'plank hold', target: 'abs', muscle_group: 'abs', equipment: 'body weight' },
    { name: 'bicycle crunch', target: 'abs', muscle_group: 'abs', equipment: 'body weight' },
    { name: 'lying leg raise', target: 'lower abs', muscle_group: 'abs', equipment: 'body weight' },
    { name: 'dead bug', target: 'core', muscle_group: 'abs', equipment: 'body weight' },
    { name: 'russian twist', target: 'obliques', muscle_group: 'abs', equipment: 'body weight' },
  ],
  back: [
    { name: 'pull-up', target: 'lats', muscle_group: 'back', equipment: 'pull_up_bar' },
    { name: 'dumbbell bent over row', target: 'upper back', muscle_group: 'back', equipment: 'dumbbell' },
    { name: 'kettlebell single arm row', target: 'lats', muscle_group: 'back', equipment: 'kettlebell' },
    { name: 'band seated row', target: 'upper back', muscle_group: 'back', equipment: 'band' },
    { name: 'superman hold', target: 'lower back', muscle_group: 'back', equipment: 'body weight' },
    { name: 'inverted towel row', target: 'lats', muscle_group: 'back', equipment: 'body weight' },
    { name: 'prone y-t-w raise', target: 'upper back', muscle_group: 'back', equipment: 'body weight' },
    { name: 'bird dog', target: 'lower back', muscle_group: 'back', equipment: 'body weight' },
  ],
  biceps: [
    { name: 'dumbbell bicep curl', target: 'biceps', muscle_group: 'biceps', equipment: 'dumbbell' },
    { name: 'dumbbell hammer curl', target: 'brachialis', muscle_group: 'biceps', equipment: 'dumbbell' },
    { name: 'band bicep curl', target: 'biceps', muscle_group: 'biceps', equipment: 'band' },
    { name: 'chin-up', target: 'biceps', muscle_group: 'biceps', equipment: 'pull_up_bar' },
    { name: 'isometric towel curl', target: 'biceps', muscle_group: 'biceps', equipment: 'body weight' },
    { name: 'close-grip chin hold', target: 'biceps', muscle_group: 'biceps', equipment: 'body weight' },
    { name: 'tempo reverse push-up', target: 'biceps', muscle_group: 'biceps', equipment: 'body weight' },
    { name: 'plank shoulder tap', target: 'arms', muscle_group: 'biceps', equipment: 'body weight' },
  ],
  chest: [
    { name: 'dumbbell floor press', target: 'pectorals', muscle_group: 'chest', equipment: 'dumbbell' },
    { name: 'band chest press', target: 'pectorals', muscle_group: 'chest', equipment: 'band' },
    { name: 'standard push-up', target: 'pectorals', muscle_group: 'chest', equipment: 'body weight' },
    { name: 'incline push-up', target: 'lower chest', muscle_group: 'chest', equipment: 'body weight' },
    { name: 'decline push-up', target: 'upper chest', muscle_group: 'chest', equipment: 'body weight' },
    { name: 'wide push-up', target: 'pectorals', muscle_group: 'chest', equipment: 'body weight' },
  ],
  triceps: [
    { name: 'dumbbell overhead triceps extension', target: 'triceps', muscle_group: 'triceps', equipment: 'dumbbell' },
    { name: 'band triceps pushdown', target: 'triceps', muscle_group: 'triceps', equipment: 'band' },
    { name: 'diamond push-up', target: 'triceps', muscle_group: 'triceps', equipment: 'body weight' },
    { name: 'chair triceps dip', target: 'triceps', muscle_group: 'triceps', equipment: 'body weight' },
    { name: 'bodyweight skull crusher', target: 'triceps', muscle_group: 'triceps', equipment: 'body weight' },
  ],
  shoulders: [
    { name: 'dumbbell shoulder press', target: 'delts', muscle_group: 'shoulders', equipment: 'dumbbell' },
    { name: 'dumbbell lateral raise', target: 'side delts', muscle_group: 'shoulders', equipment: 'dumbbell' },
    { name: 'kettlebell overhead press', target: 'delts', muscle_group: 'shoulders', equipment: 'kettlebell' },
    { name: 'band shoulder press', target: 'delts', muscle_group: 'shoulders', equipment: 'band' },
    { name: 'pike push-up', target: 'delts', muscle_group: 'shoulders', equipment: 'body weight' },
    { name: 'plank to downward dog', target: 'shoulders', muscle_group: 'shoulders', equipment: 'body weight' },
    { name: 'prone snow angel', target: 'rear delts', muscle_group: 'shoulders', equipment: 'body weight' },
  ],
  cardio: [
    { name: 'jumping jack', target: 'cardiovascular', muscle_group: 'cardio', equipment: 'body weight' },
    { name: 'burpee', target: 'full body', muscle_group: 'cardio', equipment: 'body weight' },
    { name: 'mountain climber', target: 'core', muscle_group: 'cardio', equipment: 'body weight' },
    { name: 'high knees', target: 'cardiovascular', muscle_group: 'cardio', equipment: 'body weight' },
  ],
};

function normalizeOwnedEquipments(homeEquipments: string[]): Set<string> {
  const owned = new Set<string>(['body weight', 'bodyweight']);
  for (const raw of homeEquipments) {
    const key = raw.trim().toLowerCase();
    if (!key) continue;
    if (key === 'resistance_band' || key === 'band') {
      owned.add('band');
      owned.add('resistance_band');
    } else if (key === 'mat') {
      owned.add('body weight');
    } else {
      owned.add(key);
    }
  }
  return owned;
}

function isEquipmentAllowedAtHome(equipment: string, owned: Set<string>): boolean {
  const eq = equipment.trim().toLowerCase();
  if (!eq || eq === 'body weight' || eq === 'bodyweight' || eq === 'none') return true;
  if (owned.has(eq)) return true;
  if (eq.includes('dumbbell') && owned.has('dumbbell')) return true;
  if (eq.includes('kettlebell') && owned.has('kettlebell')) return true;
  if (eq.includes('band') && owned.has('band')) return true;
  if (eq.includes('pull') && owned.has('pull_up_bar')) return true;
  return false;
}

export function adaptExercisesForMode(
  rawExercises: WorkoutAIExercise[],
  locationMode: LocationMode,
  homeEquipments: string[],
  existingExercises: WorkoutDayExercise[] = [],
): WorkoutDayExercise[] {
  const completionByName = new Map(existingExercises.map((ex) => [ex.name.toLowerCase(), ex.is_completed]));
  const weightByName = new Map(existingExercises.map((ex) => [ex.name.toLowerCase(), ex.actual_weight_kg]));

  if (locationMode === 'gym') {
    return rawExercises.map((ex) => {
      const savedWeight = weightByName.get(ex.name.toLowerCase());
      return {
        ...ex,
        is_completed: completionByName.get(ex.name.toLowerCase()) ?? false,
        ...(savedWeight !== undefined ? { actual_weight_kg: savedWeight } : {}),
      };
    });
  }

  const owned = normalizeOwnedEquipments(homeEquipments);
  const usedNames = new Set<string>();

  return rawExercises.map((ex, idx) => {
    const prevCompleted = existingExercises[idx]?.is_completed ?? completionByName.get(ex.name.toLowerCase()) ?? false;

    if (isEquipmentAllowedAtHome(ex.equipment, owned)) {
      usedNames.add(ex.name.toLowerCase());
      const savedWeight = weightByName.get(ex.name.toLowerCase());
      return {
        ...ex,
        is_completed: prevCompleted,
        ...(savedWeight !== undefined ? { actual_weight_kg: savedWeight } : {}),
      };
    }

    const groupKey = ex.muscle_group.trim().toLowerCase();
    const candidates = HOME_EXERCISE_POOL[groupKey] ?? HOME_EXERCISE_POOL.cardio;

    // Prefer equipment user explicitly owns (dumbbell/band/pull_up_bar/kettlebell) before bodyweight fallback
    const available = candidates.filter((c) => isEquipmentAllowedAtHome(c.equipment, owned));
    const sorted = [...available].sort((a, b) => {
      const aSpecialized = a.equipment !== 'body weight' ? 0 : 1;
      const bSpecialized = b.equipment !== 'body weight' ? 0 : 1;
      return aSpecialized - bSpecialized;
    });

    const unused = sorted.find((c) => !usedNames.has(c.name.toLowerCase()));
    const replacement = unused ?? sorted[0] ?? {
      name: 'push-up',
      target: ex.target,
      muscle_group: ex.muscle_group,
      equipment: 'body weight' as const,
    };

    usedNames.add(replacement.name.toLowerCase());
    const savedWeight = weightByName.get(replacement.name.toLowerCase());

    return {
      ...ex,
      name: replacement.name,
      target: replacement.target,
      muscle_group: replacement.muscle_group,
      equipment: replacement.equipment,
      is_completed: prevCompleted,
      adapted_from: ex.name,
      ...(savedWeight !== undefined ? { actual_weight_kg: savedWeight } : {}),
    };
  });
}
