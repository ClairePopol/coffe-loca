import type { SupabaseClient } from "@supabase/supabase-js";
import { todayWib } from "@/lib/content";

export type EventCategory = { id: number; name: string; sort_order: number; is_active: boolean };
export type EventItem = {
  id: number;
  title: string;
  detail: string | null;
  event_date: string;
  time_text: string | null;
  category_id: number | null;
  fee: number | null;
  registration_url: string | null;
};
/** Display columns only (the anonymous role cannot read the rest). */
export const EVENT_COLUMNS = "id, title, detail, event_date, time_text, category_id, fee, registration_url";
export const CATEGORY_COLUMNS = "id, name, sort_order, is_active";

/** Registration links are rendered as <a href>, so only http(s) ever gets through (the DB enforces it too). */
export const safeHttpUrl = (value: string | null | undefined) => (value && /^https?:\/\//i.test(value) ? value : null);

export const isUpcoming = (event: Pick<EventItem, "event_date">) => event.event_date >= todayWib();

export function dateParts(iso: string) {
  const date = new Date(`${iso}T00:00:00`);
  return {
    day: date.toLocaleDateString("id-ID", { day: "numeric" }),
    month: date.toLocaleDateString("id-ID", { month: "short" }).toUpperCase(),
    weekday: date.toLocaleDateString("id-ID", { weekday: "long" }),
  };
}

export const feeLabel = (fee: number | null) => (fee === null ? null : fee === 0 ? "Gratis" : `Rp ${fee.toLocaleString("id-ID")}`);

/** An event the signed-in member registered for in the app (supabase/event-registrations.sql). */
export type MyRegistration = { event_id: number; created_at: string; event: Pick<EventItem, "id" | "title" | "detail" | "event_date" | "time_text" | "fee"> | null };
/** `enabled` = the registration table exists (until event-registrations.sql has run, DAFTAR keeps using registration_url). */
export type Registrations = { ready: boolean; enabled: boolean; list: MyRegistration[] };

const isMissing = (error: { code?: string; message?: string } | null) =>
  !!error && (error.code === "PGRST205" || error.code === "42P01" || /does not exist|schema cache|could not find/i.test(error.message ?? ""));

/** Own registrations (with the event) for a signed-in member; for visitors only whether the feature exists:
 *  anon gets "permission denied" when the table is there, "not found" when the SQL hasn't run yet. */
export async function fetchMyRegistrations(supabase: SupabaseClient, signedIn: boolean): Promise<Registrations> {
  // Own rows only: staff (Admin Store ke atas) may read everyone's registrations for the admin list, so without this
  // filter their MY EVENT would show every member's events.
  const userId = signedIn ? (await supabase.auth.getSession()).data.session?.user.id : undefined;
  const { data, error } = signedIn && userId
    ? await supabase.from("event_registrations").select("event_id, created_at, event:events(id, title, detail, event_date, time_text, fee)").eq("member_id", userId).order("created_at", { ascending: true })
    : await supabase.from("event_registrations").select("id").limit(1);
  if (isMissing(error)) return { ready: true, enabled: false, list: [] };
  return { ready: true, enabled: true, list: signedIn && userId && !error ? ((data ?? []) as unknown as MyRegistration[]) : [] };
}

/** Registered events that haven't passed yet, soonest first. */
export const upcomingRegistrations = (list: MyRegistration[]) => {
  const today = todayWib();
  return list.filter((r) => r.event && r.event.event_date >= today).sort((a, b) => a.event!.event_date.localeCompare(b.event!.event_date));
};

export const eventsError = (error: unknown, fallback: string) => {
  const message = error instanceof Error ? error.message : typeof error === "object" && error && "message" in error ? String((error as { message: unknown }).message) : "";
  if (/event_categories|category_id|registration_url|\bfee\b/.test(message)) return "Halaman acara butuh update database. Jalankan supabase/events-page.sql di Supabase SQL Editor, lalu refresh.";
  if (/register_event|cancel_event_registration|event_registrations|event_registrants/.test(message) && /does not exist|not find|schema cache/i.test(message)) return "Pendaftaran event butuh update database. Jalankan supabase/event-registrations.sql, lalu refresh.";
  return message || fallback;
};
