"use client";

import { FormEvent, useCallback, useEffect, useRef, useState } from "react";
import { getSupabaseClient } from "@/lib/supabase";
import { useConfirm } from "@/components/ConfirmDialog";
import { errorMessage, formatDateId, todayWib, type CafeEvent } from "@/lib/content";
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
  // the event being edited in the form (null = adding a new one)
  const [editing, setEditing] = useState<CafeEvent | null>(null);
  const formRef = useRef<HTMLFormElement>(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [events, setEvents] = useState<CafeEvent[]>([]);
  const [categories, setCategories] = useState<EventCategory[]>([]);
  const [catsMissing, setCatsMissing] = useState(false);
  const [editingCat, setEditingCat] = useState<{ id: number; name: string } | null>(null);
  // in-app registrations per event; null = event-registrations.sql not run yet (then nothing is shown)
  const [registrants, setRegistrants] = useState<Map<number, Registrant[]> | null>(null);
  // LOCA MART event result (supabase/store-event-results.sql): the podium chosen per event, `${event_id}` → { place → member }
  const [podiums, setPodiums] = useState<Map<number, Record<number, string>> | null>(null);
  const [draftPodium, setDraftPodium] = useState<Record<number, Record<number, string>>>({});
  // optional bonus LOCA Point per place (on top of the automatic 1 / 2), `${event}` → { place → amount as typed }
  const [bonuses, setBonuses] = useState<Record<number, Record<number, string>>>({});
  // LOCA Point rule per event as typed in the result panel: peserta (default 1) and juara 1 (default 2)
  const [rule, setRule] = useState<Record<number, { part?: string; first?: string }>>({});
  const [savedBonus, setSavedBonus] = useState<Map<number, Record<number, number>>>(new Map());
  const [resultBusy, setResultBusy] = useState<number | null>(null);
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
      const bonusRes = await supabase.from("store_point_logs").select("event_id, member_id, points").eq("reason", "event_bonus").not("event_id", "is", null);
      const aw = await supabase.from("store_awards").select("member_id, event_id, place").not("event_id", "is", null);
      if (aw.error) setPodiums(null);
      else {
        const byEvent = new Map<number, Record<number, string>>();
        for (const row of aw.data ?? []) byEvent.set(row.event_id, { ...(byEvent.get(row.event_id) ?? {}), [row.place]: row.member_id });
        setPodiums(byEvent);
        // saved bonuses per event/place: match each bonus row to the member's place in that event
        const bonusByEvent = new Map<number, Record<number, number>>();
        for (const row of bonusRes.data ?? []) {
          const place = Object.entries(byEvent.get(row.event_id) ?? {}).find(([, member]) => member === row.member_id)?.[0];
          if (place) bonusByEvent.set(row.event_id, { ...(bonusByEvent.get(row.event_id) ?? {}), [Number(place)]: row.points });
        }
        setSavedBonus(bonusByEvent);
      }
    } catch (error) {
      setStatus({ tone: "error", text: errorMessage(error, "Acara gagal dimuat.") });
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { load(); }, [load]);
  useEffect(() => { onCount?.(events.length); }, [events.length, onCount]);

  /** Save the podium: every registrant gets 1 point, juara 1 gets 2; juara 1/2/3 get the gold trophy / gold medal / silver
   *  medal. Saving again replaces the earlier result (finalize_event_results). */
  async function saveResult(eventId: number, current: Record<number, string>) {
    const pick = draftPodium[eventId] ?? current;
    setResultBusy(eventId); setStatus(null);
    const typed = bonuses[eventId] ?? {};
    const item = events.find((e) => e.id === eventId);
    const typedRule = rule[eventId] ?? {};
    const part = Math.trunc(Number(typedRule.part ?? item?.participation_points ?? 1)) || 1;
    const firstPts = Math.trunc(Number(typedRule.first ?? item?.first_place_points ?? 2)) || 2;
    if (part < 1 || part > 100 || firstPts < 1 || firstPts > 100) { setResultBusy(null); setStatus({ tone: "error", text: "LOCA Point peserta dan juara 1 harus 1 sampai 100." }); return; }
    const bonus = (place: number) => Math.max(0, Math.min(1000, Math.trunc(Number(typed[place] ?? savedBonus.get(eventId)?.[place] ?? 0)) || 0));
    const { error } = await getSupabaseClient().rpc("finalize_event_results", { p_event_id: eventId, p_first: pick[1] || null, p_second: pick[2] || null, p_third: pick[3] || null, p_bonus1: bonus(1), p_bonus2: bonus(2), p_bonus3: bonus(3), p_participation: part, p_first_points: firstPts });
    if (error) setStatus({ tone: "error", text: errorMessage(error, "Hasil event gagal disimpan.") });
    else {
      setPodiums((now) => new Map(now ?? []).set(eventId, Object.fromEntries(Object.entries(pick).filter(([, id]) => id))));
      setSavedBonus((now) => new Map(now).set(eventId, { 1: bonus(1), 2: bonus(2), 3: bonus(3) }));
      setEvents((list) => list.map((e) => (e.id === eventId ? { ...e, participation_points: part, first_place_points: firstPts } : e)));
      setStatus({ tone: "ok", text: `Hasil event disimpan. Semua peserta dapat ${part} LOCA Point, juara 1 dapat ${firstPts} LOCA Point (+ bonus kalau diisi).` });
    }
    setResultBusy(null);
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
    const fields = { title: text(data, "title"), detail: optional(text(data, "detail")), event_date: text(data, "date"), time_text: optional(text(data, "time")), ...extra };
    const ok = editing
      ? await run(() => getSupabaseClient().from("events").update(fields).eq("id", editing.id), "Acara diperbarui.", "Acara gagal diperbarui.")
      : await run(() => getSupabaseClient().from("events").insert({ ...fields, created_by: userId }), "Acara ditambahkan. Tampil di tab Event pada /store dan profil member.", "Acara gagal ditambahkan.");
    if (ok) { form.reset(); setRegVia("whatsapp"); setEditing(null); }
  }

  /** Load an existing event into the form (EDIT) and bring the form into view. */
  function startEdit(item: CafeEvent) {
    setEditing(item);
    setRegVia(item.registration_url ? "link" : "whatsapp");
    setStatus(null);
    window.setTimeout(() => formRef.current?.scrollIntoView({ behavior: "smooth", block: "start" }), 50);
  }
  function cancelEdit() { setEditing(null); setRegVia("whatsapp"); formRef.current?.reset(); }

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

  /** Kick: remove one registrant from an event (also drops their automatic result points / award for it). */
  async function kickRegistrant(item: CafeEvent, member: Registrant) {
    const ok = await confirm({ title: `Keluarkan ${member.full_name}?`, message: `Pendaftaran ${member.full_name} di “${item.title}” dihapus. Kalau hasil event sudah disimpan, LOCA Point dan piala/medali dari event ini ikut dihapus.`, confirmLabel: "YA, KICK", cancelLabel: "BATAL", tone: "danger" });
    if (!ok) return;
    setBusy(true); setStatus(null);
    const { error } = await getSupabaseClient().rpc("kick_event_registrant", { p_event_id: item.id, p_member_id: member.member_id });
    if (error) setStatus({ tone: "error", text: errorMessage(error, "Peserta gagal dikeluarkan.") });
    else {
      setRegistrants((current) => current && new Map(current).set(item.id, (current.get(item.id) ?? []).filter((r) => r.member_id !== member.member_id)));
      setDraftPodium((d) => { const mine = { ...(d[item.id] ?? {}) }; for (const k of Object.keys(mine)) if (mine[Number(k)] === member.member_id) delete mine[Number(k)]; return { ...d, [item.id]: mine }; });
      setPodiums((current) => { if (!current) return current; const mine = { ...(current.get(item.id) ?? {}) }; for (const k of Object.keys(mine)) if (mine[Number(k)] === member.member_id) delete mine[Number(k)]; return new Map(current).set(item.id, mine); });
      setStatus({ tone: "ok", text: `${member.full_name} dikeluarkan dari event.` });
    }
    setBusy(false);
  }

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
          <form ref={formRef} key={editing?.id ?? "new"} className={`admin-content-form${editing ? " is-editing" : ""}`} onSubmit={addEvent}>
            {editing && <p className="admin-editing-note">Mengedit: <b>{editing.title}</b></p>}
            <label className="field"><span>NAMA ACARA</span><input name="title" required maxLength={80} defaultValue={editing?.title ?? ""} placeholder="Contoh: Pokémon TCG Night" /></label>
            <label className="field"><span>KETERANGAN</span><textarea name="detail" maxLength={300} rows={2} defaultValue={editing?.detail ?? ""} placeholder="Detail acara" /></label>
            <div className="admin-content-two">
              <label className="field"><span>TANGGAL</span><input name="date" type="date" required defaultValue={editing?.event_date ?? ""} /></label>
              <label className="field"><span>JAM (OPSIONAL)</span><input name="time" maxLength={30} defaultValue={editing?.time_text ?? ""} placeholder="19.00 WIB" /></label>
            </div>
            {!catsMissing && (
              <>
                <div className="admin-content-two">
                  <label className="field"><span>KATEGORI</span>
                    <select name="category" defaultValue={editing?.category_id ? String(editing.category_id) : ""}><option value="">Tanpa kategori</option>{categories.filter((c) => c.is_active).map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}</select>
                  </label>
                  <label className="field"><span>BIAYA (RP, OPSIONAL)</span><input name="fee" type="number" min={0} step={1} inputMode="numeric" defaultValue={editing?.fee ?? ""} placeholder="0 = gratis, kosong = tidak ditampilkan" /></label>
                </div>
                <fieldset className="admin-reg-via">
                  <legend>SETELAH MEMBER TEKAN DAFTAR (OTOMATIS MASUK MY EVENT), ARAHKAN KE</legend>
                  <label><input type="radio" name="regvia" checked={regVia === "whatsapp"} onChange={() => setRegVia("whatsapp")} /> WhatsApp Loca Mart <small>pesan pendaftaran sudah terisi</small></label>
                  <label><input type="radio" name="regvia" checked={regVia === "link"} onChange={() => setRegVia("link")} /> Link pendaftaran <small>mis. formulir / situs resmi</small></label>
                </fieldset>
                {regVia === "link" && <label className="field"><span>LINK PENDAFTARAN</span><input name="url" type="url" maxLength={300} required defaultValue={editing?.registration_url ?? ""} placeholder="https://…" /></label>}
              </>
            )}
            <div className="admin-product-actions">
              <button className="btn-primary" type="submit" disabled={busy}><span>{busy ? "MENYIMPAN..." : editing ? "SIMPAN PERUBAHAN" : "TAMBAH ACARA"}</span><i className="arrow-icon" aria-hidden="true" /></button>
              {editing && <button type="button" className="btn-outline" disabled={busy} onClick={cancelEdit}>BATAL EDIT</button>}
            </div>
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
                      <button type="button" className="admin-use-id" disabled={busy} onClick={() => startEdit(item)}>EDIT</button>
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
                              <button type="button" className="admin-use-id admin-use-danger" disabled={busy} onClick={() => kickRegistrant(item, r)}>KICK</button>
                            </li>
                          ))}
                        </ol>
                      )
                  )}
                  {registrants && openRegs === item.id && podiums && (registrants.get(item.id)?.length ?? 0) > 0 && (() => {
                    const regs = registrants.get(item.id)!;
                    const saved = podiums.get(item.id) ?? {};
                    const pick = draftPodium[item.id] ?? saved;
                    const started = item.event_date <= todayWib();
                    return (
                      <div className="admin-result">
                        <strong>HASIL EVENT</strong>
                        <p>Atur LOCA Point event ini, lalu pilih juara (1 orang per juara). Kotak <b>+ BONUS</b> di kanan juara = LOCA Point tambahan untuk juara itu (opsional).</p>
                        <div className="admin-result-rule">
                          <label className="field"><span>PESERTA DAPAT (LOCA POINT)</span><input type="number" min={1} max={100} step={1} inputMode="numeric" value={rule[item.id]?.part ?? String(item.participation_points ?? 1)} onChange={(e) => setRule((r) => ({ ...r, [item.id]: { ...(r[item.id] ?? {}), part: e.target.value } }))} /></label>
                          <label className="field"><span>JUARA 1 DAPAT (LOCA POINT)</span><input type="number" min={1} max={100} step={1} inputMode="numeric" value={rule[item.id]?.first ?? String(item.first_place_points ?? 2)} onChange={(e) => setRule((r) => ({ ...r, [item.id]: { ...(r[item.id] ?? {}), first: e.target.value } }))} /></label>
                        </div>
                        {([1, 2, 3] as const).map((place) => (
                          <div key={place} className="admin-result-row">
                            <label className="field">
                              <span>{place === 1 ? "JUARA 1 · PIALA EMAS" : place === 2 ? "JUARA 2 · MEDALI EMAS" : "JUARA 3 · MEDALI PERAK"}</span>
                              <select value={pick[place] ?? ""} onChange={(e) => setDraftPodium((d) => ({ ...d, [item.id]: { ...pick, [place]: e.target.value } }))}>
                                <option value="">— belum ada —</option>
                                {regs.filter((r) => !Object.entries(pick).some(([pl, id]) => Number(pl) !== place && id === r.member_id)).map((r) => <option key={r.member_id} value={r.member_id}>{r.full_name}</option>)}
                              </select>
                            </label>
                            <label className="field admin-result-bonus">
                              <span>+ BONUS</span>
                              <input type="number" min={0} max={1000} step={1} inputMode="numeric" placeholder="0" disabled={!pick[place]} value={bonuses[item.id]?.[place] ?? (savedBonus.get(item.id)?.[place] ? String(savedBonus.get(item.id)![place]) : "")} onChange={(e) => setBonuses((b) => ({ ...b, [item.id]: { ...(b[item.id] ?? {}), [place]: e.target.value } }))} aria-label={`Bonus LOCA Point juara ${place}`} />
                            </label>
                          </div>
                        ))}
                        <button type="button" className="btn-primary" disabled={resultBusy === item.id || !started} onClick={() => saveResult(item.id, saved)}><span>{resultBusy === item.id ? "MENYIMPAN…" : Object.keys(saved).length ? "SIMPAN ULANG HASIL" : "SELESAIKAN EVENT"}</span></button>
                        {!started && <small>Hasil bisa disimpan mulai hari event.</small>}
                      </div>
                    );
                  })()}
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
