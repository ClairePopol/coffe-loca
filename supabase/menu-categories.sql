-- ---------------------------------------------------------------------------
-- Menu tabs editable by Admin Umum + Owner ("ADD KATEGORI" in the menu section). Run after menu.sql. Safe to re-run.
--
--   • menu_categories: one row per homepage tab (slug = menu_items.section). Starter rows = the three tabs that used to be
--     hard-coded (comfort / snack / drinks), inserted only while the table is empty, so edits and deletions stick.
--   • menu_items.section: the fixed check (comfort / snack / drinks) becomes a foreign key to menu_categories.slug,
--     so a tab with dishes can't be deleted (the app only offers delete for empty tabs).
--   • Same access as menu_items: everyone reads the active tabs (anon: display columns only); Admin Umum + Owner also
--     see hidden tabs and may add / rename / hide / reorder / delete them.
-- ---------------------------------------------------------------------------

create table if not exists public.menu_categories (
  id bigint generated always as identity primary key,
  slug text not null unique check (slug ~ '^[a-z0-9][a-z0-9-]{0,39}$'),
  title text not null check (char_length(title) between 1 and 40),
  subtitle text check (subtitle is null or char_length(subtitle) <= 60),
  sort_order integer not null default 0,
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
alter table public.menu_categories enable row level security;

-- updated_at, with the same trigger function as menu_items (menu.sql)
drop trigger if exists menu_categories_touch on public.menu_categories;
create trigger menu_categories_touch before update on public.menu_categories for each row execute function public.menu_items_touch();

-- One policy per role: is_admin_up() is not executable by anon (rewards.sql).
drop policy if exists "Public read active menu categories" on public.menu_categories;
create policy "Public read active menu categories" on public.menu_categories for select to anon
  using (is_active);
drop policy if exists "Members read menu categories" on public.menu_categories;
create policy "Members read menu categories" on public.menu_categories for select to authenticated
  using (is_active or (select public.is_admin_up()));
drop policy if exists "Admin insert menu categories" on public.menu_categories;
create policy "Admin insert menu categories" on public.menu_categories for insert to authenticated
  with check ((select public.is_admin_up()));
drop policy if exists "Admin update menu categories" on public.menu_categories;
create policy "Admin update menu categories" on public.menu_categories for update to authenticated
  using ((select public.is_admin_up())) with check ((select public.is_admin_up()));
drop policy if exists "Admin delete menu categories" on public.menu_categories;
create policy "Admin delete menu categories" on public.menu_categories for delete to authenticated
  using ((select public.is_admin_up()));

revoke all on public.menu_categories from anon;
grant select (id, slug, title, subtitle, sort_order, is_active) on public.menu_categories to anon;

-- Starter tabs (only when the table is empty), plus any section already used by menu_items so the foreign key below fits.
insert into public.menu_categories (slug, title, subtitle, sort_order)
select v.slug, v.title, v.subtitle, v.sort_order from (values
  ('comfort', 'Comfort Food', 'YANG SELALU BIKIN NYAMAN', 10),
  ('snack', 'Snack', 'TEMAN NGOBROL & JEDA', 20),
  ('drinks', 'Coffee & Drinks', 'KOPI, JUICE & SIGNATURE LOCA', 30)
) as v (slug, title, subtitle, sort_order)
where not exists (select 1 from public.menu_categories);
insert into public.menu_categories (slug, title, sort_order)
select distinct i.section, initcap(i.section), 1000 from public.menu_items i
where not exists (select 1 from public.menu_categories c where c.slug = i.section);

-- menu_items.section: fixed list → foreign key
alter table public.menu_items drop constraint if exists menu_items_section_check;
do $$
begin
  if not exists (select 1 from pg_constraint where conname = 'menu_items_section_fkey' and conrelid = 'public.menu_items'::regclass) then
    alter table public.menu_items add constraint menu_items_section_fkey
      foreign key (section) references public.menu_categories (slug) on update cascade;
  end if;
end $$;

notify pgrst, 'reload schema';
