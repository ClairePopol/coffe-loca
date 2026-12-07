import type { SupabaseClient } from "@supabase/supabase-js";

/** Public LOCA MART player cards (supabase/store-players.sql). Players are addressed by `tag` (random, public) — never by
 *  account id, which the Coffee member QR encodes. */
export type PlayerHit = { tag: string; full_name: string; avatar_url: string | null; first_place: number; second_place: number; third_place: number };
export type PlayerCard = PlayerHit & { since: string; events_played: number; awards: { place: 1 | 2 | 3; event_title: string | null; event_date: string | null; created_at: string }[] };
export type LeaderRow = PlayerHit & { rank: number; total: number };
export type LeaderBy = "first" | "second" | "third" | "total";

export async function searchPlayers(supabase: SupabaseClient, query: string): Promise<PlayerHit[]> {
  if (query.trim().length < 2) return [];
  const { data, error } = await supabase.rpc("search_players", { p_query: query.trim() });
  return error ? [] : ((data ?? []) as PlayerHit[]);
}

export async function fetchPlayerCard(supabase: SupabaseClient, tag: string): Promise<PlayerCard | null> {
  const { data, error } = await supabase.rpc("player_card", { p_tag: tag });
  return error || !data ? null : (data as PlayerCard);
}

export type LeaderPeriod = "month" | "all";
/** period "month" = awards of the current month (Asia/Jakarta, by event date), "all" = all time. */
export async function fetchLeaderboard(supabase: SupabaseClient, by: LeaderBy, period: LeaderPeriod = "all"): Promise<LeaderRow[]> {
  const { data, error } = await supabase.rpc("store_leaderboard", { p_by: by, p_period: period });
  if (error) throw error;
  return (data ?? []) as LeaderRow[];
}

export const initialsOf = (name: string) => name.split(/\s+/).filter(Boolean).slice(0, 2).map((part) => part[0]).join("").toUpperCase() || "L";
