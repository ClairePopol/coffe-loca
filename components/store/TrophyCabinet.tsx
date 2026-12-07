"use client";

import { useCallback, useEffect, useState } from "react";
import { getSupabaseClient } from "@/lib/supabase";
import PixelSprite, { type SpriteName } from "@/components/store/PixelSprite";
import { useScrollLock } from "@/lib/useScrollLock";

/** LOCA MART profile block (supabase/store-points.sql + store-history.sql): the point balance (top centre, what gets
 *  redeemed), the trophy cabinet and the event history.
 *  - Podium awards: juara 1 = gold trophy, juara 2 = gold medal, juara 3 = silver medal. They stay in the cabinet for
 *    good; tap one for its event and date. The shelves show the latest SHELF_SIZE; the rest is in a scrollable list that
 *    loads PAGE_SIZE at a time, so hundreds or thousands of awards stay light. Totals are counted in the database.
 *  - Event history (points + awards) shows the newest HISTORY_SIZE entries. */
/** event_title / event_date are the award's own copy, so it keeps its info after the event itself is deleted. */
type Award = { id: number; place: 1 | 2 | 3; created_at: string; event_title: string | null; event_date: string | null; events: { title: string; event_date: string } | null };
type HistoryRow = { kind: "point" | "award"; points: number | null; place: 1 | 2 | 3 | null; note: string | null; event_title: string | null; event_date: string | null; created_at: string };
export type PointTotals = { balance: number; first_place: number; second_place: number; third_place: number; events_played: number };

const SHELF_SIZE = 12;
const PAGE_SIZE = 200;
const HISTORY_SIZE = 10;
const AWARD_COLUMNS = "id, place, created_at, event_title, event_date, events(title, event_date)";
export const PODIUM: Record<1 | 2 | 3, { sprite: SpriteName; label: string }> = {
  1: { sprite: "trophy", label: "Piala emas · Juara 1" },
  2: { sprite: "medal", label: "Medali emas · Juara 2" },
  3: { sprite: "medalSilver", label: "Medali perak · Juara 3" },
};
const dateId = (iso: string) => new Date(iso.length === 10 ? `${iso}T00:00:00` : iso).toLocaleDateString("id-ID", { day: "numeric", month: "long", year: "numeric", timeZone: "Asia/Jakarta" });
const awardDate = (award: Award) => award.events?.event_date ?? award.event_date ?? award.created_at;
const awardEvent = (award: Award) => award.events?.title ?? award.event_title ?? "Event Loca Mart";

