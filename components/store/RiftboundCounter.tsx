"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { LEGENDS, LEGEND_SETS, legendByCode, legendImage, legendShortName, type Legend } from "@/lib/riftbound";
import { useScrollLock } from "@/lib/useScrollLock";
import PixelSprite from "@/components/store/PixelSprite";
import { useConfirm } from "@/components/ConfirmDialog";

/** /store/counter: a scratch-pad counter for two Riftbound players during a game. Nobody needs an account and nothing
 *  is sent anywhere: names, champions, score and XP live in this browser only (localStorage). Each side's background is
 *  the art of the legend that player chose (embedded from piltoverarchive.com). */
type Side = { name: string; champion: string | null; score: number; xp: number };
type State = { players: [Side, Side]; target: number; flipTop: boolean };
const STORAGE_KEY = "loca-riftbound-counter-v1";
const fresh = (): State => ({ players: [{ name: "Player 1", champion: null, score: 0, xp: 0 }, { name: "Player 2", champion: null, score: 0, xp: 0 }], target: 8, flipTop: false });

function loadState(): State {
  try {
    const parsed = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? "null") as State | null;
    if (!parsed || parsed.players?.length !== 2) return fresh();
    const clean = (p: Side, i: number): Side => ({
      name: String(p.name ?? `Player ${i + 1}`).slice(0, 24),
      champion: legendByCode(p.champion) ? p.champion : null,
      score: Math.max(0, Math.min(99, Math.trunc(Number(p.score) || 0))),
      xp: Math.max(0, Math.min(99, Math.trunc(Number(p.xp) || 0))),
    });
    return { players: [clean(parsed.players[0], 0), clean(parsed.players[1], 1)], target: Math.max(1, Math.min(30, Math.trunc(Number(parsed.target) || 8))), flipTop: Boolean(parsed.flipTop) };
  } catch {
    return fresh();
  }
}

