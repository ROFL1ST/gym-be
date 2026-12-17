import type {
  ActivityLevel,
  DailyMeals,
  FoodItem,
  Gender,
  MealPlanItem,
  MealSlot,
} from '../types/domain';

const ACTIVITY_MULTIPLIERS: Record<ActivityLevel, number> = {
  sedentary: 1.2,
  light: 1.375,
  moderate: 1.55,
  active: 1.725,
  very_active: 1.9,
};

const PREFERENCE_TAG_MAP: Record<string, string> = {
  halal: 'halal',
  vegetarian: 'vegetarian',
  no_seafood: 'seafood_free',
  no_nuts: 'nut_free',
  no_dairy: 'dairy_free',
  low_carb: 'low_carb',
};

const SLOT_CALORIE_SHARE: Record<MealSlot, number> = {
  breakfast: 0.27,
  lunch: 0.4,
  dinner: 0.33,
};

const PORTION_MULTIPLIERS = [0.75, 1, 1.25, 1.5];

export interface NutritionTargets {
  bmr: number;
  tdee: number;
  daily_calorie_target: number;
  protein_target_g: number;
  carbs_target_g: number;
  fat_target_g: number;
}

export function calculateNutritionTargets(params: {
  age: number;
  gender: Gender;
  weight_kg: number;
  height_cm: number;
  activity_level: ActivityLevel;
  predictionMode: string;
}): NutritionTargets {
  const genderOffset = params.gender === 'male' ? 5 : -161;
  const bmr = Math.round(10 * params.weight_kg + 6.25 * params.height_cm - 5 * params.age + genderOffset);
  const tdee = Math.round(bmr * (ACTIVITY_MULTIPLIERS[params.activity_level] ?? 1.55));

  const modeLower = params.predictionMode.toLowerCase();
  let dailyCalories = tdee;
  if (modeLower.includes('defisit') || modeLower.includes('lose')) {
    dailyCalories = Math.max(1300, tdee - 450);
  } else if (modeLower.includes('surplus') || modeLower.includes('bulk') || modeLower.includes('gain')) {
    dailyCalories = tdee + 350;
  }

  // Protein higher during deficit to protect lean mass; balanced otherwise
  const proteinPerKg = modeLower.includes('defisit') ? 1.8 : 1.6;
  const protein_target_g = Math.round(params.weight_kg * proteinPerKg);
  const fat_target_g = Math.round((dailyCalories * 0.25) / 9);
  const remainingCalories = Math.max(200, dailyCalories - protein_target_g * 4 - fat_target_g * 9);
  const carbs_target_g = Math.round(remainingCalories / 4);

  return {
    bmr,
    tdee,
    daily_calorie_target: dailyCalories,
    protein_target_g,
    carbs_target_g,
    fat_target_g,
  };
}

export function filterFoodsByPreferences(catalog: FoodItem[], preferences: string[]): FoodItem[] {
  const requiredTags = preferences
    .map((pref) => PREFERENCE_TAG_MAP[pref])
    .filter((tag): tag is string => Boolean(tag));

  if (requiredTags.length === 0) return catalog;

  return catalog.filter((item) => requiredTags.every((tag) => item.tags.includes(tag)));
}

function scaleFoodToSlotTarget(food: FoodItem, slotTargetCalories: number, isCompleted = false): MealPlanItem {
  let bestMultiplier = 1;
  let smallestDiff = Infinity;

  for (const mult of PORTION_MULTIPLIERS) {
    const diff = Math.abs(food.calories * mult - slotTargetCalories);
    if (diff < smallestDiff) {
      smallestDiff = diff;
      bestMultiplier = mult;
    }
  }

  const portionText =
    bestMultiplier === 1 ? food.portion_label : `${bestMultiplier}x (${food.portion_label})`;

  return {
    food_id: food.id,
    name: food.name,
    portion_label: portionText,
    multiplier: bestMultiplier,
    calories: Math.round(food.calories * bestMultiplier),
    protein_g: Math.round(food.protein_g * bestMultiplier),
    carbs_g: Math.round(food.carbs_g * bestMultiplier),
    fat_g: Math.round(food.fat_g * bestMultiplier),
    ingredients: food.ingredients,
    prep_note: food.prep_note,
    image_url: food.image_url ?? null,
    is_completed: isCompleted,
  };
}

