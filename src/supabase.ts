/**
 * Optional persistence. If SUPABASE_URL + SUPABASE_SERVICE_ROLE_KEY are set,
 * each commission is logged to the `commissions` table (schema in README).
 * The service-role key is backend-only and never leaves this process.
 * If the vars are absent, this is a no-op — the API works fine without it.
 */
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import type { Placard } from "./curator.js";

let client: SupabaseClient | null = null;

const url = process.env.SUPABASE_URL;
const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
if (url && key) {
  client = createClient(url, key, { auth: { persistSession: false } });
}

export const persistenceEnabled = () => client !== null;

export async function saveCommission(prompt: string, placard: Placard): Promise<void> {
  if (!client) return;
  const { error } = await client.from("commissions").insert({
    prompt,
    title: placard.title,
    artist: placard.artist,
    year: placard.year,
    medium: placard.medium,
    critique: placard.critique,
    rating: placard.rating,
  });
  if (error) throw error;
}
