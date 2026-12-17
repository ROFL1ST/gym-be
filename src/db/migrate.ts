import fs from 'node:fs/promises';
import path from 'node:path';
import { Client } from 'pg';
import { env } from '../config/env';

/** Runs idempotent Postgres schema creation and catalog seeding when DATABASE_URL is configured. */
export async function runAutoMigrateAndSeed(connectionString = env.databaseUrl): Promise<{ ran: boolean; reason?: string }> {
  if (!connectionString) {
    return { ran: false, reason: 'DATABASE_URL belum diisi di BE/.env' };
  }

  const schemaPath = path.resolve(__dirname, '../../supabase/schema.sql');
  const sql = await fs.readFile(schemaPath, 'utf8');

  // shortcut: uses rejectUnauthorized: false for Supabase pooler TLS without bundled CA; pin Supabase CA cert before strict production compliance.
  const client = new Client({
    connectionString,
    ssl: { rejectUnauthorized: false },
    connectionTimeoutMillis: 15000,
  });

  await client.connect();
  try {
    await client.query(sql);
    return { ran: true };
  } finally {
    await client.end();
  }
}

if (require.main === module) {
  runAutoMigrateAndSeed()
    .then((res) => {
      if (res.ran) {
        console.log('[db] Auto-migrate & seed Supabase selesai.');
      } else {
        console.log(`[db] Auto-migrate dilewati (${res.reason}).`);
      }
      process.exit(0);
    })
    .catch((err) => {
      console.error('[db] Auto-migrate gagal:', err instanceof Error ? err.message : err);
      process.exit(1);
    });
}
