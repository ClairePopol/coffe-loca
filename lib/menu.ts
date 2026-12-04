import type { SupabaseClient } from "@supabase/supabase-js";

/** The homepage menu ("Buku Menu"). Source of truth: table public.menu_items (supabase/menu.sql), edited by Admin Umum +
 *  Owner with the pencil in the menu section. The arrays below are only the prerendered copy / fallback shown until the
 *  table has loaded (or when it is missing); they were also the table's starter rows. */

/** `image`: optional photo (path in /public or a storage URL) shown in the dish popup. `id` / `sortOrder` / `hidden` only
 *  exist for rows loaded from menu_items (hidden = is_active false, shown to admins in edit mode only). */
export type Dish = { name: string; detail?: string; price: string; category?: string; image?: string; id?: number; sortOrder?: number; hidden?: boolean };

/** Slug of a homepage tab (menu_categories.slug): the built-in "comfort" / "snack" / "drinks" or one added by an admin. */
export type MenuSectionId = string;
export type MenuItemRow = { id: number; section: MenuSectionId; category: string | null; name: string; detail: string | null; price: string; image_url: string | null; sort_order: number; is_active: boolean };
/** Display columns only: anonymous visitors may not read the rest (created_at, updated_at). */
export const MENU_COLUMNS = "id, section, category, name, detail, price, image_url, sort_order, is_active";
export const MENU_PHOTO_BUCKET = "menu-images";

/** A homepage tab (supabase/menu-categories.sql). Hidden ones (is_active false) are only listed for admins. */
export type MenuCategoryRow = { id: number; slug: string; title: string; subtitle: string | null; sort_order: number; is_active: boolean };
export const MENU_CATEGORY_COLUMNS = "id, slug, title, subtitle, sort_order, is_active";

/** "Kue & Dessert!" → "kue-dessert" (menu_categories.slug rule), made unique against `taken` with -2, -3… */
export function slugify(title: string, taken: Iterable<string>) {
  const base = title.toLowerCase().normalize("NFKD").replace(/[\u0300-\u036f]/g, "").replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 32).replace(/-+$/, "") || "kategori";
  const used = new Set(taken);
  let slug = base;
  for (let n = 2; used.has(slug); n++) slug = `${base}-${n}`;
  return slug;
}

export const rowToDish = (row: MenuItemRow): Dish => ({
  id: row.id, sortOrder: row.sort_order, hidden: !row.is_active, name: row.name, price: row.price,
  ...(row.detail ? { detail: row.detail } : {}), ...(row.category ? { category: row.category } : {}), ...(row.image_url ? { image: row.image_url } : {}),
});

/** The live menu: every dish the current visitor may read (admins also get hidden ones) per tab slug in display order,
 *  plus the tabs from menu_categories (null when that table is missing → the caller keeps its built-in tabs).
 *  Null when menu_items is missing / empty or the request fails, so the caller keeps the built-in menu. */
export async function fetchMenu(supabase: SupabaseClient): Promise<{ menu: Record<MenuSectionId, Dish[]>; categories: MenuCategoryRow[] | null } | null> {
  const [items, tabs] = await Promise.all([
    supabase.from("menu_items").select(MENU_COLUMNS).order("sort_order", { ascending: true }).order("id", { ascending: true }),
    supabase.from("menu_categories").select(MENU_CATEGORY_COLUMNS).order("sort_order", { ascending: true }).order("id", { ascending: true }),
  ]);
  if (items.error || !items.data?.length) return null;
  const menu: Record<MenuSectionId, Dish[]> = {};
  for (const row of items.data as MenuItemRow[]) (menu[row.section] ??= []).push(rowToDish(row));
  return { menu, categories: tabs.error || !tabs.data?.length ? null : (tabs.data as MenuCategoryRow[]) };
}

/** "35000" / "Rp 35.000" → "35.000"; anything else ("35.000 / 55.000", "SEASONAL") is kept as typed. */
export function normalizePrice(value: string) {
  const text = value.trim().replace(/^rp\.?\s*/i, "");
  if (/^seasonal$/i.test(text)) return "SEASONAL";
  return /^\d+$/.test(text) ? Number(text).toLocaleString("id-ID") : text;
}

/** Uploads an already-cropped photo (WebP from PhotoCropper) to the public "menu-images" bucket; returns its URL. */
export async function uploadMenuPhoto(supabase: SupabaseClient, blob: Blob): Promise<string> {
  const path = `${crypto.randomUUID()}.webp`;
  const { error } = await supabase.storage.from(MENU_PHOTO_BUCKET).upload(path, blob, { contentType: "image/webp", cacheControl: "31536000" });
  if (error) throw error;
  return supabase.storage.from(MENU_PHOTO_BUCKET).getPublicUrl(path).data.publicUrl;
}

