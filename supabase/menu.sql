-- ---------------------------------------------------------------------------
-- Editable menu (Buku Menu on the homepage). Run after rewards.sql (needs public.is_admin_up()). Safe to re-run.
--
--   • menu_items: one row per dish. section = homepage tab (comfort / snack / drinks), category = group label
--     inside a tab (e.g. COFFEE, FRESH JUICE), price is text so "35.000 / 55.000" and "SEASONAL" keep working.
--   • Everyone (also without login) reads the active rows; Admin Umum + Owner also see hidden rows and may
--     add / edit / hide / delete them with the pencil in the menu section (components/MenuEditor.tsx).
--   • Starter rows = the menu that used to be hard-coded in lib/menu.ts, inserted only while the table is empty,
--     so edits and deletions stick when this file is run again.
--   • Public bucket "menu-images" for dish photos (WebP from PhotoCropper); only Admin Umum + Owner may write.
-- ---------------------------------------------------------------------------

create table if not exists public.menu_items (
  id bigint generated always as identity primary key,
  section text not null check (section in ('comfort', 'snack', 'drinks')),
  category text check (category is null or char_length(category) between 1 and 40),
  name text not null check (char_length(name) between 1 and 80),
  detail text check (detail is null or char_length(detail) <= 200),
  price text not null check (char_length(price) between 1 and 30),
  -- shown as <img src>: only https URLs (storage) or site paths like /menu/x.webp (not //other-host)
  image_url text check (image_url is null or (char_length(image_url) <= 500 and image_url ~* '^(https://|/[^/])')),
  sort_order integer not null default 0,
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists menu_items_order_idx on public.menu_items (section, sort_order, id);
alter table public.menu_items enable row level security;

create or replace function public.menu_items_touch()
returns trigger
language plpgsql
set search_path = public
as $$
begin
  new.updated_at := now();
  return new;
end;
$$;
revoke all on function public.menu_items_touch() from public, anon, authenticated;
drop trigger if exists menu_items_touch on public.menu_items;
create trigger menu_items_touch before update on public.menu_items for each row execute function public.menu_items_touch();

-- One policy per role: is_admin_up() is not executable by anon (rewards.sql), so a policy shared with anon would
-- fail with "permission denied for function is_admin_up".
drop policy if exists "Public read active menu items" on public.menu_items;
create policy "Public read active menu items" on public.menu_items for select to anon
  using (is_active);
drop policy if exists "Members read menu items" on public.menu_items;
create policy "Members read menu items" on public.menu_items for select to authenticated
  using (is_active or (select public.is_admin_up()));
drop policy if exists "Admin insert menu items" on public.menu_items;
create policy "Admin insert menu items" on public.menu_items for insert to authenticated
  with check ((select public.is_admin_up()));
drop policy if exists "Admin update menu items" on public.menu_items;
create policy "Admin update menu items" on public.menu_items for update to authenticated
  using ((select public.is_admin_up())) with check ((select public.is_admin_up()));
drop policy if exists "Admin delete menu items" on public.menu_items;
create policy "Admin delete menu items" on public.menu_items for delete to authenticated
  using ((select public.is_admin_up()));

-- Anonymous visitors only read (display columns); Supabase's default table grants would otherwise also list
-- insert/update/delete/truncate for anon.
revoke all on public.menu_items from anon;
grant select (id, section, category, name, detail, price, image_url, sort_order, is_active) on public.menu_items to anon;

-- Starter menu (only when the table is empty).
insert into public.menu_items (section, category, name, detail, price, image_url, sort_order)
select v.section, v.category, v.name, v.detail, v.price, v.image_url, v.sort_order from (values
  ('comfort', null, 'Nasi Goreng Pete Teri Udang', null, '35.000', null, 10),
  ('comfort', null, 'Nasi Goreng Kampung Ayam Goreng', null, '35.000', null, 20),
  ('comfort', null, 'Nasi Goreng Putih Seafood', null, '42.000', '/menu/nasi-goreng-putih-seafood.webp', 30),
  ('comfort', null, 'Nasi Goreng Gila', 'Sosis, bakso, ayam', '35.000', null, 40),
  ('comfort', null, 'Nasi Ayam Ricarica / Cabe Hijau / Kecap', null, '35.000', null, 50),
  ('comfort', null, 'Nasi Geprek Komplit', 'Crispy chicken, sambel, tahu, tempe, bakso, sayur crispy', '30.000', null, 60),
  ('comfort', null, 'Salted Egg', 'Chicken, buttered rice, onsen egg', '42.000', null, 70),
  ('comfort', null, 'Tongseng Ayam / Sapi', null, '35.000 / 55.000', '/tongseng.webp', 80),
  ('comfort', null, 'Soto Susu Non-Santan Ayam', null, '35.000', null, 90),
  ('comfort', null, 'Sup Sapi', null, '65.000', null, 100),
  ('comfort', null, 'Mie Rebus', null, '28.000', null, 110),
  ('comfort', null, 'Mie Sop Kampung', 'Bakso & ayam', '35.000', null, 120),
  ('comfort', null, 'Mie Pecel / Pecel Sayur', 'Bumbu kacang & gorengan', '28.000', null, 130),
  ('comfort', null, 'Mie Goreng Indonesia', null, '38.000', null, 140),
  ('comfort', null, 'Kwetiau / Bihun Telur', null, '25.000', null, 150),
  ('comfort', null, 'Kwetiau / Bihun Seafood / Ayam', null, '38.000', null, 160),
  ('comfort', null, 'Indomie Bangladesh', null, '22.000', null, 170),
  ('comfort', null, 'Indomie Bangladesh dengan Onsen Egg', null, '28.000', '/menu/indomie-bangladesh-onsen.webp', 180),
  ('comfort', null, 'Loca Cheese Pasta', 'Triple cheese & katsu', '65.000', null, 190),
  ('comfort', null, 'Aglio Olio Seafood', null, '55.000', null, 200),
  ('comfort', null, 'Fish & Chips', null, '55.000', null, 210),
  ('comfort', null, 'Chicken Steak Grilled / Deep Fried', 'With fries and sauce', '50.000', '/menu/chicken-steak.webp', 220),
  ('comfort', null, 'Cordon Bleu', 'Ayam isi keju, breaded, dengan fries & sauce', '65.000', null, 230),
  ('snack', null, 'Aneka Gorengan', 'Bakwan, tahu isi, tempe, bakso, pisang, risol · 15 pcs', '42.000', null, 240),
  ('snack', null, 'Dimsum Ayam 4 pcs / Udang 3 pcs / Kepiting 3 pcs / Rumput Laut 3 pcs', null, '25.000', null, 250),
  ('snack', null, 'Dimsum Platter', '8 pcs', '58.000', null, 260),
  ('snack', null, 'Bubur Sumsum', null, '25.000', null, 270),
  ('snack', null, 'Telur Ayam Kampung', '2 butir', '18.000', null, 280),
  ('snack', null, 'Taichans', '10 tusuk', '45.000', null, 290),
  ('snack', null, 'Chicken Popcorn', null, '30.000', null, 300),
  ('snack', null, 'Crispy Chicken Skin', null, '30.000', null, 310),
  ('snack', null, 'Chicken Tortilla', null, '35.000', null, 320),
  ('snack', null, 'Seasoned French Fries', null, '30.000', null, 330),
  ('snack', null, 'Bakwan Saus Kacang', null, '30.000', null, 340),
  ('snack', null, 'Lobak Goreng', null, '30.000', null, 350),
  ('snack', null, 'Pisang Goreng', null, '30.000', null, 360),
  ('snack', null, 'Ubi Kayu / Manis', null, '25.000', null, 370),
  ('snack', null, 'Tahu Balik', null, '30.000', null, 380),
  ('snack', null, 'Tahu Isi Udang', null, '30.000', null, 390),
  ('snack', null, 'Rujak Buah', null, '35.000', null, 400),
  ('snack', null, 'Lupis', 'Per pc', '10.000', null, 410),
  ('snack', null, 'Roti Bakar', null, '25.000', null, 420),
  ('snack', null, 'Sosis Gulung Mie', null, '30.000', null, 430),
  ('snack', null, 'Tahu Pop Cabe Garam', null, '27.000', null, 440),
  ('snack', null, 'Enoki Crispy', null, '27.000', null, 450),
  ('drinks', 'COFFEE LOCA', 'Sabrina', 'Frozen blended mango, straw, pineapple', '35.000', null, 460),
  ('drinks', 'COFFEE LOCA', 'Mario', 'Frozen blended mango, avocado, banana', '35.000', null, 470),
  ('drinks', 'COFFEE LOCA', 'Esmeralda', 'Frozen blended dragon fruit, soursop', '35.000', null, 480),
  ('drinks', 'COFFEE LOCA', 'Maskel Builder', 'Blended banana, avocado, almond, whey protein', '37.000', null, 490),
  ('drinks', 'COFFEE LOCA', 'Mineral Water', null, '17.000', null, 500),
  ('drinks', 'COFFEE LOCA', 'Regular Tea', null, '15.000', null, 510),
  ('drinks', 'COFFEE LOCA', 'Artisan Tea', null, '32.000', null, 520),
  ('drinks', 'COFFEE LOCA', 'Lemon Tea', null, '25.000', null, 530),
  ('drinks', 'COFFEE LOCA', 'Strawberry Tea', null, '30.000', null, 540),
  ('drinks', 'COFFEE LOCA', 'Matcha Tea', null, '28.000', null, 550),
  ('drinks', 'COFFEE LOCA', 'Sparkling Water', null, '17.000', null, 560),
  ('drinks', 'COFFEE LOCA', 'Sparkling Strawberry Lemonade', null, '32.000', null, 570),
  ('drinks', 'COFFEE LOCA', 'Lime Coke', null, '25.000', null, 580),
  ('drinks', 'COFFEE LOCA', 'Choco Redvelvet', null, '25.000', null, 590),
  ('drinks', 'COFFEE LOCA', 'Peanut Butter Charcoal', null, '30.000', null, 600),
  ('drinks', 'COFFEE LOCA', 'Classic Matcha Latte', null, '30.000', null, 610),
  ('drinks', 'COFFEE LOCA', 'Creamy Chocolate', null, '30.000', null, 620),
  ('drinks', 'COFFEE LOCA', 'Avocado Milo', null, '35.000', null, 630),
  ('drinks', 'COFFEE LOCA', 'Earlgrey Milktea', null, '30.000', null, 640),
  ('drinks', 'COFFEE LOCA', 'Mamatcha', 'Double matcha, matcha latte + matcha ice cream', '35.000', null, 650),
  ('drinks', 'FRESH JUICE', 'Orange / Watermelon / Pineapple / Strawberry / Guava / Mango', null, '25.000', null, 660),
  ('drinks', 'FRESH JUICE', 'Avocado / Soursop / Dragonfruit', null, '28.000', null, 670),
  ('drinks', 'FRESH JUICE', 'Lemonade', null, '25.000', null, 680),
  ('drinks', 'FRESH JUICE', 'Mix 2 Fruit', null, '32.000', null, 690),
  ('drinks', 'COFFEE', 'Black', 'Americano, espresso', '25.000', '/menu/black-coffee.webp', 700),
  ('drinks', 'COFFEE', 'White', 'Latte, cappuccino, piccolo, mocha', '27.000', null, 710),
  ('drinks', 'COFFEE', 'Manual Brew & Cold Brew', 'Seasonal · ask our staff', 'SEASONAL', null, 720),
  ('drinks', 'COFFEE LOCA', 'Coffee Bonbon (Sanger)', 'Espresso + condensed milk', '25.000', null, 730),
  ('drinks', 'COFFEE LOCA', 'Pump It Up!', 'Espresso + salt + lemon + sugar', '25.000', null, 740),
  ('drinks', 'COFFEE LOCA', 'Shaken Tropical', 'Espresso + orange juice + mint', '27.000', null, 750),
  ('drinks', 'COFFEE LOCA', 'Honey I''m Home', 'Shaken americano + honey', '27.000', null, 760),
  ('drinks', 'COFFEE LOCA', 'Coffee COLA', 'Espresso + COLA + lemon', '27.000', null, 770),
  ('drinks', 'COFFEE LOCA', 'Avocado Coffee', null, '32.000', null, 780),
  ('drinks', 'COFFEE LOCA', 'Banana Macchiato', null, '32.000', null, 790),
  ('drinks', 'COFFEE LOCA', 'Coconut Macchiato', null, '32.000', null, 800),
  ('drinks', 'COFFEE LOCA', 'Choco Macchiato', null, '32.000', null, 810),
  ('drinks', 'COFFEE LOCA', 'Peanutbutter Macchiato', null, '32.000', null, 820),
  ('drinks', 'COFFEE LOCA', 'Matcha Macchiato', null, '35.000', null, 830),
  ('drinks', 'COFFEE LOCA', 'Milktea Coffee', null, '32.000', null, 840),
  ('drinks', 'COFFEE LOCA', 'Coffee Cream Unsweetened', null, '27.000', null, 850),
  ('drinks', 'FAVORIT KOPI SUSU', 'Eskobar', null, '27.000', null, 860),
  ('drinks', 'FAVORIT KOPI SUSU', 'Amazing', null, '27.000', null, 870),
  ('drinks', 'FAVORIT KOPI SUSU', 'Traditional', null, '27.000', null, 880),
  ('drinks', 'FAVORIT KOPI SUSU', 'Capheda', null, '27.000', null, 890),
  ('drinks', 'FAVORIT KOPI SUSU', 'Cadocado', null, '27.000', null, 900)
) as v(section, category, name, detail, price, image_url, sort_order)
where not exists (select 1 from public.menu_items);

-- Dish photos: public bucket (anyone can view by URL); only Admin Umum + Owner may upload / replace / delete.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('menu-images', 'menu-images', true, 2097152, array['image/webp','image/jpeg','image/png'])
on conflict (id) do update set public = true, file_size_limit = 2097152, allowed_mime_types = array['image/webp','image/jpeg','image/png'];

drop policy if exists "Admin upload menu images" on storage.objects;
create policy "Admin upload menu images" on storage.objects for insert to authenticated
  with check (bucket_id = 'menu-images' and (select public.is_admin_up()));
drop policy if exists "Admin update menu images" on storage.objects;
create policy "Admin update menu images" on storage.objects for update to authenticated
  using (bucket_id = 'menu-images' and (select public.is_admin_up()));
drop policy if exists "Admin delete menu images" on storage.objects;
create policy "Admin delete menu images" on storage.objects for delete to authenticated
  using (bucket_id = 'menu-images' and (select public.is_admin_up()));

notify pgrst, 'reload schema';
