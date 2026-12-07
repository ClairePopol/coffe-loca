"use client";

import { useEffect, useMemo, useState } from "react";
import { getSupabaseClient } from "@/lib/supabase";
import { todayWib } from "@/lib/content";
import PixelSprite from "@/components/store/PixelSprite";
import PixelKitsune from "@/components/store/PixelKitsune";
import OfficialArt from "@/components/events/OfficialArt";
import { PODIUM } from "@/components/store/TrophyCabinet";
import PlayerPreview from "@/components/store/PlayerPreview";
import { EVENT_ART } from "@/lib/eventArt";
import { CATEGORY_COLUMNS, EVENT_COLUMNS, dateParts, eventsError, feeLabel, safeHttpUrl, type EventCategory, type EventItem } from "@/lib/events";

export type EventsData = { events: EventItem[]; categories: EventCategory[]; loading: boolean; error: string };

/** Active events + their categories (anyone can read them through RLS). */
export function useEventsData(): EventsData {
  const [data, setData] = useState<EventsData>({ events: [], categories: [], loading: true, error: "" });
  useEffect(() => {
    let active = true;
    (async () => {
      try {
        const supabase = getSupabaseClient();
        const [e, c] = await Promise.all([
          supabase.from("events").select(EVENT_COLUMNS).eq("is_active", true).order("event_date", { ascending: true }).order("id", { ascending: true }),
          supabase.from("event_categories").select(CATEGORY_COLUMNS).eq("is_active", true).order("sort_order", { ascending: true }).order("name", { ascending: true }),
        ]);
        const failed = e.error ?? c.error;
        if (failed) throw failed;
        if (active) setData({ events: (e.data ?? []) as EventItem[], categories: (c.data ?? []) as EventCategory[], loading: false, error: "" });
      } catch (err) {
        if (active) setData((current) => ({ ...current, loading: false, error: eventsError(err, "Jadwal acara gagal dimuat.") }));
      }
    })();
    return () => { active = false; };
  }, []);
  return data;
}

export const upcomingCount = (events: EventItem[]) => { const today = todayWib(); return events.filter((e) => e.event_date >= today).length; };

/** In-app registration for the EVENT tab (StoreApp owns the state; see supabase/event-registrations.sql). */
export type EventRegistration = { enabled: boolean; ids: Set<number>; busyId: number | null; onRegister: (event: EventItem) => void; onCancel: (event: EventItem) => void; followUpUrl: (event: EventItem) => string };

/** "EVENT" tab of /store (this used to be the /events page): upcoming + past events, filtered by category.
 *  With `registration` enabled, DAFTAR signs the member up in the app (TERDAFTAR + BATAL afterwards) and continues to the
 *  event's registration_url or, without one, a WhatsApp chat (StoreApp.eventFollowUpUrl); that link stays below. */
