"use client";

import { useDeferredValue, useEffect, useMemo, useRef, useState, type CSSProperties, type PointerEvent } from "react";
import { useScrollLock } from "@/lib/useScrollLock";
import StoreHero from "@/components/store/StoreHero";
import PixelSprite from "@/components/store/PixelSprite";

/** /store/library: static catalogue of Riftbound cards. Data is one JSON file (public/data/cards.json, built by
 *  scripts/fetch-cards.py); search/filter run in the browser, so Supabase is never touched. Art is hotlinked from
 *  piltoverarchive.com's CDN, lazy-loaded, and only a page of cards is rendered at a time (more as you scroll). */
type Card = { c: string; n: string; s: string; t: string; r: string; v: string; d: string[]; e: number | null; m: number | null; p: number | null; g: string[]; x: string; a: string; f?: number }; // f: 1 = foil only, 2 = foil & non-foil
type Sort = "code" | "name" | "energy";
const PAGE = 48;
const DOMAINS = ["Fury", "Calm", "Mind", "Body", "Chaos", "Order"];
const RARITIES = ["Common", "Uncommon", "Rare", "Epic", "Showcase"];
const img = (code: string) => `https://cdn.piltoverarchive.com/cards/${code}.webp`;
const domainIcon = (name: string) => `https://cdn.piltoverarchive.com/colors/${name}.webp`;
const rarityClass = (r: string) => `r-${r.toLowerCase()}`;

/** Rules text with [tokens]: [2] → cost bubble, [Fury] → domain icon, [ACCELERATE] → keyword chip. */
function RulesText({ text }: { text: string }) {
  return (
    <p className="lib-text">
      {text.split(/(\[[^\]]+\])/g).map((part, i) => {
        const token = part.match(/^\[([^\]]+)\]$/)?.[1];
        if (!token) return part;
        if (/^\d+$/.test(token)) return <i key={i} className="lib-cost">{token}</i>;
        if (DOMAINS.includes(token)) return <img key={i} className="lib-dom-ico" src={domainIcon(token)} alt={token} title={token} />;
        return <b key={i} className="lib-kw">{token}</b>;
      })}
    </p>
  );
}

