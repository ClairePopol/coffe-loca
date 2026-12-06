"use client";

import { AnimatePresence, motion, useMotionValueEvent, useScroll, useSpring, useTransform, type MotionValue } from "motion/react";
import { useCallback, useEffect, useRef, useState } from "react";
import { SITE } from "@/lib/site";
import NeonSign from "@/components/NeonSign";


/** Scroll-progress ranges (0–1 through the hero) where each part is fully shown: title, COFFEE, FOOD, CTA.
 *  The auto-play in app/page.tsx (HeroAutoScroll) lingers a few seconds inside each one. */
export const HERO_HOLDS: [number, number][] = [[0, 0.12], [0.28, 0.39], [0.55, 0.66], [0.86, 0.97]];
const BACKGROUND = "#090502";

/** Hero frames, in two sets of the same frames (built by scripts/build-hero-frames.sh from AI-upscaled PNGs):
 *  - wide: 1920 px wide, for landscape screens;
 *  - tall: 886x1428 = only the centre of each frame, for portrait phones. "cover" drawing shows nothing but that centre
 *    on a tall screen anyway, so phones get twice the sharpness without downloading the parts they never see.
 *  To switch back to the previous animation (161 frames from the old ezgif source), use HERO_FRAMES_V1. */
const HERO_FRAMES_V1 = { count: 161, wide: "/image-sequence/wide/", tall: "/image-sequence/tall/" } as const;
/** IMG_0573.MP4 (cup + splash), 16 fps → 240 frames, kept near the 832x464 source size (not upscaled). */
const HERO_FRAMES_V2 = { count: 240, wide: "/image-sequence/v2-wide/", tall: "/image-sequence/v2-tall/" } as const;
const HERO_FRAMES: { count: number; wide: string; tall: string } = HERO_FRAMES_V2;
const FRAME_COUNT = HERO_FRAMES.count;
const FRAME_SETS = { wide: HERO_FRAMES.wide, tall: HERO_FRAMES.tall } as const;
/** How many hero frames have loaded; the home page's auto-play (HeroAutoScroll) waits for them so it never runs ahead
 *  of the download (that made the animation stutter). */
export const heroFrameStatus = { loaded: 0, total: FRAME_COUNT };

/** Background as a real looping video instead of scroll-scrubbed frames: scrubbing slowly through a hold showed only a
 *  few frames per second (choppy); a playing video is smooth at its full rate. Text parts still follow the scroll.
 *  IMG_0573.MP4, motion-interpolated to 60 fps (ffmpeg minterpolate), H.264 832x464. Rename the file when it changes
 *  (cached for a year). Set to null to go back to the image sequence above. */
const HERO_VIDEO: { src: string; poster: string } | null = { src: "/hero/loca-hero-v3-60fps.mp4", poster: "/hero/loca-hero-v3-poster.webp" };
if (HERO_VIDEO) heroFrameStatus.loaded = heroFrameStatus.total;

/** Load order, coarse to fine: every 8th frame first (the whole animation is covered early, so a missing frame falls
 *  back to one at most a few frames away), then every 4th, 2nd, and the rest. */
function frameLoadOrder(count: number) {
  const seen = new Set<number>([0]);
  const order: number[] = [];
  for (const step of [8, 4, 2, 1]) for (let i = 0; i < count; i += step) if (!seen.has(i)) { seen.add(i); order.push(i); }
  return order;
}
type FrameSet = keyof typeof FRAME_SETS;
const TALL_ASPECT = 886 / 1428;

/** Width/height ratio decides the set, with a small dead zone so a phone's URL bar showing/hiding never swaps sets. */
function pickFrameSet(current: FrameSet | null): FrameSet {
  const aspect = window.innerWidth / Math.max(1, window.innerHeight);
  if (aspect <= TALL_ASPECT - 0.04) return "tall";
  if (aspect >= TALL_ASPECT + 0.04) return "wide";
  return current ?? (aspect <= TALL_ASPECT ? "tall" : "wide");
}

/** A hero part that has faded out is also `visibility: hidden`, so its links (map, review, THIS MONTH EVENT…) can't be
 *  clicked or tabbed to while invisible: all parts sit on top of each other in the same sticky screen. */
function useHiddenWhenFaded(opacity: MotionValue<number>) {
  return useTransform(opacity, (value) => (value < 0.04 ? "hidden" : "visible"));
}

