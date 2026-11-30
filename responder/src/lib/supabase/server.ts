import { createClient, type SupabaseClient } from "@supabase/supabase-js";

export function isSupabaseApiKey(value: string | undefined): value is string {
  if (!value) return false;
  return value.startsWith("eyJ") || value.startsWith("sb_secret_");
}

export function hasValidServiceRoleKey(): boolean {
  return isSupabaseApiKey(process.env.SUPABASE_SERVICE_ROLE_KEY);
}

export function createServerSupabaseClient(): SupabaseClient {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  const key = isSupabaseApiKey(serviceKey) ? serviceKey : anonKey;

  if (!url || !key) {
    throw new Error("Supabase environment variables are not configured.");
  }

  return createClient(url, key, {
    auth: {
      autoRefreshToken: false,
      persistSession: false,
    },
  });
}