export default function RiftboundCounter() {
  const [state, setState] = useState<State>(fresh);
  const [loaded, setLoaded] = useState(false);
  const [picking, setPicking] = useState<0 | 1 | null>(null);
  // who goes first: `roll` animates the draw (names flash alternately and slow down), `firstIdx` keeps the result
  const [roll, setRoll] = useState<{ lit: 0 | 1; done: boolean } | null>(null);
  const [firstIdx, setFirstIdx] = useState<0 | 1 | null>(null);
  const rollTimer = useRef<number | undefined>(undefined);
  const [confirm, confirmDialog] = useConfirm();
  useEffect(() => () => window.clearTimeout(rollTimer.current), []);

  useEffect(() => { setState(loadState()); setLoaded(true); }, []);
  useEffect(() => { if (loaded) localStorage.setItem(STORAGE_KEY, JSON.stringify(state)); }, [state, loaded]);

  // keep the screen on while the counter is open
  useEffect(() => {
    let lock: { release: () => Promise<void> } | null = null;
    const nav = navigator as Navigator & { wakeLock?: { request: (type: "screen") => Promise<{ release: () => Promise<void> }> } };
    const request = () => nav.wakeLock?.request("screen").then((l) => { lock = l; }).catch(() => undefined);
    request();
    const onVisible = () => { if (document.visibilityState === "visible") request(); };
    document.addEventListener("visibilitychange", onVisible);
    return () => { document.removeEventListener("visibilitychange", onVisible); lock?.release().catch(() => undefined); };
  }, []);

  const patch = useCallback((index: 0 | 1, change: Partial<Side>) => {
    setState((current) => {
      const players = [...current.players] as [Side, Side];
      players[index] = { ...players[index], ...change };
      return { ...current, players };
    });
  }, []);
  const bump = (index: 0 | 1, key: "score" | "xp", delta: number) => patch(index, { [key]: Math.max(0, Math.min(99, state.players[index][key] + delta)) });

  async function askReset() {
    const ok = await confirm({ title: "Yakin mau reset score dan XP?", message: "Skor dan XP kedua player kembali ke 0. Nama dan champion tetap.", confirmLabel: "YA, RESET", cancelLabel: "BATAL", tone: "danger" });
    if (!ok) return;
    setState((current) => ({ ...current, players: current.players.map((p) => ({ ...p, score: 0, xp: 0 })) as [Side, Side] }));
    setFirstIdx(null);
  }

  /** ACAK GILIRAN: the two sides light up alternately, slowing down like a roulette, and stop on the one that goes first. */
  function draw() {
    window.clearTimeout(rollTimer.current);
    const pick: 0 | 1 = Math.random() < 0.5 ? 0 : 1;
    const steps = 16 + Math.floor(Math.random() * 6);
    const startLit = ((pick - steps) % 2 + 2) % 2 as 0 | 1;
    setFirstIdx(null);
    setRoll({ lit: startLit, done: false });
    let n = 0;
    let delay = 70;
    const tick = () => {
      n += 1;
      const lit = ((startLit + n) % 2) as 0 | 1;
      if (n >= steps) {
        setRoll({ lit, done: true });
        setFirstIdx(lit);
        return;
      }
      setRoll({ lit, done: false });
      delay *= 1.13;
      rollTimer.current = window.setTimeout(tick, delay);
    };
    rollTimer.current = window.setTimeout(tick, delay);
  }
  const closeRoll = () => { window.clearTimeout(rollTimer.current); setRoll(null); };

  const winner = state.players[0].score >= state.target && state.players[0].score > state.players[1].score ? 0 : state.players[1].score >= state.target && state.players[1].score > state.players[0].score ? 1 : null;

  return (
    <section className="rbc" aria-label="Counter Riftbound">
      <div className="rbc-bar">
        <span className="rbc-title"><PixelSprite name="cursor" /> COUNTER RIFTBOUND</span>
        <span className="rbc-actions">
          <label className="rbc-target">MENANG DI <input type="number" min={1} max={30} inputMode="numeric" value={state.target} onChange={(e) => setState((s) => ({ ...s, target: Math.max(1, Math.min(30, Math.trunc(Number(e.target.value)) || 1)) }))} aria-label="Skor untuk menang" /></label>
          <button type="button" onClick={draw}>ACAK GILIRAN</button>
          <button type="button" className={state.flipTop ? "is-on" : ""} aria-pressed={state.flipTop} onClick={() => setState((s) => ({ ...s, flipTop: !s.flipTop }))} title="Putar Player 1 menghadap lawan di seberang meja">MODE MEJA</button>
          <button type="button" onClick={askReset}>RESET</button>
        </span>
      </div>

      <div className={`rbc-board${state.flipTop ? " is-table" : ""}`}>
        {([0, 1] as const).map((index) => {
          const side = state.players[index];
          const legend = legendByCode(side.champion);
          const tint = legend?.colors ?? ["#6b4891", "#24769A"];
          const won = winner === index;
          return (
            <article key={index} className={`rbc-side rbc-side-${index + 1}${won ? " is-winner" : ""}`} style={{ ["--c1" as string]: tint[0], ["--c2" as string]: tint[1] ?? tint[0] }}>
              {legend && <span className="rbc-art" aria-hidden="true"><LegendArt legend={legend} width={1080} eager /></span>}
              <div className="rbc-shade" aria-hidden="true" />
              <div className="rbc-content">
                <div className="rbc-head">
                  <input className="rbc-name" value={side.name} maxLength={24} onChange={(e) => patch(index, { name: e.target.value })} onFocus={(e) => e.currentTarget.select()} aria-label={`Nama player ${index + 1}`} />
                  <button type="button" className="rbc-champ" onClick={() => setPicking(index)}>{legend ? legendShortName(legend) : "PILIH CHAMPION"}<i aria-hidden="true">▾</i></button>
                </div>
                {firstIdx === index && !won && <p className="rbc-first-badge"><PixelSprite name="cursor" /> JALAN DULUAN</p>}
                {won && <p className="rbc-win">{side.name || `Player ${index + 1}`} MENANG!</p>}
                <div className="rbc-score">
                  <button type="button" className="rbc-btn" onClick={() => bump(index, "score", -1)} aria-label={`Kurangi skor ${side.name}`}>−</button>
                  <output aria-live="polite" aria-label={`Skor ${side.name}`}><small>SKOR</small><b>{side.score}</b></output>
                  <button type="button" className="rbc-btn is-plus" onClick={() => bump(index, "score", 1)} aria-label={`Tambah skor ${side.name}`}>+</button>
                </div>
                <div className="rbc-xp">
                  <button type="button" className="rbc-btn is-small" onClick={() => bump(index, "xp", -1)} aria-label={`Kurangi XP ${side.name}`}>−</button>
                  <output aria-live="polite" aria-label={`XP ${side.name}`}><small>XP</small><b>{side.xp}</b></output>
                  <button type="button" className="rbc-btn is-small is-plus" onClick={() => bump(index, "xp", 1)} aria-label={`Tambah XP ${side.name}`}>+</button>
                </div>
              </div>
            </article>
          );
        })}
        <span className="rbc-vs" aria-hidden="true">VS</span>
      </div>
      {confirmDialog}
      {roll && (
        <div className="store-overlay rbc-roll-overlay" role="dialog" aria-modal="true" aria-label="Acak giliran" onClick={(event) => { if (event.target === event.currentTarget && roll.done) closeRoll(); }}>
          <div className="store-sheet rbc-roll">
            <span className="eyebrow"><i /> {roll.done ? "HASIL" : "MENGACAK GILIRAN…"}</span>
            <div className="rbc-roll-names" aria-live="polite">
              {([0, 1] as const).map((i) => <span key={i} className={`rbc-roll-name${roll.lit === i ? " is-lit" : ""}${roll.done && roll.lit === i ? " is-final" : ""}`}>{state.players[i].name || `Player ${i + 1}`}</span>)}
            </div>
            <span className={`rbc-coin${roll.done ? " is-done" : ""}`} aria-hidden="true"><PixelSprite name="coin" /></span>
            <p className="rbc-roll-result">{roll.done ? `${state.players[roll.lit].name || `Player ${roll.lit + 1}`} jalan duluan!` : "\u00a0"}</p>
            <button type="button" className="btn-red" onClick={closeRoll} disabled={!roll.done}>{roll.done ? "MULAI MAIN" : "…"}</button>
          </div>
        </div>
      )}
      {picking !== null && <ChampionPicker onClose={() => setPicking(null)} current={state.players[picking].champion} onPick={(code) => { patch(picking, { champion: code }); setPicking(null); }} />}
    </section>
  );
}

