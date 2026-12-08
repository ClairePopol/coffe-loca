"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { User } from "@supabase/supabase-js";
import { QRCodeSVG } from "qrcode.react";
import { getSupabaseClient } from "@/lib/supabase";
import { PageFooter, PageHeader } from "@/components/PageShell";
import { useConfirm } from "@/components/ConfirmDialog";
import RedeemStamps from "@/components/RedeemStamps";
import AvatarEditor from "@/components/AvatarEditor";
import { MemberCardBack, MemberCardFront, STAMP_GOAL } from "@/components/MemberCardFaces";
import { isStaff as isStaffRole, roleLabel } from "@/lib/roles";
import { formatPhone, isPhoneAuthEmail, userPhone } from "@/lib/phone";
import { OWNER_WHATSAPP_URL } from "@/lib/owner";
import { VOUCHER_QR_PREFIX, errorMessage, formatDateId, monthBounds, todayWib, type BirthdayVoucher, type CafeEvent, type Promo, type Reward, type Voucher, voucherValueLabel } from "@/lib/content";

type Profile = { stamps: number; role: string; approved: boolean; avatar_url: string | null };
/** How members earn stamps (shown under the member card). */
const STAMP_RULE = "Setiap pembelanjaan Rp. 50.000 sebelum pajak mendapatkan 1 stamp";

