"use client";

import { useEffect, useState } from "react";
import { getSupabaseClient } from "@/lib/supabase";
import { fetchLeaderboard, initialsOf, type LeaderBy, type LeaderRow } from "@/lib/players";
import StoreHero from "@/components/store/StoreHero";
import PixelSprite, { type SpriteName } from "@/components/store/PixelSprite";
import PlayerPreview from "@/components/store/PlayerPreview";
import { PODIUM } from "@/components/store/TrophyCabinet";

const TABS: { id: LeaderBy; label: string; sprite: SpriteName; score: (row: LeaderRow) => number }[] = [
  { id: "first", label: "PIALA EMAS", sprite: "trophy", score: (r) => r.first_place },
  { id: "second", label: "MEDALI EMAS", sprite: "medal", score: (r) => r.second_place },
  { id: "third", label: "MEDALI PERAK", sprite: "medalSilver", score: (r) => r.third_place },
  { id: "total", label: "TOTAL", sprite: "star", score: (r) => r.total },
];

/** /store/leaderboard: top 50 players by gold trophies / gold medals / silver medals / all awards (store_leaderboard()).
 *  Tapping a player opens their public card (PlayerPreview). */
export default function Leaderboard() {
  const [by, setBy] = useState<LeaderBy>("first");
  const [rows, setRows] = useState<LeaderRow[] | null>(null);
  const [error, setError] = useState("");
  const [tag, setTag] = useState<string | null>(null);
  // "Top 3 winner this month": ranked like a medal table (gold trophies, then gold medals, then silver medals)
  const [month, setMonth] = useState<LeaderRow[] | null>(null);
  const tab = TABS.find((t) => t.id === by)!;
  const monthLabel = new Date().toLocaleDateString("id-ID", { month: "long", year: "numeric", timeZone: "Asia/Jakarta" }).toUpperCase();

  useEffect(() => {
    let cancelled = false;
    fetchLeaderboard(getSupabaseClient(), "first", "month").then((data) => { if (!cancelled) setMonth(data.slice(0, 3)); }).catch(() => { if (!cancelled) setMonth([]); });
    return () => { cancelled = true; };
  }, []);

  useEffect(() => {
    let cancelled = false;
    setRows(null); setError("");
    fetchLeaderboard(getSupabaseClient(), by, "all")
      .then((data) => { if (!cancelled) setRows(data); })
      .catch(() => { if (!cancelled) setError("Leaderboard gagal dimuat. Coba lagi sebentar."); });
    return () => { cancelled = true; };
  }, [by]);

  const podium = rows?.slice(0, 3) ?? [];
  const avatar = (row: LeaderRow, small = false) => <span className={`player-avatar${small ? " is-small" : ""}`}>{row.avatar_url ? <img src={row.avatar_url} alt="" /> : initialsOf(row.full_name)}</span>;

  return (
    <>
      <StoreHero pixel id="lb-title" kicker="LEADERBOARD" side="HALL OF FAME LOCA MART" title={<>Siapa juara<br /><em>terbanyak?</em></>}>
        <p>Piala emas = juara 1 · medali emas = juara 2 · medali perak = juara 3 dari weekly event Loca Mart. Ketuk nama player untuk lihat lemarinya. Ikut event dapat LOCA Point, juara 1 dapat lebih banyak.</p>
      </StoreHero>
      <section className="store-content store-shop leaderboard" aria-labelledby="lb-title">
        <div className="lb-month">
          <h2 className="lb-section-title"><small>{monthLabel}</small>Top 3 Winner Bulan Ini</h2>
          {month === null ? <p className="store-empty">Memuat…</p>
            : month.length === 0 ? <p className="store-empty">Belum ada juara bulan ini. Ikut event dan jadi yang pertama! <a href="/store#event">Lihat event →</a></p>
            : (
              <ol className="lb-podium" aria-label="Top 3 bulan ini">
                {[month[1], month[0], month[2]].map((row, i) => row && (
                  <li key={row.tag} className={`lb-step is-rank${row.rank}`} style={{ order: i }}>
                    <button type="button" onClick={() => setTag(row.tag)} aria-label={`Lihat profil ${row.full_name}`}>
                      {avatar(row)}
                      <strong>{row.full_name}</strong>
                      <span className="lb-medals">
                        {([1, 2, 3] as const).map((place) => <em key={place}><PixelSprite name={PODIUM[place].sprite} />{[row.first_place, row.second_place, row.third_place][place - 1]}</em>)}
                      </span>
                    </button>
                    <span className="lb-block">{row.rank}</span>
                  </li>
                ))}
              </ol>
            )}
        </div>

        <h2 className="lb-section-title"><small>SEMUA WAKTU</small>All Time</h2>
        <div className="store-cats store-tabs leaderboard-tabs" role="tablist" aria-label="Urutkan berdasarkan">
          {TABS.map((t) => (
            <button key={t.id} type="button" role="tab" aria-selected={by === t.id} className={by === t.id ? "is-active" : ""} onClick={() => setBy(t.id)}>
              <span className="store-tab-no"><PixelSprite name={t.sprite} /></span><span className="store-tab-copy"><strong>{t.label}</strong><small>TERBANYAK</small></span>
            </button>
          ))}
        </div>

        {error ? <p className="notice notice-error" role="alert">{error}</p>
          : rows === null ? <p className="store-empty">Memuat leaderboard…</p>
          : rows.length === 0 ? <p className="store-empty">Belum ada yang punya {tab.label.toLowerCase()}. Jadilah yang pertama! <a href="/store#event">Ikut event →</a></p>
          : (
            <>
              <ol className="lb-podium" aria-label="3 besar">
                {[podium[1], podium[0], podium[2]].map((row, i) => row && (
                  <li key={row.tag} className={`lb-step is-rank${row.rank}`} style={{ order: i }}>
                    <button type="button" onClick={() => setTag(row.tag)} aria-label={`Lihat profil ${row.full_name}`}>
                      {avatar(row)}
                      <strong>{row.full_name}</strong>
                      <span className="lb-score"><PixelSprite name={tab.sprite} />{tab.score(row)}</span>
                    </button>
                    <span className="lb-block">{row.rank}</span>
                  </li>
                ))}
              </ol>
              <ol className="lb-list">
                {rows.map((row) => (
                  <li key={row.tag} className={row.rank <= 3 ? "is-top" : ""}>
                    <b className="lb-rank">#{row.rank}</b>
                    <button type="button" className="lb-name" onClick={() => setTag(row.tag)}>{avatar(row, true)}<span>{row.full_name}</span></button>
                    <span className="lb-counts">
                      {([1, 2, 3] as const).map((place) => <em key={place} className={by === (["first", "second", "third"] as const)[place - 1] ? "is-key" : ""}><PixelSprite name={PODIUM[place].sprite} />{[row.first_place, row.second_place, row.third_place][place - 1]}</em>)}
                    </span>
                  </li>
                ))}
              </ol>
            </>
          )}
      </section>
      {tag && <PlayerPreview tag={tag} onClose={() => setTag(null)} />}
    </>
  );
}
