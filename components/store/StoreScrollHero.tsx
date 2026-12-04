"use client";

import { motion, useMotionValueEvent, useScroll, useSpring, useTransform, type MotionValue } from "motion/react";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { lenisRef } from "@/lib/lenis";
import PixelSprite, { type SpriteName } from "@/components/store/PixelSprite";
import StoreHero from "@/components/store/StoreHero";
import PixelKitsune from "@/components/store/PixelKitsune";
import OfficialArt from "@/components/events/OfficialArt";
import { EVENT_ART } from "@/lib/eventArt";

/** World scroll speed: how many viewport widths the level moves over the whole hero scroll. */
const WORLD_VW = 420;
/** Collectibles along the level: `at` = scroll progress (0–1) where the player picks it up (+10 coins). */
const PICKUPS: { at: number; sprite: SpriteName; lift: number }[] = [
  { at: 0.2, sprite: "coin", lift: 0 }, { at: 0.24, sprite: "cardFire", lift: 1 }, { at: 0.28, sprite: "coin", lift: 2 }, { at: 0.32, sprite: "booster", lift: 1 },
  { at: 0.4, sprite: "coin", lift: 0 }, { at: 0.44, sprite: "cardWater", lift: 2 }, { at: 0.49, sprite: "cardLeaf", lift: 1 },
  { at: 0.59, sprite: "coin", lift: 2 }, { at: 0.64, sprite: "booster", lift: 1 },
  { at: 0.77, sprite: "coin", lift: 0 }, { at: 0.81, sprite: "cardFire", lift: 2 }, { at: 0.85, sprite: "coin", lift: 1 },
];
type Level = { no: string; title: string; text: string; range: [number, number, number, number]; sign: number; pick: string; cta: string; href?: string; mascot?: boolean };
/** Position (no, range, sign) is fixed per slot; the content order is Pokémon → Aksesori → Event → Boardgame. Boardgame
 *  links out to Uncle's Board Games (`href`) instead of a catalogue category. */
const LEVELS: Level[] = [
  { no: "1-1", title: "Pokémon TCG", text: "Booster, box, deck, sampai kartu satuan. Official retailer, weekly event di Loca.", range: [0.15, 0.19, 0.31, 0.34], sign: 0.18, pick: "pokemon", cta: "LIHAT POKÉMON TCG" },
  { no: "1-2", title: "Aksesori", text: "Sleeves, deck box, dan playmat biar koleksimu tetap aman dan kece.", range: [0.35, 0.39, 0.5, 0.53], sign: 0.38, pick: "accessories", cta: "LIHAT AKSESORI" },
  { no: "1-3", title: "Event & Turnamen", text: "Turnamen kartu, malam boardgame, dan kegiatan komunitas. Cek jadwalnya lalu daftar langsung.", range: [0.54, 0.58, 0.67, 0.7], sign: 0.57, pick: "event", cta: "LIHAT EVENT", mascot: true },
  { no: "1-4", title: "Boardgame", text: "Game meja buat main bareng teman, dari yang santai sampai yang bikin mikir keras.", range: [0.71, 0.75, 0.84, 0.87], sign: 0.74, pick: "boardgame", cta: "LIHAT BOARDGAME", href: "https://unclesboardgames.com/games" },
];

type Props = {
  title: ReactNode;
  intro: ReactNode;
  player: string;
  /** upcoming events the member registered for (HUD "MY EVENT"); tapping it calls onMyEvents (popup in StoreApp) */
  myEvents: number;
  onMyEvents: () => void;
  bag: number;
  /** HUD "TAS" → the cart popup */
  onBag: () => void;
  /** level / stage-clear buttons: "event" opens the EVENT tab, anything else is a catalogue category ("pokemon" = first pokemon_* one, "all") */
  onPick: (key: string) => void;
};

/** /store hero as a tiny side-scrolling level, driven by page scroll (same idea as the Coffee home's sticky scroll hero):
 *  the title screen slides away, hills / ground scroll by in parallax, the Loca trainer walks right and collects
 *  TCG cards / booster packs / coins (HUD coin counter), level signs + text boxes pass by (1-4 = events), then STAGE CLEAR →
 *  BELANJA or EVENT.
 *  Visitors who prefer reduced motion get the static title screen. */
