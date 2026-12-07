"use client";

import { FormEvent, useCallback, useEffect, useState } from "react";
import { getSupabaseClient } from "@/lib/supabase";
import { errorMessage, type VoucherSettings } from "@/lib/content";

type Status = { tone: "ok" | "error"; text: string } | null;
// Number fields stay strings while typing (an empty box must not turn into 0).
type Draft = { welcome_enabled: boolean; welcome_percent: string; welcome_valid_days: string; birthday_enabled: boolean; birthday_percent: string; welcome_title: string; welcome_detail: string; birthday_title: string; birthday_detail: string };

const COLUMNS = "welcome_enabled, welcome_percent, welcome_valid_days, birthday_enabled, birthday_percent, welcome_title, welcome_detail, birthday_title, birthday_detail, updated_at";
const toDraft = (s: VoucherSettings): Draft => ({ welcome_enabled: s.welcome_enabled, welcome_percent: String(s.welcome_percent), welcome_valid_days: String(s.welcome_valid_days), birthday_enabled: s.birthday_enabled, birthday_percent: String(s.birthday_percent), welcome_title: s.welcome_title, welcome_detail: s.welcome_detail, birthday_title: s.birthday_title, birthday_detail: s.birthday_detail });

/** {persen} → the discount percent, as the member will see it. */
const fill = (text: string, percent: string) => text.replaceAll("{persen}", percent || "…");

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
  const dirty = Boolean(saved && draft && JSON.stringify(toDraft(saved)) !== JSON.stringify(draft));

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!draft || saving) return;
    const welcomePercent = wholeIn(draft.welcome_percent, 1, 100);
    const welcomeDays = wholeIn(draft.welcome_valid_days, 1, 365);
    const birthdayPercent = wholeIn(draft.birthday_percent, 1, 100);
    if (welcomePercent === null || birthdayPercent === null) { setStatus({ tone: "error", text: "Diskon harus angka bulat 1 sampai 100." }); return; }
    if (!draft.welcome_title.trim() || !draft.birthday_title.trim()) { setStatus({ tone: "error", text: "Nama voucher tidak boleh kosong." }); return; }
    if (welcomeDays === null) { setStatus({ tone: "error", text: "Masa berlaku voucher welcome harus 1 sampai 365 hari." }); return; }
    setSaving(true);
    setStatus(null);
    try {
      const { data, error } = await getSupabaseClient().from("voucher_settings")
        .update({ welcome_enabled: draft.welcome_enabled, welcome_percent: welcomePercent, welcome_valid_days: welcomeDays, birthday_enabled: draft.birthday_enabled, birthday_percent: birthdayPercent, welcome_title: draft.welcome_title.trim(), welcome_detail: draft.welcome_detail.trim(), birthday_title: draft.birthday_title.trim(), birthday_detail: draft.birthday_detail.trim() })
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
              <label className="field"><span>DISKON (%)</span><input type="number" inputMode="numeric" min={1} max={100} step={1} required value={draft.welcome_percent} disabled={!draft.welcome_enabled} onChange={(event) => set("welcome_percent", event.target.value)} /></label>
              <label className="field"><span>BERLAKU (HARI)</span><input type="number" inputMode="numeric" min={1} max={365} step={1} required value={draft.welcome_valid_days} disabled={!draft.welcome_enabled} onChange={(event) => set("welcome_valid_days", event.target.value)} /></label>
            </div>
            <label className="field admin-auto-single"><span>NAMA VOUCHER (PAKAI {"{persen}"} UNTUK ANGKA DISKON)</span><input value={draft.welcome_title} maxLength={80} disabled={!draft.welcome_enabled} onChange={(event) => set("welcome_title", event.target.value)} /></label>
            <label className="field admin-auto-single"><span>DESKRIPSI (APA YANG DIDAPAT & CARA PAKAI)</span><textarea rows={3} maxLength={240} value={draft.welcome_detail} disabled={!draft.welcome_enabled} onChange={(event) => set("welcome_detail", event.target.value)} /></label>
            <div className="admin-auto-preview"><small>YANG DILIHAT MEMBER</small><b>{fill(draft.welcome_title, draft.welcome_percent)}</b><span>{fill(draft.welcome_detail, draft.welcome_percent)}</span><em>Berlaku {draft.welcome_valid_days || "…"} hari sejak akun diverifikasi.</em></div>
          </section>

          <section className={`admin-auto-item${draft.birthday_enabled ? "" : " is-off"}`} aria-labelledby="auto-birthday">
            <div className="admin-auto-head">
              <span className="admin-auto-icon" aria-hidden="true"><svg viewBox="0 0 24 24"><path d="M4 20h16M5 20v-6.5a1.5 1.5 0 0 1 1.5-1.5h11a1.5 1.5 0 0 1 1.5 1.5V20M5 15.5c1.2 1 2.3 1 3.5 0s2.3-1 3.5 0 2.3 1 3.5 0 2.3-1 3.5 0M12 12V8.5M12 6.2c-.9-.7-.9-1.8 0-3 .9 1.2.9 2.3 0 3z" /></svg></span>
              <div><strong id="auto-birthday">Voucher Ulang Tahun</strong><small>Sekali setahun, saat member membuka profil di bulan ulang tahunnya. Berlaku sampai akhir bulan itu (minimal 7 hari).</small></div>
              <Switch on={draft.birthday_enabled} label="Voucher ulang tahun" onToggle={() => set("birthday_enabled", !draft.birthday_enabled)} />
            </div>
            <label className="field admin-auto-single"><span>DISKON (%)</span><input type="number" inputMode="numeric" min={1} max={100} step={1} required value={draft.birthday_percent} disabled={!draft.birthday_enabled} onChange={(event) => set("birthday_percent", event.target.value)} /></label>
            <label className="field admin-auto-single"><span>NAMA VOUCHER (PAKAI {"{persen}"} UNTUK ANGKA DISKON)</span><input value={draft.birthday_title} maxLength={80} disabled={!draft.birthday_enabled} onChange={(event) => set("birthday_title", event.target.value)} /></label>
            <label className="field admin-auto-single"><span>DESKRIPSI (APA YANG DIDAPAT & CARA PAKAI)</span><textarea rows={3} maxLength={240} value={draft.birthday_detail} disabled={!draft.birthday_enabled} onChange={(event) => set("birthday_detail", event.target.value)} /></label>
            <div className="admin-auto-preview"><small>YANG DILIHAT MEMBER</small><b>{fill(draft.birthday_title, draft.birthday_percent)}</b><span>{fill(draft.birthday_detail, draft.birthday_percent)}</span><em>Hanya untuk member yang mengisi tanggal lahir saat daftar.</em></div>
          </section>

          {status && <p className={`notice${status.tone === "error" ? " notice-error" : ""}`} role={status.tone === "error" ? "alert" : "status"}>{status.text}</p>}
          <button className="btn-primary" type="submit" disabled={saving || !dirty}><span>{saving ? "MENYIMPAN..." : dirty ? "SIMPAN PENGATURAN" : "TERSIMPAN"}</span><i className="arrow-icon" aria-hidden="true" /></button>
          {saved && <small className="admin-auto-updated">Terakhir diubah {new Date(saved.updated_at).toLocaleString("id-ID", { day: "numeric", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit" })}</small>}
        </form>
      )}
    </div>
  );
}
