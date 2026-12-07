"use client";

import { SITE } from "@/lib/site";
import { useCallback, useEffect, useMemo, useState, useRef } from "react";
import { getSupabaseClient } from "@/lib/supabase";
import { motion } from "motion/react";
import StoreScrollHero from "@/components/store/StoreScrollHero";
import { lenisRef } from "@/lib/lenis";
import EventsBoard, { upcomingCount, useEventsData, type EventRegistration } from "@/components/events/EventsBoard";
import PixelSprite, { PLACEHOLDER_SPRITES } from "@/components/store/PixelSprite";
import { useConfirm } from "@/components/ConfirmDialog";
import { dateParts, eventsError, feeLabel, fetchMyRegistrations, safeHttpUrl, upcomingRegistrations, type EventItem, type Registrations } from "@/lib/events";
import {
  DEFAULT_CATEGORIES, PRODUCT_COLUMNS, type CartLine, type Category, type Product, type StoreCategory,
  categoryLabel, fetchCategories, countdownText, formatIDR, hasStoreWhatsapp, isPreorder, preorderPhase, orderMessage, readCart, stockState, storeError, whatsappUrl, writeCart,
} from "@/lib/store";

type Sort = "new" | "price-asc" | "price-desc" | "name";
type Mode = "belanja" | "preorder" | "event";
type Placed = { id: number; message: string; url: string };
type Notice = { tone: "ok" | "error"; text: string } | null;
type Buyer = { id: string; name: string; approved: boolean; staff: boolean } | null;
/** Login that comes back to the EVENT tab (AuthScreen maps next=/events to /store#event). */
const EVENT_LOGIN = "/store/login?next=/events";