export default function StoreScrollHero({ title, intro, player, myEvents, onMyEvents, bag, onBag, onPick }: Props) {
  const stageRef = useRef<HTMLElement>(null);
  const [reduced, setReduced] = useState(false);
  const [coins, setCoins] = useState(0);
  const [walking, setWalking] = useState(false);
  const walkTimer = useRef<number | undefined>(undefined);
  const { scrollYProgress } = useScroll({ target: stageRef, offset: ["start start", "end end"] });
  const progress = useSpring(scrollYProgress, { stiffness: 110, damping: 26, mass: 0.3 });

  useEffect(() => {
    const query = window.matchMedia("(prefers-reduced-motion: reduce)");
    const sync = () => setReduced(query.matches);
    sync();
    query.addEventListener("change", sync);
    return () => query.removeEventListener("change", sync);
  }, []);

  useMotionValueEvent(progress, "change", (p) => {
    const collected = PICKUPS.filter((item) => p >= item.at).length * 10;
    setCoins((current) => (current === collected ? current : collected));
  });
  useMotionValueEvent(scrollYProgress, "change", () => {
    setWalking(true);
    window.clearTimeout(walkTimer.current);
    walkTimer.current = window.setTimeout(() => setWalking(false), 280);
  });
  useEffect(() => () => window.clearTimeout(walkTimer.current), []);

  // parallax layers (background-position in vw so it matches the pickups' world speed)
  const groundX = useTransform(progress, (p) => `${-p * WORLD_VW}vw`);
  const hillsX = useTransform(progress, (p) => `${-p * WORLD_VW * 0.35}vw`);
  const cloudsX = useTransform(progress, (p) => `${-p * WORLD_VW * 0.15}vw`);
  const starsX = useTransform(progress, (p) => `${-p * 30}vw`);
  const titleOpacity = useTransform(progress, [0, 0.08, 0.14], [1, 1, 0]);
  const titleY = useTransform(progress, [0, 0.14], [0, -60]);
  const startOpacity = useTransform(progress, [0, 0.05], [1, 0]);
  // 0 → 1: the player walks from the title-screen spot to its running spot (distance set in CSS per screen size)
  const playerShift = useTransform(progress, [0, 0.15], [0, 1]);
  const titleVisibility = useTransform(titleOpacity, (value) => (value < 0.02 ? "hidden" : "visible"));
  const clearOpacity = useTransform(progress, [0.88, 0.92], [0, 1]);
  const clearScale = useTransform(progress, [0.88, 0.92], [0.6, 1]);
  const clearVisibility = useTransform(clearOpacity, (value) => (value < 0.02 ? "hidden" : "visible"));
  const worldBar = useTransform(progress, (p) => `${Math.round(p * 100)}%`);

  function start() {
    const lenis = lenisRef.current;
    if (lenis) lenis.scrollTo("#katalog", { duration: 7, easing: (t) => t, offset: -70 });
    else document.getElementById("katalog")?.scrollIntoView({ behavior: "smooth" });
  }

  const eventsLabel = `My event: ${myEvents} event terdaftar. Buka daftar`;
  const bagLabel = `Tas: ${bag} barang. Buka tas`;
  const hud = (
    <>
      <span className="px-hud-item"><small>PLAYER</small><b>{player}</b></span>
      <span className="px-hud-item"><small>COIN</small><b><PixelSprite name="coin" />{String(coins).padStart(3, "0")}</b></span>
      <button type="button" className="px-hud-item px-hud-button" onClick={onMyEvents} aria-label={eventsLabel}><small>MY EVENT</small><b><PixelSprite name="trophy" />{String(myEvents).padStart(2, "0")}</b></button>
      <button type="button" className="px-hud-item px-hud-button" onClick={onBag} aria-label={bagLabel}><small>TAS</small><b><PixelSprite name="bag" />{String(bag).padStart(2, "0")}</b></button>
    </>
  );

  if (reduced) {
    return (
      <StoreHero pixel id="store-title" kicker="LOCA MART" side="BUY · SELL · TRADE" title={title} hud={hud}>
        {intro}
        <a className="px-start" href="#katalog"><PixelSprite name="cursor" className="px-blink" /> TEKAN START</a>
      </StoreHero>
    );
  }

  return (
    <section ref={stageRef} className="pxs-stage" aria-labelledby="store-title">
      <div className={`pxs-sticky${walking ? " is-walking" : ""}`}>
        <motion.span className="px-stars pxs-stars" style={{ backgroundPositionX: starsX }} aria-hidden="true" />
        <motion.span className="pxs-clouds" style={{ backgroundPositionX: cloudsX }} aria-hidden="true" />
        <motion.span className="pxs-hills" style={{ backgroundPositionX: hillsX }} aria-hidden="true" />

        {/* one HUD strip across the top, like a classic platformer: PLAYER · COIN · WORLD · MY EVENT · TAS (the last two open popups) */}
        <div className="pxs-top">
          <span className="pxs-stat pxs-stat-player"><small>PLAYER</small><b>{player}</b></span>
          <span className="pxs-stat"><small>COIN</small><b><PixelSprite name="coin" />×{String(coins).padStart(3, "0")}</b></span>
          <span className="pxs-stat pxs-world" aria-hidden="true"><small>WORLD 1-1</small><span><motion.i style={{ width: worldBar }} /></span></span>
          <button type="button" className="pxs-stat pxs-stat-button" onClick={onMyEvents} aria-label={eventsLabel}><small>MY EVENT</small><b><PixelSprite name="trophy" />{String(myEvents).padStart(2, "0")}</b></button>
          <button type="button" className="pxs-stat pxs-stat-button" onClick={onBag} aria-label={bagLabel}><small>TAS</small><b><PixelSprite name="bag" />{String(bag).padStart(2, "0")}</b></button>
        </div>

        <motion.div className="pxs-title" style={{ opacity: titleOpacity, y: titleY, visibility: titleVisibility }}>
          <span className="pxs-kicker"><PixelSprite name="cursor" className="px-blink" /> LOCA MART · BUY · SELL · TRADE</span>
          <h1 id="store-title">{title}</h1>
          {intro}
          <motion.button type="button" className="px-start" style={{ opacity: startOpacity }} onClick={start}><PixelSprite name="cursor" className="px-blink" /> TEKAN START</motion.button>
          <span className="pxs-hint">atau scroll untuk main ↓</span>
        </motion.div>

        {LEVELS.map((level) => <LevelBox key={level.no} level={level} progress={progress} onPick={onPick} />)}

        <motion.div className="pxs-clear" style={{ opacity: clearOpacity, scale: clearScale, visibility: clearVisibility }}>
          <strong>STAGE CLEAR!</strong>
          <span>+{PICKUPS.length * 10} COIN · pilih mau belanja atau ikut event</span>
          <span className="pxs-clear-actions">
            <a className="px-start" href="#belanja" onClick={(event) => { event.preventDefault(); onPick("all"); }}><PixelSprite name="cursor" className="px-blink" /> BELANJA</a>
            <a className="px-start pxs-clear-event" href="#event" onClick={(event) => { event.preventDefault(); onPick("event"); }}><PixelSprite name="cursor" /> EVENT</a>
          </span>
        </motion.div>

        {LEVELS.map((level) => <Signpost key={level.no} label={level.no} at={level.sign} progress={progress} />)}
        {PICKUPS.map((item, index) => <Pickup key={index} item={item} progress={progress} />)}

        <motion.div className="pxs-player" style={{ ["--pxs-shift" as string]: playerShift }} aria-hidden="true">
          <span className="pxs-shadow" />
          <div className="pxs-body"><img className="pxs-trainer" src="/store/loca-trainer.webp" alt="" width={444} height={1400} decoding="async" /></div>
          <span className="pxs-dust"><i /><i /><i /></span>
          <PixelSprite name="bean" className="pxs-bean" />
        </motion.div>

        <motion.span className="pxs-ground" style={{ backgroundPositionX: groundX }} aria-hidden="true" />
      </div>
    </section>
  );
}

