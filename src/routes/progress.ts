import { Router } from 'express';
import { z } from 'zod';
import type { DailyMeals, WorkoutDayExercise } from '../types/domain';
import { todayWibDate } from '../utils/date';

const weightSchema = z.object({
  weight_kg: z.number().gt(20).lt(400),
  logged_date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
});

export const progressRouter = Router();

function shiftDate(baseYmd: string, deltaDays: number): string {
  const date = new Date(`${baseYmd}T00:00:00Z`);
  date.setUTCDate(date.getUTCDate() + deltaDays);
  return date.toISOString().slice(0, 10);
}

progressRouter.get('/summary', async (req, res, next) => {
  try {
    const today = todayWibDate();
    const weekStartDate = shiftDate(today, -6);

    const [
      { data: profile, error: profErr },
      { data: recentMeals, error: mealErr },
      { data: recentSchedules, error: schedErr },
      { data: weightLogs, error: weightErr },
    ] = await Promise.all([
      req.supabase!.from('user_profiles').select('*').eq('user_id', req.user!.id).maybeSingle(),
      req.supabase!
        .from('meal_plans')
        .select('plan_date, target_calories, total_calories, meals')
        .eq('user_id', req.user!.id)
        .gte('plan_date', weekStartDate)
        .lte('plan_date', today)
        .order('plan_date', { ascending: true }),
      req.supabase!
        .from('schedules')
        .select('date, title, status, location_mode, exercises')
        .eq('user_id', req.user!.id)
        .gte('date', weekStartDate)
        .lte('date', today)
        .order('date', { ascending: true }),
      req.supabase!
        .from('weight_logs')
        .select('id, logged_date, weight_kg')
        .eq('user_id', req.user!.id)
        .order('logged_date', { ascending: true })
        .limit(30),
    ]);

    if (profErr) throw profErr;
    if (mealErr) throw mealErr;
    if (schedErr) throw schedErr;
    if (weightErr) throw weightErr;

    const mealByDate = new Map((recentMeals ?? []).map((m) => [m.plan_date as string, m]));
    const schedByDate = new Map((recentSchedules ?? []).map((s) => [s.date as string, s]));

    const adherenceDays = Array.from({ length: 7 }, (_, i) => {
      const date = shiftDate(weekStartDate, i);
      const mealRow = mealByDate.get(date);
      const meals = mealRow?.meals as DailyMeals | undefined;
      const mealSlots = meals ? [meals.breakfast, meals.lunch, meals.dinner] : [];
      const mealsCompleted = mealSlots.filter((s) => s.is_completed).length;
      const caloriesCompleted = mealSlots
        .filter((s) => s.is_completed)
        .reduce((sum, s) => sum + s.calories, 0);

      const schedRow = schedByDate.get(date);
      const exercises = (schedRow?.exercises as WorkoutDayExercise[] | undefined) ?? [];
      const exercisesCompleted = exercises.filter((e) => e.is_completed).length;

      return {
        date,
        meals_completed: mealsCompleted,
        meals_total: mealSlots.length,
        calories_completed: caloriesCompleted,
        target_calories: (mealRow?.target_calories as number | undefined) ?? profile?.daily_calorie_target ?? 0,
        workout_status: (schedRow?.status as string | undefined) ?? null,
        exercises_completed: exercisesCompleted,
        exercises_total: exercises.length,
      };
    });

    // Active streak across the last 7 days (walking backward from today)
    let streakDays = 0;
    for (let i = adherenceDays.length - 1; i >= 0; i--) {
      const d = adherenceDays[i];
      const activeDay =
        d.meals_completed > 0 || d.workout_status === 'completed' || d.workout_status === 'rest';
      if (activeDay) {
        streakDays += 1;
      } else if (i < adherenceDays.length - 1) {
        break;
      }
    }

    const todaySummary = adherenceDays[adherenceDays.length - 1];

    res.json({
      today: todaySummary,
      streak_days: streakDays,
      adherence_7d: adherenceDays,
      weight_logs: (weightLogs ?? []).map((w) => ({
        ...w,
        weight_kg: Number(w.weight_kg),
      })),
    });
  } catch (err) {
    next(err);
  }
});

progressRouter.post('/weight', async (req, res, next) => {
  try {
    const parsed = weightSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Berat badan harus antara 20 dan 400 kg.' });
      return;
    }

    const loggedDate = parsed.data.logged_date ?? todayWibDate();
    const { data: log, error } = await req.supabase!
      .from('weight_logs')
      .upsert(
        {
          user_id: req.user!.id,
          logged_date: loggedDate,
          weight_kg: parsed.data.weight_kg,
        },
        { onConflict: 'user_id,logged_date' },
      )
      .select()
      .single();

    if (error) throw error;

    await req.supabase!
      .from('user_profiles')
      .update({ weight_kg: parsed.data.weight_kg, updated_at: new Date().toISOString() })
      .eq('user_id', req.user!.id);

    res.json({ weight_log: { ...log, weight_kg: Number(log.weight_kg) } });
  } catch (err) {
    next(err);
  }
});