/** Best-effort removal of a replaced / deleted photo, only when it lives in our bucket (built-in /menu/*.webp stay). */
export async function removeMenuPhoto(supabase: SupabaseClient, url: string | null | undefined) {
  const marker = `/object/public/${MENU_PHOTO_BUCKET}/`;
  const at = url ? url.indexOf(marker) : -1;
  if (!url || at < 0) return;
  await supabase.storage.from(MENU_PHOTO_BUCKET).remove([decodeURIComponent(url.slice(at + marker.length))]).catch(() => undefined);
}

export const comfortFood: Dish[] = [
  { name: "Nasi Goreng Pete Teri Udang", price: "35.000" },
  { name: "Nasi Goreng Kampung Ayam Goreng", price: "35.000" },
  { name: "Nasi Goreng Putih Seafood", price: "42.000", image: "/menu/nasi-goreng-putih-seafood.webp" },
  { name: "Nasi Goreng Gila", detail: "Sosis, bakso, ayam", price: "35.000" },
  { name: "Nasi Ayam Ricarica / Cabe Hijau / Kecap", price: "35.000" },
  { name: "Nasi Geprek Komplit", detail: "Crispy chicken, sambel, tahu, tempe, bakso, sayur crispy", price: "30.000" },
  { name: "Salted Egg", detail: "Chicken, buttered rice, onsen egg", price: "42.000" },
  { name: "Tongseng Ayam / Sapi", price: "35.000 / 55.000", image: "/tongseng.webp" },
  { name: "Soto Susu Non-Santan Ayam", price: "35.000" },
  { name: "Sup Sapi", price: "65.000" },
  { name: "Mie Rebus", price: "28.000" },
  { name: "Mie Sop Kampung", detail: "Bakso & ayam", price: "35.000" },
  { name: "Mie Pecel / Pecel Sayur", detail: "Bumbu kacang & gorengan", price: "28.000" },
  { name: "Mie Goreng Indonesia", price: "38.000" },
  { name: "Kwetiau / Bihun Telur", price: "25.000" },
  { name: "Kwetiau / Bihun Seafood / Ayam", price: "38.000" },
  { name: "Indomie Bangladesh", price: "22.000" },
  { name: "Indomie Bangladesh dengan Onsen Egg", price: "28.000", image: "/menu/indomie-bangladesh-onsen.webp" },
  { name: "Loca Cheese Pasta", detail: "Triple cheese & katsu", price: "65.000" },
  { name: "Aglio Olio Seafood", price: "55.000" },
  { name: "Fish & Chips", price: "55.000" },
  { name: "Chicken Steak Grilled / Deep Fried", detail: "With fries and sauce", price: "50.000", image: "/menu/chicken-steak.webp" },
  { name: "Cordon Bleu", detail: "Ayam isi keju, breaded, dengan fries & sauce", price: "65.000" },
];

export const snacks: Dish[] = [
  { name: "Aneka Gorengan", detail: "Bakwan, tahu isi, tempe, bakso, pisang, risol · 15 pcs", price: "42.000" },
  { name: "Dimsum Ayam 4 pcs / Udang 3 pcs / Kepiting 3 pcs / Rumput Laut 3 pcs", price: "25.000" },
  { name: "Dimsum Platter", detail: "8 pcs", price: "58.000" },
  { name: "Bubur Sumsum", price: "25.000" },
  { name: "Telur Ayam Kampung", detail: "2 butir", price: "18.000" },
  { name: "Taichans", detail: "10 tusuk", price: "45.000" },
  { name: "Chicken Popcorn", price: "30.000" },
  { name: "Crispy Chicken Skin", price: "30.000" },
  { name: "Chicken Tortilla", price: "35.000" },
  { name: "Seasoned French Fries", price: "30.000" },
  { name: "Bakwan Saus Kacang", price: "30.000" },
  { name: "Lobak Goreng", price: "30.000" },
  { name: "Pisang Goreng", price: "30.000" },
  { name: "Ubi Kayu / Manis", price: "25.000" },
  { name: "Tahu Balik", price: "30.000" },
  { name: "Tahu Isi Udang", price: "30.000" },
  { name: "Rujak Buah", price: "35.000" },
  { name: "Lupis", detail: "Per pc", price: "10.000" },
  { name: "Roti Bakar", price: "25.000" },
  { name: "Sosis Gulung Mie", price: "30.000" },
  { name: "Tahu Pop Cabe Garam", price: "27.000" },
  { name: "Enoki Crispy", price: "27.000" },
];

