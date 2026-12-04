-- Beranda: section "What Is Happening This Month" (MonthSection in app/page.tsx) shows the same promos and reward
-- showcase as the member card page (/profile), also to visitors who are NOT signed in. Events are already public
-- (events-page.sql).
--   • Anonymous visitors read only ACTIVE rows, and only the display columns (not created_by, which points at a staff
--     account). Signed-in members and staff keep their existing policies; writes are unchanged.
-- Run in the Supabase SQL Editor; safe to re-run.

-- Promos
drop policy if exists "Public read active promos" on public.promos;
create policy "Public read active promos" on public.promos for select to anon
  using (is_active);
revoke select on public.promos from anon;
grant select (id, title, detail, badge, valid_until, claim_uses, is_active, created_at) on public.promos to anon;

-- Reward showcase (etalase hadiah); photos are already in the public "reward-images" bucket
drop policy if exists "Public read active rewards" on public.rewards;
create policy "Public read active rewards" on public.rewards for select to anon
  using (is_active);
revoke select on public.rewards from anon;
grant select (id, title, detail, stamps_cost, image_url, is_active, created_at) on public.rewards to anon;
