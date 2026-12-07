"use client";

import { FormEvent, useEffect, useState } from "react";
import { getSupabaseClient } from "@/lib/supabase";
import { useConfirm } from "@/components/ConfirmDialog";
import { errorMessage } from "@/lib/content";
import { formatPhone } from "@/lib/phone";

/** Admin Store ke atas → Member: find a member, see their LOCA MART balance, awards and point history, add / deduct
 *  points (a note is required; the change stays in their history) and take a medal / trophy back
 *  (supabase/store-event-results.sql: store_member_search / store_member_detail / give_store_points / delete_store_award). */
type Hit = { member_id: string; full_name: string; contact: string; balance: number; first_place: number; second_place: number; third_place: number; events_played: number };
type Detail = { awards: { id: number; place: 1 | 2 | 3; event_title: string | null; event_date: string | null }[]; logs: { id: number; points: number; reason: string; note: string | null; created_at: string }[]; carried: number };
const PLACE = { 1: "Piala emas · Juara 1", 2: "Medali emas · Juara 2", 3: "Medali perak · Juara 3" } as const;
const dateId = (iso: string) => new Date(iso.length === 10 ? `${iso}T00:00:00` : iso).toLocaleDateString("id-ID", { day: "numeric", month: "short", year: "numeric", timeZone: "Asia/Jakarta" });

