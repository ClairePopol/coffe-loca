"use client";

import { ChangeEvent, useRef, useState } from "react";
import { getSupabaseClient } from "@/lib/supabase";
import { type Category, type Product, storeError } from "@/lib/store";

/** Produk → Excel: export the catalogue (also works as the template), and bulk add / update products from an .xlsx.
 *  Row with an ID = update that product, row without ID = new product. Photos are not part of the sheet (add them via Edit).
 *  exceljs is loaded on demand so it never weighs on the normal admin page. */
const COLS = [
  { key: "id", header: "ID", width: 8 },
  { key: "name", header: "Nama Produk", width: 38 },
  { key: "category", header: "Kategori", width: 22 },
  { key: "card_info", header: "Set / Nomor Kartu", width: 22 },
  { key: "price", header: "Harga (Rp)", width: 14 },
  { key: "stock", header: "Stok", width: 8 },
  { key: "description", header: "Deskripsi", width: 46 },
  { key: "active", header: "Tampil di Katalog", width: 18 },
  { key: "pre_open", header: "Preorder Buka (WIB)", width: 22 },
  { key: "pre_close", header: "Preorder Tutup (WIB)", width: 22 },
] as const;
const YES = "Ya";
const NO = "Tidak";

type Parsed = { row: number; id: number | null; values: { name: string; category: string; card_info: string | null; price: number; stock: number; description: string | null; is_active: boolean; preorder_opens_at: string | null; preorder_closes_at: string | null } };
type Preview = { file: string; rows: Parsed[]; errors: string[] };

const pad = (n: number) => String(n).padStart(2, "0");
/** "2026-12-25 18:00" (WIB) ← ISO */
function toWib(iso: string | null | undefined) {
  if (!iso) return "";
  const d = new Date(new Date(iso).getTime() + 7 * 3600_000);
  return `${d.getUTCFullYear()}-${pad(d.getUTCMonth() + 1)}-${pad(d.getUTCDate())} ${pad(d.getUTCHours())}:${pad(d.getUTCMinutes())}`;
}
/** Cell (text "2026-12-25 18:00" or a real date) → ISO, reading the wall-clock time as WIB. null = empty, undefined = invalid. */
function fromWib(cell: unknown): string | null | undefined {
  if (cell === null || cell === undefined || cell === "") return null;
  if (cell instanceof Date) {
    if (Number.isNaN(cell.getTime())) return undefined;
    return new Date(Date.UTC(cell.getUTCFullYear(), cell.getUTCMonth(), cell.getUTCDate(), cell.getUTCHours(), cell.getUTCMinutes()) - 7 * 3600_000).toISOString();
  }
  const m = String(cell).trim().match(/^(\d{4})-(\d{1,2})-(\d{1,2})(?:[ T](\d{1,2}):(\d{2}))?$/);
  if (!m) return undefined;
  const [, y, mo, d, h = "0", mi = "0"] = m;
  const t = Date.UTC(+y, +mo - 1, +d, +h, +mi) - 7 * 3600_000;
  return Number.isNaN(t) ? undefined : new Date(t).toISOString();
}
/** Excel cell value → plain text (handles rich text / formula results / numbers). */
function text(cell: unknown): string {
  if (cell === null || cell === undefined) return "";
  if (typeof cell === "object" && !(cell instanceof Date)) {
    const c = cell as { richText?: { text: string }[]; result?: unknown; text?: string };
    if (c.richText) return c.richText.map((r) => r.text).join("").trim();
    if (c.result !== undefined) return text(c.result);
    if (c.text !== undefined) return String(c.text).trim();
  }
  return String(cell).trim();
}

