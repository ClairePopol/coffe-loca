"use client";

import { AnimatePresence, motion, useMotionValueEvent, useScroll } from "motion/react";
import { gsap } from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import Lenis from "lenis";
import { Fragment, KeyboardEvent as ReactKeyboardEvent, useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import type { User } from "@supabase/supabase-js";
import { getSupabaseClient } from "@/lib/supabase";
import { coffeeAndDrinks, comfortFood, fetchMenu, rowToDish, snacks, type Dish, type MenuCategoryRow, type MenuItemRow, type MenuSectionId } from "@/lib/menu";
import { isAdminUp } from "@/lib/roles";
import type { MenuEditTarget, MenuTab } from "@/components/MenuEditor";
import dynamic from "next/dynamic";
import { SITE } from "@/lib/site";
import { formatDateId, monthBounds, todayWib, type CafeEvent, type Promo, type Reward } from "@/lib/content";
import { lenisRef } from "@/lib/lenis";
import { useScrollLock } from "@/lib/useScrollLock";
import SequenceScroll, { HERO_HOLDS, heroFrameStatus } from "@/components/SequenceScroll";
import Wordmark from "@/components/Wordmark";
import LocaMascot from "@/components/LocaMascot";
import NeonSign from "@/components/NeonSign";
import { MemberCardBack, MemberCardFront } from "@/components/MemberCardFaces";
import { periodForHour, type DayPeriod } from "@/lib/dayPeriod";

// Admin-only editors (with the photo cropper) load on demand, so regular visitors don't download them.
const MenuEditor = dynamic(() => import("@/components/MenuEditor"), { ssr: false });
// The sample member card's QR only renders in the browser (it needs the page origin); load the generator with it.
const QRCodeSVG = dynamic(() => import("qrcode.react").then((m) => m.QRCodeSVG), { ssr: false });
const MenuCategoryEditor = dynamic(() => import("@/components/MenuEditor").then((m) => m.MenuCategoryEditor), { ssr: false });

const menuItems = [
  { title: "Awal cerita", href: "#cerita", number: "01", note: "KENALI CERITA KAMI" },
  { title: "Menu kami", href: "#menu", number: "02", note: "PILIH YANG KAMU SUKA" },
  { title: "Event & turnamen", href: "/store#event", number: "03", note: "JADWAL KEGIATAN LOCA" },
];

type CategoryId = MenuSectionId;
type Category = { id: CategoryId; number: string; title: string; subtitle: string; dishes: Dish[]; hidden?: boolean };

/** Built-in homepage menu tabs (prerender / fallback). `dishes` is the built-in copy (lib/menu.ts); MenuSection swaps in
 *  the tabs from menu_categories and the dishes from menu_items once they have loaded. */
const categories: Category[] = [
  { id: "comfort", number: "01", title: "Comfort Food", subtitle: "YANG SELALU BIKIN NYAMAN", dishes: comfortFood },
  { id: "snack", number: "02", title: "Snack", subtitle: "TEMAN NGOBROL & JEDA", dishes: snacks },
  { id: "drinks", number: "03", title: "Coffee & Drinks", subtitle: "KOPI, JUICE & SIGNATURE LOCA", dishes: coffeeAndDrinks },
];
const builtInMenu = Object.fromEntries(categories.map((category) => [category.id, category.dishes])) as Record<CategoryId, Dish[]>;
const builtInTabs: MenuTab[] = categories.map(({ id, title, subtitle }) => ({ slug: id, title, subtitle }));
const rowToTab = (row: MenuCategoryRow): MenuTab => ({ slug: row.slug, title: row.title, subtitle: row.subtitle ?? "", dbId: row.id, sortOrder: row.sort_order, hidden: !row.is_active });
const byTabOrder = (a: MenuTab, b: MenuTab) => (a.sortOrder ?? 0) - (b.sortOrder ?? 0) || (a.dbId ?? 0) - (b.dbId ?? 0);
const byMenuOrder = (a: Dish, b: Dish) => (a.sortOrder ?? 0) - (b.sortOrder ?? 0) || (a.id ?? 0) - (b.id ?? 0);

const pad = (value: number) => String(value).padStart(2, "0");

function groupDishes(dishes: Dish[]) {
  if (!dishes.some((dish) => dish.category)) return [{ label: undefined, items: dishes }];
  const labels = Array.from(new Set(dishes.map((dish) => dish.category)));
  return labels.map((label) => ({ label, items: dishes.filter((dish) => dish.category === label) }));
}

function MenuIcon({ open }: { open: boolean }) {
  return <span className={`menu-icon${open ? " menu-icon-open" : ""}`} aria-hidden="true"><i /><i /></span>;
}

function Navigation() {
  const [open, setOpen] = useState(false);
  const [lightSurface, setLightSurface] = useState(false);
  const [user, setUser] = useState<User | null>(null);
  const close = () => setOpen(false);
  useScrollLock(open);

  function goTo(event: React.MouseEvent<HTMLAnchorElement>, href: string) {
    if (!href.startsWith("#")) return; // other pages (e.g. /store#event): let the browser navigate normally
    event.preventDefault();
    setOpen(false);
    // Wait until the menu has released the scroll lock (Lenis running again), then glide to the section.
    const startedAt = performance.now();
    const tryScroll = () => {
      const lenis = lenisRef.current;
      const unlocked = !lenis || !lenis.isStopped;
      if (!unlocked && performance.now() - startedAt < 1500) {
        requestAnimationFrame(tryScroll);
        return;
      }
      const target = document.querySelector<HTMLElement>(href);
      if (!target) return;
      window.history.replaceState(null, "", href);
      if (lenis) lenis.scrollTo(target);
      else target.scrollIntoView({ behavior: "smooth" });
    };
    requestAnimationFrame(tryScroll);
  }

  useEffect(() => {
    let active = true;
    try {
      const supabase = getSupabaseClient();
      supabase.auth.getUser().then(({ data }) => {
        if (active) setUser(data.user);
      });
      const { data: listener } = supabase.auth.onAuthStateChange((_event, session) => {
        if (active) setUser(session?.user ?? null);
      });
      return () => {
        active = false;
        listener.subscription.unsubscribe();
      };
    } catch {
      return () => { active = false; };
    }
  }, []);
  useEffect(() => {
    document.body.classList.toggle("menu-is-open", open);
    return () => document.body.classList.remove("menu-is-open");
  }, [open]);
  useEffect(() => {
    if (!open) return;
    const closeOnEscape = (event: KeyboardEvent) => {
      if (event.key === "Escape") setOpen(false);
    };
    window.addEventListener("keydown", closeOnEscape);
    return () => window.removeEventListener("keydown", closeOnEscape);
  }, [open]);
  useEffect(() => {
    const updateSurface = () => {
      const probeY = 100;
      const isUnderHeader = (selector: string) =>
        Array.from(document.querySelectorAll<HTMLElement>(selector)).some((section) => {
          const bounds = section.getBoundingClientRect();
          return bounds.top <= probeY && bounds.bottom > probeY;
        });
      setLightSurface(isUnderHeader('[data-nav-theme="light"]'));
    };
    updateSurface();
    window.addEventListener("scroll", updateSurface, { passive: true });
    window.addEventListener("resize", updateSurface);
    return () => {
      window.removeEventListener("scroll", updateSurface);
      window.removeEventListener("resize", updateSurface);
    };
  }, []);

  const accountName = user?.user_metadata?.full_name || user?.email?.split("@")[0] || "Loca member";
  const accountInitials = accountName.split(/\s+/).filter(Boolean).slice(0, 2).map((part: string) => part[0]).join("").toUpperCase() || "L";

  return (
    <>
      <header className={`site-header${lightSurface || open ? " header-on-light" : ""}`}>
        <Wordmark href="/" inverse label="Coffe Loca, kembali ke menu pilihan" onClick={openChooser} />
        <div className="header-actions">
          {user ? <a className="header-profile-link" href="/profile" aria-label={`Buka profil ${accountName}`} title={accountName}>{user.user_metadata?.avatar_url ? <img src={user.user_metadata.avatar_url} alt="" /> : <span>{accountInitials}</span>}</a> : <a className="header-account-link" href="/login">LOGIN <span className="arrow-icon" aria-hidden="true" /></a>}
          <button className={`menu-toggle${open ? " is-open" : ""}`} onClick={() => setOpen((value) => !value)} aria-expanded={open} aria-controls="site-menu" aria-label={open ? "Tutup navigasi" : "Buka navigasi"}>
            <MenuIcon open={open} />
          </button>
        </div>
      </header>
      <AnimatePresence>
        {open && (
          <motion.div id="site-menu" data-lenis-prevent data-scroll-lock-allow className="menu-overlay" initial={{ clipPath: "inset(0 0 100% 0)" }} animate={{ clipPath: "inset(0 0 0% 0)" }} exit={{ clipPath: "inset(0 0 100% 0)" }} transition={{ duration: 0.72, ease: [0.76, 0, 0.24, 1] }}>
            <div className="menu-inner">
              <div className="menu-top"><span><i /> NAVIGASI / COFFE LOCA</span><span>{pad(menuItems.length)} HALAMAN</span></div>
              <nav className="menu-links" aria-label="Navigasi utama">
                {menuItems.map((item, index) => (
                  <motion.a key={item.number} href={item.href} onClick={(event) => goTo(event, item.href)} initial={{ opacity: 0, y: 26 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.24 + index * 0.1, duration: 0.62, ease: [0.22, 1, 0.36, 1] }}>
                    <span className="menu-number">{item.number}</span><span className="menu-title-wrap"><span className="menu-title">{item.title}</span><small>{item.note}</small></span><span className="menu-arrow"><i className="arrow-icon" aria-hidden="true" /></span>
                  </motion.a>
                ))}
              </nav>
              <motion.div className="menu-bottom" initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: 0.6, duration: 0.5 }}>
                <div><span className="menu-bottom-label">AREA MEMBER</span><a href={user ? "/profile" : "/login"} onClick={close}>{user ? "Lihat profile" : "Login / Register"} <i className="arrow-icon" aria-hidden="true" /></a></div>
                <div><span className="menu-bottom-label">KUNJUNGI KAMI</span><a href={SITE.mapsUrl} target="_blank" rel="noreferrer">{SITE.addressLine} <i className="arrow-icon" aria-hidden="true" /></a></div>
                <div><span className="menu-bottom-label">SAPA KAMI</span><a href={`https://wa.me/${SITE.whatsapp}`} target="_blank" rel="noreferrer">WhatsApp {SITE.whatsappDisplay} <i className="arrow-icon" aria-hidden="true" /></a></div>
                <div><span className="menu-bottom-label">IKUTI CERITA</span><div className="social-links"><a href={SITE.instagram} target="_blank" rel="noreferrer">Instagram</a><a href={SITE.tiktok} target="_blank" rel="noreferrer">TikTok</a></div></div>
              </motion.div>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </>
  );
}

function LocaSign() {
  return <span className="loca-sign-wrap"><img className="loca-sign" src="/loca-sign.webp" alt="Coffee Loca - destination for coffee, food, hangout" width={916} height={1600} /></span>;
}

/** The COFFEE LOCA logo brings back the room chooser (01 CAFE / 02 TCG STORE) without reloading the page. */
const CHOOSER_EVENT = "loca:open-chooser";
function openChooser(event: React.MouseEvent<HTMLAnchorElement>) {
  event.preventDefault();
  window.dispatchEvent(new Event(CHOOSER_EVENT));
}

function EntryChoice() {
  const [visible, setVisible] = useState(false);
  const [period, setPeriod] = useState<DayPeriod>("siang");
  // Developer mode: open the site with ?dev (or ?time=pagi|siang|sore|malam) to preview each time-of-day theme.
  const [devMode, setDevMode] = useState(false);
  const [forced, setForced] = useState<DayPeriod | null>(null);
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const time = params.get("time");
    const isPeriod = (v: string | null): v is DayPeriod => v === "pagi" || v === "siang" || v === "sore" || v === "malam";
    if (params.has("dev") || isPeriod(time)) setDevMode(true);
    if (isPeriod(time)) setForced(time);
  }, []);
  useEffect(() => {
    const update = () => {
      const hour = Number(new Intl.DateTimeFormat("en-GB", { timeZone: "Asia/Jakarta", hour: "2-digit", hourCycle: "h23" }).format(new Date()));
      setPeriod(periodForHour(hour));
    };
    update();
    const timer = window.setInterval(update, 60_000);
    return () => window.clearInterval(timer);
  }, []);
  const dialogRef = useRef<HTMLDivElement>(null);
  useScrollLock(visible);

  useEffect(() => {
    setVisible(true);
    const reopen = () => setVisible(true);
    window.addEventListener(CHOOSER_EVENT, reopen);
    return () => window.removeEventListener(CHOOSER_EVENT, reopen);
  }, []);

  useEffect(() => {
    document.body.classList.toggle("entry-is-open", visible);
    if (visible) dialogRef.current?.focus({ preventScroll: true });
    return () => document.body.classList.remove("entry-is-open");
  }, [visible]);

  function choose(path: "coffee" | "store") {
    if (path === "coffee") setVisible(false);
    else window.location.href = "/store";
  }

  return (
    <AnimatePresence>
      {visible && (
        <motion.div ref={dialogRef} tabIndex={-1} data-time={forced ?? period} data-lenis-prevent data-scroll-lock-allow className="entry-choice" role="dialog" aria-modal="true" aria-labelledby="entry-title" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={{ duration: 0.55, ease: [0.22, 1, 0.36, 1] }}>
          <div className="entry-choice-pins" aria-hidden="true">
            <i style={{ left: "6%", top: "12%", width: 54, height: 54, animationDelay: "-0s", animationDuration: "9s", "--tilt": "-14deg" } as React.CSSProperties} />
            <i style={{ left: "88%", top: "8%", width: 40, height: 40, animationDelay: "-2s", animationDuration: "7s", "--tilt": "10deg" } as React.CSSProperties} />
            <i style={{ left: "16%", top: "62%", width: 72, height: 72, animationDelay: "-1s", animationDuration: "11s", "--tilt": "8deg" } as React.CSSProperties} />
            <i style={{ left: "80%", top: "58%", width: 60, height: 60, animationDelay: "-3s", animationDuration: "10s", "--tilt": "-10deg" } as React.CSSProperties} />
            <i style={{ left: "46%", top: "6%", width: 34, height: 34, animationDelay: "-4s", animationDuration: "8s", "--tilt": "12deg" } as React.CSSProperties} />
            <i style={{ left: "62%", top: "82%", width: 46, height: 46, animationDelay: "-1.5s", animationDuration: "9s", "--tilt": "-8deg" } as React.CSSProperties} />
            <i style={{ left: "30%", top: "34%", width: 30, height: 30, animationDelay: "-2.5s", animationDuration: "7s", "--tilt": "14deg" } as React.CSSProperties} />
            <i style={{ left: "94%", top: "36%", width: 34, height: 34, animationDelay: "-0.5s", animationDuration: "8s", "--tilt": "-12deg" } as React.CSSProperties} />
          </div>
          <div className="entry-choice-sky" aria-hidden="true">
            <span className="sky-stars sky-stars-a" />
            <span className="sky-stars sky-stars-b" />
            <span className="sky-stars sky-stars-c" />
            <s className="sky-sun" />
            <i className="sky-cloud" style={{ top: "14%", animationDuration: "70s", animationDelay: "-12s", "--s": 1 } as React.CSSProperties} />
            <i className="sky-cloud" style={{ top: "40%", animationDuration: "95s", animationDelay: "-60s", "--s": 1.5 } as React.CSSProperties} />
            <i className="sky-cloud" style={{ top: "70%", animationDuration: "80s", animationDelay: "-30s", "--s": 1.2 } as React.CSSProperties} />
            <i className="sky-cloud" style={{ top: "26%", animationDuration: "110s", animationDelay: "-85s", "--s": .8 } as React.CSSProperties} />
          </div>
          {devMode && (
            <div className="entry-dev" role="group" aria-label="Developer mode: pilih waktu">
              <span>DEV · TEMA WAKTU</span>
              {(["pagi", "siang", "sore", "malam"] as DayPeriod[]).map((value) => (
                <button key={value} type="button" className={(forced ?? period) === value ? "is-active" : ""} onClick={() => setForced(value)}>{value.toUpperCase()}</button>
              ))}
              <button type="button" onClick={() => setForced(null)}>AUTO</button>
            </div>
          )}
          <div className="entry-choice-grain" aria-hidden="true" />
          <div className="entry-choice-content">
            <h1 id="entry-title" className="sr-only">Coffee Loca</h1>
            <LocaSign />
            <div className="entry-choice-actions">
              <button type="button" onClick={() => choose("coffee")}><span className="entry-card-tag"><b>01</b> / CAFE</span><strong>COFFEE LOCA</strong><em>Good Coffee, Comfort food, Reading, Mahjong, TCG &amp; Boardgame.</em><i className="arrow-icon" aria-hidden="true" /></button>
              <button type="button" onClick={() => choose("store")}><span className="entry-card-tag"><b>02</b> / TCG STORE</span><strong>LOCAMART</strong><em>BUY SELL TRADE Pokemon &amp; Riftbound TCG. Official retailer - Weekly event.</em><i className="arrow-icon" aria-hidden="true" /></button>
              <LocaMascot period={forced ?? period} />
              {/* same opening-hours box as the first hero screen */}
              <div className="hero-hours entry-hours-box">
                <div className="hero-hours-copy"><span>JAM OPERASIONAL</span><strong>{SITE.hours.open} – {SITE.hours.close} <small>WIB</small></strong></div>
                <NeonSign variant="badge" className="status-in-box" />
              </div>
            </div>
          </div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}

function SmoothScroll() {
  useEffect(() => {
    const lenis = new Lenis({ lerp: 0.085, wheelMultiplier: 0.88 });
    lenisRef.current = lenis;
    // Same-page #links (THIS MONTH EVENT, LIHAT YANG KAMI SAJIKAN, back to top) glide via Lenis. Not Lenis' own
    // `anchors` option: it scrolls without cancelling the browser's jump, so a link to the hash already in the URL
    // (e.g. THIS MONTH EVENT pressed a second time) did nothing at all. Links that handle themselves (navigation
    // menu) call preventDefault first and are skipped.
    const onAnchorClick = (event: MouseEvent) => {
      if (event.defaultPrevented || event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
      const hash = (event.target as Element | null)?.closest?.('a[href^="#"]')?.getAttribute("href");
      const target = hash && hash.length > 1 ? document.getElementById(decodeURIComponent(hash.slice(1))) : null;
      if (!target) return;
      event.preventDefault();
      window.history.replaceState(null, "", hash);
      lenis.scrollTo(target);
    };
    document.addEventListener("click", onAnchorClick);
    gsap.registerPlugin(ScrollTrigger);
    const updateScrollTrigger = () => ScrollTrigger.update();
    const raf = (time: number) => lenis.raf(time * 1000);
    lenis.on("scroll", updateScrollTrigger);
    gsap.ticker.add(raf);
    gsap.ticker.lagSmoothing(0);
    // Freeze page scroll while the entry choice or fullscreen menu is open.
    const syncLock = () => {
      const locked = ["entry-is-open", "menu-is-open", "dish-is-open"].some((name) => document.body.classList.contains(name));
      if (locked) lenis.stop();
      else lenis.start();
    };
    syncLock();
    const observer = new MutationObserver(syncLock);
    observer.observe(document.body, { attributes: true, attributeFilter: ["class"] });
    return () => {
      observer.disconnect();
      document.removeEventListener("click", onAnchorClick);
      lenisRef.current = null;
      lenis.off("scroll", updateScrollTrigger);
      gsap.ticker.remove(raf);
      lenis.destroy();
    };
  }, []);
  return null;
}

/**
 * Plays the hero scroll animation on its own once the intro screens are gone: it lingers
 * HOLD_SECONDS on each hero part (title, COFFEE, FOOD, CTA — see HERO_HOLDS), glides to the
 * next one, and ends with the "Kopi enak. Hari yang baik." section fully in view.
 * Any user input (swipe/touch, wheel, click, key) stops it immediately and hands
 * control back. Only drives the page scroll — the hero itself is untouched.
 */
const HOLD_SECONDS = 2.5; // per hero part; 4×2.5 + 3×MOVE + EXIT ≈ 16s auto-scroll in total
const MOVE_SECONDS = 1.5; // glide between two hero parts
const EXIT_SECONDS = 2.5; // from the last hero part down to the Cerita section
const AUTO_SCROLL_START_DELAY = 800;
const FRAMES_MAX_WAIT = 8000;

function HeroAutoScroll() {
  useEffect(() => {
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    let cancelled = false;
    let running = false;
    let startTimer = 0;
    let pollTimer = 0;

    const stop = () => {
      if (cancelled) return;
      cancelled = true;
      window.clearTimeout(startTimer);
      window.clearInterval(pollTimer);
      removeListeners();
      const lenis = lenisRef.current;
      // stop() + start() cancels Lenis' running scrollTo and keeps the current position.
      if (running && lenis && !lenis.isStopped) { lenis.stop(); lenis.start(); }
      running = false;
    };
    const onKey = (event: KeyboardEvent) => { if (!event.metaKey && !event.ctrlKey && !event.altKey) stop(); };
    const events: [string, EventListener][] = [["wheel", stop], ["touchstart", stop], ["pointerdown", stop], ["keydown", onKey as EventListener]];
    const addListeners = () => events.forEach(([type, fn]) => window.addEventListener(type, fn, { passive: true, capture: true }));
    const removeListeners = () => events.forEach(([type, fn]) => window.removeEventListener(type, fn, { capture: true }));

    const begin = () => {
      const lenis = lenisRef.current;
      const story = document.getElementById("cerita"); // "Kopi enak. Hari yang baik."
      if (cancelled || !lenis || !story || lenis.isStopped) return;
      if (window.scrollY > 40) { stop(); return; } // visitor already scrolled — don't take over
      // End with the Cerita section filling the screen (its top at the top of the viewport).
      const end = Math.round(story.getBoundingClientRect().top + window.scrollY);
      if (end <= window.scrollY) { stop(); return; }
      // Timeline of [seconds, scrollY]: hold (slow drift) inside each part, smooth glide between parts.
      const stage = document.getElementById("beranda");
      if (!stage) { stop(); return; }
      const stageTop = stage.getBoundingClientRect().top + window.scrollY;
      const stageSpan = stage.offsetHeight - window.innerHeight;
      const at = (progress: number) => stageTop + progress * stageSpan;
      const start = window.scrollY;
      const keys: { t: number; y: number; hold: boolean }[] = [{ t: 0, y: start, hold: false }];
      let time = 0;
      HERO_HOLDS.forEach(([from, to], index) => {
        if (index > 0) keys.push({ t: (time += MOVE_SECONDS), y: Math.max(start, at(from)), hold: false });
        keys.push({ t: (time += HOLD_SECONDS), y: Math.max(start, at(to)), hold: true });
      });
      keys.push({ t: (time += EXIT_SECONDS), y: end, hold: false });
      const total = time;
      const smooth = (u: number) => u * u * (3 - 2 * u);
      running = true;
      lenis.scrollTo(end, {
        duration: total,
        easing: (t) => {
          const now = Math.min(1, Math.max(0, t)) * total;
          let i = 1;
          while (i < keys.length - 1 && keys[i].t < now) i++;
          const a = keys[i - 1], b = keys[i];
          const u = b.t > a.t ? Math.min(1, (now - a.t) / (b.t - a.t)) : 1;
          const y = a.y + (b.y - a.y) * (b.hold ? u : smooth(u));
          return (y - start) / (end - start);
        },
        onComplete: () => { running = false; stop(); },
      });
    };

    // Wait until the entry choice is closed and the preloader is gone, then start after a short pause.
    // …and until the hero frames have loaded (auto-play running ahead of the download made it stutter), at most
    // FRAMES_MAX_WAIT after the page is otherwise ready.
    let pageReadyAt = 0;
    const ready = () => {
      if (document.body.classList.contains("entry-is-open") || document.querySelector(".preloader") || !lenisRef.current) { pageReadyAt = 0; return false; }
      pageReadyAt ||= performance.now();
      return heroFrameStatus.loaded >= heroFrameStatus.total || performance.now() - pageReadyAt > FRAMES_MAX_WAIT;
    };
    // Listen for user input only from here on, so the tap that closes the entry choice doesn't count.
    pollTimer = window.setInterval(() => {
      if (cancelled || !ready()) return;
      window.clearInterval(pollTimer);
      addListeners();
      startTimer = window.setTimeout(begin, AUTO_SCROLL_START_DELAY);
    }, 200);

    return stop;
  }, []);
  return null;
}

function TextReveal({ children }: { children: string }) {
  const textRef = useRef<HTMLParagraphElement>(null);
  const { scrollYProgress } = useScroll({ target: textRef, offset: ["start 0.88", "end 0.52"] });
  useMotionValueEvent(scrollYProgress, "change", (progress) => {
    const chars = textRef.current?.querySelectorAll<HTMLElement>("[data-char]");
    if (!chars) return;
    chars.forEach((char, index) => {
      const reveal = Math.max(0, Math.min(1, progress * (chars.length + 12) - index + 12));
      char.style.color = `color-mix(in srgb, var(--reveal-color) ${Math.round(reveal * 100)}%, var(--quiet-color))`;
      char.style.transform = `translateY(${(1 - reveal) * 8}px)`;
    });
  });
  const words = children.split(" ");
  let charIndex = 0;
  return (
    <p className="text-reveal" ref={textRef}>
      {words.map((word, wordIndex) => (
        <Fragment key={wordIndex}>
          <span className="text-reveal-word">{Array.from(word).map((char) => <span data-char key={charIndex++}>{char}</span>)}</span>
          {wordIndex < words.length - 1 && " "}
        </Fragment>
      ))}
    </p>
  );
}

/** Menu edit callbacks (Admin Umum + Owner, edit mode on): a row opens the editor instead of the dish popup. */
type MenuEditActions = {
  onEdit: (dish: Dish) => void; onAdd: (group?: string) => void; onMove: (dish: Dish, direction: -1 | 1) => void; busy: boolean;
  /** this tab itself (only when the tabs come from menu_categories): rename / hide / delete, move left / right */
  tab?: { onEdit: () => void; onMove: (direction: -1 | 1) => void; first: boolean; last: boolean };
};

const PencilIcon = () => <svg className="menu-pencil-icon" viewBox="0 0 24 24" aria-hidden="true"><path d="M4 20h4L19.5 8.5a2.1 2.1 0 0 0-3-3L5 17v3z" /><path d="m14.5 7.5 3 3" /></svg>;

function MenuPanel({ category, onOpen, edit }: { category: Category; onOpen: (index: number) => void; edit?: MenuEditActions }) {
  const groups = groupDishes(category.dishes);
  const hasGroups = groups.some((group) => group.label);
  let counter = 0;

  return (
    <div className={`menu-list-panel${edit ? " is-editing" : ""}`} data-nav-theme="light">
      <header className="menu-list-heading">
        <span className="menu-category-number">{category.number}</span>
        <div><span className="menu-list-subtitle">{category.subtitle}</span><h3>{category.title}</h3></div>
        <span className="menu-list-count">{pad(category.dishes.filter((dish) => !dish.hidden).length)} ITEMS</span>
      </header>
      {edit?.tab && (
        <div className="menu-tab-tools">
          <button type="button" onClick={edit.tab.onEdit}><PencilIcon />EDIT KATEGORI</button>
          {category.hidden && <b>KATEGORI DISEMBUNYIKAN</b>}
          <span>
            <button type="button" onClick={() => edit.tab!.onMove(-1)} disabled={edit.busy || edit.tab.first} aria-label={`Geser ${category.title} ke kiri`}>← GESER</button>
            <button type="button" onClick={() => edit.tab!.onMove(1)} disabled={edit.busy || edit.tab.last} aria-label={`Geser ${category.title} ke kanan`}>GESER →</button>
          </span>
        </div>
      )}
      {groups.map((group) => (
        <section className="menu-group" key={group.label ?? "all"} aria-label={group.label ?? category.title}>
          {group.label && <h4 className="menu-group-label"><span>{group.label}</span><small>{pad(group.items.length)}</small></h4>}
          <ol className="menu-list">
            {group.items.map((dish, position) => {
              counter += 1;
              const index = counter - 1;
              return (
                <li className={`menu-item-row${dish.hidden ? " is-hidden" : ""}`} key={dish.id ?? `${group.label ?? category.id}-${dish.name}`}>
                  <button type="button" className="menu-item-button" onClick={() => (edit ? edit.onEdit(dish) : onOpen(index))} aria-haspopup="dialog" aria-label={edit ? `Edit ${dish.name}` : `Lihat detail ${dish.name}`}>
                    <span className="menu-item-index">{pad(counter)}</span>
                    <span className="menu-item-copy">
                      <span className="menu-item-line"><strong>{dish.name}</strong><i className="menu-item-leader" aria-hidden="true" /><span className="menu-item-price">{dish.price === "SEASONAL" ? "Seasonal" : <><small>Rp</small>{dish.price}</>}</span></span>
                      {dish.detail && <small>{dish.detail}</small>}
                      {edit && (dish.hidden || dish.image) && <span className="menu-item-flags">{dish.hidden && <b>DISEMBUNYIKAN</b>}{dish.image && <em>FOTO</em>}</span>}
                    </span>
                    {edit && <span className="menu-item-edit" aria-hidden="true"><PencilIcon /></span>}
                  </button>
                  {edit && (
                    <span className="menu-item-move">
                      <button type="button" onClick={() => edit.onMove(dish, -1)} disabled={edit.busy || position === 0} aria-label={`Naikkan ${dish.name}`}>↑</button>
                      <button type="button" onClick={() => edit.onMove(dish, 1)} disabled={edit.busy || position === group.items.length - 1} aria-label={`Turunkan ${dish.name}`}>↓</button>
                    </span>
                  )}
                </li>
              );
            })}
          </ol>
          {edit && (group.label || !hasGroups) && <button type="button" className="menu-add-button" onClick={() => edit.onAdd(group.label)}>+ TAMBAH MENU{group.label ? ` DI ${group.label}` : ""}</button>}
        </section>
      ))}
      {edit && hasGroups && <button type="button" className="menu-add-button is-new-group" onClick={() => edit.onAdd()}>+ TAMBAH MENU DI GRUP BARU</button>}
    </div>
  );
}

/** Popup for one menu item: photo (or a numbered card when there is none yet), name, detail and price,
 *  with previous / next through the active category (buttons, ← → keys, swipe). */
function DishModal({ category, items, index, onStep, onClose }: { category: Category; items: { dish: Dish; group?: string }[]; index: number; onStep: (index: number) => void; onClose: () => void }) {
  const closeRef = useRef<HTMLButtonElement>(null);
  const touchX = useRef<number | null>(null);
  const { dish, group } = items[index];
  const total = items.length;
  const step = (delta: number) => onStep((index + delta + total) % total);
  useScrollLock(true);

  useEffect(() => {
    const trigger = document.activeElement as HTMLElement | null;
    document.body.classList.add("dish-is-open");
    closeRef.current?.focus({ preventScroll: true });
    return () => {
      document.body.classList.remove("dish-is-open");
      trigger?.focus?.({ preventScroll: true });
    };
  }, []);

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") onClose();
      else if (event.key === "ArrowRight") onStep((index + 1) % total);
      else if (event.key === "ArrowLeft") onStep((index - 1 + total) % total);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [index, total, onClose, onStep]);

  const seasonal = dish.price === "SEASONAL";
  return createPortal(
    <div className="dish-modal" role="dialog" aria-modal="true" aria-labelledby="dish-modal-title" data-lenis-prevent data-scroll-lock-allow onClick={onClose}>
      <article
        className={`dish-card${dish.image ? " has-photo" : ""}`}
        onClick={(event) => event.stopPropagation()}
        onTouchStart={(event) => { touchX.current = event.touches[0]?.clientX ?? null; }}
        onTouchEnd={(event) => {
          const start = touchX.current;
          const end = event.changedTouches[0]?.clientX;
          touchX.current = null;
          if (start !== null && end !== undefined && Math.abs(end - start) > 60) step(end < start ? 1 : -1);
        }}
      >
        <button ref={closeRef} type="button" className="dish-close" onClick={onClose} aria-label="Tutup">×</button>
        <figure key={`v-${index}`} className="dish-visual">
          {dish.image ? (
            <img src={dish.image} alt={dish.name} loading="eager" decoding="async" />
          ) : (
            <div className="dish-placeholder" aria-hidden="true">
              <span className="dish-placeholder-bean" />
              <b>{pad(index + 1)}</b>
              <small>{category.title.toUpperCase()}</small>
            </div>
          )}
        </figure>
        <div key={`i-${index}`} className="dish-info">
          <span className="dish-kicker">{category.number} / {category.title.toUpperCase()}{group && <em>{group}</em>}</span>
          <h3 id="dish-modal-title">{dish.name}</h3>
          {dish.detail && <p>{dish.detail}</p>}
          <div className="dish-price">
            <small>HARGA</small>
            <strong>{seasonal ? "Seasonal" : <><span>Rp</span>{dish.price}</>}</strong>
            {seasonal && <em>Mengikuti buah musiman, tanya kasir ya.</em>}
          </div>
          <p className="dish-note">Pesan langsung di kasir Coffe Loca · harga dapat berubah sewaktu-waktu.</p>
          <nav className="dish-nav" aria-label="Menu lain">
            <button type="button" onClick={() => step(-1)} aria-label="Menu sebelumnya"><i className="arrow-icon" aria-hidden="true" /></button>
            <span>{pad(index + 1)} / {pad(total)}</span>
            <button type="button" onClick={() => step(1)} aria-label="Menu berikutnya"><i className="arrow-icon" aria-hidden="true" /></button>
          </nav>
        </div>
      </article>
    </div>,
    document.body,
  );
}

function MenuSection() {
  const sectionRef = useRef<HTMLElement>(null);
  const panelRef = useRef<HTMLDivElement>(null);
  const tabRefs = useRef<(HTMLButtonElement | null)[]>([]);
  const [activeId, setActiveId] = useState<CategoryId>("comfort");
  // The built-in menu until public.menu_items has loaded ("db"). Admin Umum + Owner then get the pencil to edit it in
  // place (MenuEditor); hidden rows are only listed for them in edit mode.
  const [menu, setMenu] = useState<Record<CategoryId, Dish[]>>(builtInMenu);
  const [source, setSource] = useState<"built-in" | "db">("built-in");
  // Tabs: the built-in three until menu_categories has loaded ("db"); admins may then add / rename / hide / reorder them.
  const [tabDefs, setTabDefs] = useState<MenuTab[]>(builtInTabs);
  const [tabSource, setTabSource] = useState<"built-in" | "db">("built-in");
  const [canEdit, setCanEdit] = useState(false);
  const [editing, setEditing] = useState(false);
  const [editTarget, setEditTarget] = useState<MenuEditTarget | null>(null);
  const [categoryTarget, setCategoryTarget] = useState<{ tab?: MenuTab } | null>(null);
  const [editBusy, setEditBusy] = useState(false);
  const [editNote, setEditNote] = useState<{ tone: "ok" | "error"; text: string } | null>(null);
  const editable = editing && source === "db";
  // hidden tabs and dishes are only listed for admins in edit mode; numbers 01, 02… follow the shown order
  const tabs: Category[] = tabDefs.filter((tab) => editable || !tab.hidden).map((tab, index) => {
    const dishes = menu[tab.slug] ?? [];
    return { id: tab.slug, number: pad(index + 1), title: tab.title, subtitle: tab.subtitle ?? "", hidden: tab.hidden, dishes: editable ? dishes : dishes.filter((dish) => !dish.hidden) };
  });
  const active = tabs.find((category) => category.id === activeId) ?? tabs[0] ?? { id: "", number: "01", title: "Menu", subtitle: "", dishes: [] };
  const shownCount = (category: Category) => category.dishes.filter((dish) => !dish.hidden).length;
  // Dish popup: index into the active category's dishes in on-screen order (groups first, as numbered in the list)
  const [dishIndex, setDishIndex] = useState<number | null>(null);
  const orderedDishes = groupDishes(active.dishes).flatMap((group) => group.items.map((dish) => ({ dish, group: group.label })));

  // Whether this visitor may edit (Admin Umum + Owner): checked right away and again on every login/logout, so the
  // pencil never depends on scrolling or on a reload after signing in.
  useEffect(() => {
    let cancelled = false;
    const supabase = getSupabaseClient();
    const check = async () => {
      const { data: auth } = await supabase.auth.getSession();
      const userId = auth.session?.user.id;
      const { data: profile } = userId ? await supabase.from("profiles").select("role").eq("id", userId).maybeSingle() : { data: null };
      if (cancelled) return;
      const allowed = isAdminUp(profile?.role);
      setCanEdit(allowed);
      if (!allowed) setEditing(false);
    };
    check().catch(() => undefined);
    // Supabase calls must not run inside the auth callback itself (it holds the auth lock), hence the timeout.
    const { data: listener } = supabase.auth.onAuthStateChange((event) => {
      if (event === "SIGNED_IN" || event === "SIGNED_OUT") window.setTimeout(() => { check().catch(() => undefined); }, 0);
    });
    return () => {
      cancelled = true;
      listener.subscription.unsubscribe();
    };
  }, []);

  // Load the live menu once the section is getting close.
  useEffect(() => {
    const section = sectionRef.current;
    if (!section) return;
    let cancelled = false;
    const load = async () => {
      const loaded = await fetchMenu(getSupabaseClient());
      if (cancelled || !loaded) return;
      setMenu(loaded.menu);
      setSource("db");
      if (loaded.categories) { setTabDefs(loaded.categories.map(rowToTab)); setTabSource("db"); }
    };
    const observer = new IntersectionObserver((entries) => {
      if (!entries.some((entry) => entry.isIntersecting)) return;
      observer.disconnect();
      load().catch(() => undefined); // offline / table missing: keep the built-in menu
    }, { rootMargin: "1500px 0px" });
    observer.observe(section);
    return () => {
      cancelled = true;
      observer.disconnect();
    };
  }, []);

  function openEditor(dish?: Dish, group?: string) {
    setEditNote(null);
    const nextSortOrder = Math.max(0, ...(menu[active.id] ?? []).map((item) => item.sortOrder ?? 0)) + 10;
    setEditTarget({ section: active.id, sectionTitle: active.title, dish, category: group, nextSortOrder });
  }

  function applySaved(row: MenuItemRow) {
    setMenu((current) => {
      const next = { ...current };
      for (const id of Object.keys(next)) next[id] = next[id].filter((dish) => dish.id !== row.id);
      next[row.section] = [...(next[row.section] ?? []), rowToDish(row)].sort(byMenuOrder);
      return next;
    });
    setEditTarget(null);
    const movedTo = row.section !== active.id ? tabDefs.find((tab) => tab.slug === row.section)?.title : undefined;
    setEditNote({ tone: "ok", text: `"${row.name}" tersimpan${movedTo ? ` di kategori ${movedTo}` : ""}${row.is_active ? "" : " (disembunyikan dari pengunjung)"}.` });
  }

  function applyCategorySaved(row: MenuCategoryRow) {
    const created = !categoryTarget?.tab;
    setTabDefs((current) => [...current.filter((tab) => tab.dbId !== row.id), rowToTab(row)].sort(byTabOrder));
    setMenu((current) => (current[row.slug] ? current : { ...current, [row.slug]: [] }));
    setCategoryTarget(null);
    if (created) { setEditing(true); setDishIndex(null); setActiveId(row.slug); }
    setEditNote({ tone: "ok", text: created ? `Kategori "${row.title}" dibuat. Isi menunya dengan + TAMBAH MENU.` : `Kategori "${row.title}" tersimpan${row.is_active ? "" : " (disembunyikan dari pengunjung)"}.` });
  }

  function applyCategoryDeleted(slug: string) {
    setTabDefs((current) => current.filter((tab) => tab.slug !== slug));
    setCategoryTarget(null);
    if (activeId === slug) setActiveId(tabDefs.find((tab) => tab.slug !== slug)?.slug ?? "comfort");
    setEditNote({ tone: "ok", text: "Kategori dihapus." });
  }

  // ← / → on a tab: swap sort_order with its neighbour (shown right away, reloaded from the database if saving fails)
  async function moveCategory(direction: -1 | 1) {
    const ordered = [...tabDefs].sort(byTabOrder);
    const at = ordered.findIndex((tab) => tab.slug === active.id);
    const mine = ordered[at];
    const other = ordered[at + direction];
    if (!mine || !other || mine.dbId === undefined || other.dbId === undefined) return;
    const mineOrder = other.sortOrder === mine.sortOrder ? (mine.sortOrder ?? 0) + direction : other.sortOrder ?? 0;
    const otherOrder = mine.sortOrder ?? 0;
    setTabDefs((current) => current.map((tab) => (tab.dbId === mine.dbId ? { ...tab, sortOrder: mineOrder } : tab.dbId === other.dbId ? { ...tab, sortOrder: otherOrder } : tab)).sort(byTabOrder));
    setEditBusy(true);
    const supabase = getSupabaseClient();
    const results = await Promise.all([
      supabase.from("menu_categories").update({ sort_order: mineOrder }).eq("id", mine.dbId).select("id"),
      supabase.from("menu_categories").update({ sort_order: otherOrder }).eq("id", other.dbId).select("id"),
    ]);
    if (results.some((result) => result.error || !result.data?.length)) {
      const fresh = await fetchMenu(supabase).catch(() => null);
      if (fresh?.categories) setTabDefs(fresh.categories.map(rowToTab));
      setEditNote({ tone: "error", text: "Urutan kategori gagal disimpan. Coba lagi." });
    }
    setEditBusy(false);
  }

  function applyDeleted(id: number) {
    setMenu((current) => Object.fromEntries(Object.entries(current).map(([key, dishes]) => [key, dishes.filter((dish) => dish.id !== id)])) as Record<CategoryId, Dish[]>);
    setEditTarget(null);
    setEditNote({ tone: "ok", text: "Menu dihapus." });
  }

  // ↑ / ↓ inside a group: swap sort_order with the neighbour (shown right away, reloaded from the database if saving fails)
  async function move(dish: Dish, direction: -1 | 1) {
    const group = menu[active.id].filter((item) => (item.category ?? "") === (dish.category ?? ""));
    const other = group[group.findIndex((item) => item.id === dish.id) + direction];
    if (!other || dish.id === undefined || other.id === undefined) return;
    const mine = other.sortOrder === dish.sortOrder ? (dish.sortOrder ?? 0) + direction : other.sortOrder ?? 0;
    const theirs = dish.sortOrder ?? 0;
    setMenu((current) => ({ ...current, [active.id]: current[active.id].map((item) => (item.id === dish.id ? { ...item, sortOrder: mine } : item.id === other.id ? { ...item, sortOrder: theirs } : item)).sort(byMenuOrder) }));
    setEditBusy(true);
    const supabase = getSupabaseClient();
    const results = await Promise.all([
      supabase.from("menu_items").update({ sort_order: mine }).eq("id", dish.id).select("id"),
      supabase.from("menu_items").update({ sort_order: theirs }).eq("id", other.id).select("id"),
    ]);
    if (results.some((result) => result.error || !result.data?.length)) {
      const fresh = await fetchMenu(supabase).catch(() => null);
      if (fresh) setMenu(fresh.menu);
      setEditNote({ tone: "error", text: "Urutan gagal disimpan. Coba lagi." });
    }
    setEditBusy(false);
  }

  useEffect(() => {
    gsap.registerPlugin(ScrollTrigger);
    const section = sectionRef.current;
    if (!section || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const context = gsap.context(() => {
      const intro = gsap.timeline({
        scrollTrigger: { trigger: section, start: "top 76%", once: true },
      });
      intro
        .from(".menu-kicker", { autoAlpha: 0, y: 14, duration: 0.45, ease: "power2.out" })
        .from(".menu-heading", { autoAlpha: 0, y: 22, duration: 0.58, ease: "power3.out" }, "-=0.2")
        .from(".menu-category-tabs", { autoAlpha: 0, y: 16, duration: 0.5, ease: "power3.out" }, "-=0.2")
        .from(".menu-list-panel", { autoAlpha: 0, y: 24, duration: 0.62, ease: "power3.out" }, "-=0.16");
    }, section);
    return () => context.revert();
  }, []);

  useEffect(() => {
    gsap.registerPlugin(ScrollTrigger);
    const section = sectionRef.current;
    if (!section || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const context = gsap.context(() => {
      gsap.set(".menu-item-row", { autoAlpha: 0, y: 12 });
      ScrollTrigger.batch(".menu-item-row", {
        start: "top 92%",
        once: true,
        batchMax: 6,
        onEnter: (rows) => gsap.to(rows, { autoAlpha: 1, y: 0, duration: 0.38, stagger: 0.05, ease: "power3.out", overwrite: "auto" }),
      });
      ScrollTrigger.refresh();
    }, section);
    return () => context.revert();
    // `source`: the live menu replaces the built-in rows (new nodes), so they get the same entrance
  }, [activeId, source]);

  function select(id: CategoryId) {
    if (id === activeId) return;
    setDishIndex(null);
    setActiveId(id);
    const panel = panelRef.current;
    if (!panel) return;
    const offset = window.matchMedia("(max-width: 760px)").matches ? 150 : 110;
    const top = panel.getBoundingClientRect().top;
    if (top < offset) window.scrollTo({ top: top + window.scrollY - offset, behavior: "smooth" });
  }

  function onTabKey(event: ReactKeyboardEvent<HTMLButtonElement>, index: number) {
    const keys: Record<string, number> = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 };
    let next = index;
    if (event.key in keys) next = (index + keys[event.key] + tabs.length) % tabs.length;
    else if (event.key === "Home") next = 0;
    else if (event.key === "End") next = tabs.length - 1;
    else return;
    event.preventDefault();
    select(tabs[next].id);
    tabRefs.current[next]?.focus();
  }

  return (
    <section ref={sectionRef} className="menu-section section-pad" id="menu" aria-labelledby="menu-title">
      <div className="section-kicker section-kicker-dark menu-kicker"><span>BUKU MENU COFFE LOCA</span><span>MAKAN ENAK, JEDA LEBIH LAMA</span></div>
      <div className="menu-heading">
        <div><span className="eyebrow"><i /> #YOURDAILYCOMFORTFOOD</span><h2 id="menu-title">Makan Apa<br /><em>Hari Ini ?</em></h2></div>
        <p>Good Coffee, Comfort food &amp; Cemilan yang asik untuk menemani keseharianmu.</p>
      </div>
      {canEdit && (
        <div className={`menu-admin-bar${editing ? " is-on" : ""}${editNote?.tone === "error" ? " is-error" : ""}`}>
          <div className="menu-admin-actions">
            <button type="button" className="menu-edit-toggle" aria-pressed={editing} onClick={() => { setEditing((value) => !value); setEditNote(null); setDishIndex(null); }}><PencilIcon />{editing ? "SELESAI EDIT" : "EDIT MENU"}</button>
            <button type="button" className="menu-admin-add" disabled={source !== "db"} onClick={() => { setEditing(true); setDishIndex(null); openEditor(); }}>+ ADD MENU</button>
            <button type="button" className="menu-admin-add" disabled={tabSource !== "db"} onClick={() => { setEditing(true); setDishIndex(null); setEditNote(null); setCategoryTarget({}); }}>+ ADD KATEGORI</button>
          </div>
          <p aria-live="polite">
            {source !== "db" ? "Menu masih versi bawaan: jalankan supabase/menu.sql di Supabase dulu, lalu refresh, supaya bisa diedit."
              : !editing ? "Mode admin: ubah menu & kategori lewat EDIT MENU, atau langsung tambah menu / kategori baru."
              : editNote?.text ?? (tabSource !== "db"
                ? "Klik menu untuk ubah nama, harga & foto. Untuk menambah / mengubah kategori, jalankan supabase/menu-categories.sql dulu."
                : "Klik menu untuk ubah nama, harga & foto · + untuk menambah · ↑↓ urutan menu · EDIT KATEGORI / GESER untuk tab. Perubahan langsung tampil untuk semua pengunjung.")}
          </p>
        </div>
      )}
      <div className="menu-category-tabs" role="tablist" aria-label="Kategori menu">
        {tabs.map((category, index) => {
          const selected = category.id === activeId;
          return (
            <button
              key={category.id}
              ref={(node) => { tabRefs.current[index] = node; }}
              className={`${selected ? "is-active" : ""}${category.hidden ? " is-hidden" : ""}`}
              id={`menu-tab-${category.id}`}
              role="tab"
              type="button"
              aria-selected={selected}
              aria-controls="menu-panel"
              tabIndex={selected ? 0 : -1}
              onClick={() => select(category.id)}
              onKeyDown={(event) => onTabKey(event, index)}
            >
              <span className="menu-tab-number">{category.number}</span>
              <span className="menu-tab-copy"><strong>{category.title}</strong><small>{category.hidden ? "DISEMBUNYIKAN" : category.subtitle}</small></span>
              <span className="menu-tab-count">{pad(shownCount(category))}</span>
            </button>
          );
        })}
      </div>
      <div ref={panelRef} className="menu-list-grid" id="menu-panel" role="tabpanel" aria-labelledby={`menu-tab-${active.id}`} tabIndex={0}>
        <MenuPanel
          key={active.id}
          category={active}
          onOpen={setDishIndex}
          edit={editable ? {
            onEdit: (dish) => openEditor(dish), onAdd: (group) => openEditor(undefined, group), onMove: move, busy: editBusy,
            tab: tabSource === "db" ? { onEdit: () => { setEditNote(null); setCategoryTarget({ tab: tabDefs.find((tab) => tab.slug === active.id) }); }, onMove: moveCategory, first: tabs[0]?.id === active.id, last: tabs[tabs.length - 1]?.id === active.id } : undefined,
          } : undefined}
        />
      </div>
      <div className="menu-footnote"><span>{pad(shownCount(active))} PILIHAN UNTUK DINIKMATI</span><span>HARGA DAPAT BERUBAH SEWAKTU-WAKTU</span></div>
      {dishIndex !== null && !editable && orderedDishes[dishIndex] && (
        <DishModal category={active} items={orderedDishes} index={dishIndex} onStep={setDishIndex} onClose={() => setDishIndex(null)} />
      )}
      {editTarget && (
        <MenuEditor
          target={editTarget}
          groups={Array.from(new Set((menu[editTarget.section] ?? []).flatMap((dish) => (dish.category ? [dish.category] : []))))}
          tabs={tabDefs}
          onClose={() => setEditTarget(null)}
          onSaved={applySaved}
          onDeleted={applyDeleted}
        />
      )}
      {categoryTarget && (
        <MenuCategoryEditor
          tab={categoryTarget.tab}
          dishCount={categoryTarget.tab ? (menu[categoryTarget.tab.slug]?.length ?? 0) : 0}
          takenSlugs={tabDefs.map((tab) => tab.slug)}
          nextSortOrder={Math.max(0, ...tabDefs.map((tab) => tab.sortOrder ?? 0)) + 10}
          onClose={() => setCategoryTarget(null)}
          onSaved={applyCategorySaved}
          onDeleted={applyCategoryDeleted}
        />
      )}
    </section>
  );
}

type MonthPromo = Pick<Promo, "id" | "title" | "detail" | "badge" | "valid_until" | "claim_uses">;
type MonthReward = Pick<Reward, "id" | "title" | "detail" | "stamps_cost" | "image_url">;
type MonthEvent = Pick<CafeEvent, "id" | "title" | "detail" | "event_date" | "time_text">;
type MonthData = { promos: MonthPromo[]; rewards: MonthReward[]; events: MonthEvent[] };
/** Items shown per board; the rest are behind the board's link (member card / store EVENT tab). */
const MONTH_BOARD_LIMIT = 3;
/** Stamps inked on the sample stamp card. */
const MONTH_SAMPLE_STAMPS = 7;

const MONTH_ICONS = {
  promo: <><path d="M4 7.5h16V10a2 2 0 0 0 0 4v2.5H4V14a2 2 0 0 0 0-4z" /><path d="M14.5 7.5v9" strokeDasharray="1.6 2.2" /></>,
  reward: <><rect x="4" y="10" width="16" height="10" rx="1.6" /><path d="M3 7h18v3H3zM12 7v13" /><path d="M12 7c-1.4-2.8-5-3.4-5-1.2C7 7 9.6 7 12 7zm0 0c1.4-2.8 5-3.4 5-1.2C17 7 14.4 7 12 7z" /></>,
  event: <><rect x="4" y="5.5" width="16" height="14.5" rx="2" /><path d="M4 10h16M8.5 3.5v4M15.5 3.5v4" /><path d="M8.5 14h2M13.5 14h2M8.5 17h2" /></>,
};

/** Adds `is-in` to the element the first time it is at least `threshold` visible (one-shot reveal animations). */
function useSeenOnce<T extends HTMLElement>(threshold = 0.2) {
  const ref = useRef<T>(null);
  const [seen, setSeen] = useState(false);
  useEffect(() => {
    const element = ref.current;
    if (!element || seen) return;
    const observer = new IntersectionObserver((entries) => {
      if (entries.some((entry) => entry.isIntersecting)) { setSeen(true); observer.disconnect(); }
    }, { threshold });
    observer.observe(element);
    return () => observer.disconnect();
  }, [seen, threshold]);
  return [ref, seen] as const;
}

function MonthBoard({ number, icon, title, items, empty, more, children }: { number: string; icon: keyof typeof MONTH_ICONS; title: string; items: unknown[] | null; empty: string; more: { href: string; label: string }; children: React.ReactNode }) {
  const hidden = items ? items.length - MONTH_BOARD_LIMIT : 0;
  return (
    <li className={`month-board month-board-${icon}`}>
      <div className="month-board-head">
        <span className="month-board-icon" aria-hidden="true"><svg viewBox="0 0 24 24">{MONTH_ICONS[icon]}</svg></span>
        <span className="month-board-num">{number}</span>
        <i className="ritual-dot" aria-hidden="true" />
      </div>
      <h3>{title}</h3>
      {items === null ? (
        <div className="month-board-loading" aria-hidden="true"><i /><i /></div>
      ) : items.length === 0 ? (
        <p className="month-board-empty">{empty}</p>
      ) : (
        <ul className="month-board-list">{children}</ul>
      )}
      <a className="month-board-more" href={more.href}>{more.label}{hidden > 0 ? ` (+${hidden})` : ""} <i className="arrow-icon" aria-hidden="true" /></a>
    </li>
  );
}

/** "What Is Happening This Month" (#this-month, target of the hero's THIS MONTH EVENT button).
 *  - Member card invite: the same two card faces as the member page (components/MemberCardFaces) with sample data;
 *    the sample QR opens the login page, and the stamps get inked one by one when the cards come into view.
 *  - Three boards with the same data as the member card page (/profile): this month's promos, the reward showcase and
 *    this month's events, managed by staff in the admin panel. Anonymous visitors may read the active rows
 *    (supabase/home-this-month.sql, events-page.sql); the queries start once the section is near the viewport so they
 *    never compete with the hero. */
function MonthSection() {
  const sectionRef = useRef<HTMLElement>(null);
  const [cardsRef, cardsIn] = useSeenOnce<HTMLDivElement>(0.35);
  const [boardsRef, boardsIn] = useSeenOnce<HTMLOListElement>(0.12);
  const [data, setData] = useState<MonthData | null>(null);
  const [signedIn, setSignedIn] = useState(false);
  // client-only (the page is prerendered at build time): this month's name and the login URL for the sample QR
  const [monthLabel, setMonthLabel] = useState("");
  const [loginUrl, setLoginUrl] = useState("");

  useEffect(() => {
    setMonthLabel(new Date().toLocaleDateString("id-ID", { month: "long", year: "numeric", timeZone: "Asia/Jakarta" }).toUpperCase());
    setLoginUrl(`${window.location.origin}/login`);
    const section = sectionRef.current;
    if (!section) return;
    let cancelled = false;
    const load = async () => {
      const supabase = getSupabaseClient();
      const today = todayWib();
      const [session, promoRes, rewardRes, eventRes] = await Promise.all([
        supabase.auth.getSession(),
        supabase.from("promos").select("id, title, detail, badge, valid_until, claim_uses").eq("is_active", true).or(`valid_until.is.null,valid_until.gte.${today}`).order("created_at", { ascending: false }),
        supabase.from("rewards").select("id, title, detail, stamps_cost, image_url").eq("is_active", true).order("stamps_cost", { ascending: true }).order("id", { ascending: true }),
        supabase.from("events").select("id, title, detail, event_date, time_text").eq("is_active", true).gte("event_date", today).lte("event_date", monthBounds(today).end).order("event_date", { ascending: true }),
      ]);
      if (cancelled) return;
      setSignedIn(Boolean(session.data.session));
      // a failed query (offline, table not migrated) just shows that board's empty text
      setData({ promos: promoRes.data ?? [], rewards: rewardRes.data ?? [], events: eventRes.data ?? [] });
    };
    const observer = new IntersectionObserver((entries) => {
      if (!entries.some((entry) => entry.isIntersecting)) return;
      observer.disconnect();
      load().catch(() => { if (!cancelled) setData({ promos: [], rewards: [], events: [] }); });
    }, { rootMargin: "800px 0px" });
    observer.observe(section);
    return () => {
      cancelled = true;
      observer.disconnect();
    };
  }, []);

  const memberHref = signedIn ? "/profile" : "/login";
  const promos = data?.promos ?? null;
  const rewards = data?.rewards ?? null;
  const events = data?.events ?? null;
  const socials = [
    { label: "INSTAGRAM", note: "IKUTI KAMI", href: SITE.instagram },
    { label: "TIKTOK", note: "TONTON KESERUANNYA", href: SITE.tiktok },
    { label: "WHATSAPP", note: "CHAT KAMI", href: `https://wa.me/${SITE.whatsapp}` },
    { label: "GRABFOOD", note: "PESAN ANTAR", href: SITE.grabFoodUrl },
  ];

  return (
    <section ref={sectionRef} className="month-section section-pad" id="this-month" data-nav-theme="light" aria-labelledby="month-title">
      <header className="month-top">
        <h2 id="month-title">What Is Happening This Month</h2>
        {monthLabel && <span className="month-pill"><i aria-hidden="true" />{monthLabel}</span>}
      </header>

      <div ref={cardsRef} className={`month-member${cardsIn ? " is-in" : ""}`}>
        <a className="month-cards" href={memberHref} aria-label={signedIn ? "Lihat kartu member kamu" : "Daftar atau login untuk kartu member virtual"}>
          <span className="month-cards-glow" aria-hidden="true" />
          <div className="member-card month-mc month-mc-front" aria-hidden="true">
            <MemberCardFront
              name="NAMA KAMU"
              number="LOCA · 0000 0000"
              tier="MEMBER"
              since="SCAN DI KASIR"
              qr={<span className="mc-qr month-mc-qr">{loginUrl ? <QRCodeSVG value={loginUrl} size={112} bgColor="#ffffff" fgColor="#141414" level="M" /> : <svg viewBox="0 0 112 112" />}</span>}
            />
          </div>
          <div className="member-card month-mc month-mc-back" aria-hidden="true">
            <MemberCardBack stamps={MONTH_SAMPLE_STAMPS} label="Contoh kartu stamp" />
          </div>
        </a>
        <div className="month-member-copy">
          <span className="month-eyebrow">KARTU MEMBER VIRTUAL</span>
          <p>Dapatkan kartu member virtualmu dan dapatkan banyak promo menarik, juga update-update event di toko</p>
          <a className="month-click" href={memberHref}>{signedIn ? "LIHAT KARTU MEMBER" : "CLICK HERE"} <i className="arrow-icon" aria-hidden="true" /></a>
        </div>
      </div>

      <ol ref={boardsRef} className={`month-boards${boardsIn ? " is-in" : ""}`}>
        <MonthBoard number="01" icon="promo" title="This Month Promo" items={promos} empty="Promo bulan ini segera hadir." more={{ href: memberHref, label: "KLAIM DI KARTU MEMBER" }}>
          {promos?.slice(0, MONTH_BOARD_LIMIT).map((promo) => (
            <li key={promo.id} className="month-promo">
              <strong>{promo.title}</strong>
              {promo.badge && <b className="month-badge">{promo.badge}</b>}
              {promo.detail && <small>{promo.detail}</small>}
              <em>{promo.valid_until ? `s/d ${formatDateId(promo.valid_until)} · ` : ""}bisa dipakai {promo.claim_uses}x</em>
            </li>
          ))}
        </MonthBoard>
        <MonthBoard number="02" icon="reward" title="Etalase Redeem Hadiah" items={rewards} empty="Etalase hadiah segera diisi." more={{ href: memberHref, label: "TUKAR STAMP-MU" }}>
          {rewards?.slice(0, MONTH_BOARD_LIMIT).map((reward) => (
            <li key={reward.id} className="month-reward">
              {reward.image_url ? <img src={reward.image_url} alt="" width={64} height={64} loading="lazy" decoding="async" /> : <span className="month-reward-ph" aria-hidden="true" />}
              <div><strong>{reward.title}</strong>{reward.detail && <small>{reward.detail}</small>}</div>
              <b className="month-cost"><span>{reward.stamps_cost}</span>STAMP</b>
            </li>
          ))}
        </MonthBoard>
        <MonthBoard number="03" icon="event" title="This Month Event" items={events} empty="Belum ada acara bulan ini. Pantau terus, ya!" more={{ href: "/store?tab=event", label: "LIHAT SEMUA EVENT" }}>
          {events?.slice(0, MONTH_BOARD_LIMIT).map((event) => {
            const date = new Date(`${event.event_date}T00:00:00`);
            return (
              <li key={event.id} className="month-event">
                <time dateTime={event.event_date}><b>{date.getDate()}</b>{date.toLocaleDateString("id-ID", { month: "short" }).toUpperCase()}</time>
                <div><strong>{event.title}</strong>{event.time_text && <em>{event.time_text}</em>}{event.detail && <small>{event.detail}</small>}</div>
              </li>
            );
          })}
        </MonthBoard>
      </ol>

      <nav className="month-socials" aria-label="Coffee Loca di media sosial dan GrabFood">
        {socials.map((social) => (
          <a key={social.label} href={social.href} target="_blank" rel="noreferrer">
            <small>{social.note}</small>
            <span>{social.label} <i className="arrow-icon" aria-hidden="true" /></span>
          </a>
        ))}
      </nav>
    </section>
  );
}

function SiteFooter() {
  return (
    <footer className="site-footer">
      <div className="footer-main">
        <div className="footer-brand">
          <Wordmark href="/" label="Coffe Loca, kembali ke menu pilihan" onClick={openChooser} />
          <p>Kopi yang baik, teman yang baik, dan jeda kecil untuk dinikmati pelan-pelan.</p>
        </div>
        <nav className="footer-col" aria-label="Navigasi footer">
          <span className="footer-label">JELAJAHI</span>
          {menuItems.map((item) => <a key={item.href} href={item.href}>{item.title}</a>)}
        </nav>
        <div className="footer-col">
          <span className="footer-label">KUNJUNGI</span>
          <address>{SITE.addressLine}<br />{SITE.addressCity}</address>
          <span className="footer-hours">Buka {SITE.hours.open} – {SITE.hours.close} WIB</span>
          <a href={SITE.mapsUrl} target="_blank" rel="noreferrer">Google Maps <i className="arrow-icon" aria-hidden="true" /></a>
        </div>
        <div className="footer-col">
          <span className="footer-label">SAPA KAMI</span>
          <a href={`https://wa.me/${SITE.footerWhatsapp}`} target="_blank" rel="noreferrer">WhatsApp <i className="arrow-icon" aria-hidden="true" /></a>
          <a href={SITE.instagram} target="_blank" rel="noreferrer">Instagram <i className="arrow-icon" aria-hidden="true" /></a>
          <a href={SITE.tiktok} target="_blank" rel="noreferrer">TikTok <i className="arrow-icon" aria-hidden="true" /></a>
          <a href="/store">LOCAMART <i className="arrow-icon" aria-hidden="true" /></a>
          <a href={SITE.grabFoodUrl} target="_blank" rel="noreferrer">GrabFood <i className="arrow-icon" aria-hidden="true" /></a>
        </div>
      </div>
      <div className="footer-word" aria-hidden="true">Take it easy.</div>
      <div className="footer-bottom"><span>© COFFE LOCA 2026 — GOOD COFFEE, GOOD COMPANY.</span><span>MADE WITH CARE <i>✳</i> MEDAN</span><a href="#beranda" className="back-top">BACK TO TOP <i className="arrow-icon arrow-up" aria-hidden="true" /></a></div>
    </footer>
  );
}

export default function Home() {
  const aboutRef = useRef<HTMLElement>(null);

  useEffect(() => {
    gsap.registerPlugin(ScrollTrigger);
    const section = aboutRef.current;
    if (!section || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const context = gsap.context(() => {
      const intro = gsap.timeline({
        scrollTrigger: { trigger: section, start: "top 72%", once: true },
      });
      intro
        .from(".about-section > .section-kicker span", { autoAlpha: 0, y: 12, duration: 0.45, stagger: 0.1, ease: "power2.out" })
        .from(".about-heading > *", { autoAlpha: 0, y: 24, duration: 0.65, stagger: 0.12, ease: "power3.out" }, "-=0.12")
        .from(".about-text > .underlined-link", { autoAlpha: 0, y: 12, duration: 0.45, ease: "power2.out" }, "-=0.28");
      gsap.from(".about-rituals > li", {
        autoAlpha: 0,
        y: 16,
        duration: 0.5,
        stagger: 0.12,
        ease: "power2.out",
        scrollTrigger: { trigger: ".about-rituals", start: "top 88%", once: true },
      });
      gsap.to(".about-scribble", {
        y: -18,
        rotate: 4,
        ease: "none",
        scrollTrigger: { trigger: section, start: "top bottom", end: "bottom top", scrub: 1.4 },
      });
    }, section);
    return () => context.revert();
  }, []);

  return (
    <>
      <SmoothScroll />
      <HeroAutoScroll />
      <EntryChoice />
      <Navigation />
      <main>
        <SequenceScroll />
        <div className="story-world relative z-10 -mt-[100vh]">
          <section ref={aboutRef} className="about-section section-pad" id="cerita" data-nav-theme="light" aria-labelledby="about-title">
            <div className="section-kicker"><span>01 / AWAL CERITA</span><span>DIBUAT UNTUK DINIKMATI PELAN-PELAN</span></div>
            <div className="about-layout">
              <div className="about-heading"><span className="eyebrow"><i /> HALO, KAMU.</span><h2 id="about-title">Kopi enak.<br /><em>Hari yang baik.</em></h2><div className="about-scribble-wrap"><div className="about-scribble" aria-hidden="true"><svg viewBox="0 0 180 90"><path d="M4 71C42 7 112 3 176 38M35 86C74 41 124 34 170 52" fill="none" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round"/><path d="m149 27 28 11-23 17" fill="none" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" strokeLinejoin="round"/></svg><span>take it easy</span></div></div></div>
              <div className="about-text">
                <TextReveal>Kami percaya hal sederhana bisa membuat hari terasa lebih baik. Secangkir kopi yang diracik dengan teliti. Sudut nyaman untuk menarik napas. Dan waktu yang tidak perlu diburu-buru.</TextReveal>
                <a className="underlined-link" href="#menu">LIHAT YANG KAMI SAJIKAN <span className="arrow-icon" aria-hidden="true" /></a>
              </div>
            </div>
            <ol className="about-rituals" aria-label="Hal sederhana di Coffe Loca">
              <li><span>01</span><strong>Kopi yang diracik dengan teliti</strong><small>Biji pilihan, takaran yang pas, disajikan hangat.</small><i className="ritual-dot" /></li>
              <li><span>02</span><strong>Waktu untuk menarik napas</strong><small>Sudut tenang untuk kerja, baca, atau sekadar diam.</small><i className="ritual-dot" /></li>
              <li><span>03</span><strong>Ruang untuk berbagi cerita</strong><small>Boardgame, obrolan panjang, dan teman yang baik.</small><i className="ritual-dot" /></li>
            </ol>
          </section>

          {/* Target of the hero's "THIS MONTH EVENT" button */}
          <MonthSection />

          <MenuSection />

          <SiteFooter />
        </div>
      </main>
    </>
  );
}
