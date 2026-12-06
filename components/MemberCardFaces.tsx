import type { ReactNode } from "react";

/** Stamps on one card; the last one is the free coffee ("YOU MADE IT!"). */
export const STAMP_GOAL = 10;

/** The two faces of the virtual member card, shared by the member page (/profile, flippable, real member data) and the
 *  homepage's What Is Happening This Month (MonthSection, sample data), so both always show the same design.
 *  Styles: app/styles/profile.css (.member-card-*, .mc-*). Each face fills a `.member-card` box (aspect 1.586,
 *  container-type inline-size: everything inside is sized in cqw). */
export function MemberCardFront({ name, number, tier, since, qr, label = "Kartu member Coffee Loca" }: { name: string; number: string; tier: string; since: string; qr: ReactNode; label?: string }) {
  return (
    <section className="member-card-face member-card-front" aria-label={label}>
      <span className="mc-shine" aria-hidden="true" />
      <span className="mc-ghost-pin" aria-hidden="true" />
      <div className="mc-front-main">
        <div className="mc-front-left">
          <img className="mc-loca" src="/member-loca.webp" alt="LOCA" width={520} height={626} />
          <div className="mc-identity">
            <small>NAMA MEMBER</small>
            <strong>{name}</strong>
            <span className="mc-number">{number}</span>
          </div>
        </div>
        <div className="mc-front-right">
          <span className="mc-tier">{tier}</span>
          {qr}
          <span className="mc-since">{since}</span>
        </div>
      </div>
      <footer className="mc-address"><span>Jl. T. Amir Hamzah No. 11 (seberang showroom Nissan)</span><i aria-hidden="true" /><span>0818 1881 1081</span></footer>
    </section>
  );
}

/** Stamp side: cup artwork + the 10-stamp panel; `stamps` (0–STAMP_GOAL) are inked. */
export function MemberCardBack({ stamps, label }: { stamps: number; label: string }) {
  return (
    <section className="member-card-face member-card-back" aria-label={label}>
      <img className="mc-cup" src="/member-cup.webp" alt="" aria-hidden="true" width={591} height={900} />
      <div className="mc-panel">
        <span className="mc-count"><b>{stamps}</b>/{STAMP_GOAL}</span>
        <div className="mc-stamps">
          {Array.from({ length: STAMP_GOAL }, (_, index) => {
            const filled = index < stamps;
            const free = index === STAMP_GOAL - 1;
            const text = index === 0 ? "START" : index === 1 ? "LETSGO" : "GO";
            return (
              <span key={index} className={`mc-stamp${filled ? " is-filled" : ""}${free ? " is-free" : ""}`} style={{ ["--i" as string]: index, ["--tilt" as string]: `${((index * 37) % 31) - 15}deg` }}>
                {free ? <b>YOU<br />MADE<br />IT!</b> : <b>{text}</b>}
                {filled && <i className="mc-ink" aria-hidden="true" />}
              </span>
            );
          })}
        </div>
      </div>
      <div className="mc-back-text">
        <strong className="mc-back-title">COFFEE LOCA</strong>
      </div>
    </section>
  );
}
