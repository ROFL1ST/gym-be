import { Router } from 'express';
import { z } from 'zod';
import { fallbackWorkoutPlan, generateWorkoutPlan } from '../services/aiClients';
import { adaptExercisesForMode } from '../services/workoutFilter';
import type { UserProfile, WorkoutAIExercise, WorkoutDayExercise } from '../types/domain';
import { todayWibDate } from '../utils/date';

const generateSchema = z.object({
  location_mode: z.enum(['home', 'gym']).default('home'),
  start_date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
});

const modeSchema = z.object({
  location_mode: z.enum(['home', 'gym']),
});

const toggleExerciseSchema = z.object({
  exercise_index: z.number().int().min(0),
  is_completed: z.boolean(),
});

const exerciseWeightSchema = z.object({
  exercise_index: z.number().int().min(0),
  actual_weight_kg: z.number().min(0).max(500).nullable(),
});

export const workoutsRouter = Router();

workoutsRouter.get('/week', async (req, res, next) => {
  try {
    const today = todayWibDate();
    const { data: latest, error: latestErr } = await req.supabase!
      .from('schedules')
      .select('week_start')
      .eq('user_id', req.user!.id)
      .gte('date', today)
      .order('date', { ascending: true })
      .limit(1)
      .maybeSingle();

    if (latestErr) throw latestErr;

    let weekStart = latest?.week_start as string | undefined;
    if (!weekStart) {
      const { data: lastAny, error: lastErr } = await req.supabase!
        .from('schedules')
        .select('week_start')
        .eq('user_id', req.user!.id)
        .order('date', { ascending: false })
        .limit(1)
        .maybeSingle();
      if (lastErr) throw lastErr;
      weekStart = lastAny?.week_start as string | undefined;
    }

    if (!weekStart) {
      res.json({ week_start: null, days: [] });
      return;
    }

    const { data: days, error } = await req.supabase!
      .from('schedules')
      .select('*')
      .eq('user_id', req.user!.id)
      .eq('week_start', weekStart)
      .order('date', { ascending: true });

    if (error) throw error;
    res.json({ week_start: weekStart, days: days ?? [] });
  } catch (err) {
    next(err);
  }
});

workoutsRouter.post('/generate', async (req, res, next) => {
  try {
    const parsed = generateSchema.safeParse(req.body ?? {});
    if (!parsed.success) {
      res.status(400).json({ error: 'Payload tidak valid.', details: parsed.error.flatten() });
      return;
    }

    const { data: profile, error: profErr } = await req.supabase!
      .from('user_profiles')
      .select('*')
      .eq('user_id', req.user!.id)
      .maybeSingle();

    if (profErr) throw profErr;
    if (!profile) {
      res.status(400).json({ error: 'Lengkapi profil tubuh terlebih dahulu.' });
      return;
    }

    const typedProfile = profile as UserProfile;

    const { data: histories, error: histErr } = await req.supabase!
      .from('workout_histories')
      .select('focus_muscle, completed_at')
      .eq('user_id', req.user!.id)
      .order('completed_at', { ascending: false })
      .limit(14);

    if (histErr) throw histErr;

    const startDate = parsed.data.start_date ?? todayWibDate();
    let aiPlan;
    let aiSource: 'live' | 'fallback' = 'live';
    let aiWarning: string | null = null;

    try {
      aiPlan = await generateWorkoutPlan({
        user_profile: {
          age: typedProfile.age,
          gender: typedProfile.gender,
          weight: Number(typedProfile.weight_kg),
          height: Number(typedProfile.height_cm),
          fitness_level: typedProfile.fitness_level,
          fitness_goal: typedProfile.fitness_goal,
        },
        history: (histories ?? []).map((h) => ({
          focus_muscle: h.focus_muscle,
          completed_at: h.completed_at,
        })),
        start_date: startDate,
      });
    } catch {
      aiPlan = fallbackWorkoutPlan(
        {
          fitness_level: typedProfile.fitness_level,
          fitness_goal: typedProfile.fitness_goal,
        },
        startDate,
      );
      aiSource = 'fallback';
      aiWarning = 'Workout AI sedang cold start atau tidak merespons, memakai jadwal cadangan yang disesuaikan dengan profilmu.';
    }

    const locationMode = parsed.data.location_mode;
    const rowsToUpsert = aiPlan.days.map((day) => {
      const isRest = day.exercises.length === 0 || day.status === 'rest';
      const adapted = adaptExercisesForMode(
        day.exercises,
        locationMode,
        typedProfile.home_equipments ?? [],
      );
      return {
        user_id: req.user!.id,
        week_start: aiPlan.week_start,
        date: day.date,
        title: day.title,
        focus_muscle: day.focus_muscle,
        status: isRest ? 'rest' : 'pending',
        location_mode: locationMode,
        raw_exercises: day.exercises,
        exercises: adapted,
        updated_at: new Date().toISOString(),
      };
    });

    const { data: savedDays, error: saveErr } = await req.supabase!
      .from('schedules')
      .upsert(rowsToUpsert, { onConflict: 'user_id,date' })
      .select()
      .order('date', { ascending: true });

    if (saveErr) throw saveErr;
    res.json({ week_start: aiPlan.week_start, days: savedDays ?? [], ai_source: aiSource, ai_warning: aiWarning });
  } catch (err) {
    next(err);
  }
});

