"use client";

import { useState } from "react";
import PixelSprite from "@/components/store/PixelSprite";

const TAILS = [-72, -38, 0, 38, 72];
const FLOATING_HEARTS = 5;
const BURST_HEARTS = 7;

/** Original pixel fox spirit (kitsune) mascot for the EVENT section: five fluffy tails wagging, fox-fire floating,
 *  little hearts drifting up. Tapping it sends a burst of hearts. Decorative only. */
export default function PixelKitsune({ className = "" }: { className?: string }) {
  const [burst, setBurst] = useState(0);
  return (
    <button type="button" className={`kit${className ? ` ${className}` : ""}`} onClick={() => setBurst((n) => n + 1)} aria-label="Rubah roh Loca, ketuk untuk kirim hati">
      <span className="kit-tails" aria-hidden="true">
        {TAILS.map((angle, index) => (
          <span key={angle} className="kit-tail" style={{ ["--a" as string]: `${angle}deg`, ["--d" as string]: `${index * -0.27}s` }}>
            <PixelSprite name="kitsuneTail" />
          </span>
        ))}
      </span>
      <PixelSprite name="kitsuneBody" className="kit-body" />
      <PixelSprite name="foxfire" className="kit-fire" />
      <span className="kit-hearts" aria-hidden="true">
        {Array.from({ length: FLOATING_HEARTS }, (_, index) => <PixelSprite key={index} name="heartPink" className={`kit-heart kit-heart-${index}`} />)}
      </span>
      {burst > 0 && (
        <span key={burst} className="kit-burst" aria-hidden="true">
          {Array.from({ length: BURST_HEARTS }, (_, index) => (
            <span key={index} style={{ ["--x" as string]: `${Math.round(Math.cos((index / BURST_HEARTS) * Math.PI * 2) * 70)}px`, ["--y" as string]: `${Math.round(Math.sin((index / BURST_HEARTS) * Math.PI * 2) * 60) - 50}px` }}>
              <PixelSprite name="heartPink" />
            </span>
          ))}
        </span>
      )}
    </button>
  );
}
