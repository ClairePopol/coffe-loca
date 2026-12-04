"use client";

import { FormEvent, useEffect, useState } from "react";
import { getSupabaseClient } from "@/lib/supabase";
import { errorMessage } from "@/lib/content";

/** Admin Store ke atas: how long past events stay in the LOCA MART EVENT tab (store_settings.history_days). A daily job
 *  deletes older ones (supabase/store-event-cleanup.sql); trophies keep the event's name and date, points stay. */
export default function AdminStoreHistory() {
  const [days, setDays] = useState("");
  const [saved, setSaved] = useState<number | null>(null);
  const [note, setNote] = useState<{ tone: "ok" | "error"; text: string } | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    getSupabaseClient().from("store_settings").select("history_days").maybeSingle().then(({ data, error }) => {
      if (error || !data) return;
      setSaved(data.history_days);
      setDays(String(data.history_days));
    });
  }, []);

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const value = Math.floor(Number(days));
    if (!Number.isFinite(value) || value < 7 || value > 3650) { setNote({ tone: "error", text: "Isi 7 sampai 3650 hari." }); return; }
    setBusy(true); setNote(null);
    const { error } = await getSupabaseClient().from("store_settings").update({ history_days: value, updated_at: new Date().toISOString() }).eq("id", true);
    if (error) setNote({ tone: "error", text: errorMessage(error, "Pengaturan gagal disimpan.") });
    else { setSaved(value); setNote({ tone: "ok", text: `Event yang sudah lewat sekarang disimpan ${value} hari.` }); }
    setBusy(false);
  }

  if (saved === null) return null;
  return (
    <form className="admin-history-setting" onSubmit={save}>
      <div>
        <strong>Riwayat event (tab EVENT Loca Mart)</strong>
        <small>Event yang sudah lewat dihapus otomatis tiap malam setelah:</small>
      </div>
      <label className="field"><span className="sr-only">Lama simpan (hari)</span><input type="number" min={7} max={3650} step={1} inputMode="numeric" value={days} onChange={(e) => setDays(e.target.value)} /></label>
      <span className="admin-history-unit">HARI</span>
      <button className="btn-primary" type="submit" disabled={busy || Number(days) === saved}><span>{busy ? "MENYIMPAN…" : "SIMPAN"}</span></button>
      <p>Dihitung dari tanggal event. Pendaftar event itu ikut terhapus; point member &amp; piala di lemari tetap.{note && <b className={note.tone === "error" ? "is-error" : ""}> {note.text}</b>}</p>
    </form>
  );
}
