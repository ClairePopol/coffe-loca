import type { ReactNode } from "react";
import PixelSprite from "@/components/store/PixelSprite";

/** Black hero band shared by /store, /events and /store/profile (same look as the Coffee home sections).
 *  `pixel`: the Loca Store game look (title screen: pixel stars, floating loot sprites, ground strip, `hud` row). */
export default function StoreHero({ id, kicker, side, title, children, pixel = false, hud }: { id: string; kicker: string; side: string; title: ReactNode; children?: ReactNode; pixel?: boolean; hud?: ReactNode }) {
  if (pixel) {
    return (
      <section className="store-hero store-hero-pixel section-pad" aria-labelledby={id}>
        <span className="px-stars" aria-hidden="true" />
        <div className="section-kicker section-kicker-dark"><span><PixelSprite name="cursor" className="px-blink" /> {kicker}</span><span>{side}</span></div>
        <div className="store-hero-body">
          <div className="px-hero-copy">
            <h1 id={id}>{title}</h1>
            {children}
          </div>
          <div className="px-loot" aria-hidden="true">
            <PixelSprite name="coin" className="px-loot-coin px-loot-coin-1" />
            <PixelSprite name="coin" className="px-loot-coin px-loot-coin-2" />
            <PixelSprite name="coin" className="px-loot-coin px-loot-coin-3" />
            <PixelSprite name="card" className="px-loot-card" />
            <PixelSprite name="dice" className="px-loot-dice" />
            <PixelSprite name="chest" className="px-loot-chest" />
            <PixelSprite name="star" className="px-loot-star px-loot-star-1" />
            <PixelSprite name="star" className="px-loot-star px-loot-star-2" />
          </div>
        </div>
        {hud && <div className="px-hud">{hud}</div>}
        <span className="px-ground" aria-hidden="true" />
      </section>
    );
  }
  return (
    <section className="store-hero section-pad" aria-labelledby={id}>
      <div className="section-kicker section-kicker-dark"><span>/ {kicker}</span><span>{side}</span></div>
      <div className="store-hero-body">
        <h1 id={id}>{title}</h1>
        {children}
      </div>
      <span className="store-hero-checker" aria-hidden="true" />
    </section>
  );
}
