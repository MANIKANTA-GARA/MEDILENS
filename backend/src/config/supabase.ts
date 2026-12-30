import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import { env, getIntegrationStatus } from './env.js';

let adminClient: SupabaseClient | null = null;

export function getSupabaseAdmin(): SupabaseClient | null {
  if (!env.SUPABASE_URL || !env.SUPABASE_SERVICE_ROLE_KEY) {
    return null;
  }
  if (!adminClient) {
    adminClient = createClient(env.SUPABASE_URL, env.SUPABASE_SERVICE_ROLE_KEY, {
      auth: {
        persistSession: false,
        autoRefreshToken: false,
        detectSessionInUrl: false,
      },
    });
  }
  return adminClient;
}

/**
 * Creates an anonymous stateless Supabase client for Auth operations (e.g. OTP send/verify).
 */
export function createPublicSupabaseClient(): SupabaseClient | null {
  if (!env.SUPABASE_URL || !env.SUPABASE_ANON_KEY) {
    return null;
  }
  return createClient(env.SUPABASE_URL, env.SUPABASE_ANON_KEY, {
    auth: {
      persistSession: false,
      autoRefreshToken: false,
      detectSessionInUrl: false,
    },
  });
}

/**
 * Creates a Supabase client scoped to the authenticated user's JWT so
 * PostgreSQL Row Level Security (auth.uid()) is enforced on every query.
 */
export function createUserSupabaseClient(accessToken: string): SupabaseClient | null {
  if (!env.SUPABASE_URL || !env.SUPABASE_ANON_KEY) {
    return null;
  }
  return createClient(env.SUPABASE_URL, env.SUPABASE_ANON_KEY, {
    auth: {
      persistSession: false,
      autoRefreshToken: false,
      detectSessionInUrl: false,
    },
    global: {
      headers: {
        Authorization: `Bearer ${accessToken}`,
      },
    },
  });
}

export async function checkDatabaseHealth(): Promise<{
  connected: boolean;
  configured: boolean;
  message: string;
}> {
  const status = getIntegrationStatus();
  if (!status.supabaseConfigured) {
    return {
      connected: false,
      configured: false,
      message: 'Supabase environment variables are not configured.',
    };
  }

  const admin = getSupabaseAdmin();
  if (!admin) {
    return {
      connected: false,
      configured: false,
      message: 'Supabase admin client could not be initialized.',
    };
  }

  try {
    const { error } = await admin.from('profiles').select('id').limit(1);
    if (error) {
      return {
        connected: false,
        configured: true,
        message: 'Supabase reachable, schema check reported an error. Ensure SQL migrations are applied.',
      };
    }
    return {
      connected: true,
      configured: true,
      message: 'Connected to Supabase PostgreSQL.',
    };
  } catch {
    return {
      connected: false,
      configured: true,
      message: 'Unable to reach Supabase PostgreSQL.',
    };
  }
}