/** x position (in vw) of something placed in the world at progress `at`, relative to where the player stands. */
function useWorldX(progress: MotionValue<number>, at: number) {
  return useTransform(progress, (p) => `calc(var(--pxs-player-x) + ${(at - p) * WORLD_VW}vw)`);
}

function Pickup({ item, progress }: { item: (typeof PICKUPS)[number]; progress: MotionValue<number> }) {
  const left = useWorldX(progress, item.at);
  const opacity = useTransform(progress, [item.at - 0.004, item.at], [1, 0]);
  const scale = useTransform(progress, [item.at - 0.006, item.at], [1, 1.6]);
  const plusOpacity = useTransform(progress, [item.at, item.at + 0.006, item.at + 0.03], [0, 1, 0]);
  const plusY = useTransform(progress, [item.at, item.at + 0.03], [0, -60]);
  return (
    <motion.div className={`pxs-pickup is-${item.sprite} lift-${item.lift}`} style={{ left }} aria-hidden="true">
      <motion.span className="pxs-pickup-sprite" style={{ opacity, scale }}><PixelSprite name={item.sprite} /></motion.span>
      <motion.b style={{ opacity: plusOpacity, y: plusY }}>+10</motion.b>
    </motion.div>
  );
}

function Signpost({ label, at, progress }: { label: string; at: number; progress: MotionValue<number> }) {
  const left = useWorldX(progress, at + 0.025);
  return (
    <motion.div className="pxs-sign" style={{ left }} aria-hidden="true">
      <PixelSprite name="sign" />
      <b>{label}</b>
    </motion.div>
  );
}

function LevelBox({ level, progress, onPick }: { level: Level; progress: MotionValue<number>; onPick: (key: string) => void }) {
  const opacity = useTransform(progress, level.range, [0, 1, 1, 0]);
  const y = useTransform(progress, level.range, [40, 0, 0, -30]);
  const visibility = useTransform(opacity, (value) => (value < 0.02 ? "hidden" : "visible"));
  return (
    <motion.article className="pxs-level" style={{ opacity, y, visibility }}>
      <span className="pxs-level-no">LEVEL {level.no}</span>
      <h2>{level.title}</h2>
      <p>{level.text}</p>
      {level.href
        ? <a className="pxs-level-go" href={level.href} target="_blank" rel="noreferrer">{level.cta} <PixelSprite name="cursor" /></a>
        : <button type="button" className="pxs-level-go" onClick={() => onPick(level.pick)}>{level.cta} <PixelSprite name="cursor" /></button>}
      {level.mascot && EVENT_ART && <OfficialArt art={EVENT_ART} compact />}
      {level.mascot && <PixelKitsune className="pxs-level-kit" />}
    </motion.article>
  );
}
