export type Gender = 'male' | 'female';
export type FitnessLevel = 'easy' | 'medium' | 'intermediate';
export type FitnessGoal = 'gain' | 'lose' | 'healthy';
export type ActivityLevel = 'sedentary' | 'light' | 'moderate' | 'active' | 'very_active';
export type LocationMode = 'home' | 'gym';
export type MealSlot = 'breakfast' | 'lunch' | 'dinner';

export interface NutritionPrediction {
  prediction: string;
  class_index: number;
  probabilities: Record<string, number>;
  warnings: string[];
  source?: 'live' | 'fallback';
}

export interface UserProfile {
  user_id: string;
  full_name: string;
  age: number;
  gender: Gender;
  weight_kg: number;
  height_cm: number;
  fitness_level: FitnessLevel;
  fitness_goal: FitnessGoal;
  activity_level: ActivityLevel;
  dietary_preferences: string[];
  home_equipments: string[];
  nutrition_prediction: NutritionPrediction | null;
  daily_calorie_target: number;
  protein_target_g: number;
  carbs_target_g: number;
  fat_target_g: number;
  created_at?: string;
  updated_at?: string;
}

export interface FoodItem {
  id: string;
  name: string;
  meal_slot: MealSlot;
  calories: number;
  protein_g: number;
  carbs_g: number;
  fat_g: number;
  portion_label: string;
  ingredients: string[];
  tags: string[];
  prep_note: string;
  image_url?: string | null;
}

export interface MealPlanItem {
  food_id: string;
  name: string;
  portion_label: string;
  multiplier: number;
  calories: number;
  protein_g: number;
  carbs_g: number;
  fat_g: number;
  ingredients: string[];
  prep_note: string;
  image_url?: string | null;
  is_completed: boolean;
}

export interface DailyMeals {
  breakfast: MealPlanItem;
  lunch: MealPlanItem;
  dinner: MealPlanItem;
}

export interface DailyMealPlan {
  id: string;
  user_id: string;
  plan_date: string;
  nutrition_mode: string;
  target_calories: number;
  total_calories: number;
  meals: DailyMeals;
  created_at?: string;
  updated_at?: string;
}

export interface WorkoutAIExercise {
  name: string;
  target: string;
  muscle_group: string;
  equipment: string;
  sets: number;
  reps: number;
  rest_seconds: number;
  progression_note: string;
}

export interface WorkoutDayExercise extends WorkoutAIExercise {
  is_completed: boolean;
  adapted_from?: string;
  actual_weight_kg?: number | null;
}

export interface WorkoutScheduleDay {
  id?: string;
  user_id?: string;
  week_start: string;
  date: string;
  title: string;
  focus_muscle: string | null;
  status: 'pending' | 'completed' | 'rest';
  location_mode: LocationMode;
  raw_exercises: WorkoutAIExercise[];
  exercises: WorkoutDayExercise[];
}

export interface WorkoutHistoryEntry {
  id?: string;
  user_id?: string;
  schedule_id?: string | null;
  focus_muscle: string;
  location_mode: LocationMode;
  completed_at: string;
  notes?: string | null;
}

export interface WeightLog {
  id?: string;
  user_id?: string;
  logged_date: string;
  weight_kg: number;
}