export default function CardLibrary() {
  const [cards, setCards] = useState<Card[] | null>(null);
  const [failed, setFailed] = useState(false);
  const [q, setQ] = useState("");
  const [set, setSet] = useState("");
  const [type, setType] = useState("");
  const [rarity, setRarity] = useState("");
  const [domains, setDomains] = useState<string[]>([]);
  const [foilOnly, setFoilOnly] = useState(false);
  const [sort, setSort] = useState<Sort>("code");
  const [shown, setShown] = useState(PAGE);
  const [openIndex, setOpenIndex] = useState<number | null>(null);
  const sentinel = useRef<HTMLDivElement>(null);
  const term = useDeferredValue(q.trim().toLowerCase());
  useScrollLock(openIndex !== null);

  useEffect(() => {
    fetch("/data/cards.json").then((r) => (r.ok ? r.json() : Promise.reject())).then(setCards).catch(() => setFailed(true));
  }, []);
  useEffect(() => { setShown(PAGE); }, [term, set, type, rarity, domains, foilOnly, sort]);

  const all = useMemo(() => cards ?? [], [cards]);
  const sets = useMemo(() => [...new Set(all.map((c) => c.s))], [all]);
  const types = useMemo(() => [...new Set(all.map((c) => c.t))].sort(), [all]);
  const setCount = useMemo(() => all.reduce<Record<string, number>>((acc, c) => { acc[c.s] = (acc[c.s] ?? 0) + 1; return acc; }, {}), [all]);
  const foilTotal = useMemo(() => all.filter((c) => c.f === 1).length, [all]);

  const list = useMemo(() => {
    const out = all.filter((c) => (!set || c.s === set) && (!type || c.t === type) && (!rarity || c.r === rarity)
      && (!foilOnly || c.f === 1) && (domains.length === 0 || domains.every((d) => c.d.includes(d)))
      && (!term || c.n.toLowerCase().includes(term) || c.c.toLowerCase().includes(term) || c.x.toLowerCase().includes(term) || c.g.some((g) => g.toLowerCase().includes(term))));
    if (sort === "name") out.sort((a, b) => a.n.localeCompare(b.n));
    if (sort === "energy") out.sort((a, b) => (a.e ?? 99) - (b.e ?? 99) || a.n.localeCompare(b.n));
    return out;
  }, [all, term, set, type, rarity, domains, foilOnly, sort]);

  // load the next page of cards a little before the user reaches the end of the grid
  useEffect(() => {
    const el = sentinel.current;
    if (!el || shown >= list.length) return;
    const io = new IntersectionObserver(([entry]) => { if (entry.isIntersecting) setShown((n) => n + PAGE); }, { rootMargin: "600px 0px" });
    io.observe(el);
    return () => io.disconnect();
  }, [shown, list.length]);

  const open = openIndex !== null ? list[openIndex] ?? null : null;

  // shareable link: /store/library?card=OGN-001 opens that card; the URL follows the card that is open
  useEffect(() => {
    if (!cards) return;
    const code = new URLSearchParams(window.location.search).get("card");
    const index = code ? cards.findIndex((c) => c.c.toLowerCase() === code.toLowerCase()) : -1;
    if (index >= 0) setOpenIndex(index);
  }, [cards]);
  useEffect(() => {
    if (!cards) return;
    const url = new URL(window.location.href);
    if (open) url.searchParams.set("card", open.c); else url.searchParams.delete("card");
    window.history.replaceState(window.history.state, "", url);
  }, [open, cards]);
  useEffect(() => {
    if (openIndex === null) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpenIndex(null);
      if (e.key === "ArrowRight") setOpenIndex((i) => (i === null ? i : Math.min(list.length - 1, i + 1)));
      if (e.key === "ArrowLeft") setOpenIndex((i) => (i === null ? i : Math.max(0, i - 1)));
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [openIndex, list.length]);

  const toggleDomain = (d: string) => setDomains((cur) => (cur.includes(d) ? cur.filter((x) => x !== d) : [...cur, d]));
  const filtersOn = Boolean(q || set || type || rarity || domains.length || foilOnly);
  const reset = () => { setQ(""); setSet(""); setType(""); setRarity(""); setDomains([]); setFoilOnly(false); };

  // 3D tilt + moving holo light on the big card art (pointer only; CSS skips it for reduced motion)
  const tilt = (e: PointerEvent<HTMLDivElement>) => {
    const box = e.currentTarget.getBoundingClientRect();
    const x = (e.clientX - box.left) / box.width, y = (e.clientY - box.top) / box.height;
    e.currentTarget.style.setProperty("--rx", `${(0.5 - y) * 16}deg`);
    e.currentTarget.style.setProperty("--ry", `${(x - 0.5) * 18}deg`);
    e.currentTarget.style.setProperty("--hx", `${x * 100}%`);
    e.currentTarget.style.setProperty("--hy", `${y * 100}%`);
  };
  const untilt = (e: PointerEvent<HTMLDivElement>) => { for (const v of ["--rx", "--ry", "--hx", "--hy"]) e.currentTarget.style.removeProperty(v); };

  return (
    <>
      <StoreHero
        pixel id="lib-title" kicker="LIBRARY CARD" side="KATALOG RIFTBOUND"
        title={<>Semua kartu,<br /><em>satu rak.</em></>}
        hud={<>
          <span className="px-hud-item"><small>TOTAL KARTU</small><b><PixelSprite name="cardFire" />{cards ? String(all.length).padStart(4, "0") : "----"}</b></span>
          <span className="px-hud-item"><small>SET</small><b><PixelSprite name="booster" />{cards ? String(sets.length).padStart(2, "0") : "--"}</b></span>
          <span className="px-hud-item"><small>KARTU FOIL</small><b><PixelSprite name="star" />{cards ? String(foilTotal).padStart(3, "0") : "---"}</b></span>
        </>}
      >
        <p>Cari kartu Riftbound dari semua set: nama, kode, atau teks efeknya. Ketuk kartu untuk lihat detail. Kartu yang bersinar itu versi foil.</p>
      </StoreHero>

      <section className="store-content store-shop lib" aria-labelledby="lib-title">
        <h2 className="px-section-title"><PixelSprite name="cursor" className="px-blink" /> PILIH SET</h2>
        <div className="lib-sets" role="group" aria-label="Filter set">
          <button type="button" className={!set ? "is-active" : ""} aria-pressed={!set} onClick={() => setSet("")}>SEMUA<small>{all.length}</small></button>
          {sets.map((s) => <button key={s} type="button" className={set === s ? "is-active" : ""} aria-pressed={set === s} onClick={() => setSet(set === s ? "" : s)}>{s}<small>{setCount[s]}</small></button>)}
        </div>

        <div className="lib-toolbar">
          <label className="field lib-search"><span>CARI KARTU</span><input type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Jinx, OGN-001, Accelerate…" /></label>
          <label className="field"><span>TIPE</span><select value={type} onChange={(e) => setType(e.target.value)}><option value="">Semua tipe</option>{types.map((t) => <option key={t} value={t}>{t}</option>)}</select></label>
          <label className="field"><span>RARITY</span><select value={rarity} onChange={(e) => setRarity(e.target.value)}><option value="">Semua rarity</option>{RARITIES.map((r) => <option key={r} value={r}>{r}</option>)}</select></label>
          <label className="field"><span>URUTKAN</span><select value={sort} onChange={(e) => setSort(e.target.value as Sort)}><option value="code">Nomor kartu</option><option value="name">Nama A–Z</option><option value="energy">Energy termurah</option></select></label>
        </div>

        <div className="lib-domains" role="group" aria-label="Filter domain">
          {DOMAINS.map((d) => (
            <button key={d} type="button" className={`lib-domain d-${d.toLowerCase()}${domains.includes(d) ? " is-active" : ""}`} aria-pressed={domains.includes(d)} onClick={() => toggleDomain(d)}>
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={domainIcon(d)} alt="" width={22} height={22} loading="lazy" />{d}
            </button>
          ))}
          <button type="button" className={`lib-domain lib-foil-toggle${foilOnly ? " is-active" : ""}`} aria-pressed={foilOnly} onClick={() => setFoilOnly((v) => !v)}><PixelSprite name="star" />FOIL</button>
        </div>

        <div className="lib-status">
          <p>{cards ? <><b>{list.length}</b> kartu{filtersOn ? ` dari ${all.length}` : ""}</> : failed ? "" : "Memuat kartu…"}</p>
          {filtersOn && <button type="button" onClick={reset}>RESET FILTER ✕</button>}
        </div>

        {failed && <p className="store-empty">Data kartu belum bisa dimuat. Coba muat ulang halaman, ya.</p>}
        {cards && list.length === 0 && <p className="store-empty">Tidak ada kartu yang cocok. <button type="button" className="lib-link" onClick={reset}>Reset filter</button></p>}
        {!cards && !failed && <ul className="lib-grid" aria-hidden="true">{Array.from({ length: 12 }, (_, i) => <li key={i}><span className="lib-card is-skeleton"><span className="lib-card-art" /></span></li>)}</ul>}

        {cards && list.length > 0 && (
          <ul className="lib-grid">
            {list.slice(0, shown).map((c, i) => (
              <li key={c.c} style={{ "--i": i % PAGE } as CSSProperties}>
                <button type="button" className={`lib-card ${rarityClass(c.r)}${c.f === 1 ? " is-foil" : ""}`} onClick={() => setOpenIndex(i)} aria-label={`${c.n}, ${c.c}, ${c.r}${c.f === 1 ? ", foil" : ""}`}>
                  <span className="lib-card-art">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img src={img(c.c)} alt="" loading="lazy" decoding="async" width={300} height={420} onError={(e) => { e.currentTarget.style.opacity = "0"; }} />
                    {c.f === 1 && <i className="lib-holo" aria-hidden="true" />}
                    {c.f === 1 && <span className="lib-foil-tag" aria-hidden="true">FOIL</span>}
                  </span>
                  <span className="lib-card-name">{c.n}</span>
                  <span className="lib-card-meta"><b>{c.r}</b><span>{c.c}</span></span>
                </button>
              </li>
            ))}
          </ul>
        )}
        {list.length > shown && <div ref={sentinel} className="lib-more-wrap"><button type="button" className="lib-more" onClick={() => setShown((n) => n + PAGE)}>MUAT LAGI <small>{list.length - shown} kartu</small></button></div>}
        <p className="lib-credit">Data kartu: Piltover Archive · Riftbound &amp; seluruh gambar kartu © Riot Games.</p>
      </section>

      {open && openIndex !== null && (
        <div className="lib-layer" role="dialog" aria-modal="true" aria-label={open.n} onClick={() => setOpenIndex(null)}>
          <div className={`lib-modal ${rarityClass(open.r)}`} onClick={(e) => e.stopPropagation()}>
            <button type="button" className="lib-close" onClick={() => setOpenIndex(null)} aria-label="Tutup">✕</button>
            <div className={`lib-big${open.f === 1 ? " is-foil" : ""}`} onPointerMove={tilt} onPointerLeave={untilt}>
              <div className="lib-big-inner">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img key={open.c} src={img(open.c)} alt={open.n} decoding="async" width={300} height={420} />
                {open.f === 1 && <i className="lib-holo" aria-hidden="true" />}
              </div>
            </div>
            <div className="lib-info">
              <p className="lib-kicker">{open.s} · {open.c}</p>
              <h2>{open.n}</h2>
              <div className="lib-chips">
                <span className={`lib-chip lib-rar ${rarityClass(open.r)}`}>{open.r}</span>
                <span className="lib-chip">{open.t}</span>
                {open.v !== "Standard" && <span className="lib-chip">{open.v}</span>}
                {open.f === 1 && <span className="lib-chip is-foil"><PixelSprite name="star" />FOIL</span>}
                {open.f === 2 && <span className="lib-chip">FOIL TERSEDIA</span>}
              </div>
              {(open.e != null || open.m || open.p) && (
                <div className="lib-stats">
                  {open.e != null && <span><small>ENERGY</small><b>{open.e}</b></span>}
                  {open.m ? <span><small>MIGHT</small><b>{open.m}</b></span> : null}
                  {open.p ? <span><small>POWER</small><b>{open.p}</b></span> : null}
                </div>
              )}
              {open.d.length > 0 && (
                <div className="lib-chips">
                  {open.d.map((d) => <span key={d} className={`lib-chip lib-dom d-${d.toLowerCase()}`}><img src={domainIcon(d)} alt="" width={18} height={18} />{d}</span>)}
                </div>
              )}
              {open.x && <RulesText text={open.x} />}
              {open.g.length > 0 && <p className="lib-tags">{open.g.map((g) => `#${g}`).join("  ")}</p>}
              {open.a && <p className="lib-artist">Ilustrasi: {open.a}</p>}
              <div className="lib-nav">
                <button type="button" disabled={openIndex === 0} onClick={() => setOpenIndex(openIndex - 1)} aria-label="Kartu sebelumnya">◀ SEBELUMNYA</button>
                <span>{openIndex + 1}/{list.length}</span>
                <button type="button" disabled={openIndex >= list.length - 1} onClick={() => setOpenIndex(openIndex + 1)} aria-label="Kartu berikutnya">BERIKUTNYA ▶</button>
              </div>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