/** Only the illustration of the card: the frame, domain icons, name plate and rules text are cropped away (CSS crop of the
 *  embedded card image; the crop box is 428×470 px at x=152, y=66 of the 640×894 card). */
function LegendArt({ legend, width, eager = false }: { legend: Legend; width: number; eager?: boolean }) {
  return <span className="rbc-crop"><img src={legendImage(legend, width)} alt="" loading={eager ? "eager" : "lazy"} decoding="async" /></span>;
}

function ChampionPicker({ current, onPick, onClose }: { current: string | null; onPick: (code: string | null) => void; onClose: () => void }) {
  const [query, setQuery] = useState("");
  const searchRef = useRef<HTMLInputElement>(null);
  useScrollLock(true);
  useEffect(() => {
    searchRef.current?.focus();
    const onKey = (event: KeyboardEvent) => { if (event.key === "Escape") onClose(); };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);
  const q = query.trim().toLowerCase();
  const groups = useMemo(() => LEGEND_SETS.map((set) => ({ set, list: LEGENDS.filter((l) => l.set === set && (!q || l.name.toLowerCase().includes(q))) })).filter((g) => g.list.length > 0), [q]);
  return (
    <div className="store-overlay" data-lenis-prevent data-scroll-lock-allow role="dialog" aria-modal="true" aria-label="Pilih champion" onClick={(event) => { if (event.target === event.currentTarget) onClose(); }}>
      <div className="store-sheet rbc-picker" data-scroll-lock-allow>
        <button type="button" className="store-close" onClick={onClose} aria-label="Tutup">×</button>
        <span className="eyebrow"><i /> CHAMPION</span>
        <h2>Pilih legend</h2>
        <input ref={searchRef} type="search" className="participants-search" value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Cari champion… (mis. Jinx)" aria-label="Cari champion" />
        {current && <button type="button" className="btn-outline rbc-clear" onClick={() => onPick(null)}>HAPUS PILIHAN</button>}
        {groups.map(({ set, list }) => (
          <section key={set}>
            <h3>{set.toUpperCase()}</h3>
            <ul className="rbc-grid">
              {list.map((legend: Legend) => (
                <li key={legend.code}>
                  <button type="button" className={legend.code === current ? "is-current" : ""} onClick={() => onPick(legend.code)} aria-label={legend.name}>
                    <LegendArt legend={legend} width={384} />
                    <span>{legendShortName(legend)}</span>
                  </button>
                </li>
              ))}
            </ul>
          </section>
        ))}
        {groups.length === 0 && <p className="participants-empty">Champion tidak ditemukan.</p>}
      </div>
    </div>
  );
}
