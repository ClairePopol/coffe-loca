"use client";

import { FormEvent, useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { useConfirm } from "@/components/ConfirmDialog";
import PhotoCropper from "@/components/PhotoCropper";
import { getSupabaseClient } from "@/lib/supabase";
import { useScrollLock } from "@/lib/useScrollLock";
import { MENU_CATEGORY_COLUMNS, MENU_COLUMNS, normalizePrice, removeMenuPhoto, slugify, uploadMenuPhoto, type Dish, type MenuCategoryRow, type MenuItemRow, type MenuSectionId } from "@/lib/menu";

/** What the editor opens on: an existing dish (from menu_items, so it has an id) or a new one in a tab / group. */
export type MenuEditTarget = { section: MenuSectionId; sectionTitle: string; dish?: Dish; category?: string; nextSortOrder: number };
/** A homepage tab as the editors see it (slug = menu_items.section). */
export type MenuTab = { slug: MenuSectionId; title: string; subtitle?: string; dbId?: number; sortOrder?: number; hidden?: boolean };

const errorText = (error: unknown, fallback: string) => {
  const message = error instanceof Error ? error.message : typeof error === "object" && error && "message" in error ? String((error as { message: unknown }).message) : "";
  if (/menu_categories/i.test(message) && /does not exist|not find|schema cache/i.test(message)) return "Kategori belum bisa diubah: jalankan supabase/menu-categories.sql di Supabase SQL Editor dulu, lalu refresh.";
  if (/menu_items|menu-images|bucket/i.test(message) && /does not exist|not find|schema cache|not found/i.test(message)) return "Menu belum bisa diedit: jalankan supabase/menu.sql di Supabase SQL Editor dulu, lalu refresh.";
  if (/menu_items_section_fkey/i.test(message)) return "Kategori ini masih berisi menu. Pindahkan atau hapus menunya dulu.";
  if (/duplicate key|menu_categories_slug_key/i.test(message)) return "Kategori dengan nama itu sudah ada.";
  if (/row-level security|permission denied|unauthorized/i.test(message)) return "Akunmu tidak punya izin mengubah menu (khusus Admin Umum & Owner).";
  return message || fallback;
};

/**
 * Add / edit one dish of the homepage menu (Admin Umum + Owner; the database enforces it too, see supabase/menu.sql).
 * Name, detail, price, tab, group label, photo (cropped 4:5 like the dish popup, uploaded to "menu-images"; ATUR FOTO
 * re-crops the current one), shown/hidden, delete. Changes are live for every visitor as soon as they are saved.
 */
export default function MenuEditor({ target, groups, tabs, onClose, onSaved, onDeleted }: { target: MenuEditTarget; groups: string[]; tabs: MenuTab[]; onClose: () => void; onSaved: (row: MenuItemRow) => void; onDeleted: (id: number) => void }) {
  const { dish } = target;
  const [section, setSection] = useState<MenuSectionId>(target.section);
  const sectionTitle = tabs.find((tab) => tab.slug === section)?.title ?? target.sectionTitle;
  const editing = dish?.id !== undefined;
  const [name, setName] = useState(dish?.name ?? "");
  const [detail, setDetail] = useState(dish?.detail ?? "");
  const [price, setPrice] = useState(dish?.price ?? "");
  const [category, setCategory] = useState(dish?.category ?? target.category ?? "");
  const [shown, setShown] = useState(!dish?.hidden);
  // photo: keep the current URL, replace it with a freshly cropped blob, or remove it
  const [photo, setPhoto] = useState<{ blob: Blob; url: string } | null>(null);
  const [removePhoto, setRemovePhoto] = useState(false);
  // what the cropper is showing, and the full picture behind the current photo (so ATUR FOTO never re-crops a crop)
  const [crop, setCrop] = useState<Blob | null>(null);
  const [original, setOriginal] = useState<Blob | null>(null);
  const [loadingPhoto, setLoadingPhoto] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [confirm, confirmDialog] = useConfirm();
  const fileRef = useRef<HTMLInputElement>(null);
  const nameRef = useRef<HTMLInputElement>(null);
  useScrollLock(true);

  useEffect(() => {
    // "dish-is-open" also pauses Lenis (SmoothScroll), so the wheel scrolls this dialog instead of the page behind it
    document.body.classList.add("dish-is-open");
    // not on touch screens: the keyboard would pop up over half of the sheet before anything was tapped
    if (window.matchMedia("(pointer: fine)").matches) nameRef.current?.focus({ preventScroll: true });
    return () => document.body.classList.remove("dish-is-open");
  }, []);
  useEffect(() => () => { if (photo) URL.revokeObjectURL(photo.url); }, [photo]);
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => { if (event.key === "Escape" && !crop && !busy && !confirmDialog) onClose(); };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [crop, busy, confirmDialog, onClose]);

  const currentImage = removePhoto ? null : dish?.image ?? null;
  const previewUrl = photo?.url ?? currentImage;

  // Re-crop (zoom / move / rotate) the photo shown now: the picture picked in this dialog, or the saved one (a static
  // /menu/*.webp or a menu-images URL) fetched as a blob so the cropper's canvas isn't tainted.
  async function adjustPhoto() {
    if (photo && original) { setCrop(original); return; }
    if (!currentImage) return;
    setLoadingPhoto(true);
    setError("");
    try {
      const response = await fetch(currentImage, { cache: "no-cache" });
      if (!response.ok) throw new Error(String(response.status));
      const blob = await response.blob();
      if (!blob.type.startsWith("image/")) throw new Error(blob.type);
      setCrop(blob);
    } catch {
      setError("Foto ini gagal dimuat untuk diatur ulang. Coba GANTI FOTO dengan file dari perangkatmu.");
    } finally {
      setLoadingPhoto(false);
    }
  }

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const cleanName = name.trim();
    const cleanPrice = normalizePrice(price);
    if (!cleanName || !cleanPrice) { setError("Nama menu dan harga wajib diisi."); return; }
    setBusy(true);
    setError("");
    const supabase = getSupabaseClient();
    try {
      let image_url = currentImage;
      if (photo) image_url = await uploadMenuPhoto(supabase, photo.blob);
      const fields = { section, name: cleanName, detail: detail.trim() || null, price: cleanPrice, category: category.trim().toUpperCase() || null, image_url, is_active: shown };
      const request = editing
        ? supabase.from("menu_items").update(fields).eq("id", dish!.id!)
        : supabase.from("menu_items").insert({ ...fields, sort_order: target.nextSortOrder });
      const { data, error: saveError } = await request.select(MENU_COLUMNS).single();
      if (saveError) {
        if (photo && image_url) await removeMenuPhoto(supabase, image_url); // don't leave the just-uploaded file behind
        throw saveError;
      }
      if (dish?.image && dish.image !== image_url) await removeMenuPhoto(supabase, dish.image);
      onSaved(data as MenuItemRow);
    } catch (saveError) {
      setError(errorText(saveError, "Menu gagal disimpan. Coba lagi."));
      setBusy(false);
    }
  }

  async function remove() {
    if (!editing) return;
    const ok = await confirm({ title: `Hapus "${dish!.name}"?`, message: "Menu ini hilang dari buku menu untuk semua pengunjung. Kalau cuma sementara, matikan \"Tampilkan di menu\" saja.", confirmLabel: "YA, HAPUS MENU", tone: "danger" });
    if (!ok) return;
    setBusy(true);
    setError("");
    const supabase = getSupabaseClient();
    const { error: deleteError } = await supabase.from("menu_items").delete().eq("id", dish!.id!);
    if (deleteError) { setError(errorText(deleteError, "Menu gagal dihapus.")); setBusy(false); return; }
    await removeMenuPhoto(supabase, dish!.image);
    onDeleted(dish!.id!);
  }

  // The cropper and the confirm dialog are siblings of the backdrop, not children: React clicks bubble through the
  // component tree, and a click on their own backdrop must not also close this editor.
  return createPortal(
    <>
    <div className="menu-editor-backdrop" data-lenis-prevent data-scroll-lock-allow onClick={() => { if (!busy) onClose(); }}>
      <form className="menu-editor" role="dialog" aria-modal="true" aria-labelledby="menu-editor-title" onSubmit={save} onClick={(event) => event.stopPropagation()} noValidate>
        <header className="menu-editor-head">
          <div><span>{editing ? "EDIT MENU" : "TAMBAH MENU"} · {sectionTitle.toUpperCase()}</span><h3 id="menu-editor-title">{editing ? dish!.name : "Menu baru"}</h3></div>
          <button type="button" className="menu-editor-close" onClick={onClose} disabled={busy} aria-label="Tutup">×</button>
        </header>

        <div className="menu-editor-body">
          <div className="menu-editor-photo">
            <div className="menu-editor-preview">{previewUrl ? <img src={previewUrl} alt="" /> : <span>BELUM ADA FOTO</span>}</div>
            <div className="menu-editor-photo-actions">
              {previewUrl && <button type="button" className="is-primary" onClick={adjustPhoto} disabled={busy || loadingPhoto}>{loadingPhoto ? "MEMUAT…" : "ATUR FOTO"}</button>}
              <button type="button" onClick={() => fileRef.current?.click()} disabled={busy || loadingPhoto}>{previewUrl ? "GANTI FOTO" : "PILIH FOTO"}</button>
              {previewUrl && <button type="button" className="is-danger" disabled={busy || loadingPhoto} onClick={() => { setPhoto(null); setOriginal(null); setRemovePhoto(true); }}>HAPUS FOTO</button>}
              <small>{previewUrl ? "ATUR FOTO: geser, zoom & putar potongannya. " : ""}Dipotong 4:5 seperti di popup menu.</small>
            </div>
            <input ref={fileRef} type="file" accept="image/*" hidden onChange={(event) => { const file = event.target.files?.[0]; event.target.value = ""; if (file) setCrop(file); }} />
          </div>

          <label className="menu-editor-field"><span>Nama menu *</span><input ref={nameRef} value={name} onChange={(event) => setName(event.target.value)} maxLength={80} required placeholder="Nasi Goreng Gila" /></label>
          <label className="menu-editor-field"><span>Keterangan</span><textarea value={detail} onChange={(event) => setDetail(event.target.value)} maxLength={200} rows={2} placeholder="Sosis, bakso, ayam" /></label>
          {tabs.length > 1 && (
            <label className="menu-editor-field"><span>Kategori</span>
              <select value={section} onChange={(event) => setSection(event.target.value)}>
                {tabs.map((tab) => <option key={tab.slug} value={tab.slug}>{tab.title}{tab.hidden ? " (disembunyikan)" : ""}</option>)}
              </select>
            </label>
          )}
          <div className="menu-editor-row">
            <label className="menu-editor-field"><span>Harga *</span><span className="menu-editor-price"><b>Rp</b><input value={price} onChange={(event) => setPrice(event.target.value)} maxLength={30} required placeholder="35.000" inputMode="text" /></span><small>Contoh: 35000 · 35.000 / 55.000 · SEASONAL</small></label>
            <label className="menu-editor-field"><span>Grup</span><input value={category} onChange={(event) => setCategory(event.target.value)} maxLength={40} list="menu-editor-groups" placeholder="mis. COFFEE" /><small>Kosongkan kalau tidak pakai grup.</small></label>
          </div>
          <datalist id="menu-editor-groups">{groups.map((group) => <option key={group} value={group} />)}</datalist>
          <label className="menu-editor-toggle"><input type="checkbox" checked={shown} onChange={(event) => setShown(event.target.checked)} /><span><b>Tampilkan di menu</b><small>Matikan untuk menyembunyikan sementara (mis. stok habis).</small></span></label>
          {error && <p className="menu-editor-error" role="alert">{error}</p>}
        </div>

        <footer className="menu-editor-foot">
          {editing && <button type="button" className="menu-editor-delete" onClick={remove} disabled={busy}>HAPUS MENU</button>}
          <span />
          <button type="button" className="menu-editor-cancel" onClick={onClose} disabled={busy}>BATAL</button>
          <button type="submit" className="menu-editor-save" disabled={busy}>{busy ? "MENYIMPAN…" : "SIMPAN"}</button>
        </footer>
      </form>
    </div>
    {crop && <PhotoCropper file={crop} aspect={4 / 5} outWidth={900} kicker="FOTO MENU" title={`Atur foto · ${name.trim() || "menu baru"}`} onCancel={() => setCrop(null)} onDone={(blob) => { setOriginal(crop); setCrop(null); setRemovePhoto(false); setPhoto({ blob, url: URL.createObjectURL(blob) }); }} />}
    {confirmDialog}
    </>,
    document.body,
  );
}

