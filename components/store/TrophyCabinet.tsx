"use client";

import { useCallback, useEffect, useState } from "react";
import { getSupabaseClient } from "@/lib/supabase";
import PixelSprite from "@/components/store/PixelSprite";
import { useScrollLock } from "@/lib/useScrollLock";

/** LOCA MART profile block (supabase/store-points.sql): the point balance (top centre, what gets redeemed) and the
 *  trophy cabinet — a medal per event joined, a trophy per 1st place. Awards are a collection only; points are given
 *  separately by Admin Store ke atas. Built to stay light with hundreds or thousands of awards: totals come from
 *  my_store_points() (counted in the database), the cabinet shows the latest SHELF_SIZE, the trophy room and the point
 *  history load in pages. */
type Award = { id: number; kind: "medal" | "trophy"; created_at: string; events: { title: string; event_date: string } | null };
type PointLog = { id: number; points: number; note: string | null; created_at: string };
export type PointTotals = { balance: number; medals: number; trophies: number };

const SHELF_SIZE = 12;
const PAGE_SIZE = 200;
const AWARD_COLUMNS = "id, kind, created_at, events(title, event_date)";
const POINT_PAGE = 20;
const awardTitle = (award: Award) => `${award.kind === "trophy" ? "Piala juara 1" : "Medali"} · ${award.events?.title ?? "Event"} · ${new Date(award.events?.event_date ?? award.created_at).toLocaleDateString("id-ID", { day: "numeric", month: "short", year: "numeric" })}`;

export default function TrophyCabinet({ memberId, onTotals }: { memberId: string; onTotals?: (totals: PointTotals) => void }) {
  const [totals, setTotals] = useState<PointTotals | null>(null);
  const [shelf, setShelf] = useState<Award[]>([]);
  const [roomOpen, setRoomOpen] = useState(false);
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
      const next = (sum.data as PointTotals | null) ?? { balance: 0, medals: 0, trophies: 0 };
      setTotals(next);
      onTotals?.(next);
      setShelf((latest.data ?? []) as unknown as Award[]);
    })();
    return () => { cancelled = true; };
  }, [memberId, onTotals]);

  if (missing) return null;
  const awards = (totals?.medals ?? 0) + (totals?.trophies ?? 0);
  const rows = [shelf.slice(0, SHELF_SIZE / 2), shelf.slice(SHELF_SIZE / 2)];

  return (
    <section className="trophy-cabinet" aria-labelledby="trophy-title">
      <div className="trophy-score">
        <small>POINT KAMU</small>
        <b aria-live="polite">{totals ? String(totals.balance).padStart(3, "0") : "···"}</b>
        <span>Bisa ditukar hadiah · penukaran segera hadir</span>
      </div>
      <div className="trophy-head">
        <h2 id="trophy-title"><small>LEMARI PIALA</small>Koleksi penghargaan</h2>
        <span className="trophy-counts">
          <em><PixelSprite name="trophy" /> ×{totals?.trophies ?? 0}</em>
          <em><PixelSprite name="medal" /> ×{totals?.medals ?? 0}</em>
        </span>
      </div>
      <p className="trophy-rule"><PixelSprite name="medal" /> Medali tiap ikut event · <PixelSprite name="trophy" /> Piala tiap juara 1</p>
      <div className="trophy-shelves">
        {rows.map((row, index) => (
          <div key={index} className="trophy-shelf">
            {row.length === 0 && index === 0 && <p className="trophy-empty">Rak masih kosong. <a href="/store#event">Ikut event →</a></p>}
            {row.map((award) => (
              <span key={award.id} className={`trophy-item is-${award.kind}`} title={awardTitle(award)}>
                <PixelSprite name={award.kind} />
              </span>
            ))}
          </div>
        ))}
      </div>
      {awards > shelf.length && (
        <button type="button" className="btn-outline trophy-more" onClick={() => setRoomOpen(true)}>LIHAT SEMUA ({awards})</button>
      )}
      {roomOpen && <TrophyRoom memberId={memberId} total={awards} onClose={() => setRoomOpen(false)} />}
      <PointHistory memberId={memberId} />
    </section>
  );
}

