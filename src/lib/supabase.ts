import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import { clientEnv } from './env';

/**
 * Real Supabase client (T001 / T004 / P07).
 * Returns null when VITE_SUPABASE_URL / VITE_SUPABASE_ANON_KEY are unconfigured —
 * NEVER substitutes a mock client or fake localStorage persistence.
 */
export const supabase: SupabaseClient | null =
  clientEnv.configured && clientEnv.supabaseUrl && clientEnv.supabaseAnonKey
    ? createClient(clientEnv.supabaseUrl, clientEnv.supabaseAnonKey, {
        auth: {
          autoRefreshToken: true,
          persistSession: true,
          detectSessionInUrl: false,
        },
      })
    : null;
