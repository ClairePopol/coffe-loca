"use client";

import { useEffect, useRef, useState } from "react";
import type { DayPeriod } from "@/lib/dayPeriod";

const SAYS: Record<DayPeriod, string> = {
  pagi: "Pagi! Ngopi dulu yuk ☕",
  siang: "Wih enak nih kerja sambil ngopi di Loca",
  sore: "Sore-sore main mahjong sambil ngopi di Loca",
  malam: "Begadang main Riftbound, kopinya jangan lupa ☕",
};

/** A small heart path centred on 0,0 (artwork units). */
const HEART = "M0 60C-30 30-90 0-90-45-90-80-60-100-35-100-15-100 0-85 0-70 0-85 15-100 35-100 60-100 90-80 90-45 90 0 30 30 0 60Z";
/** The Loca pin (logo shape), 140 x 165 box. */
const PIN = "M70 151C70 151 17 99 17 66 17 36 40 13 70 13s53 23 53 53c0 33-53 85-53 85z";

/**
 * The barista (LocaPerson artwork) rigged from five layers cut out of the drawing: both legs, the torso, the
 * pouring hands (pitcher + cup) and the pin head. One character all day, a different scene per time of day:
 * pagi pours a latte, siang works on a laptop sipping iced coffee, sore slams mahjong tiles with a hot coffee,
 * malam plays a card game (Riftbound) half asleep. Coordinates are in the artwork's pixel space (2312 x 8181);
 * every layer image covers the full canvas.
 */
/** A Loca mug (red, white pin logo, steaming), drawn with its base centred on 0,0; about 300 x 300 artwork units. */
function Mug() {
  return (
    <g className="lp-mug">
      <g className="lp-mugsteam" fill="none" stroke="#fff" strokeWidth="26" strokeLinecap="round" opacity=".9">
        <path d="M-70-360q-40-55 0-110t0-110" /><path d="M10-370q-40-55 0-110t0-110" /><path d="M85-360q-40-55 0-110t0-110" />
      </g>
      <path d="M135-245C265-250 265-60 128-75" fill="none" stroke="#111" strokeWidth="62" strokeLinecap="round" />
      <path d="M135-245C265-250 265-60 128-75" fill="none" stroke="#ec321e" strokeWidth="34" strokeLinecap="round" />
      <path d="M-150-300H150L136-28Q134 0 106 0H-106Q-134 0-136-28Z" fill="#ec321e" stroke="#111" strokeWidth="16" strokeLinejoin="round" />
      <path d="M-118-270L-110-40" stroke="#fff" strokeWidth="22" strokeLinecap="round" opacity=".35" />
      <g transform="translate(-50 -232) scale(.72)"><path d={PIN} fill="#fff" /><ellipse cx="70" cy="66" rx="24" ry="15" fill="#ec321e" transform="rotate(-30 70 66)" /></g>
      <ellipse cx="0" cy="-300" rx="150" ry="34" fill="#fff" stroke="#111" strokeWidth="14" />
      <ellipse cx="0" cy="-297" rx="124" ry="23" fill="#5a2e14" />
      <ellipse cx="-14" cy="-299" rx="58" ry="10" fill="#c08a5a" />
    </g>
  );
}

