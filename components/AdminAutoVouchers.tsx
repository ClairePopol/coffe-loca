"use client";

import { FormEvent, useCallback, useEffect, useState } from "react";
import { getSupabaseClient } from "@/lib/supabase";
import { errorMessage, type VoucherSettings, type VoucherValueType } from "@/lib/content";

type Status = { tone: "ok" | "error"; text: string } | null;
// Number fields stay strings while typing (an empty box must not turn into 0).
type Draft = { welcome_type: VoucherValueType; welcome_amount: string; welcome_product: string; birthday_type: VoucherValueType; birthday_amount: string; birthday_product: string; welcome_enabled: boolean; welcome_percent: string; welcome_valid_days: string; birthday_enabled: boolean; birthday_percent: string; welcome_title: string; welcome_detail: string; birthday_title: string; birthday_detail: string };

const COLUMNS = "welcome_type, welcome_amount, welcome_product, birthday_type, birthday_amount, birthday_product, welcome_enabled, welcome_percent, welcome_valid_days, birthday_enabled, birthday_percent, welcome_title, welcome_detail, birthday_title, birthday_detail, updated_at";
const toDraft = (s: VoucherSettings): Draft => ({ welcome_type: s.welcome_type ?? "percent", welcome_amount: s.welcome_amount === null || s.welcome_amount === undefined ? "" : String(s.welcome_amount), welcome_product: s.welcome_product ?? "", birthday_type: s.birthday_type ?? "percent", birthday_amount: s.birthday_amount === null || s.birthday_amount === undefined ? "" : String(s.birthday_amount), birthday_product: s.birthday_product ?? "", welcome_enabled: s.welcome_enabled, welcome_percent: String(s.welcome_percent), welcome_valid_days: String(s.welcome_valid_days), birthday_enabled: s.birthday_enabled, birthday_percent: String(s.birthday_percent), welcome_title: s.welcome_title, welcome_detail: s.welcome_detail, birthday_title: s.birthday_title, birthday_detail: s.birthday_detail });

/** {persen} → the percent number, {nilai} → the value as the member reads it ("10%", "Rp 10.000", the free product). */
const rupiah = (amount: string) => (amount ? `Rp ${Number(amount).toLocaleString("id-ID")}` : "…");
function valueText(type: VoucherValueType, percent: string, amount: string, product: string) {
  return type === "percent" ? `${percent || "…"}%` : type === "amount" ? rupiah(amount) : product.trim() || "…";
}
const fill = (text: string, percent: string, nilai: string) => text.replaceAll("{persen}", percent || "…").replaceAll("{nilai}", nilai);

/** Suggested texts per value type; switching the type swaps them in only while the admin hasn't customised the old ones. */
const DEFAULT_TEXT = {
  welcome: {
    percent: ["Voucher Welcome {persen}%", "Selamat datang di Coffee Loca! Diskon {persen}% untuk 1x transaksi. Tunjukkan QR voucher ini ke kasir."],
    amount: ["Voucher Welcome {nilai}", "Selamat datang di Coffee Loca! Potongan {nilai} untuk 1x transaksi. Tunjukkan QR voucher ini ke kasir."],
    product: ["Welcome: Gratis {nilai}", "Selamat datang di Coffee Loca! Dapatkan {nilai} gratis. Tunjukkan QR voucher ini ke kasir."],
  },
  birthday: {
    percent: ["Voucher Ulang Tahun {persen}%", "Selamat ulang tahun! Diskon {persen}% untuk 1x transaksi, hadiah dari Coffee Loca. Tunjukkan QR voucher ini ke kasir."],
    amount: ["Voucher Ulang Tahun {nilai}", "Selamat ulang tahun! Potongan {nilai} untuk 1x transaksi, hadiah dari Coffee Loca. Tunjukkan QR voucher ini ke kasir."],
    product: ["Ulang Tahun: Gratis {nilai}", "Selamat ulang tahun! Dapatkan {nilai} gratis, hadiah dari Coffee Loca. Tunjukkan QR voucher ini ke kasir."],
  },
} as const;
const TYPES: [VoucherValueType, string][] = [["percent", "Diskon persen (%)"], ["amount", "Potongan nominal (Rp)"], ["product", "Gratis produk"]];

/** Whole number within [min, max], or null. */
function wholeIn(value: string, min: number, max: number) {
  const n = Number(value);
  return Number.isInteger(n) && n >= min && n <= max ? n : null;
}