/** Every award, newest first, PAGE_SIZE per request, grouped by year in a compact icon grid. */
function TrophyRoom({ memberId, total, onClose }: { memberId: string; total: number; onClose: () => void }) {
  const [items, setItems] = useState<Award[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  useScrollLock(true);

  const loadMore = useCallback(async (from: number) => {
    setLoading(true);
    const { data, error: failed } = await getSupabaseClient().from("store_awards").select(AWARD_COLUMNS).eq("member_id", memberId)
      .order("created_at", { ascending: false }).range(from, from + PAGE_SIZE - 1);
    if (failed) setError("Koleksi gagal dimuat.");
    else setItems((current) => [...current, ...((data ?? []) as unknown as Award[])]);
    setLoading(false);
  }, [memberId]);
  useEffect(() => { loadMore(0); }, [loadMore]);
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => { if (event.key === "Escape") onClose(); };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  const years = new Map<string, Award[]>();
  for (const award of items) {
    const year = (award.events?.event_date ?? award.created_at).slice(0, 4);
    years.set(year, [...(years.get(year) ?? []), award]);
  }

  return (
    <div className="store-overlay" data-lenis-prevent data-scroll-lock-allow role="dialog" aria-modal="true" aria-label="Ruang piala" onClick={(event) => { if (event.target === event.currentTarget) onClose(); }}>
      <div className="store-sheet trophy-room">
        <button type="button" className="store-close" onClick={onClose} aria-label="Tutup">×</button>
        <span className="eyebrow"><i /> RUANG PIALA</span>
        <h2>{total} penghargaan</h2>
        {[...years].map(([year, list]) => (
          <section key={year} className="trophy-year">
            <h3>{year} <small>{list.filter((a) => a.kind === "trophy").length} piala · {list.filter((a) => a.kind === "medal").length} medali</small></h3>
            <div className="trophy-grid">
              {list.map((award) => (
                <span key={award.id} className={`trophy-mini is-${award.kind}`} title={awardTitle(award)}>
                  <PixelSprite name={award.kind} />
                  <span className="sr-only">{awardTitle(award)}</span>
                </span>
              ))}
            </div>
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

/** Point history (+ given by admin, − redeemed later), newest first, POINT_PAGE at a time. */
function PointHistory({ memberId }: { memberId: string }) {
  const [logs, setLogs] = useState<PointLog[]>([]);
  const [more, setMore] = useState(false);
  const [loading, setLoading] = useState(false);
  const load = useCallback(async (from: number) => {
    setLoading(true);
    const { data } = await getSupabaseClient().from("store_point_logs").select("id, points, note, created_at").eq("member_id", memberId)
      .order("created_at", { ascending: false }).range(from, from + POINT_PAGE);
    const rows = (data ?? []) as PointLog[];
    setMore(rows.length > POINT_PAGE);
    setLogs((current) => [...current, ...rows.slice(0, POINT_PAGE)]);
    setLoading(false);
  }, [memberId]);
  useEffect(() => { load(0); }, [load]);
  if (logs.length === 0) return null;
  return (
    <div className="point-history">
      <h3><small>POINT LOG</small>Riwayat point</h3>
      <ul>
        {logs.map((log) => (
          <li key={log.id} className={log.points < 0 ? "is-minus" : ""}>
            <b>{log.points > 0 ? `+${log.points}` : log.points}</b>
            <span><strong>{log.note ?? "Point"}</strong><small>{new Date(log.created_at).toLocaleDateString("id-ID", { day: "numeric", month: "short", year: "numeric", timeZone: "Asia/Jakarta" })}</small></span>
          </li>
        ))}
      </ul>
      {more && <button type="button" className="btn-outline trophy-more" disabled={loading} onClick={() => load(logs.length)}>{loading ? "MEMUAT…" : "MUAT LAGI"}</button>}
    </div>
  );
}
