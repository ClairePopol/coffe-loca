"use client";

import Lenis from "lenis";
import { useEffect } from "react";
import { lenisRef } from "@/lib/lenis";

/** Smooth wheel scrolling for /store (same feel as the Coffee home). Paused while the fullscreen menu is open;
 *  overlays that scroll on their own carry data-lenis-prevent. Off for visitors who prefer reduced motion. */
export default function StoreSmoothScroll() {
  useEffect(() => {
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const lenis = new Lenis({ lerp: 0.085, wheelMultiplier: 0.88, anchors: { offset: -70 }, autoRaf: true });
    lenisRef.current = lenis;
    const syncLock = () => (document.body.classList.contains("menu-is-open") ? lenis.stop() : lenis.start());
    syncLock();
    const observer = new MutationObserver(syncLock);
    observer.observe(document.body, { attributes: true, attributeFilter: ["class"] });
    return () => {
      observer.disconnect();
      lenisRef.current = null;
      lenis.destroy();
    };
  }, []);
  return null;
}