export default function AdminStoreMembers() {
  const [query, setQuery] = useState("");
  const [hits, setHits] = useState<Hit[]>([]);
  const [picked, setPicked] = useState<Hit | null>(null);
  const [detail, setDetail] = useState<Detail | null>(null);
  const [amount, setAmount] = useState("");
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  const [status, setStatus] = useState<{ tone: "ok" | "error"; text: string } | null>(null);
  const [confirm, confirmDialog] = useConfirm();

  useEffect(() => {
    const q = query.trim();
    if (q.length === 1) return;
    let cancelled = false;
    const timer = window.setTimeout(async () => {
      const { data, error } = await getSupabaseClient().rpc("store_member_search", { p_query: q });
      if (cancelled) return;
      if (error) setStatus({ tone: "error", text: errorMessage(error, "Pencarian member gagal.") });
      else setHits((data ?? []) as Hit[]);
    }, q ? 250 : 0);
    return () => { cancelled = true; window.clearTimeout(timer); };
  }, [query, picked]);

  async function open(hit: Hit) {
    setPicked(hit); setDetail(null); setStatus(null);
    const { data, error } = await getSupabaseClient().rpc("store_member_detail", { p_member: hit.member_id });
    if (error) setStatus({ tone: "error", text: errorMessage(error, "Data member gagal dimuat.") });
    else setDetail(data as Detail);
  }

  /** Refresh the picked member's totals + detail after a change. */
  async function refresh(hit: Hit) {
    const supabase = getSupabaseClient();
    const [{ data: list }, { data: det }] = await Promise.all([supabase.rpc("store_member_search", { p_query: hit.full_name }), supabase.rpc("store_member_detail", { p_member: hit.member_id })]);
    const fresh = ((list ?? []) as Hit[]).find((h) => h.member_id === hit.member_id);
    if (fresh) setPicked(fresh);
    if (det) setDetail(det as Detail);
  }

  async function adjust(event: FormEvent) {
    event.preventDefault();
    if (!picked) return;
    const points = Math.trunc(Number(amount));
    if (!Number.isFinite(points) || points === 0) { setStatus({ tone: "error", text: "Isi jumlah LOCA Point (bukan 0). Pakai minus untuk mengurangi." }); return; }
    if (!note.trim()) { setStatus({ tone: "error", text: "Isi keterangan, misalnya \"Tukar sleeve\" atau \"Koreksi salah input\"." }); return; }
    setBusy(true); setStatus(null);
    const { error } = await getSupabaseClient().rpc("give_store_points", { p_member_id: picked.member_id, p_points: points, p_note: note.trim() });
    if (error) setStatus({ tone: "error", text: errorMessage(error, "LOCA Point gagal diubah.") });
    else { setAmount(""); setNote(""); setStatus({ tone: "ok", text: `${points > 0 ? "+" : ""}${points} LOCA Point untuk ${picked.full_name}.` }); await refresh(picked); }
    setBusy(false);
  }

  async function removeAward(award: Detail["awards"][number]) {
    if (!picked) return;
    const ok = await confirm({ title: "Hapus penghargaan?", message: `${PLACE[award.place]} · ${award.event_title ?? "event"} akan dihapus dari lemari ${picked.full_name}. LOCA Point-nya tidak berubah.`, confirmLabel: "HAPUS", cancelLabel: "BATAL", tone: "danger" });
    if (!ok) return;
    setBusy(true); setStatus(null);
    const { error } = await getSupabaseClient().rpc("delete_store_award", { p_award_id: award.id });
    if (error) setStatus({ tone: "error", text: errorMessage(error, "Penghargaan gagal dihapus.") });
    else { setStatus({ tone: "ok", text: "Penghargaan dihapus." }); await refresh(picked); }
    setBusy(false);
  }

  return (
    <div className="admin-members">
      <label className="field"><span>CARI MEMBER (NAMA / NOMOR HP)</span><input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Kosongkan untuk melihat semua member" /></label>
      {status && <p className={`notice${status.tone === "error" ? " notice-error" : ""}`} role={status.tone === "error" ? "alert" : "status"}>{status.text}</p>}
      {!picked && <p className="admin-empty">{hits.length} member{query.trim() ? " ditemukan" : " · diurutkan dari LOCA Point terbanyak"}</p>}
      {hits.length > 0 && !picked && (
        <ul className="admin-member-hits is-scroll" data-lenis-prevent>
          {hits.map((hit) => (
            <li key={hit.member_id}><button type="button" onClick={() => open(hit)}><strong>{hit.full_name}</strong><span>{hit.contact ? (/^\d+$/.test(hit.contact) ? formatPhone(hit.contact) : hit.contact) : "—"}</span><b>{hit.balance} pt</b></button></li>
          ))}
        </ul>
      )}
      {picked && (
        <div className="admin-member-card">
          <div className="admin-member-top">
            <div><strong>{picked.full_name}</strong><small>{picked.contact ? (/^\d+$/.test(picked.contact) ? formatPhone(picked.contact) : picked.contact) : "—"}</small></div>
            <button type="button" className="admin-use-id" onClick={() => { setPicked(null); setDetail(null); setStatus(null); }}>GANTI MEMBER</button>
          </div>
          <dl className="admin-member-stats">
            <div><dt>LOCA POINT</dt><dd>{picked.balance}</dd></div>
            <div><dt>EVENT PLAYED</dt><dd>{picked.events_played}</dd></div>
            <div><dt>PIALA EMAS</dt><dd>{picked.first_place}</dd></div>
            <div><dt>MEDALI EMAS</dt><dd>{picked.second_place}</dd></div>
            <div><dt>MEDALI PERAK</dt><dd>{picked.third_place}</dd></div>
          </dl>
          <form className="admin-member-adjust" onSubmit={adjust}>
            <strong>Tambah / kurangi LOCA Point</strong>
            <input type="number" step={1} inputMode="numeric" value={amount} onChange={(e) => setAmount(e.target.value)} placeholder="mis. -3 atau 5" aria-label="Jumlah point" />
            <input value={note} maxLength={120} onChange={(e) => setNote(e.target.value)} placeholder="Keterangan (wajib)" aria-label="Keterangan" />
            <button className="btn-primary" type="submit" disabled={busy}><span>SIMPAN</span></button>
          </form>
          {detail && (
            <>
              <h3>Piala &amp; medali ({detail.awards.length})</h3>
              {detail.awards.length === 0 ? <p className="admin-empty">Belum ada.</p> : (
                <ul className="admin-member-list">
                  {detail.awards.map((a) => (
                    <li key={a.id}><span><strong>{a.event_title ?? "Event"}</strong><small>{PLACE[a.place]}{a.event_date ? ` · ${dateId(a.event_date)}` : ""}</small></span><button type="button" className="admin-use-id admin-use-danger" disabled={busy} onClick={() => removeAward(a)}>HAPUS</button></li>
                  ))}
                </ul>
              )}
              <h3>Riwayat LOCA Point</h3>
              {detail.logs.length === 0 ? <p className="admin-empty">Belum ada.</p> : (
                <ul className="admin-member-list is-scroll" data-lenis-prevent>
                  {detail.logs.map((l) => (
                    <li key={l.id}><span><strong>{l.note ?? "LOCA Point"}</strong><small>{dateId(l.created_at)}</small></span><b className={l.points < 0 ? "is-minus" : ""}>{l.points > 0 ? `+${l.points}` : l.points}</b></li>
                  ))}
                </ul>
              )}
              {detail.carried !== 0 && <p className="admin-empty">Termasuk {detail.carried} LOCA Point dari riwayat lama.</p>}
            </>
          )}
        </div>
      )}
      {confirmDialog}
    </div>
  );
}