/** Public catalogue (anyone can browse) + cart. Ordering needs a signed-in, approved member; place_order() re-checks price and stock on the server. */
export default function StoreApp() {
  const [products, setProducts] = useState<Product[]>([]);
  const [categories, setCategories] = useState<Category[]>(DEFAULT_CATEGORIES);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState("");
  const [category, setCategory] = useState<StoreCategory | "all">("all");
  const [query, setQuery] = useState("");
  const [sort, setSort] = useState<Sort>("new");
  const [detail, setDetail] = useState<Product | null>(null);
  const [cart, setCart] = useState<CartLine[]>([]);
  const [cartReady, setCartReady] = useState(false);
  const [cartOpen, setCartOpen] = useState(false);
  const [buyer, setBuyer] = useState<Buyer>(null);
  const [note, setNote] = useState("");
  const [placing, setPlacing] = useState(false);
  const [placed, setPlaced] = useState<Placed | null>(null);
  const [notice, setNotice] = useState<Notice>(null);
  const [wish, setWish] = useState("");
  // main menu of /store: BELANJA (catalogue) or EVENT (schedule, formerly /events). Also set by ?tab=event / #event.
  const [mode, setMode] = useState<Mode>("belanja");
  const eventsData = useEventsData();
  // in-app event registration (supabase/event-registrations.sql): own registrations, MY EVENT popup, DAFTAR/BATAL busy state
  const [authReady, setAuthReady] = useState(false);
  const [regs, setRegs] = useState<Registrations>({ ready: false, enabled: false, list: [] });
  const [regBusy, setRegBusy] = useState<number | null>(null);
  const [myEventsOpen, setMyEventsOpen] = useState(false);
  const [confirm, confirmDialog] = useConfirm();

  useEffect(() => {
    const fromUrl = (): Mode | null => {
      const want = window.location.hash.slice(1) || new URLSearchParams(window.location.search).get("tab") || "";
      return want === "event" || want === "events" ? "event" : want === "belanja" || want === "preorder" ? want : null;
    };
    const initial = fromUrl();
    if (initial) { setMode(initial); jumpToMenu(true); }
    const onHash = () => { const next = fromUrl(); if (next) { setMode(next); jumpToMenu(false); } };
    window.addEventListener("hashchange", onHash);
    return () => window.removeEventListener("hashchange", onHash);
  }, []);

  useEffect(() => { setCart(readCart()); setCartReady(true); }, []);
  useEffect(() => { if (cartReady) writeCart(cart); }, [cart, cartReady]);

  const load = useCallback(async () => {
    try {
      const supabase = getSupabaseClient();
      const [{ data, error }, cats] = await Promise.all([
        supabase.from("store_products").select(PRODUCT_COLUMNS).eq("is_active", true).order("created_at", { ascending: false }),
        fetchCategories(supabase),
      ]);
      if (error) throw error;
      // Staff also receive hidden categories through RLS; the public catalogue only shows active ones.
      const shown = cats.list.filter((c) => c.is_active);
      const shownIds = new Set(shown.map((c) => c.id));
      setCategories(shown);
      // Hiding a category in admin also hides its products from the catalogue.
      setProducts(((data ?? []) as Product[]).filter((p) => cats.missing || shownIds.has(p.category)));
      setLoadError("");
    } catch (error) {
      setLoadError(storeError(error, "Katalog gagal dimuat."));
    }
    setLoading(false);
  }, []);
  useEffect(() => { load(); }, [load]);

  useEffect(() => {
    let active = true;
    (async () => {
      try {
        const supabase = getSupabaseClient();
        const { data } = await supabase.auth.getUser();
        if (!active || !data.user) return;
        const { data: row } = await supabase.from("profiles").select("full_name, role, approved").eq("id", data.user.id).maybeSingle();
        if (!active) return;
        setBuyer({
          id: data.user.id,
          name: row?.full_name || data.user.user_metadata?.full_name || "Member",
          approved: row ? row.approved !== false : true,
          staff: !!row && row.role !== "member",
        });
      } catch { /* browsing stays possible without a session */ }
      finally { if (active) setAuthReady(true); }
    })();
    return () => { active = false; };
  }, []);

  const loadRegs = useCallback(async (signedIn: boolean) => {
    try { setRegs(await fetchMyRegistrations(getSupabaseClient(), signedIn)); }
    catch { setRegs({ ready: true, enabled: false, list: [] }); }
  }, []);
  useEffect(() => { if (authReady) loadRegs(Boolean(buyer)); }, [authReady, buyer, loadRegs]);

  // Preorder countdowns: a clock that ticks every second, only while there are preorder items.
  const [now, setNow] = useState(() => Date.now());
  const hasPreorder = products.some(isPreorder);
  useEffect(() => {
    if (!hasPreorder) return;
    setNow(Date.now());
    const timer = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(timer);
  }, [hasPreorder]);
  /** null = regular item; otherwise where its preorder window is right now */
  const phaseOf = (p: Product) => preorderPhase(p, now);
  const orderable = (p: Product) => p.stock > 0 && (phaseOf(p)?.phase ?? "open") === "open";
  // READY STOCK = regular items; PREORDER = preorder items that haven't closed yet
  const pool = products.filter((p) => (mode === "preorder" ? isPreorder(p) && phaseOf(p)?.phase !== "closed" : !isPreorder(p)));
  const readyCount = products.filter((p) => !isPreorder(p)).length;
  const preorderCount = products.filter((p) => isPreorder(p) && preorderPhase(p, now)?.phase !== "closed").length;

  const byId = useMemo(() => new Map(products.map((p) => [p.id, p])), [products]);
  // drop cart lines whose product vanished / sold out, and cap quantities at current stock
  const lines = useMemo(() => cart.flatMap((l) => {
    const p = byId.get(l.id);
    return p && p.stock > 0 && phaseOf(p)?.phase !== "closed" ? [{ product: p, qty: Math.min(l.qty, p.stock) }] : [];
  }), [cart, byId]);
  const count = lines.reduce((n, l) => n + l.qty, 0);
  const total = lines.reduce((n, l) => n + l.qty * l.product.price, 0);

  const visible = useMemo(() => {
    const q = query.trim().toLowerCase();
    const list = pool.filter((p) => (category === "all" || p.category === category) && (!q || `${p.name} ${p.card_info ?? ""}`.toLowerCase().includes(q)));
    const sorted = [...list];
    if (sort === "price-asc") sorted.sort((a, b) => a.price - b.price);
    else if (sort === "price-desc") sorted.sort((a, b) => b.price - a.price);
    else if (sort === "name") sorted.sort((a, b) => a.name.localeCompare(b.name));
    return sorted;
  }, [pool, category, query, sort]);

  const counts = useMemo(() => {
    const m = new Map<string, number>();
    for (const p of pool) m.set(p.category, (m.get(p.category) ?? 0) + 1);
    return m;
  }, [pool]);

  function setQty(id: number, qty: number) {
    setCart((current) => {
      const p = byId.get(id);
      const next = Math.max(0, Math.min(qty, p?.stock ?? 99, 99));
      const rest = current.filter((l) => l.id !== id);
      return next > 0 ? [...rest, { id, qty: next }] : rest;
    });
  }
  const qtyOf = (id: number) => cart.find((l) => l.id === id)?.qty ?? 0;
  function add(p: Product) {
    if (!orderable(p)) return;
    setQty(p.id, qtyOf(p.id) + 1);
    setNotice({ tone: "ok", text: `${p.name} masuk ke tas.` });
  }

  async function checkout() {
    setNotice(null);
    if (!buyer) { window.location.href = "/store/login?next=/store"; return; }
    if (!buyer.approved && !buyer.staff) { setNotice({ tone: "error", text: "Akunmu belum diverifikasi owner, jadi belum bisa memesan." }); return; }
    if (lines.length === 0) return;
    setPlacing(true);
    try {
      const supabase = getSupabaseClient();
      const { data, error } = await supabase.rpc("place_order", { items: lines.map((l) => ({ product_id: l.product.id, qty: l.qty })), order_note: note.trim() || null });
      if (error) throw error;
      const id = Number(data);
      // Show what the server saved, not what the browser believed.
      const { data: saved } = await supabase.from("store_orders").select("id, buyer_name, total, note, store_order_items(name, price, qty)").eq("id", id).maybeSingle();
      const items = (saved?.store_order_items ?? lines.map((l) => ({ name: l.product.name, price: l.product.price, qty: l.qty }))) as { name: string; price: number; qty: number }[];
      const message = orderMessage({ id, buyer_name: saved?.buyer_name ?? buyer.name, total: saved?.total ?? total, note: saved?.note ?? note, items });
      setPlaced({ id, message, url: whatsappUrl(message) });
      setCart([]);
      setNote("");
      load();
    } catch (error) {
      setNotice({ tone: "error", text: storeError(error, "Pesanan gagal dibuat.") });
      load(); // stock may have changed
    }
    setPlacing(false);
  }

  async function sendWish() {
    const text = wish.trim();
    if (!text) return;
    if (!buyer) { window.location.href = "/store/login?next=/store"; return; }
    const { error } = await getSupabaseClient().from("store_wishlist").insert({ note: text, product_id: detail?.id ?? null });
    if (error) setNotice({ tone: "error", text: storeError(error, "Titipan gagal dikirim.") });
    else { setNotice({ tone: "ok", text: "Titipan terkirim. Kami kabari lewat WhatsApp kalau barangnya ada." }); setWish(""); }
  }

  async function copyMessage() {
    if (!placed) return;
    try { await navigator.clipboard.writeText(placed.message); setNotice({ tone: "ok", text: "Pesan disalin." }); }
    catch { setNotice({ tone: "error", text: "Tidak bisa menyalin otomatis. Tekan lama pada teks pesan untuk menyalin." }); }
  }

  /** DAFTAR: sign up in the app (shows in MY EVENT), then continue where the admin set it up: the event's own
   *  registration link, or — without one — a WhatsApp chat with the shop, message prefilled. The tab is opened before
   *  the request (inside the click) so browsers don't block it as a popup. */
  async function registerEvent(event: EventItem) {
    setNotice(null);
    if (!buyer) { window.location.href = EVENT_LOGIN; return; }
    if (!buyer.approved && !buyer.staff) { setNotice({ tone: "error", text: "Akunmu belum diverifikasi owner, jadi belum bisa daftar event." }); return; }
    const target = eventFollowUpUrl(event, buyer.name);
    const tab = window.open("", "_blank");
    setRegBusy(event.id);
    const { error } = await getSupabaseClient().rpc("register_event", { p_event_id: event.id });
    if (error) {
      tab?.close();
      setNotice({ tone: "error", text: eventsError(error, "Gagal mendaftar event.") });
    } else {
      setNotice({ tone: "ok", text: `Kamu terdaftar di “${event.title}”. Lanjutkan di ${safeHttpUrl(event.registration_url) ? "halaman pendaftaran" : "WhatsApp"}; cek kapan saja di MY EVENT.` });
      if (tab) tab.location.href = target; else window.location.href = target;
    }
    await loadRegs(true);
    setRegBusy(null);
  }

  async function cancelEvent(event: Pick<EventItem, "id" | "title">) {
    const ok = await confirm({ title: `Batal ikut “${event.title}”?`, message: "Kamu bisa daftar lagi selama event-nya belum lewat.", confirmLabel: "YA, BATAL", cancelLabel: "TETAP IKUT", tone: "danger" });
    if (!ok) return;
    setNotice(null);
    setRegBusy(event.id);
    const { error } = await getSupabaseClient().rpc("cancel_event_registration", { p_event_id: event.id });
    if (error) setNotice({ tone: "error", text: eventsError(error, "Gagal membatalkan pendaftaran.") });
    else setNotice({ tone: "ok", text: `Pendaftaran “${event.title}” dibatalkan.` });
    await loadRegs(true);
    setRegBusy(null);
  }

  const myUpcoming = useMemo(() => upcomingRegistrations(regs.list), [regs.list]);
  const registration: EventRegistration = {
    enabled: regs.enabled,
    ids: new Set(regs.list.map((r) => r.event_id)),
    busyId: regBusy,
    onRegister: registerEvent,
    followUpUrl: (event: EventItem) => eventFollowUpUrl(event, buyer?.name ?? "Member"),
    onCancel: cancelEvent,
  };
  function openEventsTab() {
    setMyEventsOpen(false);
    setCartOpen(false);
    chooseMode("event");
    jumpToMenu(false);
  }

  /** Scrolls to the BELANJA / EVENT menu (right after the hero). */
  function jumpToMenu(instant: boolean) {
    requestAnimationFrame(() => {
      const lenis = lenisRef.current;
      if (lenis) lenis.scrollTo("#katalog", instant ? { offset: -70, immediate: true } : { offset: -70, duration: 1.2 });
      else document.getElementById("katalog")?.scrollIntoView({ behavior: instant ? "auto" : "smooth" });
    });
  }
  function chooseMode(next: Mode) {
    setMode(next);
    window.history.replaceState(null, "", `#${next}`);
  }
  /** Hero buttons: "event", or a catalogue category: "boardgame" / "accessories" / "pokemon" (first pokemon_* one) / "all". */
  function pickFromHero(key: string) {
    if (key === "event") chooseMode("event");
    else {
      const match = key === "all" ? null : categories.find((c) => c.id === key) ?? categories.find((c) => c.id.startsWith(key));
      setCategory(match ? match.id : "all");
      chooseMode("belanja");
    }
    jumpToMenu(false);
  }

  const noticeEl = notice && <p className={`notice store-notice${notice.tone === "error" ? " notice-error" : ""}`} role={notice.tone === "error" ? "alert" : "status"}>{notice.text}</p>;

  return (
    <>
    <StoreScrollHero
      title={<>LOCAMART<br /><em>Official retailer and weekly event</em></>}
      intro={<p className="pxs-intro">Pokemon &amp; Riftbound Weekly official event</p>}
      player={buyer ? buyer.name.split(" ")[0].toUpperCase() : "GUEST"}
      myEvents={myUpcoming.length}
      onMyEvents={() => { setNotice(null); setMyEventsOpen(true); }}
      bag={count}
      onBag={() => { setNotice(null); setCartOpen(true); }}
      onPick={pickFromHero}
    />
    {confirmDialog}

    <nav className="store-contact" aria-label="Hubungi admin Loca Mart">
      <span className="store-contact-text"><PixelSprite name="chat" /><span><b>BUTUH BANTUAN?</b><small>Tanya stok, preorder & event ke admin Loca Mart</small></span></span>
      <span className="store-contact-links">
        <a className="is-wa" href={SITE.whatsappLink} target="_blank" rel="noopener noreferrer">WHATSAPP <PixelSprite name="cursor" /></a>
        <a href={SITE.instagram} target="_blank" rel="noopener noreferrer">INSTAGRAM</a>
        <a href={SITE.tiktok} target="_blank" rel="noopener noreferrer">TIKTOK</a>
      </span>
    </nav>

    <section className="store-content store-shop" id="katalog" aria-label="Loca Mart">
      <h2 className="px-section-title"><PixelSprite name="star" /> PILIH MENU <PixelSprite name="star" /></h2>
      <div className="pxm-menu" role="tablist" aria-label="Menu Loca Mart">
        <button type="button" role="tab" id="tab-belanja" aria-selected={mode === "belanja"} aria-controls="panel-menu" className={mode === "belanja" ? "is-active" : ""} onClick={() => chooseMode("belanja")}>
          <PixelSprite name="cursor" className="pxm-cursor" /><PixelSprite name="bag" className="pxm-icon" />
          <span><strong>READY STOCK</strong><small>PSA SLAB | Sealed | Product | Aksesoris</small></span>
          <b>x{readyCount}</b>
        </button>
        <button type="button" role="tab" id="tab-preorder" aria-selected={mode === "preorder"} aria-controls="panel-menu" className={mode === "preorder" ? "is-active" : ""} onClick={() => chooseMode("preorder")}>
          <PixelSprite name="cursor" className="pxm-cursor" /><PixelSprite name="clock" className="pxm-icon" />
          <span><strong>PREORDER</strong><small>Open &amp; close preorder</small></span>
          <b>x{preorderCount}</b>
        </button>
        <button type="button" role="tab" id="tab-event" aria-selected={mode === "event"} aria-controls="panel-menu" className={mode === "event" ? "is-active" : ""} onClick={() => chooseMode("event")}>
          <PixelSprite name="cursor" className="pxm-cursor" /><PixelSprite name="trophy" className="pxm-icon" />
          <span><strong>EVENT</strong><small>Turnamen &amp; kegiatan</small></span>
          <b>x{upcomingCount(eventsData.events)}</b>
        </button>
      </div>

      <div id="panel-menu" role="tabpanel" aria-labelledby={`tab-${mode}`} className="pxm-panel">
      {mode === "event" ? <>{!myEventsOpen && !cartOpen && !detail && noticeEl}<EventsBoard data={eventsData} registration={registration} /></> : (<>
      <h3 className="px-subtitle">PILIH KATEGORI</h3>
      <div className="store-cats store-tabs" role="tablist" aria-label="Kategori">
        <button type="button" role="tab" aria-selected={category === "all"} className={category === "all" ? "is-active" : ""} onClick={() => setCategory("all")}>
          <span className="store-tab-no"><PixelSprite name="cursor" className="px-tab-cursor" />00</span><span className="store-tab-copy"><strong>Semua</strong><small>SEMUA BARANG</small></span><span className="store-tab-count">x{pool.length}</span>
        </button>
        {categories.map((c, i) => (
          <button key={c.id} type="button" role="tab" aria-selected={category === c.id} className={category === c.id ? "is-active" : ""} onClick={() => setCategory(c.id)}>
            <span className="store-tab-no"><PixelSprite name="cursor" className="px-tab-cursor" />{String(i + 1).padStart(2, "0")}</span><span className="store-tab-copy"><strong>{c.label}</strong><small>KATEGORI</small></span><span className="store-tab-count">x{counts.get(c.id) ?? 0}</span>
          </button>
        ))}
      </div>

      <div className="store-toolbar">
        <label className="field store-search"><span>CARI</span><input type="search" value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Nama barang atau nomor kartu" /></label>
        <label className="field store-sort"><span>URUTKAN</span>
          <select value={sort} onChange={(e) => setSort(e.target.value as Sort)}>
            <option value="new">Terbaru</option><option value="price-asc">Harga terendah</option><option value="price-desc">Harga tertinggi</option><option value="name">Nama A–Z</option>
          </select>
        </label>
      </div>

      {!detail && !cartOpen && !placed && !myEventsOpen && noticeEl}

      {loading ? <p className="store-empty">Memuat katalog…</p>
        : loadError ? <p className="notice notice-error" role="alert">{loadError}</p>
        : visible.length === 0 ? <p className="store-empty">{pool.length === 0 ? (mode === "preorder" ? "Belum ada preorder yang dibuka. Pantau terus, ya!" : "Katalog belum diisi. Segera hadir.") : "Tidak ada barang yang cocok."}</p>
        : (
          <ul className="store-products">
            {visible.map((p, i) => {
              const s = stockState(p.stock);
              const po = phaseOf(p);
              return (
                <motion.li
                  key={p.id}
                  className={`store-card${s.tone === "out" ? " is-out" : ""}`}
                  initial={{ opacity: 0, y: 28 }}
                  whileInView={{ opacity: 1, y: 0 }}
                  viewport={{ once: true, margin: "0px 0px -8% 0px" }}
                  transition={{ duration: 0.36, delay: (i % 4) * 0.07, ease: (t: number) => Math.ceil(t * 4) / 4 }}
                >
                  <span className="store-card-no">#{String(i + 1).padStart(2, "0")}</span>
                  <button type="button" className="store-card-art" onClick={() => setDetail(p)} aria-label={`Lihat ${p.name}`}>
                    {p.image_url ? <img src={p.image_url} alt="" loading="lazy" /> : <PixelSprite name={PLACEHOLDER_SPRITES[p.id % PLACEHOLDER_SPRITES.length]} className="store-card-placeholder" />}
                    <span className={`store-badge is-${s.tone}`}>{s.label}</span>
                    {s.tone === "out" && <span className="px-soldout" aria-hidden="true">SOLD OUT</span>}
                    {po && <PreorderTimer phase={po.phase} left={po.until - now} />}
                  </button>
                  <small className="store-card-cat">{categoryLabel(p.category, categories)}{p.card_info ? ` · ${p.card_info}` : ""}</small>
                  <strong>{p.name}</strong>
                  <span className="store-price"><PixelSprite name="cash" className="px-cash" />{formatIDR(p.price)}</span>
                  <button type="button" className="btn-red store-add" disabled={!orderable(p)} onClick={() => add(p)}>{s.tone === "out" ? "HABIS" : po?.phase === "soon" ? "BELUM DIBUKA" : qtyOf(p.id) > 0 ? `DI TAS (${qtyOf(p.id)})` : po ? "+ PREORDER" : "+ TAMBAH"}</button>
                </motion.li>
              );
            })}
          </ul>
        )}
      </>)}
      </div>

      {count > 0 && !cartOpen && (
        <button type="button" className="store-cartbar" onClick={() => setCartOpen(true)}>
          <PixelSprite name="bag" className="px-cartbar-bag" /><span>Tas · {count} barang</span><b>{formatIDR(total)}</b>
        </button>
      )}

      {detail && (
        <div className="store-overlay" data-lenis-prevent role="dialog" aria-modal="true" aria-label={detail.name} onClick={(e) => { if (e.target === e.currentTarget) setDetail(null); }}>
          <div className="store-sheet">
            <button type="button" className="store-close" onClick={() => setDetail(null)} aria-label="Tutup">×</button>
            <ProductGallery key={detail.id} product={detail} />
            <small className="store-card-cat">{categoryLabel(detail.category, categories)}{detail.card_info ? ` · ${detail.card_info}` : ""}</small>
            {noticeEl}
            <h2>{detail.name}</h2>
            {phaseOf(detail) && <PreorderTimer phase={phaseOf(detail)!.phase} left={phaseOf(detail)!.until - now} wide />}
            <p className="store-price"><PixelSprite name="cash" className="px-cash" />{formatIDR(detail.price)} <span className={`store-badge is-${stockState(detail.stock).tone}`}>{stockState(detail.stock).label}</span></p>
            {detail.description && <p className="store-desc">{detail.description}</p>}
            {phaseOf(detail)?.phase === "soon" ? (
              <button type="button" className="btn-red" disabled>PREORDER BELUM DIBUKA</button>
            ) : detail.stock > 0 ? (
              <button type="button" className="btn-red" onClick={() => { add(detail); setDetail(null); setCartOpen(true); }}>{phaseOf(detail) ? "+ PREORDER KE TAS" : "+ MASUKKAN KE TAS"}</button>
            ) : (
              <div className="store-wish">
                <p>Barang ini sedang habis. Titip cari, kami kabari kalau sudah ada.</p>
                <input value={wish} onChange={(e) => setWish(e.target.value)} maxLength={200} placeholder={`mis. ${detail.name}, 2 pcs`} />
                <button type="button" className="btn-outline" onClick={sendWish}>TITIP CARI</button>
              </div>
            )}
          </div>
        </div>
      )}

      {myEventsOpen && (
        <div className="store-overlay" data-lenis-prevent role="dialog" aria-modal="true" aria-labelledby="myevents-title" onClick={(e) => { if (e.target === e.currentTarget && regBusy === null) setMyEventsOpen(false); }}>
          <div className="store-sheet store-myevents">
            <button type="button" className="store-close" onClick={() => setMyEventsOpen(false)} aria-label="Tutup">×</button>
            <span className="eyebrow"><i /> MY EVENT</span>
            <h2 id="myevents-title">{!buyer ? "Masuk dulu, player." : !regs.enabled || myUpcoming.length === 0 ? "Belum ada event." : `${myUpcoming.length} event menunggumu.`}</h2>
            {noticeEl}
            {!buyer ? (
              <>
                <p className="store-desc">Login untuk daftar turnamen &amp; kegiatan Loca, lalu semua event yang kamu ikuti terkumpul di sini.</p>
                <a className="btn-red" href={EVENT_LOGIN}>MASUK / DAFTAR AKUN</a>
                <button type="button" className="btn-outline" onClick={openEventsTab}>LIHAT JADWAL EVENT</button>
              </>
            ) : !regs.enabled ? (
              <>
                <p className="store-desc">Daftar event lewat aplikasi segera hadir. Sementara itu, daftar lewat tombol DAFTAR di tab Event.</p>
                <button type="button" className="btn-red" onClick={openEventsTab}>LIHAT JADWAL EVENT</button>
              </>
            ) : myUpcoming.length === 0 ? (
              <>
                <p className="store-desc">Kamu belum daftar event apa pun. Pilih turnamen atau kegiatan di tab Event, lalu tekan DAFTAR.</p>
                <button type="button" className="btn-red" onClick={openEventsTab}>CARI EVENT</button>
              </>
            ) : (
              <>
                <ul className="myevents-list">
                  {myUpcoming.map(({ event }) => {
                    if (!event) return null;
                    const parts = dateParts(event.event_date);
                    const fee = feeLabel(event.fee);
                    return (
                      <li key={event.id}>
                        <span className="myevents-date"><small>{parts.month}</small><b>{parts.day}</b></span>
                        <span className="myevents-info">
                          <strong>{event.title}</strong>
                          <small>{parts.weekday}{event.time_text ? ` · ${event.time_text}` : ""}{fee ? ` · ${fee}` : ""}</small>
                        </span>
                        <button type="button" className="myevents-cancel" disabled={regBusy === event.id} onClick={() => cancelEvent(event)}>{regBusy === event.id ? "…" : "BATAL"}</button>
                      </li>
                    );
                  })}
                </ul>
                <button type="button" className="btn-outline" onClick={openEventsTab}>LIHAT SEMUA EVENT</button>
              </>
            )}
          </div>
        </div>
      )}

      {(cartOpen || placed) && (
        <div className="store-overlay" data-lenis-prevent role="dialog" aria-modal="true" aria-label="Tas belanja" onClick={(e) => { if (e.target === e.currentTarget && !placing) { setCartOpen(false); } }}>
          <div className="store-sheet store-cart">
            <button type="button" className="store-close" onClick={() => { setCartOpen(false); setPlaced(null); }} aria-label="Tutup">×</button>
            {placed ? (
              <>
                <span className="eyebrow"><i /> PESANAN #{placed.id} TERCATAT</span>
                <h2>Tinggal konfirmasi.</h2>
                {noticeEl}
                <p className="store-desc">Pesananmu sudah masuk ke admin. Kirim pesan ini lewat WhatsApp supaya cepat diproses. Stok dicek dulu, dan belum dikunci sebelum dikonfirmasi.</p>
                <button type="button" className="btn-outline" onClick={copyMessage}>SALIN PESAN</button>
                <pre className="store-message">{placed.message}</pre>
                <a className="btn-red" href={placed.url} target="_blank" rel="noopener noreferrer">KIRIM VIA WHATSAPP</a>
                {!hasStoreWhatsapp && <p className="field-hint">Chat ke owner akan terbuka. Tempel pesan di atas (tombol salin) karena nomor toko belum diatur.</p>}
              </>
            ) : (
              <>
                <span className="eyebrow"><i /> TAS BELANJA</span>
                <h2>{lines.length === 0 ? "Tas masih kosong." : "Periksa pesananmu."}</h2>
                {notice?.tone === "error" && noticeEl}
                {lines.length === 0 && (
                  <>
                    <p className="store-desc">Pilih barang di katalog, tekan + TAMBAH, dan semuanya terkumpul di tas ini.</p>
                    <button type="button" className="btn-red" onClick={() => { setCartOpen(false); chooseMode("belanja"); jumpToMenu(false); }}>MULAI BELANJA</button>
                  </>
                )}
                {lines.length > 0 && (
                  <ul className="store-lines">
                    {lines.map(({ product: p, qty }) => (
                      <li key={p.id}>
                        <span><strong>{p.name}</strong><small>{formatIDR(p.price)}{qty >= p.stock ? " · stok maksimal" : ""}</small></span>
                        <span className="store-qty">
                          <button type="button" onClick={() => setQty(p.id, qty - 1)} aria-label={`Kurangi ${p.name}`}>−</button>
                          <b>{qty}</b>
                          <button type="button" onClick={() => setQty(p.id, qty + 1)} disabled={qty >= p.stock} aria-label={`Tambah ${p.name}`}>+</button>
                        </span>
                        <b className="store-line-total">{formatIDR(p.price * qty)}</b>
                      </li>
                    ))}
                  </ul>
                )}
                {lines.length > 0 && (
                  <>
                    <label className="field"><span>CATATAN (OPSIONAL)</span><input value={note} onChange={(e) => setNote(e.target.value)} maxLength={300} placeholder="mis. ambil di kedai hari Sabtu" /></label>
                    <p className="store-total"><span>Total</span><b>{formatIDR(total)}</b></p>
                    {!buyer && <p className="field-hint">Kamu perlu masuk sebagai member untuk memesan. Isi tas tetap tersimpan.</p>}
                    <button type="button" className="btn-red" disabled={placing} onClick={checkout}>{placing ? "MEMPROSES…" : buyer ? "PESAN VIA WHATSAPP" : "MASUK UNTUK MEMESAN"}</button>
                  </>
                )}
              </>
            )}
          </div>
        </div>
      )}
    </section>
    </>
  );
}

