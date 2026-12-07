"use client";

import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { useScrollLock } from "@/lib/useScrollLock";
import { initialsOf } from "@/lib/players";

export type Participant = { tag: string; full_name: string; avatar_url: string | null };
const STACK = 5;

const Face = ({ who, small = false }: { who: Participant; small?: boolean }) => (
  <span className={`player-avatar${small ? " is-small" : ""}`}>{who.avatar_url ? <img src={who.avatar_url} alt="" loading="lazy" /> : initialsOf(who.full_name)}</span>
);

/** Participants of an event on its card: ONE compact row (overlapping faces + count + LIHAT SEMUA) however many people
 *  signed up, so the card never grows. LIHAT SEMUA opens a scrollable, searchable list; a name opens the player card. */
export default function EventParticipants({ list, total, title, onPick }: { list: Participant[]; total: number; title: string; onPick: (tag: string) => void }) {
  const [open, setOpen] = useState(false);
  return (
    <div className="event-participants">
      <button type="button" className="event-participants-row" onClick={() => setOpen(true)} aria-label={`Lihat ${total} peserta ${title}`}>
        <span className="event-faces">{list.slice(0, STACK).map((who) => <Face key={who.tag} who={who} small />)}</span>
        <span className="event-participants-count"><b>{total}</b> PESERTA{total > STACK ? <em> · +{total - STACK}</em> : null}</span>
        <i className="event-participants-all">LIHAT SEMUA</i>
      </button>
      {open && <ParticipantsList list={list} total={total} title={title} onClose={() => setOpen(false)} onPick={(tag) => { setOpen(false); onPick(tag); }} />}
    </div>
  );
}

function ParticipantsList({ list, total, title, onClose, onPick }: { list: Participant[]; total: number; title: string; onClose: () => void; onPick: (tag: string) => void }) {
  const [query, setQuery] = useState("");
  useScrollLock(true);
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => { if (event.key === "Escape") onClose(); };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);
  const q = query.trim().toLowerCase();
  const shown = q ? list.filter((who) => who.full_name.toLowerCase().includes(q)) : list;
  // Portal into the page's .store-pixel root so the pixel theme applies and no transformed ancestor traps the overlay.
  return createPortal(
    <div className="store-overlay" data-lenis-prevent data-scroll-lock-allow role="dialog" aria-modal="true" aria-label={`Peserta ${title}`} onClick={(event) => { if (event.target === event.currentTarget) onClose(); }}>
      <div className="store-sheet participants-sheet" data-scroll-lock-allow>
        <button type="button" className="store-close" onClick={onClose} aria-label="Tutup">×</button>
        <span className="eyebrow"><i /> PESERTA</span>
        <h2>{title}</h2>
        <p className="participants-total">{total} orang terdaftar</p>
        {list.length > 8 && <input type="search" className="participants-search" value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Cari nama peserta…" aria-label="Cari peserta" />}
        <ul className="participants-list">
          {shown.map((who) => <li key={who.tag}><button type="button" onClick={() => onPick(who.tag)}><Face who={who} small /><span>{who.full_name}</span></button></li>)}
          {shown.length === 0 && <li className="participants-empty">Tidak ada yang cocok.</li>}
        </ul>
        {total > list.length && <p className="participants-total">…dan {total - list.length} peserta lainnya.</p>}
      </div>
    </div>,
    document.querySelector(".store-pixel") ?? document.body,
  );
}
