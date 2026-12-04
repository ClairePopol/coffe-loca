-- LOCA MART: past events disappear from the EVENT tab after store_settings.history_days days (default 90; Admin Store ke
-- atas sets it in Admin → Store → Acara). A daily pg_cron job (00:05 WIB) deletes them.
--   • Deleting an event removes its registrations (FK cascade). Point logs keep their note ("Event: …").
--   • Awards keep their own copy of the event's title + date, so the trophy cabinet still shows where a trophy came from.
--   • The member's profile history no longer expires (it just shows the newest entries); store-history.sql's pruning of
--     point logs is removed here.
-- Run after store-history.sql. Safe to re-run.

-- Award keeps the event's name/date
alter table public.store_awards add column if not exists event_title text;
alter table public.store_awards add column if not exists event_date date;
update public.store_awards a set event_title = e.title, event_date = e.event_date
from public.events e where e.id = a.event_id and (a.event_title is null or a.event_date is null);

create or replace function public.set_event_award(p_event_id bigint, p_member_id uuid, p_place smallint)
returns void
language plpgsql
security definer set search_path = public
as $$
declare
  ev public.events;
begin
  if not public.can_manage_store() then raise exception 'Hanya Admin Store ke atas yang bisa memberi piala / medali'; end if;
  if p_place is null then
    delete from public.store_awards where member_id = p_member_id and event_id = p_event_id;
    return;
  end if;
  if p_place not between 1 and 3 then raise exception 'Juara harus 1, 2, atau 3'; end if;
  select * into ev from public.events where id = p_event_id;
  if not found then raise exception 'Event tidak ditemukan'; end if;
  if not exists (select 1 from public.event_registrations where event_id = p_event_id and member_id = p_member_id) then
    raise exception 'Member ini tidak terdaftar di event tersebut';
  end if;
  insert into public.store_awards (member_id, event_id, place, event_title, event_date, created_by)
  values (p_member_id, p_event_id, p_place, ev.title, ev.event_date, auth.uid())
  on conflict (member_id, event_id) where event_id is not null
  do update set place = excluded.place, event_title = excluded.event_title, event_date = excluded.event_date, created_by = excluded.created_by, created_at = now();
end;
$$;
revoke all on function public.set_event_award(bigint, uuid, smallint) from public, anon;
grant execute on function public.set_event_award(bigint, uuid, smallint) to authenticated;

-- Profile history: newest entries, nothing expires
drop function if exists public.my_store_history(integer);
create or replace function public.my_store_history(p_limit integer default 10)
returns table (kind text, points integer, place smallint, note text, event_title text, event_date date, created_at timestamptz)
language sql
stable
security invoker set search_path = public
as $$
  select * from (
    select 'point'::text, l.points, null::smallint, l.note, e.title, e.event_date, l.created_at
    from public.store_point_logs l left join public.events e on e.id = l.event_id
    where l.member_id = (select auth.uid())
    union all
    select 'award'::text, null::integer, a.place, null::text, coalesce(e.title, a.event_title), coalesce(e.event_date, a.event_date), a.created_at
    from public.store_awards a left join public.events e on e.id = a.event_id
    where a.member_id = (select auth.uid())
  ) h
  order by 7 desc
  limit greatest(1, least(coalesce(p_limit, 10), 50));
$$;
revoke all on function public.my_store_history(integer) from public, anon;
grant execute on function public.my_store_history(integer) to authenticated;

-- Delete events older than the retention (by event date, Asia/Jakarta)
create or replace function public.prune_old_events()
returns integer
language plpgsql
security definer set search_path = public
as $$
declare
  days integer;
  removed integer;
begin
  select history_days into days from public.store_settings where id;
  delete from public.events
  where event_date < (now() at time zone 'Asia/Jakarta')::date - coalesce(days, 90);
  get diagnostics removed = row_count;
  return removed;
end;
$$;
revoke all on function public.prune_old_events() from public, anon, authenticated;

create extension if not exists pg_cron;
do $$ begin
  if exists (select 1 from cron.job where jobname = 'loca-prune-old-events') then
    perform cron.unschedule('loca-prune-old-events');
  end if;
  perform cron.schedule('loca-prune-old-events', '5 17 * * *', 'select public.prune_old_events()');  -- 17:05 UTC = 00:05 WIB
end $$;

notify pgrst, 'reload schema';
