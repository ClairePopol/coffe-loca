"use client";

import { useEffect, useRef, useState } from "react";
import type { DayPeriod } from "@/lib/dayPeriod";

/** A limb: red outline under a white stroke so it reads on the white card, the sky and the dark theme alike. */
function Limb({ d }: { d: string }) {
  return <><path d={d} fill="none" stroke="#ec321e" strokeWidth="10" strokeLinecap="round" strokeLinejoin="round" /><path d={d} fill="none" stroke="#fff" strokeWidth="6" strokeLinecap="round" strokeLinejoin="round" /></>;
}

/** A small heart path centred on 0,0 (person viewBox units). */
const HEART = "M0 60C-30 30-90 0-90-45-90-80-60-100-35-100-15-100 0-85 0-70 0-85 15-100 35-100 60-100 90-80 90-45 90 0 30 30 0 60Z";

/**
 * The barista (LocaPerson artwork) rigged from five layers cut out of the drawing: both legs, the torso, the
 * pouring hands (pitcher + cup) and the pin head, so it can shift its weight, tap a foot, tilt the pitcher and
 * bob its head. Pagi pours a latte; siang grooves with an iced coffee. Coordinates are in the artwork's pixel
 * space (2312 x 8181); every layer image covers the full canvas.
 */
function LocaPerson() {
  const layer = (name: string) => <image href={`/loca-person-${name}.webp`} x="0" y="0" width="2312" height="8181" />;
  return (
    <svg className="lp-svg" viewBox="0 0 2312 8181">
      <defs><filter id="lp-blur" x="-50%" y="-50%" width="200%" height="200%"><feGaussianBlur stdDeviation="45" /></filter></defs>
      <ellipse className="lp-shadow" cx="1200" cy="8080" rx="820" ry="120" fill="#3a0a06" opacity=".34" filter="url(#lp-blur)" />
      <g className="lp-all">
        <g className="lp-leg-r">{layer("leg-r")}</g>
        <g className="lp-leg-l">{layer("leg-l")}</g>
        <g className="lp-torso">
          {layer("torso")}
          <g className="lp-pour">
            {layer("pour")}
            <path className="lp-stream" d="M2128 2430Q2112 2490 2084 2560" fill="none" stroke="#fffaf0" strokeWidth="46" strokeLinecap="round" />
            <ellipse className="lp-art" cx="2070" cy="2590" rx="70" ry="34" fill="#fffaf0" />
            <g className="lp-ice" stroke="#5aa9d6" strokeWidth="10">
              <rect className="lp-cube c1" x="2120" y="2440" width="90" height="80" rx="16" fill="#e8f7ff" />
              <rect className="lp-cube c2" x="2040" y="2500" width="76" height="70" rx="14" fill="#d6f0ff" />
            </g>
            <g className="lp-drops" fill="#bfe6ff">
              <path className="lp-drop d1" d="M2250 2560q-22 34 0 50 22-16 0-50z" /><path className="lp-drop d2" d="M2215 2640q-18 28 0 41 18-13 0-41z" />
            </g>
            <g className="lp-steam" fill="none" stroke="#fff" strokeWidth="34" strokeLinecap="round">
              <path d="M2210 2420q-60-80 0-160t0-160" /><path d="M2290 2460q-60-80 0-160t0-160" />
            </g>
          </g>
          <g className="lp-head">
            {layer("head")}
            <g className="lp-cap" stroke="#1a0d06" strokeWidth="16" strokeLinejoin="round">
              <path d="M1560 300Q1830 250 2080 380Q1900 440 1640 410Z" fill="#fff4dc" />
              <path d="M860 400Q860 -120 1330 -120Q1800 -110 1800 330Q1320 210 860 400Z" fill="#4a2414" />
              <path d="M880 330Q1320 150 1795 265" fill="none" stroke="#fff4dc" strokeWidth="44" />
              <circle cx="1330" cy="-118" r="44" fill="#ec321e" />
            </g>
            <path className="lp-sweat" d="M1840 470q-40 70 0 100 40-30 0-100z" fill="#bfe6ff" stroke="#5aa9d6" strokeWidth="10" />
          </g>
        </g>
        <g className="lp-hearts" fill="#ff5a5f">
          <path className="lp-heart h1" d={HEART} /><path className="lp-heart h2" d={HEART} />
        </g>
        <g className="lp-notes" fill="#7a1519" fontSize="300" fontWeight="800"><text className="lp-note n1" x="0" y="0">♪</text><text className="lp-note n2" x="0" y="0">♫</text></g>
      </g>
    </svg>
  );
}