export default function AdminStoreBulk({ products, categories, userId, onDone, onStatus }: {
  products: Product[]; categories: Category[]; userId: string;
  onDone: () => Promise<void> | void; onStatus: (s: { tone: "ok" | "error"; text: string } | null) => void;
}) {
  const [busy, setBusy] = useState(false);
  const [preview, setPreview] = useState<Preview | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);

  const catLabel = (id: string) => categories.find((c) => c.id === id)?.label ?? id;
  const activeCats = categories.filter((c) => c.is_active);

  async function download(withData: boolean) {
    setBusy(true); onStatus(null);
    try {
      const ExcelJS = (await import("exceljs")).default;
      const wb = new ExcelJS.Workbook();
      const ws = wb.addWorksheet("Produk", { views: [{ state: "frozen", ySplit: 1 }] });
      ws.columns = COLS.map((c) => ({ header: c.header, key: c.key, width: c.width }));
      const head = ws.getRow(1);
      head.font = { bold: true, color: { argb: "FFFFFFFF" } };
      head.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FF1F1F1F" } };
      head.height = 22;
      const rows = withData
        ? products.map((p) => ({ id: p.id, name: p.name, category: catLabel(p.category), card_info: p.card_info ?? "", price: p.price, stock: p.stock, description: p.description ?? "", active: p.is_active ? YES : NO, pre_open: toWib(p.preorder_opens_at), pre_close: toWib(p.preorder_closes_at) }))
        : [
            { id: "", name: "Contoh: Catan", category: activeCats[0]?.label ?? "", card_info: "", price: 450000, stock: 3, description: "Hapus baris contoh ini, lalu isi produkmu mulai baris 2.", active: YES, pre_open: "", pre_close: "" },
            { id: "", name: "Contoh: Pikachu ex", category: activeCats[1]?.label ?? activeCats[0]?.label ?? "", card_info: "SV8 · 057/106", price: 85000, stock: 1, description: "", active: YES, pre_open: "", pre_close: "" },
          ];
      rows.forEach((r) => ws.addRow(r));
      // Text columns stay text (so "2026-12-25 18:00" and card numbers are not turned into dates / numbers by Excel).
      for (const key of ["card_info", "pre_open", "pre_close"] as const) ws.getColumn(key).numFmt = "@";
      const last = Math.max(rows.length + 1, 2) + 1000;
      const list = `"${activeCats.map((c) => c.label.replace(/[",]/g, " ")).join(",")}"`;
      for (let r = 2; r <= last; r++) {
        if (list.length <= 255) ws.getCell(r, 3).dataValidation = { type: "list", allowBlank: true, formulae: [list], showErrorMessage: true, errorTitle: "Kategori", error: "Pilih salah satu kategori dari daftar." };
        ws.getCell(r, 8).dataValidation = { type: "list", allowBlank: true, formulae: [`"${YES},${NO}"`] };
        ws.getCell(r, 5).dataValidation = { type: "whole", operator: "greaterThanOrEqual", allowBlank: true, formulae: [0], showErrorMessage: true, error: "Harga berupa angka bulat ≥ 0." };
        ws.getCell(r, 6).dataValidation = { type: "whole", operator: "greaterThanOrEqual", allowBlank: true, formulae: [0], showErrorMessage: true, error: "Stok berupa angka bulat ≥ 0." };
      }
      const help = wb.addWorksheet("Petunjuk");
      help.getColumn(1).width = 110;
      [
        "CARA PAKAI",
        "1. Isi sheet \"Produk\", satu baris = satu produk. Wajib diisi: Nama Produk, Kategori, Harga, Stok.",
        "2. Kolom ID: KOSONGKAN untuk produk baru. Kalau ID diisi (dari hasil Export), produk itu DIPERBARUI, jadi jangan ubah angka ID-nya.",
        "3. Kategori: pilih dari daftar (atau ketik persis sama). Daftar saat ini: " + (activeCats.map((c) => c.label).join(", ") || "-"),
        "4. Tampil di Katalog: Ya / Tidak (kosong = Ya).",
        "5. Preorder: isi Preorder Tutup (format 2026-12-25 18:00, jam WIB) untuk menjadikannya preorder. Preorder Buka boleh kosong.",
        "6. Harga dalam rupiah tanpa titik/koma (contoh 85000). Stok angka bulat.",
        "7. Foto tidak lewat Excel: setelah import, buka produknya (Edit) lalu unggah foto.",
        "8. Produk yang ada di toko tapi tidak ada di file TIDAK dihapus. Menghapus produk tetap dari tombol Hapus di aplikasi.",
        "9. Simpan sebagai .xlsx, lalu unggah lewat tombol IMPORT EXCEL. Akan ada pratinjau dulu sebelum disimpan.",
      ].forEach((line, i) => { const c = help.addRow([line]).getCell(1); c.alignment = { wrapText: true, vertical: "top" }; if (i === 0) c.font = { bold: true, size: 13 }; });

      const buffer = await wb.xlsx.writeBuffer();
      const url = URL.createObjectURL(new Blob([buffer], { type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" }));
      const a = document.createElement("a");
      a.href = url;
      a.download = withData ? `produk-loca-${new Date().toISOString().slice(0, 10)}.xlsx` : "template-produk-loca.xlsx";
      a.click();
      window.setTimeout(() => URL.revokeObjectURL(url), 2000);
      onStatus({ tone: "ok", text: withData ? `${products.length} produk diekspor.` : "Template diunduh. Isi, simpan, lalu IMPORT EXCEL." });
    } catch (error) {
      onStatus({ tone: "error", text: `Gagal membuat file Excel: ${error instanceof Error ? error.message : "coba lagi"}` });
    }
    setBusy(false);
  }

  async function pick(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file) return;
    setBusy(true); onStatus(null); setPreview(null);
    try {
      if (file.size > 5 * 1024 * 1024) throw new Error("File terlalu besar (maks. 5 MB).");
      if (!/\.xlsx$/i.test(file.name)) throw new Error("Pakai file .xlsx (Excel). Kalau dari Google Sheets: File → Download → Microsoft Excel (.xlsx).");
      const ExcelJS = (await import("exceljs")).default;
      const wb = new ExcelJS.Workbook();
      await wb.xlsx.load(await file.arrayBuffer());
      const ws = wb.getWorksheet("Produk") ?? wb.worksheets[0];
      if (!ws) throw new Error("Sheet tidak ditemukan.");
      // Columns are found by header name, so a client who reorders / deletes the optional ones still imports fine.
      const index: Record<string, number> = {};
      ws.getRow(1).eachCell((cell, col) => { const h = text(cell.value).toLowerCase(); const c = COLS.find((x) => x.header.toLowerCase() === h); if (c) index[c.key] = col; });
      for (const need of ["name", "category", "price", "stock"] as const) if (!index[need]) throw new Error(`Kolom "${COLS.find((c) => c.key === need)!.header}" tidak ditemukan di baris 1. Pakai template dari tombol Unduh Template.`);
      const get = (row: import("exceljs").Row, key: string) => (index[key] ? row.getCell(index[key]).value : null);

      const known = new Map(products.map((p) => [p.id, p]));
      const catByName = new Map<string, string>();
      for (const c of categories) { catByName.set(c.label.trim().toLowerCase(), c.id); catByName.set(c.id.toLowerCase(), c.id); }
      const rows: Parsed[] = [];
      const errors: string[] = [];
      const seenIds = new Set<number>();
      ws.eachRow((row, n) => {
        if (n === 1) return;
        const name = text(get(row, "name"));
        const rawId = text(get(row, "id"));
        const blank = !name && !rawId && !text(get(row, "price")) && !text(get(row, "category"));
        if (blank) return;
        const problems: string[] = [];
        let id: number | null = null;
        if (rawId) {
          id = Number(rawId);
          if (!Number.isInteger(id) || id <= 0) { problems.push("ID tidak valid"); id = null; }
          else if (!known.has(id)) problems.push(`ID ${id} tidak ada di toko (kosongkan ID untuk produk baru)`);
          else if (seenIds.has(id)) problems.push(`ID ${id} dobel di file`);
          else seenIds.add(id);
        }
        if (!name) problems.push("nama kosong"); else if (name.length > 120) problems.push("nama maks. 120 huruf");
        if (name.toLowerCase().startsWith("contoh:")) problems.push("ini baris contoh, hapus atau ganti");
        const category = catByName.get(text(get(row, "category")).toLowerCase());
        if (!category) problems.push(`kategori "${text(get(row, "category")) || "kosong"}" tidak dikenal`);
        const price = Number(text(get(row, "price")).replace(/[^\d.-]/g, ""));
        if (!text(get(row, "price")) || !Number.isInteger(price) || price < 0 || price > 2_000_000_000) problems.push("harga harus angka bulat ≥ 0");
        const stockText = text(get(row, "stock"));
        const stock = Number(stockText);
        if (stockText === "" || !Number.isInteger(stock) || stock < 0 || stock > 1_000_000) problems.push("stok harus angka bulat ≥ 0");
        const description = text(get(row, "description"));
        if (description.length > 500) problems.push("deskripsi maks. 500 huruf");
        const cardInfo = text(get(row, "card_info"));
        if (cardInfo.length > 80) problems.push("set/nomor kartu maks. 80 huruf");
        const activeText = text(get(row, "active")).toLowerCase();
        if (activeText && !["ya", "tidak", "yes", "no", "y", "n", "1", "0", "true", "false"].includes(activeText)) problems.push("Tampil di Katalog: isi Ya atau Tidak");
        const opens = fromWib(get(row, "pre_open"));
        const closes = fromWib(get(row, "pre_close"));
        if (opens === undefined) problems.push("Preorder Buka: format 2026-12-25 18:00");
        if (closes === undefined) problems.push("Preorder Tutup: format 2026-12-25 18:00");
        if (opens && !closes) problems.push("Preorder Buka diisi tapi Preorder Tutup kosong");
        if (opens && closes && opens >= closes) problems.push("Preorder Buka harus sebelum Tutup");
        if (problems.length) { errors.push(`Baris ${n}${name ? ` (${name.slice(0, 30)})` : ""}: ${problems.join("; ")}`); return; }
        rows.push({ row: n, id, values: { name, category: category!, card_info: cardInfo || null, price, stock, description: description || null, is_active: !["tidak", "no", "n", "0", "false"].includes(activeText), preorder_opens_at: opens ?? null, preorder_closes_at: closes ?? null } });
      });
      if (rows.length + errors.length === 0) throw new Error("Tidak ada baris produk di file ini.");
      if (rows.length + errors.length > 2000) throw new Error("Maksimal 2000 baris per import.");
      setPreview({ file: file.name, rows, errors });
    } catch (error) {
      onStatus({ tone: "error", text: error instanceof Error ? error.message : "File tidak bisa dibaca." });
    }
    setBusy(false);
  }

  async function apply() {
    if (!preview || preview.rows.length === 0) return;
    setBusy(true); onStatus(null);
    const supabase = getSupabaseClient();
    const created = preview.rows.filter((r) => r.id === null);
    const updated = preview.rows.filter((r) => r.id !== null);
    let failed = 0;
    let firstError: unknown = null;
    try {
      for (let i = 0; i < created.length; i += 100) {
        const chunk = created.slice(i, i + 100).map((r) => ({ ...r.values, created_by: userId }));
        const { error } = await supabase.from("store_products").insert(chunk);
        if (error) { failed += chunk.length; firstError ??= error; }
      }
      for (let i = 0; i < updated.length; i += 10) {
        const results = await Promise.all(updated.slice(i, i + 10).map((r) => supabase.from("store_products").update(r.values).eq("id", r.id!)));
        for (const { error } of results) if (error) { failed += 1; firstError ??= error; }
      }
    } catch (error) { firstError ??= error; failed = preview.rows.length; }
    const okCount = preview.rows.length - failed;
    setPreview(null);
    await onDone();
    onStatus(failed
      ? { tone: "error", text: `${okCount} dari ${preview.rows.length} baris tersimpan, ${failed} gagal: ${storeError(firstError, "kesalahan tidak dikenal")}` }
      : { tone: "ok", text: `Import selesai: ${created.length} produk baru, ${updated.length} diperbarui.` });
    setBusy(false);
  }

  const news = preview?.rows.filter((r) => r.id === null).length ?? 0;
  return (
    <div className="admin-bulk">
      <div className="admin-bulk-actions">
        <button type="button" className="admin-use-id" disabled={busy} onClick={() => download(true)}>EXPORT EXCEL ({products.length})</button>
        <button type="button" className="admin-use-id" disabled={busy} onClick={() => download(false)}>UNDUH TEMPLATE</button>
        <button type="button" className="admin-use-id" disabled={busy} onClick={() => fileRef.current?.click()}>IMPORT EXCEL</button>
        <input ref={fileRef} type="file" accept=".xlsx,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" hidden onChange={pick} />
      </div>
      {preview && (
        <div className="admin-bulk-preview" role="status">
          <strong>{preview.file}</strong>
          <p>{preview.rows.length} baris siap disimpan: <b>{news} produk baru</b>, <b>{preview.rows.length - news} diperbarui</b>.{preview.errors.length > 0 && <> <span className="is-minus">{preview.errors.length} baris bermasalah dilewati.</span></>}</p>
          {preview.errors.length > 0 && <ul className="admin-bulk-errors is-scroll" data-lenis-prevent>{preview.errors.slice(0, 100).map((e) => <li key={e}>{e}</li>)}{preview.errors.length > 100 && <li>…dan {preview.errors.length - 100} lainnya</li>}</ul>}
          <div className="admin-bulk-actions">
            <button type="button" className="btn-primary" disabled={busy || preview.rows.length === 0} onClick={apply}><span>{busy ? "MENYIMPAN…" : `SIMPAN ${preview.rows.length} PRODUK`}</span></button>
            <button type="button" className="admin-use-id" disabled={busy} onClick={() => setPreview(null)}>BATAL</button>
          </div>
        </div>
      )}
    </div>
  );
}