/**
 * Add / rename / hide / delete one homepage tab (menu_categories, supabase/menu-categories.sql). Delete is only offered
 * for an empty tab (the database refuses it otherwise: menu_items.section is a foreign key to the slug).
 */
export function MenuCategoryEditor({ tab, dishCount, takenSlugs, nextSortOrder, onClose, onSaved, onDeleted }: { tab?: MenuTab; dishCount: number; takenSlugs: string[]; nextSortOrder: number; onClose: () => void; onSaved: (row: MenuCategoryRow) => void; onDeleted: (slug: string) => void }) {
  const editing = tab?.dbId !== undefined;
  const [title, setTitle] = useState(tab?.title ?? "");
  const [subtitle, setSubtitle] = useState(tab?.subtitle ?? "");
  const [shown, setShown] = useState(!tab?.hidden);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [confirm, confirmDialog] = useConfirm();
  const titleRef = useRef<HTMLInputElement>(null);
  useScrollLock(true);

  useEffect(() => {
    document.body.classList.add("dish-is-open");
    if (window.matchMedia("(pointer: fine)").matches) titleRef.current?.focus({ preventScroll: true });
    return () => document.body.classList.remove("dish-is-open");
  }, []);
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => { if (event.key === "Escape" && !busy && !confirmDialog) onClose(); };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [busy, confirmDialog, onClose]);

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const cleanTitle = title.trim();
    if (!cleanTitle) { setError("Nama kategori wajib diisi."); return; }
    setBusy(true);
    setError("");
    const fields = { title: cleanTitle, subtitle: subtitle.trim().toUpperCase() || null, is_active: shown };
    const supabase = getSupabaseClient();
    const request = editing
      ? supabase.from("menu_categories").update(fields).eq("id", tab!.dbId!)
      : supabase.from("menu_categories").insert({ ...fields, slug: slugify(cleanTitle, takenSlugs), sort_order: nextSortOrder });
    const { data, error: saveError } = await request.select(MENU_CATEGORY_COLUMNS).single();
    if (saveError) { setError(errorText(saveError, "Kategori gagal disimpan. Coba lagi.")); setBusy(false); return; }
    onSaved(data as MenuCategoryRow);
  }

  async function remove() {
    if (!editing || dishCount > 0) return;
    const ok = await confirm({ title: `Hapus kategori "${tab!.title}"?`, message: "Tab ini hilang dari buku menu. Kalau cuma sementara, matikan \"Tampilkan di menu\" saja.", confirmLabel: "YA, HAPUS KATEGORI", tone: "danger" });
    if (!ok) return;
    setBusy(true);
    setError("");
    const { error: deleteError } = await getSupabaseClient().from("menu_categories").delete().eq("id", tab!.dbId!);
    if (deleteError) { setError(errorText(deleteError, "Kategori gagal dihapus.")); setBusy(false); return; }
    onDeleted(tab!.slug);
  }

  return createPortal(
    <>
    <div className="menu-editor-backdrop" data-lenis-prevent data-scroll-lock-allow onClick={() => { if (!busy) onClose(); }}>
      <form className="menu-editor menu-category-editor" role="dialog" aria-modal="true" aria-labelledby="menu-category-editor-title" onSubmit={save} onClick={(event) => event.stopPropagation()} noValidate>
        <header className="menu-editor-head">
          <div><span>{editing ? "EDIT KATEGORI" : "TAMBAH KATEGORI"}</span><h3 id="menu-category-editor-title">{editing ? tab!.title : "Kategori baru"}</h3></div>
          <button type="button" className="menu-editor-close" onClick={onClose} disabled={busy} aria-label="Tutup">×</button>
        </header>
        <div className="menu-editor-body">
          <label className="menu-editor-field"><span>Nama kategori *</span><input ref={titleRef} value={title} onChange={(event) => setTitle(event.target.value)} maxLength={40} required placeholder="Dessert" /><small>Tampil sebagai tab di buku menu, mis. &ldquo;Dessert&rdquo; atau &ldquo;Paket Hemat&rdquo;.</small></label>
          <label className="menu-editor-field"><span>Subjudul</span><input value={subtitle} onChange={(event) => setSubtitle(event.target.value)} maxLength={60} placeholder="MANIS-MANIS PENUTUP HARI" /><small>Kalimat kecil di bawah nama tab (huruf kapital).</small></label>
          <label className="menu-editor-toggle"><input type="checkbox" checked={shown} onChange={(event) => setShown(event.target.checked)} /><span><b>Tampilkan di menu</b><small>Matikan untuk menyembunyikan tab ini dari pengunjung.</small></span></label>
          {editing && dishCount > 0 && <p className="menu-editor-note">Berisi {dishCount} menu. Kategori hanya bisa dihapus kalau sudah kosong: pindahkan menunya lewat kolom &ldquo;Kategori&rdquo; di edit menu, atau hapus menunya.</p>}
          {error && <p className="menu-editor-error" role="alert">{error}</p>}
        </div>
        <footer className="menu-editor-foot">
          {editing && <button type="button" className="menu-editor-delete" onClick={remove} disabled={busy || dishCount > 0} title={dishCount > 0 ? "Kosongkan kategori dulu" : undefined}>HAPUS KATEGORI</button>}
          <span />
          <button type="button" className="menu-editor-cancel" onClick={onClose} disabled={busy}>BATAL</button>
          <button type="submit" className="menu-editor-save" disabled={busy}>{busy ? "MENYIMPAN…" : "SIMPAN"}</button>
        </footer>
      </form>
    </div>
    {confirmDialog}
    </>,
    document.body,
  );
}
