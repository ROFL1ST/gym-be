import { Router } from 'express';
import { z } from 'zod';
import {
  fallbackNutritionPrediction,
  mapGenderToNutritionCode,
  mapPredictionToGoal,
  predictNutrition,
  warmupAiServices,
} from '../services/aiClients';
import { calculateNutritionTargets, composeDailyMeals } from '../services/nutrition';
import { adaptExercisesForMode } from '../services/workoutFilter';
import type { DailyMeals, FoodItem, LocationMode, WorkoutAIExercise, WorkoutDayExercise } from '../types/domain';
import { todayWibDate } from '../utils/date';

const profileSchema = z.object({
  full_name: z.string().trim().min(1).max(120),
  age: z.number().int().min(10).max(100),
  gender: z.enum(['male', 'female']),
  weight_kg: z.number().gt(20).lt(400),
  height_cm: z.number().gt(50).lt(260),
  fitness_level: z.enum(['easy', 'medium', 'intermediate']).default('medium'),
  fitness_goal: z.enum(['gain', 'lose', 'healthy']).optional(),
  activity_level: z.enum(['sedentary', 'light', 'moderate', 'active', 'very_active']).default('moderate'),
  dietary_preferences: z.array(z.string().trim()).default([]),
  home_equipments: z.array(z.string().trim()).default([]),
});

export const profileRouter = Router();

profileRouter.get('/', async (req, res, next) => {
  try {
    const { data, error } = await req.supabase!
      .from('user_profiles')
      .select('*')
      .eq('user_id', req.user!.id)
      .maybeSingle();

    if (error) throw error;
    res.json({ profile: data ?? null });
  } catch (err) {
    next(err);
  }
});

profileRouter.put('/', async (req, res, next) => {
  try {
    const parsed = profileSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Data profil tidak valid.', details: parsed.error.flatten() });
      return;
    }

    const input = parsed.data;
    let prediction = null;
    let aiWarning: string | null = null;

    try {
      prediction = await predictNutrition({
        tinggi_badan: input.height_cm,
        berat_badan: input.weight_kg,
        usia: input.age,
        gender: mapGenderToNutritionCode(input.gender),
      });
    } catch (err) {
      prediction = fallbackNutritionPrediction(input.weight_kg, input.height_cm);
      aiWarning = err instanceof Error ? err.message : 'Nutrition AI tidak merespons, memakai estimasi BMI.';
    }

    const derivedGoal = input.fitness_goal ?? mapPredictionToGoal(prediction.prediction);
    const targets = calculateNutritionTargets({
      age: input.age,
      gender: input.gender,
      weight_kg: input.weight_kg,
      height_cm: input.height_cm,
      activity_level: input.activity_level,
      predictionMode:
        derivedGoal === 'lose' ? 'Defisit' : derivedGoal === 'gain' ? 'Surplus' : prediction.prediction,
    });

    const payload = {
      user_id: req.user!.id,
      full_name: input.full_name,
      age: input.age,
      gender: input.gender,
      weight_kg: input.weight_kg,
      height_cm: input.height_cm,
      fitness_level: input.fitness_level,
      fitness_goal: derivedGoal,
      activity_level: input.activity_level,
      dietary_preferences: input.dietary_preferences,
      home_equipments: input.home_equipments,
      nutrition_prediction: prediction,
      daily_calorie_target: targets.daily_calorie_target,
      protein_target_g: targets.protein_target_g,
      carbs_target_g: targets.carbs_target_g,
      fat_target_g: targets.fat_target_g,
      updated_at: new Date().toISOString(),
    };

    const { data, error } = await req.supabase!
      .from('user_profiles')
      .upsert(payload, { onConflict: 'user_id' })
      .select()
      .single();

    if (error) throw error;

    // Record today's weight so progress chart has an initial data point immediately
    const today = todayWibDate();
    const nowIso = new Date().toISOString();

    await req.supabase!
      .from('weight_logs')
      .upsert(
        {
          user_id: req.user!.id,
          logged_date: today,
          weight_kg: input.weight_kg,
        },
        { onConflict: 'user_id,logged_date' },
      );

    // Sync pending workout schedules from today onward with the latest home_equipments
    const { data: pendingDays, error: schedErr } = await req.supabase!
      .from('schedules')
      .select('id, location_mode, raw_exercises, exercises')
      .eq('user_id', req.user!.id)
      .gte('date', today)
      .eq('status', 'pending');

    if (schedErr) throw schedErr;

    await Promise.all(
      (pendingDays ?? []).map((row) => {
        const raw = (row.raw_exercises ?? []) as WorkoutAIExercise[];
        if (raw.length === 0) return Promise.resolve();
        const adapted = adaptExercisesForMode(
          raw,
          (row.location_mode as LocationMode) ?? 'home',
          input.home_equipments,
          (row.exercises ?? []) as WorkoutDayExercise[],
        );
        return req.supabase!
          .from('schedules')
          .update({ exercises: adapted, updated_at: nowIso })
          .eq('id', row.id)
          .eq('user_id', req.user!.id);
      }),
    );

    // Sync today's meal plan for uncompleted slots when calories or dietary preferences change
    const { data: todayMealPlan, error: mealErr } = await req.supabase!
      .from('meal_plans')
      .select('*')
      .eq('user_id', req.user!.id)
      .eq('plan_date', today)
      .maybeSingle();

    if (mealErr) throw mealErr;

    if (todayMealPlan) {
      const { data: catalog, error: catErr } = await req.supabase!.from('food_catalog').select('*');
      if (catErr) throw catErr;

      const typedCatalog = (catalog ?? []) as FoodItem[];
      if (typedCatalog.length > 0) {
        const composed = composeDailyMeals(
          typedCatalog,
          targets.daily_calorie_target,
          input.dietary_preferences,
        );
        const existingMeals = todayMealPlan.meals as DailyMeals;
        const mergedMeals: DailyMeals = {
          breakfast: existingMeals.breakfast?.is_completed ? existingMeals.breakfast : composed.meals.breakfast,
          lunch: existingMeals.lunch?.is_completed ? existingMeals.lunch : composed.meals.lunch,
          dinner: existingMeals.dinner?.is_completed ? existingMeals.dinner : composed.meals.dinner,
        };
        const totalCalories =
          mergedMeals.breakfast.calories + mergedMeals.lunch.calories + mergedMeals.dinner.calories;

        const { error: mealUpdErr } = await req.supabase!
          .from('meal_plans')
          .update({
            nutrition_mode: prediction.prediction,
            target_calories: targets.daily_calorie_target,
            total_calories: totalCalories,
            meals: mergedMeals,
            updated_at: nowIso,
          })
          .eq('id', todayMealPlan.id)
          .eq('user_id', req.user!.id);

        if (mealUpdErr) throw mealUpdErr;
      }
    }

    res.json({
      profile: data,
      bmr: targets.bmr,
      tdee: targets.tdee,
      ai_warning: aiWarning,
    });
  } catch (err) {
    next(err);
  }
});

profileRouter.post('/warmup', async (_req, res) => {
  const status = await warmupAiServices();
  res.json({ status });
});