/** Countdown strip on a preorder card / sheet: "OPEN DALAM" before the window, "TUTUP DALAM" while open. */
function PreorderTimer({ phase, left, wide = false }: { phase: "soon" | "open" | "closed"; left: number; wide?: boolean }) {
  return (
    <span className={`px-preorder is-${phase}${wide ? " is-wide" : ""}`} role="timer">
      <PixelSprite name="clock" />
      <small>{phase === "soon" ? "OPEN DALAM" : phase === "open" ? "TUTUP DALAM" : "PREORDER"}</small>
      <b>{phase === "closed" ? "DITUTUP" : countdownText(left)}</b>
    </span>
  );
}

/** Where DAFTAR continues after the in-app sign-up: the event's registration link, else WhatsApp with the details. */
export function eventFollowUpUrl(event: Pick<EventItem, "title" | "event_date" | "time_text" | "registration_url">, name: string) {
  const url = safeHttpUrl(event.registration_url);
  if (url) return url;
  const { weekday, day, month } = dateParts(event.event_date);
  return whatsappUrl(`Halo Loca Mart, saya ${name} mau daftar event "${event.title}" (${weekday}, ${day} ${month}${event.time_text ? ` · ${event.time_text}` : ""}).`);
}

/** Detail sheet photos: the selected photo + thumbnails (tap, or swipe the big photo) when a product has more than one. */
function ProductGallery({ product }: { product: Product }) {
  const photos = product.image_urls?.length ? product.image_urls : product.image_url ? [product.image_url] : [];
  const [index, setIndex] = useState(0);
  const touchX = useRef<number | null>(null);
  const go = (delta: number) => setIndex((i) => (i + delta + photos.length) % photos.length);
  if (photos.length === 0) return <div className="store-sheet-art"><PixelSprite name={PLACEHOLDER_SPRITES[product.id % PLACEHOLDER_SPRITES.length]} className="store-card-placeholder" /></div>;
  return (
    <div className="store-gallery">
      <div className="store-sheet-art" onTouchStart={(e) => { touchX.current = e.touches[0].clientX; }} onTouchEnd={(e) => { if (touchX.current === null || photos.length < 2) return; const dx = e.changedTouches[0].clientX - touchX.current; if (Math.abs(dx) > 40) go(dx < 0 ? 1 : -1); touchX.current = null; }}>
        <img src={photos[index]} alt={`${product.name} (${index + 1}/${photos.length})`} />
        {photos.length > 1 && <>
          <button type="button" className="store-gallery-nav is-prev" onClick={() => go(-1)} aria-label="Foto sebelumnya">‹</button>
          <button type="button" className="store-gallery-nav is-next" onClick={() => go(1)} aria-label="Foto berikutnya">›</button>
          <span className="store-gallery-count">{index + 1}/{photos.length}</span>
        </>}
      </div>
      {photos.length > 1 && (
        <ul className="store-gallery-thumbs">
          {photos.map((url, i) => <li key={url}><button type="button" className={i === index ? "is-active" : ""} onClick={() => setIndex(i)} aria-label={`Foto ${i + 1}`}><img src={url} alt="" loading="lazy" /></button></li>)}
        </ul>
      )}
    </div>
  );
}