export default function TrophyCabinet({ memberId, onTotals }: { memberId: string; onTotals?: (totals: PointTotals) => void }) {
  const [totals, setTotals] = useState<PointTotals | null>(null);
  const [shelf, setShelf] = useState<Award[]>([]);
  const [roomOpen, setRoomOpen] = useState(false);
  const [picked, setPicked] = useState<Award | null>(null);
  const [missing, setMissing] = useState(false);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      const supabase = getSupabaseClient();
      const [sum, latest] = await Promise.all([
        supabase.rpc("my_store_points").maybeSingle(),
        supabase.from("store_awards").select(AWARD_COLUMNS).eq("member_id", memberId).order("created_at", { ascending: false }).limit(SHELF_SIZE),
      ]);
      if (cancelled) return;
      if (sum.error || latest.error) { setMissing(true); return; }
      const next = (sum.data as PointTotals | null) ?? { balance: 0, first_place: 0, second_place: 0, third_place: 0, events_played: 0 };
      setTotals(next);
      onTotals?.(next);
      setShelf((latest.data ?? []) as unknown as Award[]);
    })();
    return () => { cancelled = true; };
  }, [memberId, onTotals]);

  if (missing) return null;
  const awards = (totals?.first_place ?? 0) + (totals?.second_place ?? 0) + (totals?.third_place ?? 0);
  const rows = [shelf.slice(0, SHELF_SIZE / 2), shelf.slice(SHELF_SIZE / 2)];

  return (
    <section className="trophy-cabinet" aria-labelledby="trophy-title">
      <div className="trophy-score">
        <small>LOCA POINT KAMU</small>
        <b aria-live="polite">{totals ? String(totals.balance).padStart(3, "0") : "···"}</b>
        <span>Bisa ditukar hadiah di Loca Mart · penukaran segera hadir</span>
        <em className="trophy-played"><PixelSprite name="cursor" /> TOTAL EVENT PLAYED <b>{totals?.events_played ?? 0}</b></em>
      </div>
      <LocaPointInfo />
      <div className="trophy-head">
        <h2 id="trophy-title"><small>LEMARI PIALA</small>Koleksi penghargaan</h2>
        <span className="trophy-counts">
          {([1, 2, 3] as const).map((place) => (
            <em key={place} title={PODIUM[place].label}><PixelSprite name={PODIUM[place].sprite} /> ×{totals ? [totals.first_place, totals.second_place, totals.third_place][place - 1] : 0}</em>
          ))}
        </span>
      </div>
      <p className="trophy-rule"><PixelSprite name="trophy" /> Juara 1 · <PixelSprite name="medal" /> Juara 2 · <PixelSprite name="medalSilver" /> Juara 3 — ketuk untuk detail</p>
      <div className="trophy-shelves">
        <span className="trophy-crest" aria-hidden="true"><PixelSprite name="star" /> HALL OF FAME <PixelSprite name="star" /></span>
        {rows.map((row, index) => (
          <div key={index} className="trophy-shelf">
            {row.length === 0 && index === 0 && <p className="trophy-empty">Rak masih kosong. <a href="/store#event">Ikut event →</a></p>}
            {row.map((award, i) => (
              <button key={award.id} type="button" className={`trophy-item is-p${award.place}`} style={{ ["--n" as string]: index * 6 + i }} onClick={() => setPicked(award)} aria-label={`${PODIUM[award.place].label}, ${awardEvent(award)}`}>
                <PixelSprite name={PODIUM[award.place].sprite} />
              </button>
            ))}
          </div>
        ))}
      </div>
      {awards > shelf.length && (
        <button type="button" className="btn-outline trophy-more" onClick={() => setRoomOpen(true)}>SHOW MORE · SEMUA PENGHARGAAN ({awards})</button>
      )}
      {picked && <AwardDetail award={picked} onClose={() => setPicked(null)} />}
      {roomOpen && <TrophyRoom memberId={memberId} total={awards} onClose={() => setRoomOpen(false)} />}
      <EventHistory />
    </section>
  );
}

function useEscape(onClose: () => void) {
  useScrollLock(true);
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => { if (event.key === "Escape") onClose(); };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);
}

function AwardDetail({ award, onClose }: { award: Award; onClose: () => void }) {
  useEscape(onClose);
  const podium = PODIUM[award.place];
  return (
    <div className="store-overlay" data-lenis-prevent role="dialog" aria-modal="true" aria-label={podium.label} onClick={(event) => { if (event.target === event.currentTarget) onClose(); }}>
      <div className="store-sheet award-detail">
        <button type="button" className="store-close" onClick={onClose} aria-label="Tutup">×</button>
        <span className={`award-detail-art is-p${award.place}`}><PixelSprite name={podium.sprite} /></span>
        <span className="eyebrow"><i /> {podium.label.toUpperCase()}</span>
        <h2>{awardEvent(award)}</h2>
        <p>Didapat di event tanggal <b>{dateId(awardDate(award))}</b>.</p>
      </div>
    </div>
  );
}

