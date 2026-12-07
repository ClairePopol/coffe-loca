"use client";

import { useEffect, useRef, useState } from "react";
import { getSupabaseClient } from "@/lib/supabase";
import { fetchLeaderboard, initialsOf, searchPlayers, type PlayerHit } from "@/lib/players";
import PixelSprite from "@/components/store/PixelSprite";
import PlayerPreview from "@/components/store/PlayerPreview";
import { PODIUM } from "@/components/store/TrophyCabinet";

/** Centre of the LOCA MART navbar: find a player by name (autocomplete, 2+ letters, debounced) and open their card. */
export default function PlayerSearch() {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [hits, setHits] = useState<PlayerHit[]>([]);
  const [loading, setLoading] = useState(false);
  const [active, setActive] = useState(0);
  const [tag, setTag] = useState<string | null>(null);
  // Before anything is typed: the 5 players with the most trophies / medals, as suggestions (loaded the first time the box opens)
  const [top, setTop] = useState<PlayerHit[]>([]);
  const searching = query.trim().length >= 2;
  const list = searching ? hits : top;
  const inputRef = useRef<HTMLInputElement>(null);
  const boxRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open || top.length > 0) return;
    let cancelled = false;
    fetchLeaderboard(getSupabaseClient(), "first", "all").then((rows) => { if (!cancelled) setTop(rows.slice(0, 5)); }).catch(() => undefined);
    return () => { cancelled = true; };
  }, [open, top.length]);

  useEffect(() => {
    if (!open) return;
    inputRef.current?.focus();
    const onDown = (event: PointerEvent) => { if (!boxRef.current?.contains(event.target as Node)) setOpen(false); };
    const onKey = (event: KeyboardEvent) => { if (event.key === "Escape") setOpen(false); };
    window.addEventListener("pointerdown", onDown);
    window.addEventListener("keydown", onKey);
    return () => { window.removeEventListener("pointerdown", onDown); window.removeEventListener("keydown", onKey); };
  }, [open]);

  useEffect(() => {
    const q = query.trim();
    if (q.length < 2) { setHits([]); setLoading(false); return; }
    setLoading(true);
    let cancelled = false;
    const timer = window.setTimeout(async () => {
      const found = await searchPlayers(getSupabaseClient(), q);
      if (!cancelled) { setHits(found); setActive(0); setLoading(false); }
    }, 250);
    return () => { cancelled = true; window.clearTimeout(timer); };
  }, [query]);

  function pick(hit: PlayerHit) {
    setTag(hit.tag);
    setOpen(false);
  }

  return (
    <div className={`player-search${open ? " is-open" : ""}`} ref={boxRef}>
      {!open ? (
        <button type="button" className="player-search-btn" onClick={() => setOpen(true)} aria-label="Cari player">
          <PixelSprite name="magnifier" /><span>Cari nama player…</span><em aria-hidden="true">CARI</em>
        </button>
      ) : (
        <div className="player-search-box" role="combobox" aria-expanded={list.length > 0} aria-haspopup="listbox" aria-owns="player-search-list">
          <input
            ref={inputRef}
            type="search"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            onKeyDown={(event) => {
              if (event.key === "ArrowDown") { event.preventDefault(); setActive((i) => Math.min(i + 1, list.length - 1)); }
              else if (event.key === "ArrowUp") { event.preventDefault(); setActive((i) => Math.max(i - 1, 0)); }
              else if (event.key === "Enter" && list[active]) { event.preventDefault(); pick(list[active]); }
            }}
            placeholder="Cari nama player…"
            aria-label="Nama player"
            aria-autocomplete="list"
            aria-controls="player-search-list"
            aria-activedescendant={list[active] ? `player-hit-${list[active].tag}` : undefined}
            maxLength={60}
          />
          {(searching || top.length > 0) && (
            <ul id="player-search-list" className="player-search-list" role="listbox" data-lenis-prevent>
              {!searching && <li className="player-search-heading" role="presentation">TOP 5 PLAYER</li>}
              {searching && loading && hits.length === 0 ? <li className="player-search-empty">Mencari…</li>
                : searching && hits.length === 0 ? <li className="player-search-empty">Player tidak ditemukan.</li>
                : list.map((hit, index) => (
                  <li key={hit.tag} id={`player-hit-${hit.tag}`} role="option" aria-selected={index === active} className={index === active ? "is-active" : ""} onPointerEnter={() => setActive(index)} onClick={() => pick(hit)}>
                    <span className="player-avatar is-small">{hit.avatar_url ? <img src={hit.avatar_url} alt="" /> : initialsOf(hit.full_name)}</span>
                    <strong>{hit.full_name}</strong>
                    <span className="player-search-counts">
                      {([1, 2, 3] as const).map((place) => <em key={place}><PixelSprite name={PODIUM[place].sprite} />{[hit.first_place, hit.second_place, hit.third_place][place - 1]}</em>)}
                    </span>
                  </li>
                ))}
            </ul>
          )}
        </div>
      )}
      {tag && <PlayerPreview tag={tag} onClose={() => setTag(null)} />}
    </div>
  );
}
