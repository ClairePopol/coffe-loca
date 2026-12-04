-- ---------------------------------------------------------------------------
-- In-app event registration for the EVENT tab of /store (DAFTAR / BATAL) and the hero's MY EVENT counter.
-- Run after events-page.sql, events-store.sql and account-approval.sql. Safe to re-run; additive only.
--
--   • event_registrations: one row per (event, member). Members read their own rows; staff who manage events
--     (can_manage_store() = Admin Store / Admin Umum / Owner) read all of them.
--   • Rows are only written through register_event() / cancel_event_registration(): a signed-in member whose account is
--     approved (or staff), for an active event that has not passed yet (Asia/Jakarta date).
--   • event_registrants(): names + contact of registrants for the admin panel. SECURITY DEFINER so Admin Store can see
--     them without widening the profiles read policy (which stays: self or Admin Umum / Owner).
-- ---------------------------------------------------------------------------

create table if not exists public.event_registrations (
  id bigint generated always as identity primary key,
  event_id bigint not null references public.events(id) on delete cascade,
  member_id uuid not null references public.profiles(id) on delete cascade,
  created_at timestamptz not null default now(),
  unique (event_id, member_id)
);
create index if not exists event_registrations_member_idx on public.event_registrations (member_id);
alter table public.event_registrations enable row level security;

drop policy if exists "Members read own event registrations" on public.event_registrations;
create policy "Members read own event registrations" on public.event_registrations for select to authenticated
  using (member_id = (select auth.uid()) or (select public.can_manage_store()));

-- No direct writes: only the functions below (they run as the table owner).
revoke all on public.event_registrations from anon, authenticated;
grant select on public.event_registrations to authenticated;

create or replace function public.register_event(p_event_id bigint)
returns void
language plpgsql
security definer set search_path = public
as $$
declare
  uid uuid := auth.uid();
  today date := (now() at time zone 'Asia/Jakarta')::date;
begin
  if uid is null then raise exception 'Masuk dulu untuk daftar event'; end if;
  if not exists (select 1 from public.profiles where id = uid and (approved or role <> 'member')) then
    raise exception 'Akunmu belum diverifikasi owner';
  end if;
  if not exists (select 1 from public.events where id = p_event_id and is_active and event_date >= today) then
    raise exception 'Event ini sudah lewat atau tidak tersedia';
  end if;
  insert into public.event_registrations (event_id, member_id) values (p_event_id, uid)
  on conflict (event_id, member_id) do nothing;
end;
$$;

create or replace function public.cancel_event_registration(p_event_id bigint)
returns void
language plpgsql
security definer set search_path = public
as $$
declare
  uid uuid := auth.uid();
  today date := (now() at time zone 'Asia/Jakarta')::date;
begin
  if uid is null then raise exception 'Masuk dulu'; end if;
  -- past events keep their registrations (attendance history)
  delete from public.event_registrations r
  using public.events e
  where r.event_id = p_event_id and r.member_id = uid and e.id = r.event_id and e.event_date >= today;
end;
$$;

-- Registrants for the admin panel: all events (p_event_id null) or one. Contact = phone, else the sign-up email
-- (phone logins use a synthetic @phone.coffeeloca.id address, so that one is never shown).
create or replace function public.event_registrants(p_event_id bigint default null)
returns table (event_id bigint, member_id uuid, full_name text, contact text, registered_at timestamptz)
language plpgsql
stable
security definer set search_path = public
as $$
begin
  if not public.can_manage_store() then raise exception 'Hanya admin'; end if;
  return query
    select r.event_id, r.member_id, coalesce(nullif(p.full_name, ''), 'Member'),
           coalesce(p.phone, case when u.email like '%@phone.coffeeloca.id' then null else u.email end),
           r.created_at
    from public.event_registrations r
    join public.profiles p on p.id = r.member_id
    left join auth.users u on u.id = r.member_id
    where p_event_id is null or r.event_id = p_event_id
    order by r.event_id, r.created_at;
end;
$$;

revoke all on function public.register_event(bigint) from public, anon;
revoke all on function public.cancel_event_registration(bigint) from public, anon;
revoke all on function public.event_registrants(bigint) from public, anon;
grant execute on function public.register_event(bigint) to authenticated;
grant execute on function public.cancel_event_registration(bigint) to authenticated;
grant execute on function public.event_registrants(bigint) to authenticated;

notify pgrst, 'reload schema';