/** Every award, newest first, as a scrollable list (PAGE_SIZE per request), grouped by year. */
function TrophyRoom({ memberId, total, onClose }: { memberId: string; total: number; onClose: () => void }) {
  const [items, setItems] = useState<Award[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  useEscape(onClose);

  const loadMore = useCallback(async (from: number) => {
    setLoading(true);
    const { data, error: failed } = await getSupabaseClient().from("store_awards").select(AWARD_COLUMNS).eq("member_id", memberId)
      .order("created_at", { ascending: false }).range(from, from + PAGE_SIZE - 1);
    if (failed) setError("Koleksi gagal dimuat.");
    else setItems((current) => [...current, ...((data ?? []) as unknown as Award[])]);
    setLoading(false);
  }, [memberId]);
  useEffect(() => { loadMore(0); }, [loadMore]);

  const years = new Map<string, Award[]>();
  for (const award of items) {
    const year = awardDate(award).slice(0, 4);
    years.set(year, [...(years.get(year) ?? []), award]);
  }

  return (
    <div className="store-overlay" data-lenis-prevent data-scroll-lock-allow role="dialog" aria-modal="true" aria-label="Semua penghargaan" onClick={(event) => { if (event.target === event.currentTarget) onClose(); }}>
      <div className="store-sheet trophy-room" data-scroll-lock-allow>
        <button type="button" className="store-close" onClick={onClose} aria-label="Tutup">×</button>
        <span className="eyebrow"><i /> RUANG PIALA</span>
        <h2>{total} penghargaan</h2>
        {[...years].map(([year, list]) => (
          <section key={year} className="trophy-year">
            <h3>{year} <small>{list.length} penghargaan</small></h3>
            <ul className="trophy-list">
              {list.map((award) => (
                <li key={award.id} className={`is-p${award.place}`}>
                  <PixelSprite name={PODIUM[award.place].sprite} />
                  <span><strong>{awardEvent(award)}</strong><small>{PODIUM[award.place].label} · {dateId(awardDate(award))}</small></span>
                </li>
              ))}
            </ul>
          </section>
        ))}
        {error && <p className="notice notice-error" role="alert">{error}</p>}
        {items.length < total && !error && (
          <button type="button" className="btn-outline trophy-more" disabled={loading} onClick={() => loadMore(items.length)}>{loading ? "MEMUAT…" : `MUAT LAGI (${total - items.length})`}</button>
        )}
      </div>
    </div>
  );
}

/** Newest HISTORY_SIZE points + awards (my_store_history). */
function EventHistory() {
  const [rows, setRows] = useState<HistoryRow[] | null>(null);
  useEffect(() => {
    let cancelled = false;
    getSupabaseClient().rpc("my_store_history", { p_limit: HISTORY_SIZE }).then(({ data, error }) => {
      if (!cancelled) setRows(error ? [] : ((data ?? []) as HistoryRow[]));
    });
    return () => { cancelled = true; };
  }, []);
  if (!rows) return null;
  return (
    <div className="point-history">
      <h3><small>{HISTORY_SIZE} TERAKHIR</small>Riwayat event &amp; LOCA Point</h3>
      {rows.length === 0 ? <p className="trophy-empty">Belum ada riwayat. <a href="/store#event">Ikut event →</a></p> : (
        <ul className={rows.length > 3 ? "is-scroll" : ""} data-lenis-prevent data-scroll-lock-allow tabIndex={rows.length > 3 ? 0 : undefined} aria-label="Riwayat event">
          {rows.map((row, index) => (
            <li key={`${row.kind}-${row.created_at}-${index}`} className={row.kind === "award" ? `is-award is-p${row.place}` : (row.points ?? 0) < 0 ? "is-minus" : ""}>
              {row.kind === "award" && row.place
                ? <b className="point-history-award"><PixelSprite name={PODIUM[row.place].sprite} /></b>
                : <b>{(row.points ?? 0) > 0 ? `+${row.points}` : row.points}</b>}
              <span>
                <strong>{row.kind === "award" && row.place ? `${PODIUM[row.place].label} — ${row.event_title ?? "Event"}` : row.note ?? row.event_title ?? "LOCA Point"}</strong>
                <small>{dateId(row.event_date ?? row.created_at)}</small>
              </span>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

/** "Apa itu LOCA Point?": how points are earned and spent (shown under the balance on the profile). */
export function LocaPointInfo({ className = "" }: { className?: string }) {
  return (
    <details className={`loca-point-info ${className}`}>
      <summary>Apa itu LOCA Point?</summary>
      <div>
        <p><b>LOCA Point</b> adalah poin hadiah dari Loca Mart untuk player yang aktif ikut event.</p>
        <ul>
          <li><b>Ikut event = dapat LOCA Point</b> (umumnya +1), otomatis untuk semua peserta setelah admin menyimpan hasil event. Jumlahnya diatur admin per event.</li>
          <li><b>Juara 1 dapat lebih banyak</b> (umumnya +2, tidak ditambah dengan poin ikut). Admin juga bisa memberi bonus LOCA Point tambahan untuk juara.</li>
          <li>Piala &amp; medali (juara 1 · 2 · 3) hanya <b>koleksi di lemari</b>, tidak menambah LOCA Point.</li>
          <li>LOCA Point <b>bisa ditukar hadiah</b> di Loca Mart (penukaran segera hadir). Saldo tidak kedaluwarsa.</li>
        </ul>
        <p>Salah hitung? Hubungi admin Loca Mart, mereka bisa menambah atau mengoreksi LOCA Point-mu.</p>
      </div>
    </details>
  );
}
