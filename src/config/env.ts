import dotenv from 'dotenv';

dotenv.config();

export const env = {
  port: Number(process.env.PORT || 4000),
  corsOrigin: process.env.CORS_ORIGIN || 'http://localhost:5173',
  supabaseUrl: process.env.SUPABASE_URL || '',
  supabaseAnonKey: process.env.SUPABASE_PUBLISHABLE_KEY || process.env.SUPABASE_ANON_KEY || '',
  databaseUrl: process.env.DATABASE_URL || '',
  autoMigrate: process.env.AUTO_MIGRATE !== 'false',
  nutritionAiUrl: (process.env.NUTRITION_AI_URL || 'https://smartgymnutrition-api.onrender.com').replace(/\/+$/, ''),
  workoutAiUrl: (process.env.WORKOUT_AI_URL || 'https://smartgym-ai-workout.onrender.com').replace(/\/+$/, ''),
  aiTimeoutMs: Number(process.env.AI_TIMEOUT_MS || 60000),
};

export function assertServerEnv(): void {
  if (!env.supabaseUrl || !env.supabaseAnonKey) {
    throw new Error('Missing required env vars: SUPABASE_URL and SUPABASE_PUBLISHABLE_KEY (or SUPABASE_ANON_KEY)');
  }
}