function pickFoodForSlot(
  catalog: FoodItem[],
  slot: MealSlot,
  slotTargetCalories: number,
  preferences: string[],
  excludeIds: string[],
  rng: () => number,
): { item: MealPlanItem; warning?: string } {
  const slotFoods = catalog.filter((f) => f.meal_slot === slot);
  if (slotFoods.length === 0) {
    throw new Error(`Katalog makanan kosong untuk waktu makan ${slot}.`);
  }

  let filtered = filterFoodsByPreferences(slotFoods, preferences);
  let warning: string | undefined;

  if (filtered.length === 0) {
    // Relax low_carb first if combined with vegetarian/other strict tags
    const relaxedPrefs = preferences.filter((p) => p !== 'low_carb');
    filtered = filterFoodsByPreferences(slotFoods, relaxedPrefs);
    if (filtered.length > 0) {
      warning = `Beberapa preferensi dilonggarkan pada ${slot} agar tetap tersedia pilihan menu.`;
    } else {
      filtered = slotFoods;
      warning = `Preferensi diet pada ${slot} tidak memiliki kecocokan penuh, menampilkan menu standar.`;
    }
  }

  const withoutExcluded = filtered.filter((f) => !excludeIds.includes(f.id));
  const pool = withoutExcluded.length > 0 ? withoutExcluded : filtered;

  const sortedByCalorieFit = [...pool].sort(
    (a, b) => Math.abs(a.calories - slotTargetCalories) - Math.abs(b.calories - slotTargetCalories),
  );
  const topCandidates = sortedByCalorieFit.slice(0, Math.min(4, sortedByCalorieFit.length));
  const chosenIndex = Math.min(
    topCandidates.length - 1,
    Math.floor(Math.max(0, Math.min(0.999999, rng())) * topCandidates.length),
  );

  return {
    item: scaleFoodToSlotTarget(topCandidates[chosenIndex], slotTargetCalories, false),
    warning,
  };
}

export function composeDailyMeals(
  catalog: FoodItem[],
  targetCalories: number,
  preferences: string[],
  excludeIds: string[] = [],
  rng: () => number = Math.random,
): { meals: DailyMeals; total_calories: number; warnings: string[] } {
  const warnings: string[] = [];

  const breakfastPick = pickFoodForSlot(
    catalog,
    'breakfast',
    Math.round(targetCalories * SLOT_CALORIE_SHARE.breakfast),
    preferences,
    excludeIds,
    rng,
  );
  const lunchPick = pickFoodForSlot(
    catalog,
    'lunch',
    Math.round(targetCalories * SLOT_CALORIE_SHARE.lunch),
    preferences,
    excludeIds,
    rng,
  );
  const dinnerPick = pickFoodForSlot(
    catalog,
    'dinner',
    Math.round(targetCalories * SLOT_CALORIE_SHARE.dinner),
    preferences,
    excludeIds,
    rng,
  );

  for (const w of [breakfastPick.warning, lunchPick.warning, dinnerPick.warning]) {
    if (w) warnings.push(w);
  }

  const meals: DailyMeals = {
    breakfast: breakfastPick.item,
    lunch: lunchPick.item,
    dinner: dinnerPick.item,
  };

  const total_calories = meals.breakfast.calories + meals.lunch.calories + meals.dinner.calories;
  return { meals, total_calories, warnings };
}

export function swapMealSlot(
  currentMeals: DailyMeals,
  slot: MealSlot,
  catalog: FoodItem[],
  targetCalories: number,
  preferences: string[],
  rng: () => number = Math.random,
): { meals: DailyMeals; total_calories: number; warnings: string[] } {
  const currentSlotFoodId = currentMeals[slot].food_id;
  const slotTarget = Math.round(targetCalories * SLOT_CALORIE_SHARE[slot]);
  const pick = pickFoodForSlot(catalog, slot, slotTarget, preferences, [currentSlotFoodId], rng);

  const nextMeals: DailyMeals = {
    ...currentMeals,
    [slot]: pick.item,
  };

  return {
    meals: nextMeals,
    total_calories: nextMeals.breakfast.calories + nextMeals.lunch.calories + nextMeals.dinner.calories,
    warnings: pick.warning ? [pick.warning] : [],
  };
}
