import PixelSprite from "@/components/store/PixelSprite";
import type { EventArt } from "@/lib/eventArt";

/** Official artwork in a Loca Mart pixel frame. Effects only touch the frame around it (fade-in, gentle float,
 *  original sparkles / hearts outside the picture); the artwork itself is displayed unchanged. */
export default function OfficialArt({ art, compact = false }: { art: EventArt; compact?: boolean }) {
  return (
    <figure className={`official-art${compact ? " is-compact" : ""}`}>
      <span className="official-art-frame">
        <img src={art.src} alt={art.alt} width={art.width} height={art.height} loading="lazy" decoding="async" />
      </span>
      <span className="official-art-fx" aria-hidden="true">
        <PixelSprite name="star" className="oa-spark oa-spark-1" />
        <PixelSprite name="star" className="oa-spark oa-spark-2" />
        <PixelSprite name="star" className="oa-spark oa-spark-3" />
        <PixelSprite name="heartPink" className="oa-heart oa-heart-1" />
        <PixelSprite name="heartPink" className="oa-heart oa-heart-2" />
      </span>
      {!compact && <figcaption>{art.credit}</figcaption>}
    </figure>
  );
}