workoutsRouter.patch('/day/:id/mode', async (req, res, next) => {
  try {
    const parsed = modeSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Mode lokasi harus home atau gym.' });
      return;
    }

    const [{ data: day, error: dayErr }, { data: profile, error: profErr }] = await Promise.all([
      req.supabase!
        .from('schedules')
        .select('*')
        .eq('id', req.params.id)
        .eq('user_id', req.user!.id)
        .maybeSingle(),
      req.supabase!
        .from('user_profiles')
        .select('home_equipments')
        .eq('user_id', req.user!.id)
        .maybeSingle(),
    ]);

    if (dayErr) throw dayErr;
    if (profErr) throw profErr;
    if (!day) {
      res.status(404).json({ error: 'Jadwal latihan tidak ditemukan.' });
      return;
    }

    const adapted = adaptExercisesForMode(
      (day.raw_exercises ?? []) as WorkoutAIExercise[],
      parsed.data.location_mode,
      (profile?.home_equipments as string[] | undefined) ?? [],
      (day.exercises ?? []) as WorkoutDayExercise[],
    );

    const { data: updated, error: updErr } = await req.supabase!
      .from('schedules')
      .update({
        location_mode: parsed.data.location_mode,
        exercises: adapted,
        updated_at: new Date().toISOString(),
      })
      .eq('id', day.id)
      .eq('user_id', req.user!.id)
      .select()
      .single();

    if (updErr) throw updErr;
    res.json({ day: updated });
  } catch (err) {
    next(err);
  }
});

workoutsRouter.patch('/day/:id/toggle-exercise', async (req, res, next) => {
  try {
    const parsed = toggleExerciseSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Payload toggle latihan tidak valid.' });
      return;
    }

    const { data: day, error: dayErr } = await req.supabase!
      .from('schedules')
      .select('*')
      .eq('id', req.params.id)
      .eq('user_id', req.user!.id)
      .maybeSingle();

    if (dayErr) throw dayErr;
    if (!day) {
      res.status(404).json({ error: 'Jadwal latihan tidak ditemukan.' });
      return;
    }

    const exercises = [...((day.exercises ?? []) as WorkoutDayExercise[])];
    if (parsed.data.exercise_index >= exercises.length) {
      res.status(400).json({ error: 'Indeks gerakan di luar batas.' });
      return;
    }

    exercises[parsed.data.exercise_index] = {
      ...exercises[parsed.data.exercise_index],
      is_completed: parsed.data.is_completed,
    };

    const { data: updated, error: updErr } = await req.supabase!
      .from('schedules')
      .update({
        exercises,
        updated_at: new Date().toISOString(),
      })
      .eq('id', day.id)
      .eq('user_id', req.user!.id)
      .select()
      .single();

    if (updErr) throw updErr;
    res.json({ day: updated });
  } catch (err) {
    next(err);
  }
});

workoutsRouter.patch('/day/:id/exercise-weight', async (req, res, next) => {
  try {
    const parsed = exerciseWeightSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Payload beban latihan tidak valid.' });
      return;
    }

    const { data: day, error: dayErr } = await req.supabase!
      .from('schedules')
      .select('*')
      .eq('id', req.params.id)
      .eq('user_id', req.user!.id)
      .maybeSingle();

    if (dayErr) throw dayErr;
    if (!day) {
      res.status(404).json({ error: 'Jadwal latihan tidak ditemukan.' });
      return;
    }

    const exercises = [...((day.exercises ?? []) as WorkoutDayExercise[])];
    if (parsed.data.exercise_index >= exercises.length) {
      res.status(400).json({ error: 'Indeks gerakan di luar batas.' });
      return;
    }

    exercises[parsed.data.exercise_index] = {
      ...exercises[parsed.data.exercise_index],
      actual_weight_kg: parsed.data.actual_weight_kg,
    };

    const { data: updated, error: updErr } = await req.supabase!
      .from('schedules')
      .update({
        exercises,
        updated_at: new Date().toISOString(),
      })
      .eq('id', day.id)
      .eq('user_id', req.user!.id)
      .select()
      .single();

    if (updErr) throw updErr;
    res.json({ day: updated });
  } catch (err) {
    next(err);
  }
});

workoutsRouter.post('/day/:id/complete', async (req, res, next) => {
  try {
    const { data: day, error: dayErr } = await req.supabase!
      .from('schedules')
      .select('*')
      .eq('id', req.params.id)
      .eq('user_id', req.user!.id)
      .maybeSingle();

    if (dayErr) throw dayErr;
    if (!day) {
      res.status(404).json({ error: 'Jadwal latihan tidak ditemukan.' });
      return;
    }

    const exercises = ((day.exercises ?? []) as WorkoutDayExercise[]).map((ex) => ({
      ...ex,
      is_completed: true,
    }));

    const { data: updated, error: updErr } = await req.supabase!
      .from('schedules')
      .update({
        status: 'completed',
        exercises,
        updated_at: new Date().toISOString(),
      })
      .eq('id', day.id)
      .eq('user_id', req.user!.id)
      .select()
      .single();

    if (updErr) throw updErr;

    if (day.focus_muscle) {
      const weightLogs = exercises
        .filter((ex) => typeof ex.actual_weight_kg === 'number' && ex.actual_weight_kg > 0)
        .map((ex) => `${ex.name} ${ex.actual_weight_kg} kg`);
      const notesSummary =
        weightLogs.length > 0
          ? `${day.title} (${exercises.length} gerakan) | Beban: ${weightLogs.join(', ')}`
          : `${day.title} (${exercises.length} gerakan)`;

      const { error: histErr } = await req.supabase!.from('workout_histories').insert({
        user_id: req.user!.id,
        schedule_id: day.id,
        focus_muscle: day.focus_muscle,
        location_mode: day.location_mode,
        completed_at: day.date,
        notes: notesSummary,
      });
      if (histErr) throw histErr;
    }

    res.json({ day: updated });
  } catch (err) {
    next(err);
  }
});