export default function ProfilePage() {
  const [user, setUser] = useState<User | null>(null);
  const [profile, setProfile] = useState<Profile>({ stamps: 0, role: "member", approved: true, avatar_url: null });
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState("");
  // Managed by staff in the admin panel (supabase/content.sql). Empty until loaded / when nothing is published.
  const [promos, setPromos] = useState<Pick<Promo, "id" | "title" | "detail" | "badge" | "valid_until" | "claim_uses">[]>([]);
  const [events, setEvents] = useState<Pick<CafeEvent, "id" | "title" | "detail" | "event_date" | "time_text">[]>([]);
  const [vouchers, setVouchers] = useState<{ id: number; usesLeft: number; usesTotal: number; expires: string | null; voucher: Pick<Voucher, "id" | "title" | "detail" | "expires_at" | "discount_percent" | "value_type" | "value_amount" | "free_product"> }[]>([]);
  const [rewards, setRewards] = useState<(Pick<Reward, "id" | "title" | "detail" | "stamps_cost"> & { image_url?: string | null })[]>([]);
  const [claimedPromoIds, setClaimedPromoIds] = useState<Set<number>>(new Set());
  const [claimingId, setClaimingId] = useState<number | null>(null);
  const [claimNote, setClaimNote] = useState<{ tone: "ok" | "error"; text: string } | null>(null);
  // This year's birthday voucher (supabase/auto-vouchers.sql), granted on the first visit in the birth month
  const [birthday, setBirthday] = useState<BirthdayVoucher | null>(null);
  const [qrOpen, setQrOpen] = useState(false);
  // voucher shown to the cashier as a QR; `redeemed` flips when staff scans it and the use is recorded
  const [shownVoucher, setShownVoucher] = useState<{ id: number; title: string; usesLeft: number; usesTotal: number } | null>(null);
  const [voucherRedeemed, setVoucherRedeemed] = useState(false);
  const [tilt, setTilt] = useState({ x: 0, y: 0 });
  const [side, setSide] = useState<"front" | "back">("front");
  const [phase, setPhase] = useState<"idle" | "out" | "in">("idle");
  const flipped = side === "back";
  const cardRef = useRef<HTMLDivElement>(null);
  const closeRef = useRef<HTMLButtonElement>(null);
  const [confirm, confirmDialog] = useConfirm();
  const [signingOut, setSigningOut] = useState(false);
  const qrTriggerRef = useRef<HTMLButtonElement>(null);
  // Gift bubble: vouchers + this month's promos, wrapped in a floating present (bottom-right)
  const [giftOpen, setGiftOpen] = useState(false);
  const [giftSeen, setGiftSeen] = useState(false); // stop the hint + wiggle once the member has opened it
  const giftButtonRef = useRef<HTMLButtonElement>(null);
  const giftCloseRef = useRef<HTMLButtonElement>(null);

  // Promos, this month's events and the member's vouchers (incl. claimed promos). Errors leave the panels as they were.
  const loadPanels = useCallback(async (userId: string) => {
    const supabase = getSupabaseClient();
    const today = todayWib();
    const [promoRes, eventRes, voucherRes, rewardRes] = await Promise.all([
      supabase.from("promos").select("id, title, detail, badge, valid_until, claim_uses").eq("is_active", true).or(`valid_until.is.null,valid_until.gte.${today}`).order("created_at", { ascending: false }),
      supabase.from("events").select("id, title, detail, event_date, time_text").eq("is_active", true).gte("event_date", today).lte("event_date", monthBounds(today).end).order("event_date", { ascending: true }),
      supabase.from("member_vouchers").select("id, status, uses_left, uses_total, expires_at, vouchers(id, title, detail, expires_at, is_active, promo_id, discount_percent, value_type, value_amount, free_product)").eq("member_id", userId).order("granted_at", { ascending: false }),
      supabase.from("rewards").select("id, title, detail, stamps_cost, image_url").eq("is_active", true).order("stamps_cost", { ascending: true }).order("id", { ascending: true }),
    ]);
    if (!rewardRes.error) setRewards(rewardRes.data ?? []);
    else {
      // photo column not migrated yet (supabase/reward-images.sql): fall back to the plain list
      const plain = await supabase.from("rewards").select("id, title, detail, stamps_cost").eq("is_active", true).order("stamps_cost", { ascending: true }).order("id", { ascending: true });
      if (!plain.error) setRewards(plain.data ?? []);
    }
    if (!promoRes.error) setPromos(promoRes.data ?? []);
    if (!eventRes.error) setEvents(eventRes.data ?? []);
    if (!voucherRes.error) {
      type Row = { id: number; status: string; uses_left: number; uses_total: number; expires_at: string | null; vouchers: (Voucher & { is_active: boolean }) | null };
      const rows = (voucherRes.data ?? []) as unknown as Row[];
      // a promo stays "claimed" even after its voucher is used up or expired
      setClaimedPromoIds(new Set(rows.flatMap((row) => (row.vouchers?.promo_id ? [row.vouchers.promo_id] : []))));
      setVouchers(rows.flatMap((row) => {
        const voucher = row.vouchers;
        const expires = row.expires_at ?? voucher?.expires_at ?? null;
        if (!voucher || !voucher.is_active || row.status !== "active" || row.uses_left < 1 || (expires && expires < today)) return [];
        return [{ id: row.id, usesLeft: row.uses_left, usesTotal: row.uses_total, expires, voucher }];
      }));
    }
  }, []);

  async function claimPromo(promo: { id: number; title: string; claim_uses: number }) {
    if (!user || claimingId) return;
    setClaimingId(promo.id);
    setClaimNote(null);
    try {
      const { error } = await getSupabaseClient().rpc("claim_promo", { p_promo_id: promo.id });
      if (error) throw error;
      setClaimNote({ tone: "ok", text: `“${promo.title}” sudah masuk ke Voucher Kamu — bisa dipakai ${promo.claim_uses}x sampai akhir bulan.` });
      await loadPanels(user.id);
    } catch (error) {
      setClaimNote({ tone: "error", text: errorMessage(error, "Promo gagal diklaim. Coba lagi.") });
    } finally {
      setClaimingId(null);
    }
  }

  useEffect(() => {
    let active = true;
    async function loadProfile() {
      try {
        const supabase = getSupabaseClient();
        const { data: authData } = await supabase.auth.getUser();
        if (!authData.user) { window.location.href = "/login"; return; }
        if (!active) return;
        setUser(authData.user);
        const { data } = await supabase.from("profiles").select("stamps, role, approved, avatar_url").eq("id", authData.user.id).maybeSingle();
        if (active && data) setProfile({ stamps: data.stamps ?? 0, role: data.role ?? "member", approved: data.approved !== false, avatar_url: data.avatar_url ?? null });

        // Birthday voucher first (granted server-side, once a year, in the birth month) so it is already in the gift
        // bubble below. Outside the birth month, or before supabase/auto-vouchers.sql ran, nothing happens.
        if (data && (data.approved !== false || data.role !== "member")) {
          const { data: gift, error: giftError } = await supabase.rpc("claim_birthday_voucher");
          if (active && !giftError && gift) setBirthday(gift as BirthdayVoucher);
        }

        // Side panels: a failure here must never break the member card, so errors are ignored inside loadPanels.
        await loadPanels(authData.user.id);
      } catch (error) {
        if (active) setLoadError(error instanceof Error ? error.message : "Profile gagal dimuat.");
      } finally {
        if (active) setLoading(false);
      }
    }
    loadProfile();
    return () => { active = false; };
  }, [loadPanels]);

  // Stamps the cashier gives show up by themselves: re-read the member's stamp total every few seconds while the page is
  // visible (and right when the tab/app comes back to the front), so nobody has to refresh to see a new stamp.
  useEffect(() => {
    if (!user) return;
    let cancelled = false;
    const sync = async () => {
      if (document.visibilityState !== "visible") return;
      const { data } = await getSupabaseClient().from("profiles").select("stamps").eq("id", user.id).maybeSingle();
      if (cancelled || !data) return;
      setProfile((current) => {
        const next = data.stamps ?? 0;
        if (next === current.stamps) return current;
        if (next > current.stamps) navigator.vibrate?.(80);
        return { ...current, stamps: next };
      });
    };
    const timer = window.setInterval(sync, 5000);
    document.addEventListener("visibilitychange", sync);
    window.addEventListener("focus", sync);
    return () => { cancelled = true; window.clearInterval(timer); document.removeEventListener("visibilitychange", sync); window.removeEventListener("focus", sync); };
  }, [user]);

  // While a voucher QR is on screen: re-check every 3s so the member sees when the cashier has redeemed it.
  useEffect(() => {
    if (!shownVoucher || voucherRedeemed || !user) return;
    const timer = window.setInterval(() => { loadPanels(user.id); }, 3000);
    return () => window.clearInterval(timer);
  }, [shownVoucher, voucherRedeemed, user, loadPanels]);

  useEffect(() => {
    if (!shownVoucher || voucherRedeemed) return;
    const current = vouchers.find((item) => item.id === shownVoucher.id);
    if (!current || current.usesLeft < shownVoucher.usesLeft) {
      setVoucherRedeemed(true);
      navigator.vibrate?.(120);
    }
  }, [vouchers, shownVoucher, voucherRedeemed]);

  useEffect(() => {
    if (!qrOpen) return;
    closeRef.current?.focus();
    const trigger = qrTriggerRef.current;
    const onKey = (event: KeyboardEvent) => { if (event.key === "Escape") setQrOpen(false); };
    window.addEventListener("keydown", onKey);
    return () => {
      window.removeEventListener("keydown", onKey);
      trigger?.focus();
    };
  }, [qrOpen]);

  useEffect(() => {
    if (!giftOpen) return;
    giftCloseRef.current?.focus();
    const trigger = giftButtonRef.current;
    const onKey = (event: KeyboardEvent) => { if (event.key === "Escape" && !shownVoucher) setGiftOpen(false); };
    window.addEventListener("keydown", onKey);
    return () => {
      window.removeEventListener("keydown", onKey);
      trigger?.focus();
    };
  }, [giftOpen, shownVoucher]);

  const phone = userPhone(user);
  const displayName: string = user?.user_metadata?.full_name || (phone ? formatPhone(phone) : user?.email?.split("@")[0]) || "Loca member";
  // Show the phone number for phone accounts; old accounts still show their email.
  const contact = phone ? formatPhone(phone) : isPhoneAuthEmail(user?.email) ? "" : user?.email ?? "";
  const initials = useMemo(() => displayName.split(/\s+/).filter(Boolean).slice(0, 2).map((part) => part[0]).join("").toUpperCase() || "L", [displayName]);
  const memberCode = user?.id ?? "";
  // Stamps keep stacking: the card shows the current round (a full card stays 10/10 until the next stamp).
  const totalStamps = profile.stamps;
  const stamps = totalStamps > 0 && totalStamps % STAMP_GOAL === 0 ? STAMP_GOAL : totalStamps % STAMP_GOAL;
  const fullCards = Math.floor(totalStamps / STAMP_GOAL);
  const isStaff = isStaffRole(profile.role);
  const memberNumber = memberCode ? `LOCA · ${memberCode.replace(/-/g, "").slice(0, 8).toUpperCase().replace(/(.{4})/, "$1 ")}` : "";
  const memberSince = user?.created_at ? new Date(user.created_at).toLocaleDateString("id-ID", { month: "long", year: "numeric" }) : "";
  const monthLabel = new Date().toLocaleDateString("id-ID", { month: "long", year: "numeric" }).toUpperCase();
  const pending = profile.role === "member" && !profile.approved;
  const showAside = !loading && Boolean(user) && !pending;
  const openPromos = promos.filter((promo) => !claimedPromoIds.has(promo.id)).length;
  const giftCount = vouchers.length + openPromos;
  // still usable = still in the active voucher list (that list drops used / expired ones)
  const birthdayVoucherOpen = birthday !== null && vouchers.some((item) => item.id === birthday.member_voucher_id);

  // Single-sided flip: turn the card edge-on, swap the face, turn it back.
  // (Two-sided backface-visibility flips are unreliable in mobile Safari.)
  function flip() {
    if (phase !== "idle") return;
    navigator.vibrate?.(10);
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      setSide((current) => (current === "front" ? "back" : "front"));
      return;
    }
    setPhase("out");
  }

  function onFlipAnimationEnd(event: React.AnimationEvent<HTMLDivElement>) {
    if (event.target !== event.currentTarget) return;
    if (phase === "out") {
      setSide((current) => (current === "front" ? "back" : "front"));
      setPhase("in");
    } else if (phase === "in") {
      setPhase("idle");
    }
  }

  function handlePointerMove(event: React.PointerEvent<HTMLElement>) {
    const card = cardRef.current;
    if (!card || event.pointerType !== "mouse" || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const bounds = card.getBoundingClientRect();
    setTilt({ x: ((event.clientY - bounds.top) / bounds.height - .5) * -6, y: ((event.clientX - bounds.left) / bounds.width - .5) * 6 });
  }
  async function signOut() {
    const ok = await confirm({
      title: "Keluar dari akunmu?",
      message: "Stamp kamu tetap tersimpan. Login lagi kapan saja untuk melihat kartu member.",
      confirmLabel: "YA, LOGOUT",
      tone: "danger",
      icon: <svg viewBox="0 0 24 24"><path d="M15 4h3a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2h-3M10 8l-4 4 4 4M6 12h10" /></svg>,
    });
    if (!ok) return;
    setSigningOut(true);
    try {
      await getSupabaseClient().auth.signOut();
    } finally {
      window.location.href = "/profile";
    }
  }

  return (
    <main className="page-shell profile-page">
      <div className="profile-bean profile-bean-one" aria-hidden="true"><img src="/white-coffee-bean.png" alt="" /></div>
      <div className="profile-bean profile-bean-two" aria-hidden="true"><img src="/white-coffee-bean.png" alt="" /></div>
      <PageHeader />
      <section className={`profile-layout${showAside ? " has-aside" : ""}`} aria-label="Profil member">
        <div className="profile-wallet">
          {loading ? (
            <div className="card profile-state"><div className="profile-skeleton" aria-label="Memuat profile"><i /><i /><i /><i /></div></div>
          ) : !user ? (
            <div className="card profile-state profile-empty">
              <h2>Profile belum bisa dibuka.</h2>
              <p>{loadError || "Kamu perlu login dulu untuk melihat kartu member."}</p>
              <a className="btn-primary" href="/login"><span>LOGIN / REGISTER</span><span className="arrow-icon" aria-hidden="true" /></a>
            </div>
          ) : pending ? (
            <div className="card profile-state profile-pending">
              <span className="profile-kicker">MENUNGGU VERIFIKASI</span>
              <h2>Akunmu belum diverifikasi.</h2>
              <p>Halo {displayName}! Supaya akunmu aktif, chat Owner Coffee Loca lewat WhatsApp dan minta akunmu diverifikasi. Setelah disetujui, kartu member dan voucher akan terbuka.</p>
              <a className="btn-primary" href={OWNER_WHATSAPP_URL} target="_blank" rel="noopener noreferrer"><span>KONFIRMASI ADMIN DI WHATSAPP</span><span className="arrow-icon" aria-hidden="true" /></a>
              <p>Sebutkan nama dan nomor HP yang kamu pakai untuk daftar: <b>{displayName}{contact ? ` · ${contact}` : ""}</b></p>
              <button type="button" className="profile-pending-check" onClick={() => window.location.reload()}>Sudah diverifikasi? Cek status</button>
            </div>
          ) : (
            <div className="card profile-wallet-panel">
              <div className="profile-identity">
                <AvatarEditor className="profile-avatar" avatarUrl={profile.avatar_url} initials={initials} onChange={(url) => setProfile((current) => ({ ...current, avatar_url: url }))} />
                <div><span className="profile-kicker">{`${roleLabel(profile.role).toUpperCase()} COFFEE LOCA`}</span><h2>{displayName}</h2>{contact && <p>{contact}</p>}</div>
              </div>

              {birthday && (
                <div className="profile-birthday" role="status">
                  <span className="profile-birthday-icon" aria-hidden="true"><svg viewBox="0 0 24 24"><path d="M4 20h16M5 20v-6.5a1.5 1.5 0 0 1 1.5-1.5h11a1.5 1.5 0 0 1 1.5 1.5V20M5 15.5c1.2 1 2.3 1 3.5 0s2.3-1 3.5 0 2.3 1 3.5 0 2.3-1 3.5 0M12 12V8.5M12 6.2c-.9-.7-.9-1.8 0-3 .9 1.2.9 2.3 0 3z" /></svg></span>
                  <div>
                    <strong>Selamat ulang tahun, {displayName.split(/\s+/)[0]}!</strong>
                    <small>{birthdayVoucherOpen ? `${birthday.title} sudah ada di hadiahmu${birthday.expires_at ? `, berlaku s/d ${formatDateId(birthday.expires_at)}` : ""}.` : "Semoga harimu menyenangkan. Terima kasih sudah jadi bagian dari Coffee Loca."}</small>
                  </div>
                  {birthdayVoucherOpen && <button type="button" onClick={() => { setGiftSeen(true); setGiftOpen(true); }}>LIHAT</button>}
                </div>
              )}

              <div ref={cardRef} className="member-card-scene" style={{ transform: `rotateX(${tilt.x}deg) rotateY(${tilt.y}deg)` }} onPointerMove={handlePointerMove} onPointerLeave={() => setTilt({ x: 0, y: 0 })}>
                <div className={`member-card side-${side}${phase !== "idle" ? ` is-${phase}` : ""}`} onClick={flip} onAnimationEnd={onFlipAnimationEnd} aria-live="polite">
                  {side === "front" ? (
                    <MemberCardFront
                      name={displayName}
                      number={memberNumber}
                      tier={roleLabel(profile.role).toUpperCase()}
                      since={memberSince ? `SEJAK ${memberSince.toUpperCase()}` : "SCAN DI KASIR"}
                      qr={
                        <button ref={qrTriggerRef} className="mc-qr" type="button" onClick={(event) => { event.stopPropagation(); setQrOpen(true); }} aria-label="Perbesar QR member">
                          <QRCodeSVG value={memberCode} size={112} bgColor="#ffffff" fgColor="#141414" level="M" />
                          <i className="profile-scan-line" />
                        </button>
                      }
                    />
                  ) : (
                    <MemberCardBack stamps={stamps} label={`Kartu stamp: ${stamps} dari ${STAMP_GOAL}, total ${totalStamps} stamp`} />
                  )}
                </div>
              </div>

              <p className="mc-progress">{STAMP_RULE}</p>

              <div className="member-card-controls">
                <button className="btn-ghost mc-flip" type="button" onClick={flip} aria-pressed={flipped}>
                  <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 12a8 8 0 0 1 13.7-5.6L20 9M20 4v5h-5M20 12a8 8 0 0 1-13.7 5.6L4 15M4 20v-5h5" /></svg>
                  <span>{flipped ? "LIHAT KARTU" : "LIHAT STAMP"}</span>
                </button>
              </div>

              <div className="profile-actions">
                <RedeemStamps variant="profile" onRedeemed={(stamps) => setProfile((current) => ({ ...current, stamps }))} />
                <div className="profile-actions-row">
                  {isStaff && <a className="btn-ghost" href="/admin">ADMIN PANEL <span className="arrow-icon" aria-hidden="true" /></a>}
                  <button className="btn-ghost profile-logout" type="button" onClick={signOut} disabled={signingOut}>{signingOut ? "KELUAR..." : "LOGOUT"} <span className="arrow-icon arrow-up" aria-hidden="true" /></button>
                </div>
              </div>
            </div>
          )}
        </div>

        {showAside && (
          <aside className="profile-aside" aria-label="Acara bulan ini dan etalase hadiah">
            <section className="card aside-card" aria-labelledby="aside-events">
              <header className="aside-head"><h2 id="aside-events">What&rsquo;s Happening This Month</h2><span>{monthLabel}</span></header>
              {events.length === 0 ? (
                <p className="aside-empty">Belum ada acara bulan ini.</p>
              ) : (
                <ul className="aside-list">
                  {events.map((event) => {
                    const date = new Date(`${event.event_date}T00:00:00`);
                    return (
                      <li key={event.id} className="aside-event">
                        <time className="aside-date" dateTime={event.event_date}><b>{date.getDate()}</b>{date.toLocaleDateString("id-ID", { month: "short" }).toUpperCase()}</time>
                        <div><strong>{event.title}</strong>{event.detail && <small>{event.detail}</small>}{event.time_text && <em>{event.time_text}</em>}</div>
                      </li>
                    );
                  })}
                </ul>
              )}
            </section>

            <section className="card aside-card" aria-labelledby="aside-showcase">
              <header className="aside-head"><h2 id="aside-showcase">Etalase Hadiah</h2><span>{totalStamps} STAMP</span></header>
              {rewards.length === 0 ? (
                <p className="aside-empty">Belum ada hadiah di etalase.</p>
              ) : (
                <ul className="showcase-grid">
                  {rewards.map((reward) => {
                    const ready = totalStamps >= reward.stamps_cost;
                    return (
                      <li key={reward.id} className={ready ? "is-ready" : ""}>
                        {reward.image_url && <img className="reward-photo" src={reward.image_url} alt={reward.title} loading="lazy" />}
                        <span className="showcase-cost"><b>{reward.stamps_cost}</b>stamp</span>
                        <strong>{reward.title}</strong>
                        {reward.detail && <small>{reward.detail}</small>}
                        <em>{ready ? "Bisa ditukar di kasir" : `Kurang ${reward.stamps_cost - totalStamps} stamp`}</em>
                        <i className="showcase-meter" aria-hidden="true"><b style={{ width: `${Math.min(100, (totalStamps / reward.stamps_cost) * 100)}%` }} /></i>
                      </li>
                    );
                  })}
                </ul>
              )}
              <p className="showcase-note">Tunjukkan QR member ke kasir untuk menukar. Stamp bisa ditabung, jadi kamu bebas pilih hadiah mana pun.</p>
            </section>

          </aside>
        )}
      </section>
      <PageFooter items={["COFFEE LOCA · MEDAN", "TAKE IT EASY", "© 2026"]} />
      {confirmDialog}

      {showAside && (
        <>
          <button
            ref={giftButtonRef}
            type="button"
            className={`gift-bubble${giftCount > 0 && !giftSeen ? " has-gifts" : ""}${giftOpen ? " is-open" : ""}`}
            onClick={() => { setGiftSeen(true); setGiftOpen((open) => !open); }}
            aria-haspopup="dialog"
            aria-expanded={giftOpen}
            aria-label={giftCount > 0 ? `Buka hadiahmu: ${vouchers.length} voucher, ${openPromos} promo belum diklaim` : "Buka voucher & promo"}
          >
            <GiftIcon />
            {giftCount > 0 && <b className="gift-count" aria-hidden="true">{giftCount}</b>}
          </button>
          {giftCount > 0 && !giftSeen && <span className="gift-hint" aria-hidden="true">Ada {giftCount} voucher buat kamu!</span>}

          {giftOpen && (
            <div className="gift-layer" onClick={() => setGiftOpen(false)}>
              <section className="gift-panel" role="dialog" aria-modal="true" aria-labelledby="gift-title" onClick={(event) => event.stopPropagation()}>
                <header className="gift-head">
                  <span className="gift-head-icon" aria-hidden="true"><GiftIcon /></span>
                  <div><span className="profile-kicker">HADIAH BUAT KAMU</span><h2 id="gift-title">Voucher &amp; Promo</h2></div>
                  <button ref={giftCloseRef} className="profile-modal-close" type="button" onClick={() => setGiftOpen(false)} aria-label="Tutup">×</button>
                </header>
                <div className="gift-body">
                  <section className="gift-section" aria-labelledby="gift-vouchers">
                    <h3 id="gift-vouchers">Voucher Kamu<span>{vouchers.length} AKTIF</span></h3>
                    {vouchers.length === 0 ? (
                      <p className="aside-empty">Belum ada voucher aktif. Klaim promo di bawah, voucher barumu akan muncul di sini.</p>
                    ) : (
                      <ul className="aside-list gift-list">
                        {vouchers.map(({ id, voucher, usesLeft, usesTotal, expires }) => (
                          <li key={id} className={`aside-voucher gift-ticket${id === birthday?.member_voucher_id ? " is-birthday" : ""}`}>
                            <div><strong>{voucher.title}</strong>{voucherValueLabel(voucher) && <b className="aside-badge">{voucherValueLabel(voucher)}</b>}{id === birthday?.member_voucher_id && <b className="aside-badge">ULANG TAHUN</b>}{voucher.detail && <small>{voucher.detail}</small>}</div>
                            <span>{usesTotal > 1 && <b>Sisa {usesLeft}/{usesTotal}x</b>}{expires ? `s/d ${formatDateId(expires)}` : "Tanpa batas"}</span>
                            <button type="button" className="aside-claim aside-show" onClick={() => { setVoucherRedeemed(false); setShownVoucher({ id, title: voucher.title, usesLeft, usesTotal }); }}>TUNJUKKAN KE KASIR</button>
                          </li>
                        ))}
                      </ul>
                    )}
                  </section>
                  <section className="gift-section" aria-labelledby="gift-promos">
                    <h3 id="gift-promos">Promo Bulan Ini<span>{monthLabel}</span></h3>
                    {claimNote && <p className={`notice aside-note${claimNote.tone === "error" ? " notice-error" : ""}`} role={claimNote.tone === "error" ? "alert" : "status"}>{claimNote.text}</p>}
                    {promos.length === 0 ? (
                      <p className="aside-empty">Promo bulan ini segera hadir.</p>
                    ) : (
                      <ul className="aside-list gift-list">
                        {promos.map((promo) => (
                          <li key={promo.id} className={`aside-promo gift-ticket${claimedPromoIds.has(promo.id) ? " is-claimed" : ""}`}>
                            <div><strong>{promo.title}</strong>{promo.badge && <b className="aside-badge">{promo.badge}</b>}{promo.detail && <small>{promo.detail}</small>}{promo.valid_until && <em>s/d {formatDateId(promo.valid_until)}</em>}</div>
                            {claimedPromoIds.has(promo.id)
                              ? <span className="aside-claimed">SUDAH DIKLAIM</span>
                              : <button type="button" className="aside-claim" disabled={claimingId !== null} onClick={() => claimPromo(promo)}>{claimingId === promo.id ? "MEMPROSES…" : `KLAIM · ${promo.claim_uses}x`}</button>}
                          </li>
                        ))}
                      </ul>
                    )}
                  </section>
                </div>
              </section>
            </div>
          )}
        </>
      )}

      {shownVoucher && (
        <div className="profile-qr-modal" role="dialog" aria-modal="true" aria-labelledby="voucher-qr-title" onClick={() => setShownVoucher(null)}>
          <div className="profile-qr-modal-card" onClick={(event) => event.stopPropagation()}>
            <button className="profile-modal-close" type="button" onClick={() => setShownVoucher(null)} aria-label="Tutup">×</button>
            <span id="voucher-qr-title">VOUCHER · TUNJUKKAN KE KASIR</span>
            {voucherRedeemed ? (
              <div className="profile-qr-large voucher-redeemed" role="status"><b>✓</b><span>Voucher berhasil dipakai</span></div>
            ) : (
              <div className="profile-qr-large"><QRCodeSVG value={`${VOUCHER_QR_PREFIX}${shownVoucher.id}`} size={240} bgColor="#ffffff" fgColor="#141414" level="M" /></div>
            )}
            <strong>{shownVoucher.title}</strong>
            <small>{voucherRedeemed ? "Terima kasih! Sisa pemakaian sudah diperbarui." : "Kasir akan scan QR ini, lalu voucher dipotong otomatis."}</small>
          </div>
        </div>
      )}

      {qrOpen && memberCode && (
        <div className="profile-qr-modal" role="dialog" aria-modal="true" aria-labelledby="qr-title" onClick={() => setQrOpen(false)}>
          <div className="profile-qr-modal-card" onClick={(event) => event.stopPropagation()}>
            <button ref={closeRef} className="profile-modal-close" type="button" onClick={() => setQrOpen(false)} aria-label="Tutup">×</button>
            <span id="qr-title">MEMBER CODE / STAMP</span>
            <div className="profile-qr-large"><QRCodeSVG value={memberCode} size={240} bgColor="#ffffff" fgColor="#141414" level="M" /></div>
            <strong>{displayName}</strong>
            <small>Tunjukkan kode ini ke kasir Coffee Loca untuk mendapatkan stamp.</small>
          </div>
        </div>
      )}
    </main>
  );
}

/** Wrapped present: box + ribbon, the lid (with bow) lifts when the bubble is hovered / opened. */
function GiftIcon() {
  return (
    <svg className="gift-icon" viewBox="0 0 48 48" aria-hidden="true">
      <rect className="gift-box" x="9" y="22" width="30" height="20" rx="2.5" />
      <rect className="gift-ribbon" x="21.5" y="22" width="5" height="20" />
      <g className="gift-lid">
        <path className="gift-bow" d="M24 14c-3-6-11-7-11-2.4 0 3.4 6.4 3.6 11 2.4zM24 14c3-6 11-7 11-2.4 0 3.4-6.4 3.6-11 2.4z" />
        <rect className="gift-box" x="6" y="14" width="36" height="9" rx="2.5" />
        <rect className="gift-ribbon" x="21.5" y="14" width="5" height="9" />
      </g>
    </svg>
  );
}
