import assert from 'node:assert/strict';
import test from 'node:test';
import { calculateNutritionTargets, composeDailyMeals, swapMealSlot } from '../services/nutrition';
import { fallbackWorkoutPlan } from '../services/aiClients';
import { adaptExercisesForMode } from '../services/workoutFilter';
import { runAutoMigrateAndSeed } from '../db/migrate';
import type { FoodItem, WorkoutAIExercise, WorkoutDayExercise } from '../types/domain';

const SAMPLE_CATALOG: FoodItem[] = [
  {
    id: 'b1',
    name: 'Oatmeal Pisang',
    meal_slot: 'breakfast',
    calories: 400,
    protein_g: 20,
    carbs_g: 55,
    fat_g: 10,
    portion_label: '1 mangkuk',
    ingredients: ['oat', 'pisang'],
    tags: ['halal', 'vegetarian', 'seafood_free', 'nut_free', 'dairy_free'],
    prep_note: 'Seduh air panas.',
    image_url: 'https://thumb.wikimedia.org/wikipedia/commons/thumb/3/39/Oatmeal.jpg/330px-Oatmeal.jpg',
  },
  {
    id: 'b2',
    name: 'Sandwich Tuna',
    meal_slot: 'breakfast',
    calories: 420,
    protein_g: 28,
    carbs_g: 42,
    fat_g: 12,
    portion_label: '2 lapis',
    ingredients: ['roti gandum', 'tuna'],
    tags: ['halal', 'nut_free', 'dairy_free'],
    prep_note: 'Panggang sebentar.',
  },
  {
    id: 'l1',
    name: 'Gado-Gado Telur',
    meal_slot: 'lunch',
    calories: 520,
    protein_g: 24,
    carbs_g: 54,
    fat_g: 20,
    portion_label: '1 porsi',
    ingredients: ['sayur', 'tahu', 'tempe', 'telur'],
    tags: ['halal', 'vegetarian', 'seafood_free', 'dairy_free'],
    prep_note: 'Pisahkan bumbu kacang.',
  },
  {
    id: 'l2',
    name: 'Nasi Merah Ayam Panggang',
    meal_slot: 'lunch',
    calories: 560,
    protein_g: 44,
    carbs_g: 60,
    fat_g: 13,
    portion_label: '1 porsi',
    ingredients: ['beras merah', 'dada ayam'],
    tags: ['halal', 'seafood_free', 'nut_free', 'dairy_free'],
    prep_note: 'Panggang ayam.',
  },
  {
    id: 'd1',
    name: 'Pepes Tahu Jamur',
    meal_slot: 'dinner',
    calories: 390,
    protein_g: 20,
    carbs_g: 50,
    fat_g: 11,
    portion_label: '1 porsi',
    ingredients: ['tahu', 'jamur'],
    tags: ['halal', 'vegetarian', 'seafood_free', 'nut_free', 'dairy_free'],
    prep_note: 'Kukus 15 menit.',
  },
  {
    id: 'd2',
    name: 'Tahu Telur Panggang',
    meal_slot: 'dinner',
    calories: 420,
    protein_g: 24,
    carbs_g: 38,
    fat_g: 18,
    portion_label: '1 porsi',
    ingredients: ['tahu', 'telur'],
    tags: ['halal', 'vegetarian', 'seafood_free', 'nut_free', 'dairy_free'],
    prep_note: 'Panggang di teflon.',
    image_url: 'https://thumb.wikimedia.org/wikipedia/commons/thumb/b/ba/Tahu_Campur_2.jpg/330px-Tahu_Campur_2.jpg',
  },
];

test('calculateNutritionTargets orders Defisit < Maintenance < Surplus and respects gender BMR', () => {
  const base = {
    age: 22,
    gender: 'male' as const,
    weight_kg: 70,
    height_cm: 172,
    activity_level: 'moderate' as const,
  };

  const deficit = calculateNutritionTargets({ ...base, predictionMode: 'Defisit (Fat Loss)' });
  const maintenance = calculateNutritionTargets({ ...base, predictionMode: 'Maintenance' });
  const surplus = calculateNutritionTargets({ ...base, predictionMode: 'Surplus (Bulking)' });
  const female = calculateNutritionTargets({ ...base, gender: 'female', predictionMode: 'Maintenance' });

  assert.ok(deficit.daily_calorie_target < maintenance.daily_calorie_target);
  assert.ok(maintenance.daily_calorie_target < surplus.daily_calorie_target);
  assert.ok(female.bmr < maintenance.bmr);
});

