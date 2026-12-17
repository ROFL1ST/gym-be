import cors from 'cors';
import express, { type NextFunction, type Request, type Response } from 'express';
import { assertServerEnv, env } from './config/env';
import { runAutoMigrateAndSeed } from './db/migrate';
import { requireAuth } from './middleware/auth';
import { mealsRouter } from './routes/meals';
import { profileRouter } from './routes/profile';
import { progressRouter } from './routes/progress';
import { workoutsRouter } from './routes/workouts';
import { warmupAiServices } from './services/aiClients';

assertServerEnv();

const app = express();

app.use(
  cors({
    origin: env.corsOrigin.split(',').map((o) => o.trim()),
    credentials: true,
  }),
);
app.use(express.json());

app.get('/health', (_req, res) => {
  res.json({ ok: true, service: 'smartgym-be' });
});

app.post('/api/warmup', async (_req, res) => {
  const status = await warmupAiServices();
  res.json({ status });
});

app.use('/api/profile', requireAuth, profileRouter);
app.use('/api/meals', requireAuth, mealsRouter);
app.use('/api/workouts', requireAuth, workoutsRouter);
app.use('/api/progress', requireAuth, progressRouter);

app.use((err: unknown, _req: Request, res: Response, _next: NextFunction) => {
  const message = err instanceof Error ? err.message : 'Terjadi kesalahan pada server.';
  const status = message.includes('AI service') ? 502 : 500;
  res.status(status).json({ error: message });
});

async function start(): Promise<void> {
  if (env.autoMigrate) {
    try {
      const result = await runAutoMigrateAndSeed();
      if (result.ran) {
        console.log('[db] Auto-migrate & seed Supabase selesai.');
      } else {
        console.log(`[db] Auto-migrate dilewati (${result.reason}).`);
      }
    } catch (err) {
      console.error('[db] Auto-migrate gagal:', err instanceof Error ? err.message : err);
    }
  }

  app.listen(env.port, () => {
    console.log(`SmartGym BE running on http://localhost:${env.port}`);
  });
}

void start();