/** The night fan of cards: Loki holds them facing himself, so the viewer sees the card backs. */
const RIFT = [0, 1, 2, 3];

const SAYS: Record<DayPeriod, string> = {
  pagi: "Pagi! Ngopi dulu yuk ☕",
  siang: "Siang-siang enaknya es kopi susu 🧊",
  sore: "Sore-sore main mahjong sambil ngopi di Loca",
  malam: "Begadang main Riftbound, kopinya jangan lupa ☕",
};

/**
 * Loki, the Loca pin mascot (the solid red logo pin with the white coffee bean, no face). One character all day long: same pin, a different outfit and action per time of day
 * (morning coffee, noon laptop, evening mahjong, night card game). Accessories cross-fade and the bird
 * hops whenever the period changes.
 */
export default function LocaMascot({ period }: { period: DayPeriod }) {
  const ref = useRef<HTMLDivElement>(null);
  const first = useRef(true);
  // The bubble only pops up briefly (on load and whenever the period changes) so it never sits on top of the sign.
  const [talking, setTalking] = useState(false);

  useEffect(() => {
    const el = ref.current;
    if (el && !first.current) {
      el.classList.remove("is-hop");
      void el.offsetWidth;
      el.classList.add("is-hop");
    }
    // On first load wait for the drop-in entrance to land before talking.
    const delay = first.current ? 2300 : 0;
    first.current = false;
    let hide = 0;
    const show = window.setTimeout(() => {
      setTalking(true);
      hide = window.setTimeout(() => setTalking(false), 4200);
    }, delay);
    return () => { window.clearTimeout(show); window.clearTimeout(hide); };
  }, [period]);

  const person = period === "pagi" || period === "siang";

  return (
    <div className={`loki${person ? " is-person" : ""}`} data-mood={period} aria-hidden="true">
      <div className={`loki-bubble${talking ? " is-show" : ""}`}>
        {(Object.keys(SAYS) as DayPeriod[]).map((key) => <span key={key} className={key === period ? "is-on" : ""}>{SAYS[key]}</span>)}
      </div>
      <div className="loki-hop" ref={ref}>
        <span className="loki-note">♪</span>
        <span className="loki-zzz z1">z</span><span className="loki-zzz z2">Z</span>
        {person ? <LocaPerson /> : <svg className="loki-svg" viewBox="-14 -14 168 208">
          <defs><radialGradient id="loki-back"><stop offset="0" stopColor="#1f4f8f" /><stop offset="1" stopColor="#0d1830" /></radialGradient><linearGradient id="loki-bf" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stopColor="#3a2f8f" /><stop offset=".55" stopColor="#2b6fd6" /><stop offset="1" stopColor="#d9b45a" /></linearGradient></defs>
          <ellipse className="loki-shadow" cx="70" cy="183" rx="36" ry="5.5" fill="#000" opacity=".22" />
          <g className="loki-squat-legs">
            <Limb d="M60 156L42 162L48 172" /><Limb d="M80 156L98 162L92 172" />
            <g fill="#fff" stroke="#ec321e" strokeWidth="2.4"><ellipse cx="46" cy="176" rx="10" ry="5" /><ellipse cx="94" cy="176" rx="10" ry="5" /></g>
          </g>
          <g className="loki-body">
            <g className="loki-squat">
            <g className="loki-stand-legs">
            <g className="loki-leg loki-leg-l"><Limb d="M60 142L59 171" /><ellipse cx="55" cy="176" rx="10" ry="5" fill="#fff" stroke="#ec321e" strokeWidth="2.4" /></g>
            <g className="loki-leg loki-leg-r"><Limb d="M80 142L81 171" /><ellipse cx="85" cy="176" rx="10" ry="5" fill="#fff" stroke="#ec321e" strokeWidth="2.4" /></g>
            </g>
            <path d="M70 151C70 151 17 99 17 66 17 36 40 13 70 13s53 23 53 53c0 33-53 85-53 85z" fill="#ec321e" />
            <image href="/loki-bean.webp" x="40" y="31" width="60" height="55.2" />
            <g className="loki-scarf"><path d="M33 99Q70 123 107 99L100 114Q70 137 40 114Z" fill="#ff9a3d" /><path d="M88 125l11 25H83z" fill="#ff7a2b" /><path d="M50 115l-1 7M62 120l-1 7M76 121l1 7" stroke="#fff" strokeWidth="2" strokeLinecap="round" opacity=".55" /></g>
            <g className="loki-cap"><path d="M33 34Q40 -10 80 -10Q108 -9 124 24Q104 12 102 40Q70 26 35 42Z" fill="#3b4a9c" /><ellipse cx="68" cy="34" rx="38" ry="7" fill="#f4f6ff" /><circle cx="124" cy="25" r="8" fill="#f4f6ff" /></g>
            <g className="loki-arm loki-arm-l"><Limb d="M19 84L6 102" />
              <g className="loki-fore loki-fore-l"><Limb d="M6 102L9 124" />
                <g className="loki-ice"><g className="loki-icefix">
                  <path d="M11 116L13 104Q14 100 18 98L23 96" fill="none" stroke="#ec321e" strokeWidth="2.6" strokeLinecap="round" />
                  <path d="M0 113H18L16 137H2Z" fill="#eaf6ff" stroke="#ec321e" strokeWidth="1.4" strokeLinejoin="round" />
                  <path d="M.8 122H17.2L16 137H2Z" fill="#9b6a43" />
                  <rect x="3" y="115.5" width="5" height="5" rx="1" fill="#fff" opacity=".9" /><rect x="9.5" y="117" width="5" height="5" rx="1" fill="#fff" opacity=".9" />
                  <rect x="-1" y="111" width="20" height="3" rx="1.5" fill="#fff" stroke="#ec321e" strokeWidth="1.2" />
                </g></g>
                <g className="loki-fan"><g className="loki-fanfix">
                  {RIFT.map((_, i) => (
                    <g key={i} className={i === 2 ? "loki-fan-pick" : undefined}><g transform={`rotate(${[-36, -12, 12, 36][i]} 9 132) translate(9 132) scale(1.3) translate(-9 -132)`}>
                      <rect x="2.5" y="106" width="13" height="19" rx="1.8" fill="#0d1830" stroke="#d9b45a" strokeWidth=".9" />
                      <rect x="4" y="107.6" width="10" height="15.8" rx="1" fill="url(#loki-back)" stroke="#d9b45a" strokeWidth=".4" />
                      <path d="M9 110.6l3.6 4.9L9 120.4l-3.6-4.9z" fill="none" stroke="#d9b45a" strokeWidth=".7" />
                      <circle cx="9" cy="115.5" r="1.5" fill="#d9b45a" />
                    </g></g>
                  ))}
                </g></g>
                <circle cx="9" cy="125" r="4.6" fill="#fff" stroke="#ec321e" strokeWidth="2" />
              </g>
            </g>
            <g className="loki-arm loki-arm-r"><Limb d="M121 84L134 102" />
              <g className="loki-fore loki-fore-r"><Limb d="M134 102L131 124" />
                <g className="loki-cup"><g className="loki-cupfix">
                  <path d="M126 119.5q8 0 8 6t-8 6" fill="none" stroke="#ec321e" strokeWidth="5.6" /><path d="M126 119.5q8 0 8 6t-8 6" fill="none" stroke="#fff" strokeWidth="3" />
                  <rect x="107" y="115" width="20" height="20" rx="4.5" fill="#fff" stroke="#ec321e" strokeWidth="1.6" />
                  <ellipse cx="117" cy="116.6" rx="8.4" ry="2.5" fill="#6b3a1d" />
                  <g className="loki-steam" fill="none" stroke="#fff" strokeWidth="2.4" strokeLinecap="round"><path d="M113 109q-4-5 0-9t0-9" /><path d="M122 109q-4-5 0-9t0-9" /></g>
                </g></g>
                <g className="loki-tile"><g className="loki-tilefix"><rect x="125.5" y="122" width="11" height="14" rx="2" fill="#fffaf0" stroke="#1f6b4f" strokeWidth="1.3" /><rect x="125.5" y="133" width="11" height="3" rx="1" fill="#1f8a70" /><text x="131" y="131.5" fontSize="8" fontWeight="800" textAnchor="middle" fill="#ec321e">中</text></g></g>
                <circle cx="131" cy="125" r="4.6" fill="#fff" stroke="#ec321e" strokeWidth="2" />
              </g>
            </g>
            </g>
          </g>
          <g className="loki-mj">
            <path d="M30 128H112L122 140H20Z" fill="#2f8f5b" stroke="#1d6440" strokeWidth="1.6" strokeLinejoin="round" />
            <rect x="20" y="140" width="102" height="36" rx="2" fill="#8a5a32" /><path d="M20 146H122" stroke="#6b4426" strokeWidth="2" />
            <g>{[34, 43, 52, 61, 70, 79].map((x) => <g key={x}><rect x={x} y="117" width="8" height="11" rx="1.5" fill="#1f8a70" stroke="#145c4a" strokeWidth=".8" /><rect x={x} y="117" width="8" height="3" rx="1" fill="#fffaf0" /></g>)}</g>
            <g fill="#fffaf0" stroke="#1d6440" strokeWidth=".6"><rect x="40" y="131" width="9" height="5" rx="1" /><rect x="52" y="133" width="9" height="5" rx="1" /><rect x="64" y="131" width="9" height="5" rx="1" /></g>
            <g fill="#ec321e"><circle cx="44.5" cy="133.5" r="1.2" /><circle cx="68.5" cy="133.5" r="1.2" /></g><circle cx="56.5" cy="135.5" r="1.2" fill="#1f5fae" />
            <g className="loki-slam" stroke="#fff" strokeWidth="1.8" strokeLinecap="round"><path d="M88 128l-5-4M100 124v-6M112 128l5-4" /></g>
          </g>
          <g className="loki-cardtable">
            <path d="M30 128H112L122 140H20Z" fill="#6b4630" stroke="#3b2618" strokeWidth="1.6" strokeLinejoin="round" />
            <rect x="20" y="140" width="102" height="36" rx="2" fill="#3b2618" /><path d="M20 146H122" stroke="#2a1a10" strokeWidth="2" />
            <rect x="48" y="129.6" width="26" height="8.6" rx="1.2" fill="#14121c" stroke="#d9b45a" strokeWidth=".8" />
            <rect x="49.6" y="131" width="22.8" height="5.8" rx=".6" fill="url(#loki-bf)" />
            <g transform="rotate(-8 36 134)"><rect x="31" y="129" width="9" height="11" rx="1.2" fill="#14121c" stroke="#d9b45a" strokeWidth=".7" /><rect x="32.2" y="130.4" width="6.6" height="4.6" rx=".5" fill="#ec321e" /><rect x="32.2" y="135.8" width="6.6" height="3" rx=".4" fill="#efe6d2" /></g>
            <g transform="rotate(7 85 134)"><rect x="80" y="129" width="9" height="11" rx="1.2" fill="#14121c" stroke="#d9b45a" strokeWidth=".7" /><rect x="81.2" y="130.4" width="6.6" height="4.6" rx=".5" fill="#2b6fd6" /><rect x="81.2" y="135.8" width="6.6" height="3" rx=".4" fill="#efe6d2" /></g>
            <g stroke="#14121c" strokeWidth=".5"><circle cx="25" cy="136.5" r="2.4" fill="#e0622a" /><circle cx="97" cy="134" r="2.2" fill="#2f9e5b" /><circle cx="101" cy="137.5" r="2.2" fill="#8a3fc7" /></g>
          </g>
          <g className="loki-laptop">
            <rect x="38" y="126" width="64" height="44" rx="5" fill="#d9dde5" stroke="#8a909c" strokeWidth="2" />
            <path d="M70 140c-4 0-7 3-7 6.6 0 4.6 7 11.4 7 11.4s7-6.8 7-11.4c0-3.6-3-6.6-7-6.6z" fill="#ec321e" />
            <circle cx="70" cy="146.6" r="2.4" fill="#fff" />
            <path d="M28 169H112L106 177H34Z" fill="#6b707c" />
          </g>
        </svg>}
      </div>
    </div>
  );
}
