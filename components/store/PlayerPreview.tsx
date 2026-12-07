"use client";

import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { getSupabaseClient } from "@/lib/supabase";
import { fetchPlayerCard, initialsOf, type PlayerCard } from "@/lib/players";
import { useScrollLock } from "@/lib/useScrollLock";
import PixelSprite from "@/components/store/PixelSprite";
import { PODIUM } from "@/components/store/TrophyCabinet";

/** Popup with a player's public card: avatar, name, podium counts and their showcase shelf (latest 12 awards).
 *  Opened from the navbar search and the leaderboard. */
export default function PlayerPreview({ tag, onClose }: { tag: string; onClose: () => void }) {
  const [card, setCard] = useState<PlayerCard | null | undefined>(undefined);
  const [picked, setPicked] = useState<PlayerCard["awards"][number] | null>(null);
  useScrollLock(true);

  useEffect(() => {
    let cancelled = false;
    setCard(undefined);
    fetchPlayerCard(getSupabaseClient(), tag).then((data) => { if (!cancelled) setCard(data); });
    return () => { cancelled = true; };
  }, [tag]);
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => { if (event.key === "Escape") onClose(); };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  const rows = card ? [card.awards.slice(0, 6), card.awards.slice(6, 12)] : [];
  const date = (iso: string | null) => (iso ? new Date(iso.length === 10 ? `${iso}T00:00:00` : iso).toLocaleDateString("id-ID", { day: "numeric", month: "long", year: "numeric" }) : "");

  // Portal out of the navbar search (a transformed box would trap a position:fixed overlay inside it) into the page's
  // .store-pixel root, so the pixel theme still applies.
  return createPortal(
    <div className="store-overlay player-overlay" data-lenis-prevent data-scroll-lock-allow role="dialog" aria-modal="true" aria-label="Profil pemain" onClick={(event) => { if (event.target === event.currentTarget) onClose(); }}>
      <div className="store-sheet player-card" data-scroll-lock-allow>
        <button type="button" className="store-close" onClick={onClose} aria-label="Tutup">×</button>
        {card === undefined ? <p className="store-empty">Memuat pemain…</p> : card === null ? <p className="store-empty">Pemain tidak ditemukan.</p> : (
          <>
            <div className="player-head">
              <span className="player-avatar">{card.avatar_url ? <img src={card.avatar_url} alt="" /> : initialsOf(card.full_name)}</span>
              <div>
                <span className="px-p1">PLAYER</span>
                <h2>{card.full_name}</h2>
                <small>Member sejak {new Date(card.since).toLocaleDateString("id-ID", { month: "long", year: "numeric" })}</small>
              </div>
            </div>
            <p className="player-played"><PixelSprite name="cursor" /> TOTAL EVENT PLAYED <b>{card.events_played ?? 0}</b></p>
            <div className="player-counts">
              {([1, 2, 3] as const).map((place) => (
                <span key={place} className={`is-p${place}`}><PixelSprite name={PODIUM[place].sprite} /><b>{[card.first_place, card.second_place, card.third_place][place - 1]}</b><small>JUARA {place}</small></span>
              ))}
            </div>
            <div className="trophy-shelves player-shelves">
              <span className="trophy-crest" aria-hidden="true"><PixelSprite name="star" /> SHOWCASE <PixelSprite name="star" /></span>
              {rows.map((row, index) => (
                <div key={index} className="trophy-shelf">
                  {row.length === 0 && index === 0 && <p className="trophy-empty">Belum ada piala yang dipajang.</p>}
                  {row.map((award, i) => (
                    <button key={`${award.created_at}-${i}`} type="button" className={`trophy-item is-p${award.place}`} style={{ ["--n" as string]: index * 6 + i }} onClick={() => setPicked(award)} aria-label={`${PODIUM[award.place].label}, ${award.event_title ?? "event"}`}>
                      <PixelSprite name={PODIUM[award.place].sprite} />
                    </button>
                  ))}
                </div>
              ))}
            </div>
            {picked && (
              <p className="player-picked" role="status"><PixelSprite name={PODIUM[picked.place].sprite} /> <span><b>{PODIUM[picked.place].label}</b> · {picked.event_title ?? "Event Loca Mart"}{picked.event_date ? ` · ${date(picked.event_date)}` : ""}</span></p>
            )}
          </>
        )}
      </div>
    </div>,
    document.querySelector(".store-pixel") ?? document.body,
  );
}
