import { createClient, type SupabaseClient } from "@supabase/supabase-js";

// One shared client for the whole page. Creating a new client on every call (68 call sites) made several auth
// instances fight over the same stored session and repeat token refreshes.
let client: SupabaseClient | null = null;

export function getSupabaseClient() {
  if (client) return client;
  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const supabaseAnonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;

  if (!supabaseUrl || !supabaseAnonKey) {
    throw new Error("Supabase belum dikonfigurasi. Isi NEXT_PUBLIC_SUPABASE_URL dan NEXT_PUBLIC_SUPABASE_ANON_KEY di .env.production.");
  }

  client = createClient(supabaseUrl, supabaseAnonKey);
  return client;
}
