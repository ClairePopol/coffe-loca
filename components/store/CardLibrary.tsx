"use client";

import { useEffect, useMemo, useState } from "react";
import { useScrollLock } from "@/lib/useScrollLock";

/** /store/library: static catalogue of Riftbound cards. Data is one JSON file (public/data/cards.json, built by
 *  scripts/fetch-cards.py); search/filter run in the browser, so Supabase is never touched. Art is hotlinked from
 *  piltoverarchive.com's CDN, lazy-loaded, and only a page of cards is rendered at a time. */
type Card = { c: string; n: string; s: string; t: string; r: string; v: string; d: string[]; e: number | null; m: number | null; p: number | null; g: string[]; x: string; a: string; f?: number }; // f: 1 = foil only, 2 = foil & non-foil
const PAGE = 48;
const img = (code: string) => `https://cdn.piltoverarchive.com/cards/${code}.webp`;
const uniq = (cards: Card[], pick: (c: Card) => string[]) => [...new Set(cards.flatMap(pick))].sort();

export default function CardLibrary() {
  const [cards, setCards] = useState<Card[] | null>(null);
  const [failed, setFailed] = useState(false);
  const [q, setQ] = useState("");
  const [set, setSet] = useState("");
  const [type, setType] = useState("");
  const [domain, setDomain] = useState("");
  const [rarity, setRarity] = useState("");
  const [shown, setShown] = useState(PAGE);
  const [open, setOpen] = useState<Card | null>(null);
  useScrollLock(open !== null);

  useEffect(() => {
    fetch("/data/cards.json").then((r) => (r.ok ? r.json() : Promise.reject())).then(setCards).catch(() => setFailed(true));
  }, []);
  useEffect(() => { setShown(PAGE); }, [q, set, type, domain, rarity]);
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") setOpen(null); };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open]);

  const all = cards ?? [];
  const sets = useMemo(() => uniq(all, (c) => [c.s]), [all]);
  const types = useMemo(() => uniq(all, (c) => [c.t]), [all]);
  const domains = useMemo(() => uniq(all, (c) => c.d), [all]);
  const rarities = useMemo(() => uniq(all, (c) => [c.r]), [all]);
  const list = useMemo(() => {
    const term = q.trim().toLowerCase();
    return all.filter((c) => (!set || c.s === set) && (!type || c.t === type) && (!domain || c.d.includes(domain)) && (!rarity || c.r === rarity)
      && (!term || c.n.toLowerCase().includes(term) || c.c.toLowerCase().includes(term) || c.x.toLowerCase().includes(term) || c.g.some((g) => g.toLowerCase().includes(term))));
  }, [all, q, set, type, domain, rarity]);

  const select = (value: string, setValue: (v: string) => void, label: string, options: string[]) => (
    <select value={value} onChange={(e) => setValue(e.target.value)} aria-label={label}>
      <option value="">{label}</option>
      {options.map((o) => <option key={o} value={o}>{o}</option>)}
    </select>
  );

  return (
    <section className="lib-wrap">
      <header className="lib-head">
        <h1>LIBRARY CARD</h1>
        <p>Katalog kartu Riftbound{cards ? ` · ${list.length} dari ${all.length} kartu` : ""}</p>
      </header>
      <div className="lib-filters">
        <input type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Cari nama, kode, atau teks kartu…" aria-label="Cari kartu" />
        {select(set, setSet, "Semua set", sets)}
        {select(type, setType, "Semua tipe", types)}
        {select(domain, setDomain, "Semua domain", domains)}
        {select(rarity, setRarity, "Semua rarity", rarities)}
      </div>
      {failed && <p className="lib-note">Data kartu belum bisa dimuat. Coba lagi nanti ya.</p>}
      {!cards && !failed && <p className="lib-note">Memuat kartu…</p>}
      {cards && list.length === 0 && <p className="lib-note">Tidak ada kartu yang cocok.</p>}
      <ul className="lib-grid">
        {list.slice(0, shown).map((c) => (
          <li key={c.c}>
            <button type="button" className={c.f === 1 ? "is-foil" : undefined} onClick={() => setOpen(c)} aria-label={`${c.n}, ${c.c}`}>
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={img(c.c)} alt={c.n} loading="lazy" decoding="async" width={300} height={420} onError={(e) => { e.currentTarget.style.opacity = "0"; }} />
              <span>{c.n}</span><small>{c.c} · {c.r}</small>
            </button>
          </li>
        ))}
      </ul>
      {list.length > shown && <button type="button" className="lib-more" onClick={() => setShown((n) => n + PAGE)}>MUAT LAGI ({list.length - shown})</button>}
      <p className="lib-credit">Data kartu: Piltover Archive. Riftbound &amp; seluruh gambar kartu © Riot Games.</p>

      {open && (
        <div className="lib-layer" role="dialog" aria-modal="true" aria-label={open.n} onClick={() => setOpen(null)}>
          <div className="lib-modal" onClick={(e) => e.stopPropagation()}>
            <button type="button" className="lib-close" onClick={() => setOpen(null)} aria-label="Tutup">×</button>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <span className={`lib-art${open.f === 1 ? " is-foil" : ""}`}><img src={img(open.c)} alt={open.n} decoding="async" /></span>
            <div className="lib-info">
              <h2>{open.n}</h2>
              <p className="lib-meta">{open.c} · {open.s} · {open.r}{open.v !== "Standard" ? ` · ${open.v}` : ""}{open.f === 1 ? " · ✨ Foil" : open.f === 2 ? " · Foil tersedia" : ""}</p>
              <p className="lib-meta">{[open.t, open.d.join(" / "), open.g.join(", ")].filter(Boolean).join(" · ")}</p>
              <p className="lib-meta">{[open.e != null && `Energy ${open.e}`, open.m != null && `Might ${open.m}`, open.p ? `Power ${open.p}` : ""].filter(Boolean).join(" · ")}</p>
              {open.x && <p className="lib-text">{open.x}</p>}
              {open.a && <small>Artist: {open.a}</small>}
            </div>
          </div>
        </div>
      )}
    </section>
  );
}