function LocaPerson() {
  const layer = (name: string) => <image href={`/loca-person-${name}.webp`} x="0" y="0" width="2312" height="8181" />;
  return (
    <svg className="lp-svg" viewBox="0 0 2312 8181">
      <defs>
        <filter id="lp-blur" x="-50%" y="-50%" width="200%" height="200%"><feGaussianBlur stdDeviation="45" /></filter>
        <linearGradient id="lp-art" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stopColor="#3a2f8f" /><stop offset=".55" stopColor="#2b6fd6" /><stop offset="1" stopColor="#d9b45a" /></linearGradient>
      </defs>
      <ellipse className="lp-shadow" cx="1200" cy="8080" rx="820" ry="120" fill="#3a0a06" opacity=".34" filter="url(#lp-blur)" />
      <g className="lp-all">
        <g className="lp-leg-r">{layer("leg-r")}</g>
        <g className="lp-leg-l">{layer("leg-l")}</g>
        <g className="lp-torso">
          {/* sore + malam: right upper arm, coming out from under the sleeve */}
          <g className="lp-uparm"><path d="M2010 1900L2380 2380" stroke="#111" strokeWidth="236" strokeLinecap="round" /><path d="M2010 1900L2380 2380" stroke="#fff" strokeWidth="208" strokeLinecap="round" /></g>
          {/* fills the gap the pouring hands were cut from (hidden under the pitcher in the morning) */}
          <g stroke="#111" strokeWidth="14" strokeLinejoin="round">
            <path d="M1640 1780H1905L2045 2100Q1850 2170 1660 2150Z" fill="#42210f" />
            <path d="M1370 2090L1655 2110Q1665 2550 1618 2995H1370Z" fill="#ee2826" />
            <path d="M1370 2928H1628L1622 2992H1370Z" fill="#c4262c" stroke="none" />
          </g>
          {layer("torso")}
          <g className="lp-pour">
            {layer("pour")}
            <path className="lp-stream" d="M2128 2430Q2112 2490 2084 2560" fill="none" stroke="#fffaf0" strokeWidth="46" strokeLinecap="round" />
            <ellipse className="lp-art" cx="2070" cy="2590" rx="70" ry="34" fill="#fffaf0" />
            <g className="lp-steam" fill="none" stroke="#fff" strokeWidth="34" strokeLinecap="round">
              <path d="M2210 2420q-60-80 0-160t0-160" /><path d="M2290 2460q-60-80 0-160t0-160" />
            </g>
          </g>
          <g className="lp-head">
            {layer("head")}
            <g className="lp-phones" stroke="#1a0d06" strokeWidth="16" strokeLinejoin="round">
              <path d="M840 560Q840 -230 1330 -230Q1820 -230 1815 540" fill="none" stroke="#2a2a33" strokeWidth="80" strokeLinecap="round" />
              <rect x="740" y="400" width="190" height="320" rx="80" fill="#ec321e" />
              <rect x="1730" y="380" width="190" height="320" rx="80" fill="#ec321e" />
            </g>
            <g className="lp-beanie" stroke="#1a0d06" strokeWidth="16" strokeLinejoin="round">
              <path d="M850 420Q850 -170 1330 -170Q1810 -170 1805 400Z" fill="#3b4a9c" />
              <path d="M830 330Q1330 210 1825 310L1830 460Q1330 360 830 480Z" fill="#f4f6ff" />
              <circle cx="1330" cy="-190" r="95" fill="#f4f6ff" />
            </g>
          </g>
          <g className="lp-sip">
            <path d="M0 0L0-640" stroke="#111" strokeWidth="130" strokeLinecap="round" /><path d="M0 0L0-640" stroke="#fff" strokeWidth="96" strokeLinecap="round" />
            <path d="M-125-980Q0-1090 125-980Z" fill="#f2fbff" stroke="#111" strokeWidth="14" />
            <path d="M20-1030L95-1310" stroke="#111" strokeWidth="44" strokeLinecap="round" /><path d="M20-1030L95-1310" stroke="#ec321e" strokeWidth="26" strokeLinecap="round" />
            <path d="M-115-980H115L90-640H-90Z" fill="#e6f5ff" stroke="#111" strokeWidth="14" strokeLinejoin="round" />
            <path d="M-106-900H106L90-650H-90Z" fill="#8a5a3a" /><path d="M-110-935H110L106-900H-106Z" fill="#ead6b8" />
            <rect x="-98" y="-830" width="196" height="70" fill="#ec321e" />
            <ellipse cx="0" cy="-715" rx="112" ry="82" fill="#fff" stroke="#111" strokeWidth="16" />
            <path d="M-60-740q30 20 60 0M0-740q30 20 60 0" fill="none" stroke="#111" strokeWidth="10" strokeLinecap="round" />
          </g>
        </g>

        {/* siang: laptop on a high table */}
        <g className="lp-desk">
          <g stroke="#1a0d06" strokeWidth="18" strokeLinejoin="round">
            <rect x="1520" y="2780" width="130" height="5240" fill="#3b2618" />
            <rect x="1120" y="7990" width="930" height="100" rx="40" fill="#3b2618" />
            <rect x="620" y="2700" width="1950" height="100" rx="20" fill="#6b4630" />
            <path d="M1150 1760Q1150 1720 1190 1720H2310Q2350 1720 2350 1760V2640H1150Z" fill="#d5d9e0" />
            <path d="M1070 2640H2430L2470 2705H1030Z" fill="#a9aeb8" />
          </g>
          <g transform="translate(1540 1960) scale(3)"><path d={PIN} fill="#ec321e" /><ellipse cx="70" cy="66" rx="24" ry="15" fill="#fff" transform="rotate(-30 70 66)" /></g>
          <g fill="#1f4f8f" fontSize="260" fontWeight="800"><text className="lp-t t1" x="0" y="0">&lt;/&gt;</text><text className="lp-t t2" x="0" y="0">✓</text><text className="lp-t t3" x="0" y="0">☕</text></g>
        </g>

        {/* sore + malam: the same high table seen slightly from above, so tiles and cards show on it */}
        <g className="lp-table">
          <g stroke="#1a0d06" strokeWidth="18" strokeLinejoin="round">
            <rect x="1520" y="2780" width="130" height="5240" fill="#3b2618" />
            <rect x="1120" y="7990" width="930" height="100" rx="40" fill="#3b2618" />
            <path className="lp-top" d="M760 2540H2430L2570 2700H620Z" />
            <rect className="lp-slab" x="620" y="2700" width="1950" height="100" rx="20" />
          </g>
          <g className="lp-mj">
            {[0, 1, 2, 3, 4, 5, 6, 7, 8].map((i) => <g key={i}><rect x={1000 + i * 92} y="2410" width="86" height="135" rx="14" fill="#1f8a70" stroke="#145c4a" strokeWidth="8" /><rect x={1000 + i * 92} y="2410" width="86" height="40" rx="12" fill="#fffaf0" /></g>)}
            {[[820, 2610], [1000, 2640], [1240, 2600], [2120, 2610], [2300, 2650]].map(([x, y]) => <g key={x}><path d={`M${x} ${y}h100l14 46h-100z`} fill="#fffaf0" stroke="#1d6440" strokeWidth="6" /><circle cx={x + 57} cy={y + 23} r="12" fill={x % 2 ? "#1f5fae" : "#ec321e"} /></g>)}
            <g className="lp-placed"><path d="M1980 2600h130l16 55h-130z" fill="#fffaf0" stroke="#1d6440" strokeWidth="8" /><text x="2053" y="2645" fontSize="44" fontWeight="800" textAnchor="middle" fill="#ec321e">中</text></g>
            <g className="lp-mj-slam" stroke="#fff" strokeWidth="26" strokeLinecap="round"><path d="M1900 2520l-60-60M2041 2470v-90M2180 2520l60-60" /></g>
          </g>
          <g className="lp-tcg">
            <path d="M950 2565H2270L2350 2685H880Z" fill="#3a2f8f" stroke="#d9b45a" strokeWidth="10" />
            {[[1060, 2585], [1220, 2585], [2040, 2585]].map(([x, y]) => <path key={x} d={`M${x} ${y}h120l14 80h-120z`} fill="#14121c" stroke="#d9b45a" strokeWidth="8" />)}
            <g stroke="#14121c" strokeWidth="6"><circle cx="2200" cy="2620" r="26" fill="#e0622a" /><circle cx="2260" cy="2650" r="24" fill="#2f9e5b" /><circle cx="1420" cy="2650" r="24" fill="#8a3fc7" /></g>
            <g transform="translate(830 2660) scale(.8)"><Mug /></g>
            <g className="lp-placed"><path d="M1965 2585h150l16 85h-150z" fill="#14121c" stroke="#d9b45a" strokeWidth="8" /><path d="M1980 2597h118l7 40h-118z" fill="url(#lp-art)" /></g>
            <path className="lp-spark" d="M2041 2480l30 70 70 30-70 30-30 70-30-70-70-30 70-30z" fill="#ffe08a" />
          </g>
        </g>

        {/* sore + malam: hands cut from the artwork itself (the fist that grips the pitcher in the morning).
            Left: the original arm and fist holding a mug by its handle (sore) or a fan of cards (malam).
            Right: the same fist mirrored on a thick arm that swings from the elbow to play a tile/card. */}
        <g className="lp-arms">
          <g className="lp-follow">
          <g className="lp-left">
            <g className="lp-hotcup" stroke="#111" strokeLinejoin="round">
              {/* a Loca takeaway cup held in the fist: lid above the fingers, base below */}
              <g className="lp-mugsteam" fill="none" stroke="#fff" strokeWidth="26" strokeLinecap="round" opacity=".9"><path d="M1800 1610q-40-55 0-110t0-110" /><path d="M1880 1600q-40-55 0-110t0-110" /></g>
              <path d="M1748 1715H1972L1950 2330Q1948 2345 1932 2345H1788Q1772 2345 1770 2330Z" fill="#ec321e" strokeWidth="14" />
              <path d="M1756 1920H1964L1957 2120H1763Z" fill="#c8a27a" strokeWidth="10" />
              <path d="M1730 1720Q1728 1690 1760 1688H1960Q1992 1690 1990 1720Z" fill="#f4f6ff" strokeWidth="14" />
              <path d="M1752 1688Q1755 1650 1800 1648H1920Q1965 1650 1968 1688Z" fill="#f4f6ff" strokeWidth="14" />
            </g>
            <g className="lp-fan">
              {[-34, -12, 10, 32].map((r) => <g key={r} transform={`rotate(${r} 1800 2050)`}><rect x="1715" y="1660" width="170" height="250" rx="18" fill="#0d1830" stroke="#d9b45a" strokeWidth="12" /><path d="M1800 1715l45 65-45 65-45-65z" fill="none" stroke="#d9b45a" strokeWidth="10" /></g>)}
            </g>
            <image href="/loca-person-grip.webp" x="1620" y="1760" width="420" height="500" />
          </g>
          <g className="lp-fore">
            <path d="M0 0L0 260" stroke="#111" strokeWidth="214" strokeLinecap="round" /><path d="M0 0L0 260" stroke="#fff" strokeWidth="188" strokeLinecap="round" />
            {/* the hand stays upright and pinches the tile/card: thumb in front, fingers curled over the top */}
            {/* the hand stays upright; seen from its back, four curled fingers wrap the front of the tile/card */}
            <g className="lp-hand"><g transform="translate(-95 40)" strokeLinejoin="round" strokeLinecap="round">
              <g className="lp-item">
                <g className="lp-tile"><rect x="-90" y="40" width="180" height="240" rx="24" fill="#fffaf0" stroke="#1d6440" strokeWidth="12" /><rect x="-90" y="230" width="180" height="50" rx="14" fill="#1f8a70" /><text x="0" y="205" fontSize="130" fontWeight="800" textAnchor="middle" fill="#ec321e">中</text></g>
                <g className="lp-card"><rect x="-100" y="40" width="200" height="280" rx="20" fill="#14121c" stroke="#d9b45a" strokeWidth="12" /><rect x="-80" y="150" width="160" height="90" rx="8" fill="url(#lp-art)" /><rect x="-80" y="250" width="160" height="50" rx="6" fill="#efe6d2" /></g>
              </g>
              <g fill="#fff" stroke="#111" strokeWidth="12">
                <path d="M-120 70C-130 10-100-50-40-80C20-110 110-100 150-50C175-15 160 40 130 80C80 110-60 115-120 70Z" />
                <path d="M-118 62C-125 98-118 130-98 143C-80 153-62 141-60 114L-58 72Z" />
                <path d="M-62 72C-66 120-60 160-38 173C-18 183 2 168 2 138L4 80Z" />
                <path d="M2 80C-2 128 4 168 26 180C48 190 68 173 68 142L70 80Z" />
                <path d="M68 78C66 116 72 152 92 162C112 171 130 154 130 126L128 70Z" />
              </g>
              <path d="M-108 104q14 8 28 0M-50 118q16 9 32 0M14 120q16 9 32 0M78 108q14 8 28 0" fill="none" stroke="#111" strokeWidth="8" />
              <path d="M-30-40C-10-20 10 10 18 40M40-60C60-30 70 0 74 36" fill="none" stroke="#111" strokeWidth="7" opacity=".3" />
            </g></g>
          </g>
          </g>
        </g>

        <g className="lp-hearts" fill="#ff5a5f">
          <path className="lp-heart h1" d={HEART} /><path className="lp-heart h2" d={HEART} />
        </g>
        <g className="lp-fx" fill="#7a1519" fontSize="300" fontWeight="800">
          <text className="lp-note n1" x="0" y="0">♪</text><text className="lp-note n2" x="0" y="0">♫</text>
          <text className="lp-z z1" x="0" y="0" fill="#fff">z</text><text className="lp-z z2" x="0" y="0" fill="#fff" fontSize="400">Z</text>
        </g>
      </g>
    </svg>
  );
}

/** The Loca mascot standing on the Coffee Loca card; its scene follows the time of day and it hops when that changes. */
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

  return (
    <div className="loki" data-mood={period} aria-hidden="true">
      <div className={`loki-bubble${talking ? " is-show" : ""}`}>
        {(Object.keys(SAYS) as DayPeriod[]).map((key) => <span key={key} className={key === period ? "is-on" : ""}>{SAYS[key]}</span>)}
      </div>
      <div className="loki-hop" ref={ref}>
        <LocaPerson />
      </div>
    </div>
  );
}
