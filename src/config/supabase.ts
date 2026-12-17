import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import { env } from './env';

export function createUserSupabase(accessToken: string): SupabaseClient {
  return createClient(env.supabaseUrl, env.supabaseAnonKey, {
    auth: {
      persistSession: false,
      autoRefreshToken: false,
    },
    global: {
      headers: {
        Authorization: `Bearer ${accessToken}`,
      },
    },
  });
}

export async function verifyAccessToken(accessToken: string) {
  const client = createUserSupabase(accessToken);
  const { data, error } = await client.auth.getUser(accessToken);
  if (error || !data.user) {
    return null;
  }
  return {
    client,
    user: {
      id: data.user.id,
      email: data.user.email ?? null,
    },
  };
}
