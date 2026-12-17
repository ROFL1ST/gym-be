import { Router } from 'express';
import { z } from 'zod';
import { composeDailyMeals, swapMealSlot } from '../services/nutrition';
import type { DailyMeals, FoodItem, UserProfile } from '../types/domain';
import { todayWibDate } from '../utils/date';

const dateQuerySchema = z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional();
const generateBodySchema = z.object({
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
});
const swapBodySchema = z.object({
  slot: z.enum(['breakfast', 'lunch', 'dinner']),
});
const toggleBodySchema = z.object({
  slot: z.enum(['breakfast', 'lunch', 'dinner']),
  is_completed: z.boolean(),
});

export const mealsRouter = Router();

async function loadProfileAndCatalog(supabase: Express.Request['supabase'], userId: string) {
  const [{ data: profile, error: profErr }, { data: catalog, error: catErr }] = await Promise.all([
    supabase!.from('user_profiles').select('*').eq('user_id', userId).maybeSingle(),
    supabase!.from('food_catalog').select('*'),
  ]);
  if (profErr) throw profErr;
  if (catErr) throw catErr;
  return {
    profile: profile as UserProfile | null,
    catalog: (catalog ?? []) as FoodItem[],
  };
}

mealsRouter.get('/', async (req, res, next) => {
  try {
    const parsedDate = dateQuerySchema.safeParse(req.query.date);
    if (!parsedDate.success) {
      res.status(400).json({ error: 'Format tanggal harus YYYY-MM-DD.' });
      return;
    }

    const planDate = parsedDate.data ?? todayWibDate();
    const { data: existing, error: fetchErr } = await req.supabase!
      .from('meal_plans')
      .select('*')
      .eq('user_id', req.user!.id)
      .eq('plan_date', planDate)
      .maybeSingle();

    if (fetchErr) throw fetchErr;
    if (existing) {
      const existingMeals = existing.meals as DailyMeals;
      const missingPhotoIds = (['breakfast', 'lunch', 'dinner'] as const)
        .filter((slot) => !existingMeals[slot]?.image_url && existingMeals[slot]?.food_id)
        .map((slot) => existingMeals[slot].food_id);

      if (missingPhotoIds.length > 0) {
        const { data: photoRows, error: photoErr } = await req.supabase!
          .from('food_catalog')
          .select('id, image_url')
          .in('id', missingPhotoIds);

        if (!photoErr && photoRows && photoRows.length > 0) {
          const urlMap = new Map(photoRows.map((r) => [r.id as string, r.image_url as string | null]));
          let changed = false;
          const enriched: DailyMeals = { ...existingMeals };
          for (const slot of ['breakfast', 'lunch', 'dinner'] as const) {
            const url = urlMap.get(enriched[slot].food_id);
            if (!enriched[slot].image_url && url) {
              enriched[slot] = { ...enriched[slot], image_url: url };
              changed = true;
            }
          }
          if (changed) {
            await req.supabase!
              .from('meal_plans')
              .update({ meals: enriched, updated_at: new Date().toISOString() })
              .eq('id', existing.id)
              .eq('user_id', req.user!.id);
            existing.meals = enriched;
          }
        }
      }

      res.json({ meal_plan: existing, warnings: [] });
      return;
    }

    const { profile, catalog } = await loadProfileAndCatalog(req.supabase, req.user!.id);
    if (!profile) {
      res.json({ meal_plan: null, needs_profile: true, warnings: [] });
      return;
    }

    const nutritionMode = profile.nutrition_prediction?.prediction ?? 'Maintenance';
    const composed = composeDailyMeals(
      catalog,
      profile.daily_calorie_target,
      profile.dietary_preferences ?? [],
    );

    const { data: created, error: insertErr } = await req.supabase!
      .from('meal_plans')
      .upsert(
        {
          user_id: req.user!.id,
          plan_date: planDate,
          nutrition_mode: nutritionMode,
          target_calories: profile.daily_calorie_target,
          total_calories: composed.total_calories,
          meals: composed.meals,
          updated_at: new Date().toISOString(),
        },
        { onConflict: 'user_id,plan_date' },
      )
      .select()
      .single();

    if (insertErr) throw insertErr;
    res.json({ meal_plan: created, warnings: composed.warnings });
  } catch (err) {
    next(err);
  }
});