test('composeDailyMeals respects vegetarian & no_seafood filters and swapMealSlot changes dish', () => {
  const composed = composeDailyMeals(
    SAMPLE_CATALOG,
    1800,
    ['vegetarian', 'no_seafood'],
    [],
    () => 0,
  );

  assert.equal(composed.meals.breakfast.food_id, 'b1');
  assert.equal(
    composed.meals.breakfast.image_url,
    'https://thumb.wikimedia.org/wikipedia/commons/thumb/3/39/Oatmeal.jpg/330px-Oatmeal.jpg',
  );
  assert.equal(composed.meals.lunch.food_id, 'l1');
  assert.ok(['d1', 'd2'].includes(composed.meals.dinner.food_id));
  assert.equal(composed.warnings.length, 0);

  const swapped = swapMealSlot(
    composed.meals,
    'dinner',
    SAMPLE_CATALOG,
    1800,
    ['vegetarian', 'no_seafood'],
    () => 0,
  );

  assert.notEqual(swapped.meals.dinner.food_id, composed.meals.dinner.food_id);
  if (swapped.meals.dinner.food_id === 'd2') {
    assert.equal(
      swapped.meals.dinner.image_url,
      'https://thumb.wikimedia.org/wikipedia/commons/thumb/b/ba/Tahu_Campur_2.jpg/330px-Tahu_Campur_2.jpg',
    );
  }
});

test('adaptExercisesForMode preserves gym equipment and substitutes home exercises without duplicates', () => {
  const rawExercises: WorkoutAIExercise[] = [
    {
      name: 'barbell bench front squat',
      target: 'quads',
      muscle_group: 'legs',
      equipment: 'barbell',
      sets: 3,
      reps: 9,
      rest_seconds: 93,
      progression_note: 'Keep form tight.',
    },
    {
      name: 'lever seated leg curl',
      target: 'hamstrings',
      muscle_group: 'legs',
      equipment: 'leverage machine',
      sets: 3,
      reps: 6,
      rest_seconds: 104,
      progression_note: 'Control eccentric.',
    },
    {
      name: 'cable cross-over lateral pulldown',
      target: 'lats',
      muscle_group: 'back',
      equipment: 'cable',
      sets: 4,
      reps: 8,
      rest_seconds: 105,
      progression_note: 'Full stretch.',
    },
  ];

  const gymMode = adaptExercisesForMode(rawExercises, 'gym', []);
  assert.equal(gymMode[0].equipment, 'barbell');
  assert.equal(gymMode[1].equipment, 'leverage machine');

  const homeNoEquip = adaptExercisesForMode(rawExercises, 'home', []);
  assert.equal(homeNoEquip[0].equipment, 'body weight');
  assert.equal(homeNoEquip[1].equipment, 'body weight');
  assert.notEqual(homeNoEquip[0].name, homeNoEquip[1].name);
  assert.equal(homeNoEquip[0].sets, 3);
  assert.equal(homeNoEquip[0].reps, 9);
  assert.equal(homeNoEquip[0].rest_seconds, 93);
  assert.equal(homeNoEquip[0].adapted_from, 'barbell bench front squat');

  const homeWithDumbbell = adaptExercisesForMode(rawExercises, 'home', ['dumbbell']);
  assert.equal(homeWithDumbbell[0].equipment, 'dumbbell');
  assert.equal(homeWithDumbbell[2].equipment, 'dumbbell');
});

test('fallbackWorkoutPlan generates 7 sequential days with level and goal scaling', () => {
  const plan = fallbackWorkoutPlan({ fitness_level: 'intermediate', fitness_goal: 'gain' }, '2026-12-17');
  assert.equal(plan.week_start, '2026-12-17');
  assert.equal(plan.days.length, 7);
  assert.equal(plan.days[0].date, '2026-12-17');
  assert.equal(plan.days[6].date, '2026-12-23');

  const restDays = plan.days.filter((d) => d.status === 'rest');
  const activeDays = plan.days.filter((d) => d.status !== 'rest');
  assert.ok(restDays.length >= 1);
  assert.ok(activeDays.length >= 4);
  assert.equal(activeDays[0].exercises[0].sets, 4);
  assert.equal(activeDays[0].exercises[0].rest_seconds, 95);
});

test('adaptExercisesForMode preserves actual_weight_kg per matching name without leaking onto substitutes', () => {
  const rawExercises: WorkoutAIExercise[] = [
    {
      name: 'barbell bench front squat',
      target: 'quads',
      muscle_group: 'legs',
      equipment: 'barbell',
      sets: 3,
      reps: 9,
      rest_seconds: 90,
      progression_note: 'Form first.',
    },
  ];

  const existingGym: WorkoutDayExercise[] = [
    { ...rawExercises[0], is_completed: false, actual_weight_kg: 60 },
  ];

  const switchedToHome = adaptExercisesForMode(rawExercises, 'home', ['dumbbell'], existingGym);
  assert.equal(switchedToHome[0].name, 'dumbbell goblet squat');
  assert.equal(switchedToHome[0].actual_weight_kg, undefined);

  const existingHome: WorkoutDayExercise[] = [
    { ...switchedToHome[0], actual_weight_kg: 14 },
  ];
  const reAdaptedHome = adaptExercisesForMode(rawExercises, 'home', ['dumbbell'], existingHome);
  assert.equal(reAdaptedHome[0].name, 'dumbbell goblet squat');
  assert.equal(reAdaptedHome[0].actual_weight_kg, 14);
});

test('runAutoMigrateAndSeed skips safely when DATABASE_URL is empty', async () => {
  const res = await runAutoMigrateAndSeed('');
  assert.equal(res.ran, false);
  assert.ok(res.reason);
});