function Switch({ on, label, onToggle }: { on: boolean; label: string; onToggle: () => void }) {
  return (
    <button type="button" role="switch" aria-checked={on} aria-label={label} className={`admin-switch${on ? " is-on" : ""}`} onClick={onToggle}>
      <span aria-hidden="true" /><b>{on ? "AKTIF" : "MATI"}</b>
    </button>
  );
}

/**
 * Admin panel → Coffee → Voucher & promo, above the content card (Admin Umum / Owner): the automatic vouchers of
 * supabase/auto-vouchers.sql. Welcome = once, when a new member's account is verified; birthday = once a year, in the
 * member's birth month. Both 1x use; a change only affects vouchers granted after saving.
 */
export default function AdminAutoVouchers() {
  const [saved, setSaved] = useState<VoucherSettings | null>(null);
  const [draft, setDraft] = useState<Draft | null>(null);
  const [status, setStatus] = useState<Status>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  const load = useCallback(async () => {
    const { data, error } = await getSupabaseClient().from("voucher_settings").select(COLUMNS).maybeSingle();
    if (error) setStatus({ tone: "error", text: errorMessage(error, "Pengaturan voucher otomatis gagal dimuat.") });
    else if (data) { setSaved(data as VoucherSettings); setDraft(toDraft(data as VoucherSettings)); }
    setLoading(false);
  }, []);

  useEffect(() => { load(); }, [load]);

  const set = <K extends keyof Draft>(key: K, value: Draft[K]) => { setDraft((current) => (current ? { ...current, [key]: value } : current)); setStatus(null); };
  /** Change a voucher's value type; swap in that type's suggested texts if the current ones are still the old type's suggestion. */
  function setType(kind: "welcome" | "birthday", next: VoucherValueType) {
    setDraft((current) => {
      if (!current) return current;
      const prev = current[`${kind}_type`];
      const [prevTitle, prevDetail] = DEFAULT_TEXT[kind][prev];
      const [nextTitle, nextDetail] = DEFAULT_TEXT[kind][next];
      return { ...current, [`${kind}_type`]: next, [`${kind}_title`]: current[`${kind}_title`] === prevTitle ? nextTitle : current[`${kind}_title`], [`${kind}_detail`]: current[`${kind}_detail`] === prevDetail ? nextDetail : current[`${kind}_detail`] };
    });
    setStatus(null);
  }
  const dirty = Boolean(saved && draft && JSON.stringify(toDraft(saved)) !== JSON.stringify(draft));

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!draft || saving) return;
    const welcomePercent = wholeIn(draft.welcome_percent, 1, 100);
    const welcomeDays = wholeIn(draft.welcome_valid_days, 1, 365);
    const birthdayPercent = wholeIn(draft.birthday_percent, 1, 100);
    const welcomeAmount = wholeIn(draft.welcome_amount, 1, 100_000_000);
    const birthdayAmount = wholeIn(draft.birthday_amount, 1, 100_000_000);
    if (welcomePercent === null || birthdayPercent === null) { setStatus({ tone: "error", text: "Diskon harus angka bulat 1 sampai 100." }); return; }
    if ((draft.welcome_type === "amount" && welcomeAmount === null) || (draft.birthday_type === "amount" && birthdayAmount === null)) { setStatus({ tone: "error", text: "Nominal potongan harus angka rupiah bulat (maks. 100.000.000)." }); return; }
    if ((draft.welcome_type === "product" && !draft.welcome_product.trim()) || (draft.birthday_type === "product" && !draft.birthday_product.trim())) { setStatus({ tone: "error", text: "Isi nama produk gratisnya." }); return; }
    if (!draft.welcome_title.trim() || !draft.birthday_title.trim()) { setStatus({ tone: "error", text: "Nama voucher tidak boleh kosong." }); return; }
    if (welcomeDays === null) { setStatus({ tone: "error", text: "Masa berlaku voucher welcome harus 1 sampai 365 hari." }); return; }
    setSaving(true);
    setStatus(null);
    try {
      const { data, error } = await getSupabaseClient().from("voucher_settings")
        .update({ welcome_type: draft.welcome_type, welcome_amount: draft.welcome_type === "amount" ? welcomeAmount : null, welcome_product: draft.welcome_type === "product" ? draft.welcome_product.trim() : null, birthday_type: draft.birthday_type, birthday_amount: draft.birthday_type === "amount" ? birthdayAmount : null, birthday_product: draft.birthday_type === "product" ? draft.birthday_product.trim() : null, welcome_enabled: draft.welcome_enabled, welcome_percent: welcomePercent, welcome_valid_days: welcomeDays, birthday_enabled: draft.birthday_enabled, birthday_percent: birthdayPercent, welcome_title: draft.welcome_title.trim(), welcome_detail: draft.welcome_detail.trim(), birthday_title: draft.birthday_title.trim(), birthday_detail: draft.birthday_detail.trim() })
        .eq("id", true).select(COLUMNS).maybeSingle();
      if (error) throw error;
      // RLS turns a not-allowed update into "0 rows" instead of an error
      if (!data) throw new Error("Pengaturan tidak tersimpan. Hanya Admin Umum dan Owner yang bisa mengubahnya.");
      setSaved(data as VoucherSettings);
      setDraft(toDraft(data as VoucherSettings));
      setStatus({ tone: "ok", text: "Tersimpan. Berlaku untuk voucher yang diberikan mulai sekarang." });
    } catch (error) {
      setStatus({ tone: "error", text: errorMessage(error, "Pengaturan gagal disimpan.") });
    } finally {
      setSaving(false);
    }
  }

  /** The value input that matches the picked type (percent / rupiah / product name). */
  function valueField(kind: "welcome" | "birthday") {
    if (!draft) return null;
    const type = draft[`${kind}_type`];
    const off = !draft[`${kind}_enabled`];
    if (type === "percent") return <label className="field"><span>DISKON (%)</span><input type="number" inputMode="numeric" min={1} max={100} step={1} required value={draft[`${kind}_percent`]} disabled={off} onChange={(event) => set(`${kind}_percent`, event.target.value)} /></label>;
    if (type === "amount") return <label className="field"><span>POTONGAN (RP)</span><input type="number" inputMode="numeric" min={1} max={100000000} step={1} required placeholder="mis. 10000" value={draft[`${kind}_amount`]} disabled={off} onChange={(event) => set(`${kind}_amount`, event.target.value)} /></label>;
    return <label className="field"><span>PRODUK GRATIS</span><input required maxLength={80} placeholder="mis. 1 Es Kopi Susu" value={draft[`${kind}_product`]} disabled={off} onChange={(event) => set(`${kind}_product`, event.target.value)} /></label>;
  }

  return (
    <div className="admin-panel card admin-content-card admin-auto-card">
      <div className="card-topline"><span>VOUCHER OTOMATIS</span><span>WELCOME &amp; ULANG TAHUN</span></div>
      <p className="admin-content-hint">Diberikan <b>otomatis</b>, sekali pakai, langsung masuk ke hadiah member dan di-scan kasir seperti voucher biasa. Perubahan berlaku untuk voucher yang diberikan <b>setelah disimpan</b>.</p>

      {loading ? <p className="admin-empty">Memuat…</p> : !draft ? (
        status && <p className="notice notice-error" role="alert">{status.text}</p>
      ) : (
        <form className="admin-auto-form" onSubmit={save}>
          <section className={`admin-auto-item${draft.welcome_enabled ? "" : " is-off"}`} aria-labelledby="auto-welcome">
            <div className="admin-auto-head">
              <span className="admin-auto-icon" aria-hidden="true"><svg viewBox="0 0 24 24"><path d="M12 21s-7.5-4.6-9.3-9.1C1.4 8.6 3.6 5 7 5c2 0 3.6 1.2 5 3 1.4-1.8 3-3 5-3 3.4 0 5.6 3.6 4.3 6.9C19.5 16.4 12 21 12 21z" /></svg></span>
              <div><strong id="auto-welcome">Voucher Welcome</strong><small>Member baru, sekali, saat akunnya diverifikasi.</small></div>
              <Switch on={draft.welcome_enabled} label="Voucher welcome" onToggle={() => set("welcome_enabled", !draft.welcome_enabled)} />
            </div>
            <div className="admin-content-two">
              <label className="field"><span>JENIS HADIAH</span><select value={draft.welcome_type} disabled={!draft.welcome_enabled} onChange={(event) => setType("welcome", event.target.value as VoucherValueType)}>{TYPES.map(([id, label]) => <option key={id} value={id}>{label}</option>)}</select></label>
              {valueField("welcome")}
              <label className="field"><span>BERLAKU (HARI)</span><input type="number" inputMode="numeric" min={1} max={365} step={1} required value={draft.welcome_valid_days} disabled={!draft.welcome_enabled} onChange={(event) => set("welcome_valid_days", event.target.value)} /></label>
            </div>
            <label className="field admin-auto-single"><span>NAMA VOUCHER (PAKAI {"{nilai}"} UNTUK NILAI HADIAHNYA)</span><input value={draft.welcome_title} maxLength={80} disabled={!draft.welcome_enabled} onChange={(event) => set("welcome_title", event.target.value)} /></label>
            <label className="field admin-auto-single"><span>DESKRIPSI (APA YANG DIDAPAT & CARA PAKAI)</span><textarea rows={3} maxLength={240} value={draft.welcome_detail} disabled={!draft.welcome_enabled} onChange={(event) => set("welcome_detail", event.target.value)} /></label>
            <div className="admin-auto-preview"><small>YANG DILIHAT MEMBER</small><b>{fill(draft.welcome_title, draft.welcome_percent, valueText(draft.welcome_type, draft.welcome_percent, draft.welcome_amount, draft.welcome_product))}</b><span>{fill(draft.welcome_detail, draft.welcome_percent, valueText(draft.welcome_type, draft.welcome_percent, draft.welcome_amount, draft.welcome_product))}</span><em>Berlaku {draft.welcome_valid_days || "…"} hari sejak akun diverifikasi.</em></div>
          </section>

          <section className={`admin-auto-item${draft.birthday_enabled ? "" : " is-off"}`} aria-labelledby="auto-birthday">
            <div className="admin-auto-head">
              <span className="admin-auto-icon" aria-hidden="true"><svg viewBox="0 0 24 24"><path d="M4 20h16M5 20v-6.5a1.5 1.5 0 0 1 1.5-1.5h11a1.5 1.5 0 0 1 1.5 1.5V20M5 15.5c1.2 1 2.3 1 3.5 0s2.3-1 3.5 0 2.3 1 3.5 0 2.3-1 3.5 0M12 12V8.5M12 6.2c-.9-.7-.9-1.8 0-3 .9 1.2.9 2.3 0 3z" /></svg></span>
              <div><strong id="auto-birthday">Voucher Ulang Tahun</strong><small>Sekali setahun, saat member membuka profil di bulan ulang tahunnya. Berlaku sampai akhir bulan itu (minimal 7 hari).</small></div>
              <Switch on={draft.birthday_enabled} label="Voucher ulang tahun" onToggle={() => set("birthday_enabled", !draft.birthday_enabled)} />
            </div>
            <div className="admin-content-two">
              <label className="field"><span>JENIS HADIAH</span><select value={draft.birthday_type} disabled={!draft.birthday_enabled} onChange={(event) => setType("birthday", event.target.value as VoucherValueType)}>{TYPES.map(([id, label]) => <option key={id} value={id}>{label}</option>)}</select></label>
              {valueField("birthday")}
            </div>
            <label className="field admin-auto-single"><span>NAMA VOUCHER (PAKAI {"{nilai}"} UNTUK NILAI HADIAHNYA)</span><input value={draft.birthday_title} maxLength={80} disabled={!draft.birthday_enabled} onChange={(event) => set("birthday_title", event.target.value)} /></label>
            <label className="field admin-auto-single"><span>DESKRIPSI (APA YANG DIDAPAT & CARA PAKAI)</span><textarea rows={3} maxLength={240} value={draft.birthday_detail} disabled={!draft.birthday_enabled} onChange={(event) => set("birthday_detail", event.target.value)} /></label>
            <div className="admin-auto-preview"><small>YANG DILIHAT MEMBER</small><b>{fill(draft.birthday_title, draft.birthday_percent, valueText(draft.birthday_type, draft.birthday_percent, draft.birthday_amount, draft.birthday_product))}</b><span>{fill(draft.birthday_detail, draft.birthday_percent, valueText(draft.birthday_type, draft.birthday_percent, draft.birthday_amount, draft.birthday_product))}</span><em>Hanya untuk member yang mengisi tanggal lahir saat daftar.</em></div>
          </section>

          {status && <p className={`notice${status.tone === "error" ? " notice-error" : ""}`} role={status.tone === "error" ? "alert" : "status"}>{status.text}</p>}
          <button className="btn-primary" type="submit" disabled={saving || !dirty}><span>{saving ? "MENYIMPAN..." : dirty ? "SIMPAN PENGATURAN" : "TERSIMPAN"}</span><i className="arrow-icon" aria-hidden="true" /></button>
          {saved && <small className="admin-auto-updated">Terakhir diubah {new Date(saved.updated_at).toLocaleString("id-ID", { day: "numeric", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit" })}</small>}
        </form>
      )}
    </div>
  );
}
