import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import { resolveSupabaseEnv } from './authHelpers';

const env = import.meta.env ?? ({} as ImportMetaEnv);

const supabaseEnv = resolveSupabaseEnv(
  env.VITE_SUPABASE_URL,
  env.VITE_SUPABASE_ANON_KEY
);

export const isSupabaseConfigured: boolean = supabaseEnv.isConfigured;

export const supabase: SupabaseClient | null = supabaseEnv.isConfigured
  ? createClient(supabaseEnv.url, supabaseEnv.anonKey, {
      auth: {
        autoRefreshToken: true,
        persistSession: true,
        detectSessionInUrl: true,
      },
    })
  : null;
