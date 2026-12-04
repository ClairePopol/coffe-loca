-- LOCA MART podium + event history (run after store-points.sql; re-runnable).
--   • store_awards.place: 1 = gold trophy (juara 1), 2 = gold medal (juara 2), 3 = silver trophy (juara 3). Awards stay in
--     the trophy cabinet for good.
--   • Event history (points + awards) is kept store_settings.history_days days (default 90, Admin Store ke atas can change
--     it). Old point rows are folded into store_point_balances.carried before they are deleted, so the balance never
--     changes; old awards just drop out of the history list (the cabinet keeps them). Pruning runs lazily for the member
--     whenever they open their history (my_store_history), so no cron job is needed.
--   • event_winners(): public podium per event for the EVENT tab.

-- Podium place instead of medal/trophy kind (old 'trophy' = juara 1, old 'medal' had no place yet → juara 2)
alter table public.store_awards add column if not exists place smallint;
do $$ begin
  if exists (select 1 from information_schema.columns where table_schema = 'public' and table_name = 'store_awards' and column_name = 'kind') then
    update public.store_awards set place = case kind when 'trophy' then 1 else 2 end where place is null;
    alter table public.store_awards drop column kind;
  end if;
end $$;
alter table public.store_awards alter column place set not null;
alter table public.store_awards drop constraint if exists store_awards_place_check;
alter table public.store_awards add constraint store_awards_place_check check (place between 1 and 3);
drop function if exists public.set_event_award(bigint, uuid, text);

create or replace function public.set_event_award(p_event_id bigint, p_member_id uuid, p_place smallint)
returns void
language plpgsql
security definer set search_path = public
as $$
begin
  if not public.can_manage_store() then raise exception 'Hanya Admin Store ke atas yang bisa memberi piala / medali'; end if;
  if p_place is null then
    delete from public.store_awards where member_id = p_member_id and event_id = p_event_id;
    return;
  end if;
  if p_place not between 1 and 3 then raise exception 'Juara harus 1, 2, atau 3'; end if;
  if not exists (select 1 from public.event_registrations where event_id = p_event_id and member_id = p_member_id) then
    raise exception 'Member ini tidak terdaftar di event tersebut';
  end if;
  insert into public.store_awards (member_id, event_id, place, created_by) values (p_member_id, p_event_id, p_place, auth.uid())
  on conflict (member_id, event_id) where event_id is not null
  do update set place = excluded.place, created_by = excluded.created_by, created_at = now();
end;
$$;
revoke all on function public.set_event_award(bigint, uuid, smallint) from public, anon;
grant execute on function public.set_event_award(bigint, uuid, smallint) to authenticated;

-- Settings (one row)
create table if not exists public.store_settings (
  id boolean primary key default true check (id),
  history_days integer not null default 90 check (history_days between 7 and 3650),
  updated_at timestamptz not null default now(),
  updated_by uuid references public.profiles (id) on delete set null
);
insert into public.store_settings (id) values (true) on conflict (id) do nothing;
alter table public.store_settings enable row level security;
revoke all on public.store_settings from anon, authenticated;
grant select, update (history_days, updated_at, updated_by) on public.store_settings to authenticated;
drop policy if exists "Read store settings" on public.store_settings;
create policy "Read store settings" on public.store_settings for select to authenticated using (true);
drop policy if exists "Store admin update settings" on public.store_settings;
create policy "Store admin update settings" on public.store_settings for update to authenticated
  using ((select public.can_manage_store())) with check ((select public.can_manage_store()));

-- Points from pruned history rows
create table if not exists public.store_point_balances (
  member_id uuid primary key references public.profiles (id) on delete cascade,
  carried integer not null default 0
);
alter table public.store_point_balances enable row level security;
revoke all on public.store_point_balances from anon, authenticated;
grant select on public.store_point_balances to authenticated;
drop policy if exists "Read own or staff point balance" on public.store_point_balances;
create policy "Read own or staff point balance" on public.store_point_balances for select to authenticated
  using (member_id = (select auth.uid()) or (select public.can_manage_store()));

drop function if exists public.my_store_points();
create or replace function public.my_store_points()
returns table (balance integer, first_place integer, second_place integer, third_place integer)
language sql
stable
security invoker set search_path = public
as $$
  select ((select coalesce(sum(points), 0) from public.store_point_logs where member_id = (select auth.uid()))
          + coalesce((select carried from public.store_point_balances where member_id = (select auth.uid())), 0))::integer,
         (select count(*) from public.store_awards where member_id = (select auth.uid()) and place = 1)::integer,
         (select count(*) from public.store_awards where member_id = (select auth.uid()) and place = 2)::integer,
         (select count(*) from public.store_awards where member_id = (select auth.uid()) and place = 3)::integer;
$$;
revoke all on function public.my_store_points() from public, anon;
grant execute on function public.my_store_points() to authenticated;

-- The caller's event history: prunes their rows older than history_days (points folded into the balance first), then
-- returns the newest p_limit entries (points + awards) with the moment each one disappears.
create or replace function public.my_store_history(p_limit integer default 10)
returns table (kind text, points integer, place smallint, note text, event_title text, event_date date, created_at timestamptz, expires_at timestamptz)
language plpgsql
security definer set search_path = public
as $$
declare
  uid uuid := auth.uid();
  days integer;
  cutoff timestamptz;
  folded integer;
begin
  if uid is null then raise exception 'Silakan masuk dulu'; end if;
  select history_days into days from public.store_settings where id;
  days := coalesce(days, 90);
  cutoff := now() - make_interval(days => days);
  with gone as (delete from public.store_point_logs where member_id = uid and store_point_logs.created_at < cutoff returning store_point_logs.points)
  select coalesce(sum(gone.points), 0) into folded from gone;
  if folded <> 0 then
    insert into public.store_point_balances (member_id, carried) values (uid, folded)
    on conflict (member_id) do update set carried = store_point_balances.carried + excluded.carried;
  end if;
  return query
    select * from (
      select 'point'::text, l.points, null::smallint, l.note, e.title, e.event_date, l.created_at, l.created_at + make_interval(days => days)
      from public.store_point_logs l left join public.events e on e.id = l.event_id
      where l.member_id = uid
      union all
      select 'award'::text, null::integer, a.place, null::text, e.title, e.event_date, a.created_at, a.created_at + make_interval(days => days)
      from public.store_awards a left join public.events e on e.id = a.event_id
      where a.member_id = uid and a.created_at >= cutoff
    ) h
    order by 7 desc
    limit greatest(1, least(coalesce(p_limit, 10), 50));
end;
$$;
revoke all on function public.my_store_history(integer) from public, anon;
grant execute on function public.my_store_history(integer) to authenticated;

-- Public podium for the EVENT tab (names only)
create or replace function public.event_winners()
returns table (event_id bigint, place smallint, full_name text)
language sql
stable
security definer set search_path = public
as $$
  select a.event_id, a.place, coalesce(nullif(trim(p.full_name), ''), 'Member')
  from public.store_awards a
  join public.events e on e.id = a.event_id and e.is_active
  join public.profiles p on p.id = a.member_id
  where a.event_id is not null
  order by a.event_id, a.place;
$$;
revoke all on function public.event_winners() from public;
grant execute on function public.event_winners() to anon, authenticated;

notify pgrst, 'reload schema';