function imageUrl(set: FrameSet, index: number) {
  return `${FRAME_SETS[set]}${String(index + 1).padStart(3, "0")}.webp`;
}

/** The Google map from "Mampir ke Loca", also shown in the first hero screen (right card on desktop, under the hours box on phones).
 *  The iframe ignores the pointer so wheel/touch keep scrolling the page; a click anywhere opens Google Maps. */
function HeroLocMap({ compact = false }: { compact?: boolean }) {
  return (
    <figure className={`location-map hero-loc-map${compact ? " hero-loc-map-compact" : ""}`}>
      <div className="location-map-top"><span>COFFEE LOCA / MEDAN</span><a href={SITE.mapsUrl} target="_blank" rel="noreferrer">BUKA DI GOOGLE MAPS <i className="arrow-icon" aria-hidden="true" /></a></div>
      <a className="location-map-body" href={SITE.mapsUrl} target="_blank" rel="noreferrer" aria-label="Buka peta di Google Maps" tabIndex={-1}>
        <iframe className="location-map-frame" src={SITE.mapsEmbedUrl} title={`Peta Google Maps ${SITE.placeName}, Medan`} loading="lazy" referrerPolicy="no-referrer-when-downgrade" tabIndex={-1} />
        <div className="location-map-orbit" aria-hidden="true"><span /><span /><span /></div>
      </a>
      {!compact && <figcaption className="location-map-bottom"><span>BUKA PETA DAN MULAI JALAN</span><span>GOOD COFFEE, GOOD COMPANY</span></figcaption>}
    </figure>
  );
}

/** "Tulis review" call to action shown right above the hero map: five big full stars (no rating number or review count),
 *  linking straight to Google's review form. */
function HeroReviewCta({ compact = false }: { compact?: boolean }) {
  return (
    <a className={`hero-review${compact ? " hero-review-compact" : ""}`} href={SITE.reviewUrl} target="_blank" rel="noreferrer" aria-label="Tulis review Coffee LOCA di Google">
      {!compact && <span className="hero-review-kicker">UDAH MAMPIR? REVIEW DI GOOGLE</span>}
      <span className="hero-review-row">
        <span className="hero-review-score">
          <i className="hero-review-stars" aria-hidden="true">★★★★★</i>
        </span>
        <span className="hero-review-btn">TULIS REVIEW <i className="arrow-icon" aria-hidden="true" /></span>
      </span>
    </a>
  );
}

/** Draws `image` to cover the canvas; with `next` + `mix` (0–1) the following frame is blended on top, so slow scrolling
 *  (e.g. the hero auto-play drifting through a part) changes smoothly instead of jumping frame by frame. */
function drawFrame(canvas: HTMLCanvasElement, image: HTMLImageElement, next?: HTMLImageElement, mix = 0) {
  if (!image.complete || !image.naturalWidth) return;
  const rect = canvas.getBoundingClientRect();
  if (!rect.width || !rect.height) return;
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  const width = Math.round(rect.width * dpr);
  const height = Math.round(rect.height * dpr);
  if (canvas.width !== width || canvas.height !== height) {
    canvas.width = width;
    canvas.height = height;
  }
  const ctx = canvas.getContext("2d", { alpha: false });
  if (!ctx) return;
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = "high";
  ctx.fillStyle = BACKGROUND;
  ctx.fillRect(0, 0, rect.width, rect.height);

  const cover = (frame: HTMLImageElement) => {
    const scale = Math.max(rect.width / frame.naturalWidth, rect.height / frame.naturalHeight);
    const drawWidth = frame.naturalWidth * scale;
    const drawHeight = frame.naturalHeight * scale;
    ctx.drawImage(frame, (rect.width - drawWidth) / 2, (rect.height - drawHeight) / 2, drawWidth, drawHeight);
  };
  cover(image);
  if (next && mix > 0.01) {
    ctx.globalAlpha = Math.min(1, mix);
    cover(next);
    ctx.globalAlpha = 1;
  }
}

