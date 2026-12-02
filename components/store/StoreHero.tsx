import type { ReactNode } from "react";
import PixelSprite from "@/components/store/PixelSprite";

/** Black hero band for /store/profile (and the reduced-motion /store) (same look as the Coffee home sections).
 *  `pixel`: the Loca Store game look (title screen: pixel stars, the Loca trainer character with floating TCG cards / booster,
 *  a coffee-bean buddy on the ground strip, `hud` row). */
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
        </div>
        {hud && <div className="px-hud">{hud}</div>}
        <div className="px-stage" aria-hidden="true">
          <img className="px-trainer" src="/store/loca-trainer.webp" alt="" width={444} height={1400} decoding="async" />
          <PixelSprite name="cardFire" className="px-float px-float-fire" />
          <PixelSprite name="cardWater" className="px-float px-float-water" />
          <PixelSprite name="cardLeaf" className="px-float px-float-leaf" />
          <PixelSprite name="booster" className="px-float px-float-booster" />
          <PixelSprite name="coin" className="px-float-coin px-float-coin-1" />
          <PixelSprite name="coin" className="px-float-coin px-float-coin-2" />
          <PixelSprite name="star" className="px-float-star px-float-star-1" />
          <PixelSprite name="star" className="px-float-star px-float-star-2" />
          <PixelSprite name="bean" className="px-bean" />
        </div>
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