export default function EventsBoard({ data, registration }: { data: EventsData; registration?: EventRegistration }) {
  const { events, categories, loading, error } = data;
  const [category, setCategory] = useState<number | "all">("all");
  const today = todayWib();
  const nameOf = useMemo(() => new Map(categories.map((c) => [c.id, c.name])), [categories]);
  const matches = (event: EventItem) => category === "all" || event.category_id === category;
  const upcoming = events.filter((e) => e.event_date >= today && matches(e));
  const past = events.filter((e) => e.event_date < today && matches(e)).reverse().slice(0, 12);
  // Podium per event (supabase/store-history.sql event_winners(); public). Missing function → no podium, nothing breaks.
  const [winners, setWinners] = useState<Map<number, { place: 1 | 2 | 3; full_name: string }[]>>(new Map());
  useEffect(() => {
    let cancelled = false;
    getSupabaseClient().rpc("event_winners").then(({ data, error }) => {
      if (cancelled || error) return;
      const byEvent = new Map<number, { place: 1 | 2 | 3; full_name: string }[]>();
      for (const row of (data ?? []) as { event_id: number; place: 1 | 2 | 3; full_name: string }[]) byEvent.set(row.event_id, [...(byEvent.get(row.event_id) ?? []), row]);
      setWinners(byEvent);
    });
    return () => { cancelled = true; };
  }, []);
  // Who signed up (event_participants(); public): names open the player card. Missing function → no list.
  type Participant = { tag: string; full_name: string };
  const [participants, setParticipants] = useState<Map<number, { list: Participant[]; total: number }>>(new Map());
  const [previewTag, setPreviewTag] = useState<string | null>(null);
  const registrationIds = registration?.ids;
  useEffect(() => {
    let cancelled = false;
    getSupabaseClient().rpc("event_participants").then(({ data, error }) => {
      if (cancelled || error) return;
      const byEvent = new Map<number, { list: Participant[]; total: number }>();
      for (const row of (data ?? []) as { event_id: number; tag: string; full_name: string; total: number }[]) {
        const entry = byEvent.get(row.event_id) ?? { list: [], total: row.total };
        entry.list.push({ tag: row.tag, full_name: row.full_name });
        byEvent.set(row.event_id, entry);
      }
      setParticipants(byEvent);
    });
    return () => { cancelled = true; };
  }, [registrationIds]);
  const countFor = (id: number) => events.filter((e) => e.event_date >= today && e.category_id === id).length;

  const card = (event: EventItem, isPast: boolean) => {
    const parts = dateParts(event.event_date);
    const fee = feeLabel(event.fee);
    const url = safeHttpUrl(event.registration_url);
    const label = event.category_id !== null ? nameOf.get(event.category_id) : null;
    return (
      <li key={event.id} className={`event-card${isPast ? " is-past" : ""}`}>
        <div className="event-date" aria-label={`${parts.weekday}, ${event.event_date}`}><span>{parts.month}</span><b>{parts.day}</b></div>
        <div className="event-body">
          <span className="event-meta">
            {label && <em className="event-tag">{label}</em>}
            {!isPast && event.event_date === today && <em className="event-tag is-today">HARI INI</em>}
            <small>{parts.weekday}{event.time_text ? ` · ${event.time_text}` : ""}</small>
          </span>
          <strong>{event.title}</strong>
          {event.detail && <p>{event.detail}</p>}
          {(winners.get(event.id)?.length ?? 0) > 0 && (
            <ol className="event-podium" aria-label="Juara">
              {winners.get(event.id)!.map((w) => (
                <li key={`${w.place}-${w.full_name}`} className={`is-p${w.place}`}><PixelSprite name={PODIUM[w.place].sprite} /><small>JUARA {w.place}</small><b>{w.full_name}</b></li>
              ))}
            </ol>
          )}
          {!isPast && (participants.get(event.id)?.total ?? 0) > 0 && (
            <div className="event-participants">
              <small>PESERTA ({participants.get(event.id)!.total})</small>
              <ul>
                {participants.get(event.id)!.list.map((who) => <li key={who.tag}><button type="button" onClick={() => setPreviewTag(who.tag)}>{who.full_name}</button></li>)}
                {participants.get(event.id)!.total > participants.get(event.id)!.list.length && <li className="event-participants-more">+{participants.get(event.id)!.total - participants.get(event.id)!.list.length} lainnya</li>}
              </ul>
            </div>
          )}
          <span className="event-foot">
            {fee && <b className="event-fee"><PixelSprite name="cash" className="px-cash" />{fee}</b>}
            {!isPast && (registration?.enabled ? (
              registration.ids.has(event.id) ? (
                <>
                  <span className="event-registered"><PixelSprite name="check" /> TERDAFTAR</span>
                  <button type="button" className="btn-outline event-cancel" disabled={registration.busyId === event.id} onClick={() => registration.onCancel(event)}>{registration.busyId === event.id ? "…" : "BATAL"}</button>
                </>
              ) : (
                <button type="button" className="btn-red event-register" disabled={registration.busyId === event.id} onClick={() => registration.onRegister(event)}>{registration.busyId === event.id ? "MENDAFTAR…" : "DAFTAR"}</button>
              )
            ) : url && <a className="btn-red event-register" href={url} target="_blank" rel="noopener noreferrer">DAFTAR</a>)}
            {!isPast && registration?.enabled && registration.ids.has(event.id) && <a className="event-official" href={registration.followUpUrl(event)} target="_blank" rel="noopener noreferrer">{url ? "Daftar di situs resmi" : "Lanjut di WhatsApp"} <i className="arrow-icon" aria-hidden="true" /></a>}
          </span>
        </div>
      </li>
    );
  };

  return (
    <div className="events-board">
      {previewTag && <PlayerPreview tag={previewTag} onClose={() => setPreviewTag(null)} />}
      {EVENT_ART && <div className="events-art-row"><OfficialArt art={EVENT_ART} /></div>}
      {categories.length > 0 && (
        <div className="store-cats store-tabs" role="tablist" aria-label="Kategori acara">
          <button type="button" role="tab" aria-selected={category === "all"} className={category === "all" ? "is-active" : ""} onClick={() => setCategory("all")}>
            <span className="store-tab-no"><PixelSprite name="cursor" className="px-tab-cursor" />00</span><span className="store-tab-copy"><strong>Semua</strong><small>SEMUA ACARA</small></span><span className="store-tab-count">x{upcomingCount(events)}</span>
          </button>
          {categories.map((c, i) => (
            <button key={c.id} type="button" role="tab" aria-selected={category === c.id} className={category === c.id ? "is-active" : ""} onClick={() => setCategory(c.id)}>
              <span className="store-tab-no"><PixelSprite name="cursor" className="px-tab-cursor" />{String(i + 1).padStart(2, "0")}</span><span className="store-tab-copy"><strong>{c.name}</strong><small>KATEGORI</small></span><span className="store-tab-count">x{countFor(c.id)}</span>
            </button>
          ))}
        </div>
      )}

      {loading ? <p className="store-empty">Memuat jadwal…</p>
        : error ? <p className="notice notice-error" role="alert">{error}</p>
        : (
          <>
            <div className="events-heading-row">
              <h3 className="events-heading"><PixelSprite name="star" /> AKAN DATANG</h3>
              <PixelKitsune className="events-kit" />
            </div>
            {upcoming.length === 0
              ? <p className="store-empty">{category === "all" ? "Belum ada acara terjadwal. Pantau terus ya." : "Belum ada acara untuk kategori ini."}</p>
              : <ul className="event-list">{upcoming.map((e) => card(e, false))}</ul>}
            {past.length > 0 && (
              <details className="events-past">
                <summary>Sudah lewat ({past.length})</summary>
                <ul className="event-list">{past.map((e) => card(e, true))}</ul>
              </details>
            )}
          </>
        )}
    </div>
  );
}
