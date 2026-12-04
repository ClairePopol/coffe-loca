"use client";

import { FormEvent, useCallback, useEffect, useState } from "react";
import { getSupabaseClient } from "@/lib/supabase";
import { useConfirm } from "@/components/ConfirmDialog";
import { errorMessage, formatDateId, type CafeEvent } from "@/lib/content";
import { CATEGORY_COLUMNS, feeLabel, safeHttpUrl, type EventCategory } from "@/lib/events";
import { formatPhone } from "@/lib/phone";

type Status = { tone: "ok" | "error"; text: string } | null;
/** Row of event_registrants() (supabase/event-registrations.sql); contact = phone, else sign-up email. */
type Registrant = { event_id: number; member_id: string; full_name: string; contact: string | null; registered_at: string };

/**
 * Admin Store → "Acara": events shown in the EVENT tab of /store (and this month's on member profiles), plus their categories.
 * Admin Store / Admin Umum / Owner can manage these (RLS: can_manage_store()).
 */
export default function AdminEvents({ userId, onCount }: { userId: string; onCount?: (n: number) => void }) {
  const [status, setStatus] = useState<Status>(null);
  const [regVia, setRegVia] = useState<"whatsapp" | "link">("whatsapp");
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [events, setEvents] = useState<CafeEvent[]>([]);
  const [categories, setCategories] = useState<EventCategory[]>([]);
  const [catsMissing, setCatsMissing] = useState(false);
  const [editingCat, setEditingCat] = useState<{ id: number; name: string } | null>(null);
  // in-app registrations per event; null = event-registrations.sql not run yet (then nothing is shown)
  const [registrants, setRegistrants] = useState<Map<number, Registrant[]> | null>(null);
  // LOCA MART (supabase/store-points.sql), keyed `${event_id}:${member_id}`: the medal/trophy given for that event, and
  // the points given with that event (points are typed freely and independent of the award).
  const [awards, setAwards] = useState<Map<string, "medal" | "trophy"> | null>(null);
  const [eventPoints, setEventPoints] = useState<Map<string, number>>(new Map());
  const [pointInput, setPointInput] = useState<Record<string, string>>({});
  const [pointBusy, setPointBusy] = useState<string | null>(null);
  const [openRegs, setOpenRegs] = useState<number | null>(null);
  const [confirm, confirmDialog] = useConfirm();

  const load = useCallback(async () => {
    try {
      const supabase = getSupabaseClient();
      const e = await supabase.from("events").select("*").order("event_date", { ascending: true });
      if (e.error) throw e.error;
      // Categories come from events-page.sql; if it has not been run yet, events must still work.
      const c = await supabase.from("event_categories").select(CATEGORY_COLUMNS).order("sort_order", { ascending: true }).order("name", { ascending: true });
      setCatsMissing(Boolean(c.error));
      setCategories(c.error ? [] : ((c.data ?? []) as EventCategory[]));
      setEvents((e.data ?? []) as CafeEvent[]);
      const r = await supabase.rpc("event_registrants");
      if (r.error) setRegistrants(null);
      else {
        const byEvent = new Map<number, Registrant[]>();
        for (const row of (r.data ?? []) as Registrant[]) byEvent.set(row.event_id, [...(byEvent.get(row.event_id) ?? []), row]);
        setRegistrants(byEvent);
      }
      const [aw, pts] = await Promise.all([
        supabase.from("store_awards").select("member_id, event_id, kind").not("event_id", "is", null),
        supabase.from("store_point_logs").select("member_id, event_id, points").not("event_id", "is", null),
      ]);
      setAwards(aw.error ? null : new Map((aw.data ?? []).map((row) => [`${row.event_id}:${row.member_id}`, row.kind as "medal" | "trophy"])));
      const sums = new Map<string, number>();
      for (const row of pts.data ?? []) sums.set(`${row.event_id}:${row.member_id}`, (sums.get(`${row.event_id}:${row.member_id}`) ?? 0) + row.points);
      setEventPoints(sums);
    } catch (error) {
      setStatus({ tone: "error", text: errorMessage(error, "Acara gagal dimuat.") });
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { load(); }, [load]);
  useEffect(() => { onCount?.(events.length); }, [events.length, onCount]);

  /** MEDALI (joined) / PIALA (1st place) / ✕ (take back) for one registrant of one event. Collection only, no points. */
  async function setAward(eventId: number, memberId: string, kind: "medal" | "trophy" | null) {
    const key = `${eventId}:${memberId}`;
    setPointBusy(key); setStatus(null);
    const { error } = await getSupabaseClient().rpc("set_event_award", { p_event_id: eventId, p_member_id: memberId, p_kind: kind });
    if (error) setStatus({ tone: "error", text: errorMessage(error, "Medali / piala gagal disimpan.") });
    else setAwards((current) => { const next = new Map(current ?? []); if (kind) next.set(key, kind); else next.delete(key); return next; });
    setPointBusy(null);
  }

  /** Free amount of LOCA MART points (+ or −) for one registrant, noted with the event's title. */
  async function givePoints(eventId: number, eventTitle: string, memberId: string, name: string) {
    const key = `${eventId}:${memberId}`;
    const amount = Math.trunc(Number(pointInput[key]));
    if (!Number.isFinite(amount) || amount === 0) { setStatus({ tone: "error", text: "Isi jumlah point (bukan 0). Pakai minus untuk mengurangi." }); return; }
    setPointBusy(key); setStatus(null);
    const { error } = await getSupabaseClient().rpc("give_store_points", { p_member_id: memberId, p_points: amount, p_note: `Event: ${eventTitle}`, p_event_id: eventId });
    if (error) setStatus({ tone: "error", text: errorMessage(error, "Point gagal diberikan.") });
    else {
      setEventPoints((current) => new Map(current).set(key, (current.get(key) ?? 0) + amount));
      setPointInput((current) => ({ ...current, [key]: "" }));
      setStatus({ tone: "ok", text: `${amount > 0 ? "+" : ""}${amount} point untuk ${name}.` });
    }
    setPointBusy(null);
  }

  async function run(action: () => PromiseLike<{ error: unknown }>, okText: string, fallback: string) {
    setBusy(true);
    setStatus(null);
    try {
      const { error } = await action();
      if (error) throw error;
      setStatus({ tone: "ok", text: okText });
      await load();
      return true;
    } catch (error) {
      setStatus({ tone: "error", text: errorMessage(error, fallback) });
      return false;
    } finally {
      setBusy(false);
    }
  }

  const text = (form: FormData, key: string) => String(form.get(key) ?? "").trim();
  const optional = (value: string) => value || null;

  async function addEvent(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const data = new FormData(form);
    // DAFTAR always signs up in the app first (MY EVENT); then it continues to this link, or WhatsApp when there is none
    const url = regVia === "link" ? text(data, "url") : "";
    if (regVia === "link" && !url) { setStatus({ tone: "error", text: "Isi link pendaftaran, atau pilih opsi WhatsApp." }); return; }
    if (url && !safeHttpUrl(url)) { setStatus({ tone: "error", text: "Link pendaftaran harus diawali http:// atau https://." }); return; }
    const feeText = text(data, "fee");
    const fee = feeText === "" ? null : Math.floor(Number(feeText));
    if (fee !== null && (!Number.isFinite(fee) || fee < 0)) { setStatus({ tone: "error", text: "Biaya harus berupa angka 0 atau lebih (kosongkan kalau tidak ada)." }); return; }
    const categoryId = text(data, "category");
    const extra = catsMissing ? {} : { category_id: categoryId ? Number(categoryId) : null, fee, registration_url: optional(url) };
    const ok = await run(
      () => getSupabaseClient().from("events").insert({ title: text(data, "title"), detail: optional(text(data, "detail")), event_date: text(data, "date"), time_text: optional(text(data, "time")), created_by: userId, ...extra }),
      "Acara ditambahkan. Tampil di tab Event pada /store dan profil member.",
      "Acara gagal ditambahkan.",
    );
    if (ok) { form.reset(); setRegVia("whatsapp"); }
  }

  async function addCategory(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const name = text(new FormData(form), "name");
    if (!name) return;
    const next = categories.reduce((max, c) => Math.max(max, c.sort_order), 0) + 1;
    const ok = await run(() => getSupabaseClient().from("event_categories").insert({ name, sort_order: next }), `Kategori "${name}" ditambahkan.`, "Kategori gagal ditambahkan (nama mungkin sudah ada).");
    if (ok) form.reset();
  }

  async function saveCategoryName() {
    if (!editingCat) return;
    const name = editingCat.name.trim();
    if (!name) return;
    const ok = await run(() => getSupabaseClient().from("event_categories").update({ name }).eq("id", editingCat.id), "Nama kategori diperbarui.", "Nama kategori gagal diubah (nama mungkin sudah ada).");
    if (ok) setEditingCat(null);
  }

  const toggleCategory = (c: EventCategory) =>
    run(() => getSupabaseClient().from("event_categories").update({ is_active: !c.is_active }).eq("id", c.id), c.is_active ? "Kategori disembunyikan dari halaman acara." : "Kategori ditampilkan.", "Gagal mengubah kategori.");

  async function removeCategory(c: EventCategory) {
    const used = events.filter((e) => e.category_id === c.id).length;
    const ok = await confirm({
      title: `Hapus kategori “${c.name}”?`,
      message: used > 0 ? `${used} acara di kategori ini tidak ikut terhapus, tapi jadi tanpa kategori. Untuk menyembunyikan saja, pakai Nonaktifkan.` : "Kategori ini belum dipakai acara apa pun.",
      confirmLabel: "YA, HAPUS",
      tone: "danger",
    });
    if (ok) await run(() => getSupabaseClient().from("event_categories").delete().eq("id", c.id), "Kategori dihapus.", "Kategori gagal dihapus.");
  }

  const toggleEvent = (item: CafeEvent) =>
    run(() => getSupabaseClient().from("events").update({ is_active: !item.is_active }).eq("id", item.id), item.is_active ? "Acara dinonaktifkan — tidak tampil lagi." : "Acara diaktifkan.", "Gagal mengubah status.");

  async function removeEvent(item: CafeEvent) {
    const ok = await confirm({ title: `Hapus “${item.title}”?`, message: "Acara ini tidak akan tampil lagi di tab Event (/store) dan profil member.", confirmLabel: "YA, HAPUS", tone: "danger" });
    if (ok) await run(() => getSupabaseClient().from("events").delete().eq("id", item.id), "Acara dihapus.", "Gagal menghapus.");
  }

  return (
    <>
      {status && <p className={`notice admin-list-status${status.tone === "error" ? " notice-error" : ""}`} role={status.tone === "error" ? "alert" : "status"}>{status.text}</p>}
        {confirmDialog}
      <div className="admin-tabpanel admin-events-panel">
          <p className="admin-content-hint"><b>Tab Event di /store</b> — tampil untuk semua pengunjung (tanpa login), dikelompokkan per kategori. Acara bulan berjalan yang belum lewat juga tampil di <b>What&rsquo;s Happening This Month</b> pada profil member.</p>
          {catsMissing && <p className="notice notice-error" role="alert">Kategori & biaya acara butuh update database. Jalankan supabase/events-page.sql di Supabase SQL Editor, lalu refresh. Sampai itu, acara tetap bisa dibuat tanpa kategori.</p>}
          <form className="admin-content-form" onSubmit={addEvent}>
            <label className="field"><span>NAMA ACARA</span><input name="title" required maxLength={80} placeholder="Contoh: Pokémon TCG Night" /></label>
            <label className="field"><span>KETERANGAN</span><textarea name="detail" maxLength={300} rows={2} placeholder="Detail acara" /></label>
            <div className="admin-content-two">
              <label className="field"><span>TANGGAL</span><input name="date" type="date" required /></label>
              <label className="field"><span>JAM (OPSIONAL)</span><input name="time" maxLength={30} placeholder="19.00 WIB" /></label>
            </div>
            {!catsMissing && (
              <>
                <div className="admin-content-two">
                  <label className="field"><span>KATEGORI</span>
                    <select name="category" defaultValue=""><option value="">Tanpa kategori</option>{categories.filter((c) => c.is_active).map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}</select>
                  </label>
                  <label className="field"><span>BIAYA (RP, OPSIONAL)</span><input name="fee" type="number" min={0} step={1} inputMode="numeric" placeholder="0 = gratis, kosong = tidak ditampilkan" /></label>
                </div>
                <fieldset className="admin-reg-via">
                  <legend>SETELAH MEMBER TEKAN DAFTAR (OTOMATIS MASUK MY EVENT), ARAHKAN KE</legend>
                  <label><input type="radio" name="regvia" checked={regVia === "whatsapp"} onChange={() => setRegVia("whatsapp")} /> WhatsApp Loca Mart <small>pesan pendaftaran sudah terisi</small></label>
                  <label><input type="radio" name="regvia" checked={regVia === "link"} onChange={() => setRegVia("link")} /> Link pendaftaran <small>mis. formulir / situs resmi</small></label>
                </fieldset>
                {regVia === "link" && <label className="field"><span>LINK PENDAFTARAN</span><input name="url" type="url" maxLength={300} required placeholder="https://…" /></label>}
              </>
            )}
            <button className="btn-primary" type="submit" disabled={busy}><span>{busy ? "MENYIMPAN..." : "TAMBAH ACARA"}</span><i className="arrow-icon" aria-hidden="true" /></button>
          </form>
          {loading ? <p className="admin-empty">Memuat…</p> : events.length === 0 ? <p className="admin-empty">Belum ada acara.</p> : (
            <ul className="admin-content-list">
              {events.map((item) => (
                <li key={item.id} className={item.is_active ? "" : "is-off"}>
                  <div className="admin-content-row">
                    <div className="admin-content-info">
                      <strong>{item.title}{!item.is_active && <em>NONAKTIF</em>}</strong>
                      {item.detail && <small>{item.detail}</small>}
                      <span>{formatDateId(item.event_date)}{item.time_text ? ` · ${item.time_text}` : ""}</span>
                      {!catsMissing && (
                        <span>{[categories.find((c) => c.id === item.category_id)?.name, feeLabel(item.fee ?? null), item.registration_url ? "daftar via link" : "daftar via WhatsApp"].filter(Boolean).join(" · ")}</span>
                      )}
                    </div>
                    <div className="admin-content-actions">
                      {registrants && (
                        <button type="button" className="admin-use-id" aria-expanded={openRegs === item.id} onClick={() => setOpenRegs(openRegs === item.id ? null : item.id)}>PENDAFTAR ({registrants.get(item.id)?.length ?? 0})</button>
                      )}
                      <button type="button" className="admin-use-id" disabled={busy} onClick={() => toggleEvent(item)}>{item.is_active ? "NONAKTIFKAN" : "AKTIFKAN"}</button>
                      <button type="button" className="admin-use-id admin-use-danger" disabled={busy} onClick={() => removeEvent(item)}>HAPUS</button>
                    </div>
                  </div>
                  {registrants && openRegs === item.id && (
                    (registrants.get(item.id)?.length ?? 0) === 0
                      ? <p className="admin-registrants-empty">Belum ada yang daftar lewat aplikasi.</p>
                      : (
                        <ol className="admin-registrants">
                          {registrants.get(item.id)!.map((r) => (
                            <li key={r.member_id}>
                              <strong>{r.full_name}</strong><span>{r.contact ? (/^\d+$/.test(r.contact) ? formatPhone(r.contact) : r.contact) : "—"}</span><small>{new Date(r.registered_at).toLocaleDateString("id-ID", { day: "numeric", month: "short", timeZone: "Asia/Jakarta" })}</small>
                              {awards && (() => {
                                const key = `${item.id}:${r.member_id}`;
                                const got = awards.get(key);
                                const busyRow = pointBusy === key;
                                const given = eventPoints.get(key) ?? 0;
                                return (
                                  <span className="admin-points">
                                    <span className="admin-points-awards" role="group" aria-label={`Medali / piala ${r.full_name}`}>
                                      <button type="button" className={got === "medal" ? "is-on" : ""} disabled={busyRow} aria-pressed={got === "medal"} onClick={() => setAward(item.id, r.member_id, "medal")}>MEDALI</button>
                                      <button type="button" className={got === "trophy" ? "is-on is-win" : ""} disabled={busyRow} aria-pressed={got === "trophy"} onClick={() => setAward(item.id, r.member_id, "trophy")}>PIALA JUARA 1</button>
                                      {got && <button type="button" className="admin-points-clear" disabled={busyRow} onClick={() => setAward(item.id, r.member_id, null)} aria-label={`Batalkan medali / piala ${r.full_name}`}>✕</button>}
                                    </span>
                                    <form className="admin-points-give" onSubmit={(e) => { e.preventDefault(); givePoints(item.id, item.title, r.member_id, r.full_name); }}>
                                      <input type="number" step={1} inputMode="numeric" placeholder="point" aria-label={`Jumlah point untuk ${r.full_name}`} value={pointInput[key] ?? ""} onChange={(e) => setPointInput((current) => ({ ...current, [key]: e.target.value }))} />
                                      <button type="submit" disabled={busyRow}>BERI</button>
                                      {given !== 0 && <small>{given > 0 ? "+" : ""}{given} pt</small>}
                                    </form>
                                  </span>
                                );
                              })()}
                            </li>
                          ))}
                        </ol>
                      )
                  )}
                </li>
              ))}
            </ul>
          )}
          {!catsMissing && (
            <div className="admin-categories">
              <h3>Kategori acara</h3>
              <form className="admin-categories-add" onSubmit={addCategory}>
                <label className="field"><span className="sr-only">Nama kategori</span><input name="name" required maxLength={40} placeholder="Tambah kategori, mis. Yu-Gi-Oh!" /></label>
                <button className="btn-primary" type="submit" disabled={busy}><span>TAMBAH</span><i className="arrow-icon" aria-hidden="true" /></button>
              </form>
              <ul className="admin-content-list">
                {categories.map((c) => (
                  <li key={c.id} className={c.is_active ? "" : "is-off"}>
                    <div className="admin-content-row">
                      <div className="admin-content-info">
                        {editingCat?.id === c.id
                          ? <input className="admin-category-edit" value={editingCat.name} maxLength={40} autoFocus onChange={(e) => setEditingCat({ id: c.id, name: e.target.value })} onKeyDown={(e) => { if (e.key === "Enter") saveCategoryName(); if (e.key === "Escape") setEditingCat(null); }} aria-label="Nama kategori" />
                          : <strong>{c.name}{!c.is_active && <em>DISEMBUNYIKAN</em>}</strong>}
                        <span>{events.filter((e) => e.category_id === c.id).length} acara</span>
                      </div>
                      <div className="admin-content-actions">
                        {editingCat?.id === c.id ? (
                          <>
                            <button type="button" className="admin-use-id" disabled={busy} onClick={saveCategoryName}>SIMPAN</button>
                            <button type="button" className="admin-use-id" disabled={busy} onClick={() => setEditingCat(null)}>BATAL</button>
                          </>
                        ) : (
                          <>
                            <button type="button" className="admin-use-id" disabled={busy} onClick={() => setEditingCat({ id: c.id, name: c.name })}>UBAH NAMA</button>
                            <button type="button" className="admin-use-id" disabled={busy} onClick={() => toggleCategory(c)}>{c.is_active ? "SEMBUNYIKAN" : "TAMPILKAN"}</button>
                            <button type="button" className="admin-use-id admin-use-danger" disabled={busy} onClick={() => removeCategory(c)}>HAPUS</button>
                          </>
                        )}
                      </div>
                    </div>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </div>
    </>
  );
}