export const coffeeAndDrinks: Dish[] = [
  { category: "COFFEE LOCA", name: "Sabrina", detail: "Frozen blended mango, straw, pineapple", price: "35.000" },
  { category: "COFFEE LOCA", name: "Mario", detail: "Frozen blended mango, avocado, banana", price: "35.000" },
  { category: "COFFEE LOCA", name: "Esmeralda", detail: "Frozen blended dragon fruit, soursop", price: "35.000" },
  { category: "COFFEE LOCA", name: "Maskel Builder", detail: "Blended banana, avocado, almond, whey protein", price: "37.000" },
  { category: "COFFEE LOCA", name: "Mineral Water", price: "17.000" },
  { category: "COFFEE LOCA", name: "Regular Tea", price: "15.000" },
  { category: "COFFEE LOCA", name: "Artisan Tea", price: "32.000" },
  { category: "COFFEE LOCA", name: "Lemon Tea", price: "25.000" },
  { category: "COFFEE LOCA", name: "Strawberry Tea", price: "30.000" },
  { category: "COFFEE LOCA", name: "Matcha Tea", price: "28.000" },
  { category: "COFFEE LOCA", name: "Sparkling Water", price: "17.000" },
  { category: "COFFEE LOCA", name: "Sparkling Strawberry Lemonade", price: "32.000" },
  { category: "COFFEE LOCA", name: "Lime Coke", price: "25.000" },
  { category: "COFFEE LOCA", name: "Choco Redvelvet", price: "25.000" },
  { category: "COFFEE LOCA", name: "Peanut Butter Charcoal", price: "30.000" },
  { category: "COFFEE LOCA", name: "Classic Matcha Latte", price: "30.000" },
  { category: "COFFEE LOCA", name: "Creamy Chocolate", price: "30.000" },
  { category: "COFFEE LOCA", name: "Avocado Milo", price: "35.000" },
  { category: "COFFEE LOCA", name: "Earlgrey Milktea", price: "30.000" },
  { category: "COFFEE LOCA", name: "Mamatcha", detail: "Double matcha, matcha latte + matcha ice cream", price: "35.000" },
  { category: "FRESH JUICE", name: "Orange / Watermelon / Pineapple / Strawberry / Guava / Mango", price: "25.000" },
  { category: "FRESH JUICE", name: "Avocado / Soursop / Dragonfruit", price: "28.000" },
  { category: "FRESH JUICE", name: "Lemonade", price: "25.000" },
  { category: "FRESH JUICE", name: "Mix 2 Fruit", price: "32.000" },
  { category: "COFFEE", name: "Black", detail: "Americano, espresso", price: "25.000", image: "/menu/black-coffee.webp" },
  { category: "COFFEE", name: "White", detail: "Latte, cappuccino, piccolo, mocha", price: "27.000" },
  { category: "COFFEE", name: "Manual Brew & Cold Brew", detail: "Seasonal · ask our staff", price: "SEASONAL" },
  { category: "COFFEE LOCA", name: "Coffee Bonbon (Sanger)", detail: "Espresso + condensed milk", price: "25.000" },
  { category: "COFFEE LOCA", name: "Pump It Up!", detail: "Espresso + salt + lemon + sugar", price: "25.000" },
  { category: "COFFEE LOCA", name: "Shaken Tropical", detail: "Espresso + orange juice + mint", price: "27.000" },
  { category: "COFFEE LOCA", name: "Honey I'm Home", detail: "Shaken americano + honey", price: "27.000" },
  { category: "COFFEE LOCA", name: "Coffee COLA", detail: "Espresso + COLA + lemon", price: "27.000" },
  { category: "COFFEE LOCA", name: "Avocado Coffee", price: "32.000" },
  { category: "COFFEE LOCA", name: "Banana Macchiato", price: "32.000" },
  { category: "COFFEE LOCA", name: "Coconut Macchiato", price: "32.000" },
  { category: "COFFEE LOCA", name: "Choco Macchiato", price: "32.000" },
  { category: "COFFEE LOCA", name: "Peanutbutter Macchiato", price: "32.000" },
  { category: "COFFEE LOCA", name: "Matcha Macchiato", price: "35.000" },
  { category: "COFFEE LOCA", name: "Milktea Coffee", price: "32.000" },
  { category: "COFFEE LOCA", name: "Coffee Cream Unsweetened", price: "27.000" },
  { category: "FAVORIT KOPI SUSU", name: "Eskobar", price: "27.000" },
  { category: "FAVORIT KOPI SUSU", name: "Amazing", price: "27.000" },
  { category: "FAVORIT KOPI SUSU", name: "Traditional", price: "27.000" },
  { category: "FAVORIT KOPI SUSU", name: "Capheda", price: "27.000" },
  { category: "FAVORIT KOPI SUSU", name: "Cadocado", price: "27.000" },
];