export default function SequenceScroll() {
  const stageRef = useRef<HTMLElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const videoRef = useRef<HTMLVideoElement>(null);
  const imagesRef = useRef<HTMLImageElement[]>([]);
  const progressRef = useRef(0);
  const [ready, setReady] = useState(false);
  const [preloaderProgress, setPreloaderProgress] = useState(0);
  const [frameSet, setFrameSet] = useState<FrameSet | null>(null);
  const { scrollYProgress } = useScroll({ target: stageRef, offset: ["start start", "end end"] });

  // choose the frame set for this screen; rotating a phone switches it (and reloads the frames)
  useEffect(() => {
    const pick = () => setFrameSet((current) => pickFrameSet(current));
    pick();
    window.addEventListener("resize", pick);
    return () => window.removeEventListener("resize", pick);
  }, []);
  const easedProgress = useSpring(scrollYProgress, { stiffness: 90, damping: 28, mass: 0.35 });

  useEffect(() => {
    const target = ready ? 100 : 70;
    const timer = window.setInterval(() => {
      setPreloaderProgress((value) => {
        if (value >= target) return value;
        return Math.min(target, value + (ready ? 5 : 1.2));
      });
    }, 24);
    return () => window.clearInterval(timer);
  }, [ready]);

  const draw = useCallback((progress: number) => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const exact = Math.min(FRAME_COUNT - 1, Math.max(0, progress * (FRAME_COUNT - 1)));
    const index = Math.floor(exact);
    // Frames stream in gradually: fall back to the nearest frame that is already loaded.
    const frames = imagesRef.current;
    const usable = (image?: HTMLImageElement) => !!image && image.complete && image.naturalWidth > 0;
    let image: HTMLImageElement | undefined;
    for (let i = index; i >= 0 && !image; i--) if (usable(frames[i])) image = frames[i];
    for (let i = index + 1; i < FRAME_COUNT && !image; i++) if (usable(frames[i])) image = frames[i];
    // blend towards the next frame only when the exact frame is there (not while falling back to a neighbour)
    const following = frames[index + 1];
    if (image) drawFrame(canvas, image, image === frames[index] && usable(following) ? following : undefined, exact - index);
  }, []);

  // Video background: ready once it can play; plays only while the hero is on screen (saves CPU / battery) and never
  // with reduced motion (the poster stays).
  useEffect(() => {
    const video = videoRef.current;
    const stage = stageRef.current;
    if (!HERO_VIDEO || !video || !stage) return;
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const markReady = () => setReady(true);
    if (video.readyState >= 2) markReady(); else video.addEventListener("loadeddata", markReady, { once: true });
    const fallback = window.setTimeout(markReady, 3000);
    const observer = new IntersectionObserver(([entry]) => {
      if (entry.isIntersecting && !reduced) video.play().catch(() => undefined); else video.pause();
    }, { threshold: 0.01 });
    observer.observe(stage);
    return () => { observer.disconnect(); window.clearTimeout(fallback); video.removeEventListener("loadeddata", markReady); };
  }, []);

  useEffect(() => {
    if (!frameSet || HERO_VIDEO) return;
    let cancelled = false;
    let revealed = false;
    const frames: HTMLImageElement[] = new Array(FRAME_COUNT);
    imagesRef.current = frames;
    heroFrameStatus.loaded = 0;
    const reveal = () => {
      if (cancelled || revealed) return;
      revealed = true;
      setReady(true);
      requestAnimationFrame(() => draw(progressRef.current));
    };
    const loadFrame = (index: number) =>
      new Promise<void>((resolve) => {
        const image = new Image();
        image.decoding = "async";
        frames[index] = image;
        const done = () => {
          if (index === 0) reveal();
          if (!cancelled) heroFrameStatus.loaded++;
          resolve();
        };
        image.onload = () => { image.decode().catch(() => undefined).finally(done); };
        image.onerror = done;
        image.src = imageUrl(frameSet, index);
      });

    // Only the first frame blocks the page. The rest stream in quietly, a few at a time, coarse to fine, after it is shown.
    const CONCURRENCY = 6;
    const queue = frameLoadOrder(FRAME_COUNT);
    let next = 0;
    const worker = async () => {
      while (!cancelled && next < queue.length) {
        const index = queue[next++];
        await loadFrame(index);
        // redraw when the new frame is (near) the one on screen: it replaces a farther fallback or enables blending
        const shown = Math.floor(progressRef.current * (FRAME_COUNT - 1));
        if (!cancelled && Math.abs(shown - index) <= 8) draw(progressRef.current);
      }
    };
    const fallbackTimer = window.setTimeout(reveal, 3000);
    loadFrame(0).then(() => {
      if (cancelled) return;
      const start = () => { for (let i = 0; i < CONCURRENCY; i++) void worker(); };
      const idle = (window as Window & { requestIdleCallback?: (cb: () => void, opts?: { timeout: number }) => number }).requestIdleCallback;
      if (idle) idle(start, { timeout: 1500 }); else window.setTimeout(start, 300);
    });
    return () => {
      cancelled = true;
      window.clearTimeout(fallbackTimer);
    };
  }, [draw, frameSet]);

  useMotionValueEvent(easedProgress, "change", (value) => {
    progressRef.current = value;
    draw(value);
  });

  useEffect(() => {
    const onResize = () => draw(progressRef.current);
    window.addEventListener("resize", onResize);
    return () => window.removeEventListener("resize", onResize);
  }, [draw]);

  // Each hero part stays fully visible over its HERO_HOLDS range (scroll progress), so it doesn't rush by.
  const titleOpacity = useTransform(easedProgress, [0, 0.14, 0.2], [1, 1, 0]);
  const titleY = useTransform(easedProgress, [0.12, 0.2], [0, -30]);
  const firstOpacity = useTransform(easedProgress, [0.21, 0.27, 0.4, 0.45], [0, 1, 1, 0]);
  const firstX = useTransform(easedProgress, [0.21, 0.27, 0.4, 0.45], [-25, 0, 0, -12]);
  const secondOpacity = useTransform(easedProgress, [0.48, 0.54, 0.67, 0.73], [0, 1, 1, 0]);
  const secondX = useTransform(easedProgress, [0.48, 0.54, 0.67, 0.73], [25, 0, 0, 12]);
  const ctaOpacity = useTransform(easedProgress, [0.77, 0.85, 0.97, 1], [0, 1, 1, 0.85]);
  const ctaY = useTransform(easedProgress, [0.77, 0.85], [22, 0]);
  const titleVisibility = useHiddenWhenFaded(titleOpacity);
  const firstVisibility = useHiddenWhenFaded(firstOpacity);
  const secondVisibility = useHiddenWhenFaded(secondOpacity);
  const ctaVisibility = useHiddenWhenFaded(ctaOpacity);
  const exitWashOpacity = useTransform(easedProgress, [0.84, 0.93, 1], [0, 0.22, 0.72]);

  return (
    <>
      <section ref={stageRef} id="beranda" className="sequence-stage" aria-label="Coffee Loca, good coffee and good company">
        <div className="sequence-sticky">
          {HERO_VIDEO
            ? <video ref={videoRef} className="sequence-canvas sequence-video" src={HERO_VIDEO.src} poster={HERO_VIDEO.poster} muted loop playsInline preload="auto" aria-label="Animasi kopi Coffee Loca" />
            : <canvas ref={canvasRef} className="sequence-canvas" aria-label="Animasi kopi Coffee Loca yang bergerak mengikuti guliran halaman" />}
          <div className="sequence-shade" />
          <motion.div className="sequence-exit-wash" style={{ opacity: exitWashOpacity }} aria-hidden="true" />
          <div className="sequence-copy">
            <motion.div className="hero-copy" style={{ opacity: titleOpacity, y: titleY, visibility: titleVisibility }}>
              <span className="eyebrow"><i /> MEDAN SPECIALITY COFFEE</span>
              <h1><em><span className="hero-loca">LOCA</span><span className="hero-tion">-tion</span></em><span className="hero-for-row"><em>for</em><span className="hero-for-list"><span>coffee</span><span>food</span><span>hangout</span></span></span></h1>
              <article className="location-detail hero-address">
                <span className="location-detail-label"><i>01</i> ALAMAT KAMI</span>
                <p><strong>{SITE.placeName}</strong><br />{SITE.addressLine}, {SITE.addressCity}</p>
              </article>
              <a className="location-cta hero-direction" href={SITE.mapsUrl} target="_blank" rel="noreferrer"><span>DIRECTION</span><i className="arrow-icon" aria-hidden="true" /></a>
              <div className="hero-hours">
                <div className="hero-hours-copy"><span>JAM OPERASIONAL</span><strong>{SITE.hours.open} – {SITE.hours.close} <small>WIB</small></strong></div>
                <NeonSign variant="badge" className="status-in-box" />
              </div>
              <HeroReviewCta compact />
              <HeroLocMap compact />
            </motion.div>
            <motion.div className="hero-map-card" style={{ opacity: titleOpacity, y: titleY, visibility: titleVisibility }}>
              <HeroReviewCta />
              <HeroLocMap />
            </motion.div>
            <motion.div className="story-copy story-left" style={{ opacity: firstOpacity, x: firstX, visibility: firstVisibility }}>
              <h2>COFFEE</h2>
              <p className="story-beans">SPECIALITY COFFEE BLENDED 100% ARABICA<br />YOUR BEANS OPTIONS :</p>
              <div className="story-bean-row">
                <figure><img src="/beans/bold-berry.webp" alt="Bold Berry" width={600} height={600} loading="lazy" decoding="async" /><figcaption><b>BOLD BERRY</b><small>SWEET, JUICY, WELL BALANCE</small></figcaption></figure>
                <figure><img src="/beans/back-to-black.webp" alt="Back to Black" width={600} height={600} loading="lazy" decoding="async" /><figcaption><b>BACK TO BLACK</b><small>BOLD, SWEET, ROUNDED</small></figcaption></figure>
              </div>
              <p className="story-beans story-beans-mix">OR MIX BETWEEN <b>BOLD BERRY</b> &amp; <b>BACK TO BLACK</b></p>
            </motion.div>
            <motion.div className="story-copy story-right" style={{ opacity: secondOpacity, x: secondX, visibility: secondVisibility }}>
              <h2>COMFORT <span className="story-red">FOOD</span></h2>
              <p className="story-hashtag">#YOURDAILYCOMFORTFOOD</p>
              <figure className="story-dish">
                <img src="/tongseng.webp" alt="Tongseng sapi" width={900} height={773} loading="lazy" decoding="async" />
                <figcaption>TONGSENG<br />AYAM/SAPI</figcaption>
              </figure>
            </motion.div>
            <motion.div className="hero-cta-copy hero-hangout" style={{ opacity: ctaOpacity, y: ctaY, visibility: ctaVisibility }}>
              <h2>HANGOUT</h2>
              <p className="hangout-rooms"><span>MEETING</span><span>SMOKING ROOM BER AC</span><span>VIP ROOM</span></p>
              <p className="hangout-games">TCG - BOARDGAME - MAHJONG</p>
              <ul className="hangout-logos" aria-label="Main di Loca">
                <li><img src="/hangout/pokemon-tcg.webp" alt="Pokémon Trading Card Game" width={391} height={200} loading="lazy" decoding="async" /></li>
                <li><img src="/hangout/board-games.webp" alt="Board games" width={385} height={200} loading="lazy" decoding="async" /></li>
                <li><img src="/hangout/mahjong-time.webp" alt="Mahjong" width={306} height={200} loading="lazy" decoding="async" /></li>
                <li><img src="/hangout/riftbound.webp" alt="Riftbound: League of Legends Trading Card Game" width={423} height={200} loading="lazy" decoding="async" /></li>
              </ul>
              <a className="pill-button pill-button-light" href="#this-month"><span>THIS MONTH EVENT</span><span className="arrow-icon" aria-hidden="true" /></a>
            </motion.div>
          </div>
          <div className="sequence-footer"><img className="sequence-kata" src="/kata.webp" alt="Coffee, food, hangout" width={700} height={211} /></div>
          <div className="sequence-progress" aria-hidden="true"><motion.span style={{ scaleX: easedProgress, transformOrigin: "0% 50%" }} /></div>
        </div>
      </section>
      <AnimatePresence>
        {!ready || preloaderProgress < 100 ? <motion.div className="preloader" initial={{ opacity: 1 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={{ duration: 0.65, ease: [0.22, 1, 0.36, 1] }}><div className="preloader-inner"><div className="preloader-wordmark"><img src="/white-coffee-bean.png" alt="" /> <span>COFFEE <b>LOCA</b></span></div><div className="preloader-line"><motion.i initial={{ scaleX: 0 }} animate={{ scaleX: preloaderProgress / 100 }} transition={{ duration: 0.12 }} /></div><div className="preloader-meta"><span>BREWING A LITTLE MOMENT</span><span>{String(Math.round(preloaderProgress)).padStart(2, "0")}%</span></div></div></motion.div> : null}
      </AnimatePresence>
    </>
  );
}
