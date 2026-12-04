-- LOCA MART points + awards (Admin Store / Admin Umum / Owner = can_manage_store() give them). Two separate things:
--   • store_point_logs: the point ledger. Admin types any amount (+ or −) with a note ("Top 4 turnamen", "bonus"),
--     optionally tied to an event. Balance = sum(points); redemptions later are negative rows. This is what gets spent.
--   • store_awards: the trophy cabinet. One award per member per event: medal (joined) or trophy (1st place).
--     Collection only — awards do NOT change points.
-- Members read only their own rows; writes only through the RPCs below. Run after event-registrations.sql. Re-runnable.

-- Point ledger (first version tied points to medal/trophy; that coupling is removed here)
create table if not exists public.store_point_logs (
  id bigint generated always as identity primary key,
  member_id uuid not null references public.profiles (id) on delete cascade,
  points integer not null check (points between -100000 and 100000 and points <> 0),
  reason text not null default 'manual',
  event_id bigint references public.events (id) on delete set null,
  note text check (note is null or char_length(note) <= 200),
  created_by uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default now()
);
drop index if exists public.store_point_logs_one_per_event;
alter table public.store_point_logs drop constraint if exists store_point_logs_reason_check;
alter table public.store_point_logs add constraint store_point_logs_reason_check check (reason in ('manual', 'redeem'));
alter table public.store_point_logs drop constraint if exists store_point_logs_points_check;
alter table public.store_point_logs add constraint store_point_logs_points_check check (points between -100000 and 100000 and points <> 0);
alter table public.store_point_logs alter column reason set default 'manual';
create index if not exists store_point_logs_member on public.store_point_logs (member_id, created_at desc);
drop function if exists public.set_event_points(bigint, uuid, text);

alter table public.store_point_logs enable row level security;
revoke all on public.store_point_logs from anon, authenticated;
grant select on public.store_point_logs to authenticated;
drop policy if exists "Read own or staff store points" on public.store_point_logs;
create policy "Read own or staff store points" on public.store_point_logs for select to authenticated
  using (member_id = (select auth.uid()) or (select public.can_manage_store()));

create or replace function public.give_store_points(p_member_id uuid, p_points integer, p_note text, p_event_id bigint default null)
returns bigint
language plpgsql
security definer set search_path = public
as $$
declare
  new_id bigint;
begin
  if not public.can_manage_store() then raise exception 'Hanya Admin Store ke atas yang bisa memberi point'; end if;
  if p_points is null or p_points = 0 or abs(p_points) > 100000 then raise exception 'Jumlah point tidak valid'; end if;
  if nullif(trim(coalesce(p_note, '')), '') is null then raise exception 'Isi keterangan point'; end if;
  if not exists (select 1 from public.profiles where id = p_member_id) then raise exception 'Member tidak ditemukan'; end if;
  insert into public.store_point_logs (member_id, points, reason, event_id, note, created_by)
  values (p_member_id, p_points, 'manual', p_event_id, left(trim(p_note), 200), auth.uid())
  returning id into new_id;
  return new_id;
end;
$$;
revoke all on function public.give_store_points(uuid, integer, text, bigint) from public, anon;
grant execute on function public.give_store_points(uuid, integer, text, bigint) to authenticated;

-- Trophy cabinet
create table if not exists public.store_awards (
  id bigint generated always as identity primary key,
  member_id uuid not null references public.profiles (id) on delete cascade,
  event_id bigint references public.events (id) on delete set null,
  kind text not null check (kind in ('medal', 'trophy')),
  created_by uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default now()
);
create unique index if not exists store_awards_one_per_event on public.store_awards (member_id, event_id) where event_id is not null;
create index if not exists store_awards_member on public.store_awards (member_id, created_at desc);
alter table public.store_awards enable row level security;
revoke all on public.store_awards from anon, authenticated;
grant select on public.store_awards to authenticated;
drop policy if exists "Read own or staff store awards" on public.store_awards;
create policy "Read own or staff store awards" on public.store_awards for select to authenticated
  using (member_id = (select auth.uid()) or (select public.can_manage_store()));

-- p_kind: 'medal' (joined), 'trophy' (1st place), or null to take the award back (a mistake).
create or replace function public.set_event_award(p_event_id bigint, p_member_id uuid, p_kind text)
returns void
language plpgsql
security definer set search_path = public
as $$
begin
  if not public.can_manage_store() then raise exception 'Hanya Admin Store ke atas yang bisa memberi medali / piala'; end if;
  if p_kind is null then
    delete from public.store_awards where member_id = p_member_id and event_id = p_event_id;
    return;
  end if;
  if p_kind not in ('medal', 'trophy') then raise exception 'Jenis penghargaan tidak dikenal'; end if;
  if not exists (select 1 from public.event_registrations where event_id = p_event_id and member_id = p_member_id) then
    raise exception 'Member ini tidak terdaftar di event tersebut';
  end if;
  insert into public.store_awards (member_id, event_id, kind, created_by) values (p_member_id, p_event_id, p_kind, auth.uid())
  on conflict (member_id, event_id) where event_id is not null
  do update set kind = excluded.kind, created_by = excluded.created_by, created_at = now();
end;
$$;
revoke all on function public.set_event_award(bigint, uuid, text) from public, anon;
grant execute on function public.set_event_award(bigint, uuid, text) to authenticated;

-- The member's own totals, counted in the database (stays right with thousands of rows; PostgREST returns at most
-- 1000 rows per request).
drop function if exists public.my_store_points();
create or replace function public.my_store_points()
returns table (balance integer, medals integer, trophies integer)
language sql
stable
security invoker set search_path = public
as $$
  select (select coalesce(sum(points), 0) from public.store_point_logs where member_id = (select auth.uid()))::integer,
         (select count(*) from public.store_awards where member_id = (select auth.uid()) and kind = 'medal')::integer,
         (select count(*) from public.store_awards where member_id = (select auth.uid()) and kind = 'trophy')::integer;
$$;
revoke all on function public.my_store_points() from public, anon;
grant execute on function public.my_store_points() to authenticated;

notify pgrst, 'reload schema';