mealsRouter.post('/generate', async (req, res, next) => {
  try {
    const parsed = generateBodySchema.safeParse(req.body ?? {});
    if (!parsed.success) {
      res.status(400).json({ error: 'Payload tidak valid.', details: parsed.error.flatten() });
      return;
    }

    const planDate = parsed.data.date ?? todayWibDate();
    const [{ profile, catalog }, { data: previous }] = await Promise.all([
      loadProfileAndCatalog(req.supabase, req.user!.id),
      req.supabase!
        .from('meal_plans')
        .select('meals')
        .eq('user_id', req.user!.id)
        .eq('plan_date', planDate)
        .maybeSingle(),
    ]);

    if (!profile) {
      res.status(400).json({ error: 'Lengkapi profil tubuh terlebih dahulu.' });
      return;
    }

    const prevMeals = previous?.meals as DailyMeals | undefined;
    const excludeIds = prevMeals
      ? [prevMeals.breakfast.food_id, prevMeals.lunch.food_id, prevMeals.dinner.food_id]
      : [];

    const nutritionMode = profile.nutrition_prediction?.prediction ?? 'Maintenance';
    const composed = composeDailyMeals(
      catalog,
      profile.daily_calorie_target,
      profile.dietary_preferences ?? [],
      excludeIds,
    );

    const { data: saved, error } = await req.supabase!
      .from('meal_plans')
      .upsert(
        {
          user_id: req.user!.id,
          plan_date: planDate,
          nutrition_mode: nutritionMode,
          target_calories: profile.daily_calorie_target,
          total_calories: composed.total_calories,
          meals: composed.meals,
          updated_at: new Date().toISOString(),
        },
        { onConflict: 'user_id,plan_date' },
      )
      .select()
      .single();

    if (error) throw error;
    res.json({ meal_plan: saved, warnings: composed.warnings });
  } catch (err) {
    next(err);
  }
});

mealsRouter.patch('/:id/swap', async (req, res, next) => {
  try {
    const parsed = swapBodySchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Slot makan tidak valid.' });
      return;
    }

    const { data: plan, error: findErr } = await req.supabase!
      .from('meal_plans')
      .select('*')
      .eq('id', req.params.id)
      .eq('user_id', req.user!.id)
      .maybeSingle();

    if (findErr) throw findErr;
    if (!plan) {
      res.status(404).json({ error: 'Meal plan tidak ditemukan.' });
      return;
    }

    const { profile, catalog } = await loadProfileAndCatalog(req.supabase, req.user!.id);
    if (!profile) {
      res.status(400).json({ error: 'Profil belum lengkap.' });
      return;
    }

    const swapped = swapMealSlot(
      plan.meals as DailyMeals,
      parsed.data.slot,
      catalog,
      plan.target_calories,
      profile.dietary_preferences ?? [],
    );

    const { data: updated, error: updErr } = await req.supabase!
      .from('meal_plans')
      .update({
        meals: swapped.meals,
        total_calories: swapped.total_calories,
        updated_at: new Date().toISOString(),
      })
      .eq('id', plan.id)
      .eq('user_id', req.user!.id)
      .select()
      .single();

    if (updErr) throw updErr;
    res.json({ meal_plan: updated, warnings: swapped.warnings });
  } catch (err) {
    next(err);
  }
});

mealsRouter.patch('/:id/toggle', async (req, res, next) => {
  try {
    const parsed = toggleBodySchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Payload toggle tidak valid.' });
      return;
    }

    const { data: plan, error: findErr } = await req.supabase!
      .from('meal_plans')
      .select('*')
      .eq('id', req.params.id)
      .eq('user_id', req.user!.id)
      .maybeSingle();

    if (findErr) throw findErr;
    if (!plan) {
      res.status(404).json({ error: 'Meal plan tidak ditemukan.' });
      return;
    }

    const currentMeals = plan.meals as DailyMeals;
    const nextMeals: DailyMeals = {
      ...currentMeals,
      [parsed.data.slot]: {
        ...currentMeals[parsed.data.slot],
        is_completed: parsed.data.is_completed,
      },
    };

    const { data: updated, error: updErr } = await req.supabase!
      .from('meal_plans')
      .update({
        meals: nextMeals,
        updated_at: new Date().toISOString(),
      })
      .eq('id', plan.id)
      .eq('user_id', req.user!.id)
      .select()
      .single();

    if (updErr) throw updErr;
    res.json({ meal_plan: updated });
  } catch (err) {
    next(err);
  }
});
