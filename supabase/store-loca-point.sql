-- LOCA Point round 2 (run after store-events-played.sql; re-runnable).
--   • finalize_event_results gets an optional bonus (LOCA Point) per podium place, on top of the automatic 1 / 2 points:
--     rows with reason 'event_bonus', replaced together with the event's automatic rows when the result is saved again.
--   • store_leaderboard(by, period): period 'month' = awards of the current month (Asia/Jakarta, by event date), 'all' = all
--     time; by 'medal' ranks like a medal table (gold trophies, then gold medals, then silver medals).

alter table public.store_point_logs drop constraint if exists store_point_logs_reason_check;
alter table public.store_point_logs add constraint store_point_logs_reason_check check (reason in ('manual', 'redeem', 'event', 'event_bonus'));

drop function if exists public.finalize_event_results(bigint, uuid, uuid, uuid);
create or replace function public.finalize_event_results(p_event_id bigint, p_first uuid, p_second uuid, p_third uuid,
                                                         p_bonus1 integer default 0, p_bonus2 integer default 0, p_bonus3 integer default 0)
returns void
language plpgsql
security definer set search_path = public
as $$
declare
  ev public.events;
  podium uuid[] := array[p_first, p_second, p_third];
  bonus integer[] := array[coalesce(p_bonus1, 0), coalesce(p_bonus2, 0), coalesce(p_bonus3, 0)];
  m uuid;
  i integer;
begin
  if not public.can_manage_store() then raise exception 'Hanya Admin Store ke atas yang bisa menyimpan hasil event'; end if;
  select * into ev from public.events where id = p_event_id;
  if not found then raise exception 'Event tidak ditemukan'; end if;
  if ev.event_date > (now() at time zone 'Asia/Jakarta')::date then raise exception 'Event ini belum dimulai'; end if;
  if (select count(*) from unnest(podium) u where u is not null) <> (select count(distinct u) from unnest(podium) u where u is not null) then
    raise exception 'Satu orang tidak bisa menempati dua juara';
  end if;
  foreach m in array podium loop
    if m is not null and not exists (select 1 from public.event_registrations where event_id = p_event_id and member_id = m) then
      raise exception 'Juara harus peserta yang terdaftar di event ini';
    end if;
  end loop;
  for i in 1..3 loop
    if bonus[i] < 0 or bonus[i] > 1000 then raise exception 'Bonus LOCA Point harus 0 sampai 1000'; end if;
  end loop;

  delete from public.store_point_logs where event_id = p_event_id and reason in ('event', 'event_bonus');
  delete from public.store_awards where event_id = p_event_id;

  insert into public.store_point_logs (member_id, points, reason, event_id, note, created_by)
  select r.member_id, case when r.member_id = p_first then 2 else 1 end, 'event', p_event_id,
         'Event: ' || ev.title || case r.member_id when p_first then ' (Juara 1)' when p_second then ' (Juara 2)' when p_third then ' (Juara 3)' else '' end,
         auth.uid()
  from public.event_registrations r where r.event_id = p_event_id;

  for i in 1..3 loop
    if podium[i] is not null then
      insert into public.store_awards (member_id, event_id, place, event_title, event_date, created_by)
      values (podium[i], p_event_id, i, ev.title, ev.event_date, auth.uid());
      if bonus[i] > 0 then
        insert into public.store_point_logs (member_id, points, reason, event_id, note, created_by)
        values (podium[i], bonus[i], 'event_bonus', p_event_id, 'Bonus Juara ' || i || ': ' || ev.title, auth.uid());
      end if;
    end if;
  end loop;
end;
$$;
revoke all on function public.finalize_event_results(bigint, uuid, uuid, uuid, integer, integer, integer) from public, anon;
grant execute on function public.finalize_event_results(bigint, uuid, uuid, uuid, integer, integer, integer) to authenticated;

-- kick also removes the bonus
create or replace function public.kick_event_registrant(p_event_id bigint, p_member_id uuid)
returns void
language plpgsql
security definer set search_path = public
as $$
begin
  if not public.can_manage_store() then raise exception 'Hanya Admin Store ke atas yang bisa mengeluarkan peserta'; end if;
  delete from public.event_registrations where event_id = p_event_id and member_id = p_member_id;
  delete from public.store_point_logs where event_id = p_event_id and member_id = p_member_id and reason in ('event', 'event_bonus');
  delete from public.store_awards where event_id = p_event_id and member_id = p_member_id;
end;
$$;
revoke all on function public.kick_event_registrant(bigint, uuid) from public, anon;
grant execute on function public.kick_event_registrant(bigint, uuid) to authenticated;

drop function if exists public.store_leaderboard(text);
create or replace function public.store_leaderboard(p_by text default 'first', p_period text default 'all')
returns table (rank integer, tag text, full_name text, avatar_url text, first_place integer, second_place integer, third_place integer, total integer)
language sql
stable
security definer set search_path = public
as $$
  with bounds as (
    select date_trunc('month', (now() at time zone 'Asia/Jakarta'))::date as m_start,
           (date_trunc('month', (now() at time zone 'Asia/Jakarta')) + interval '1 month')::date as m_end
  ), counts as (
    select a.member_id,
           count(*) filter (where a.place = 1)::integer as first_place,
           count(*) filter (where a.place = 2)::integer as second_place,
           count(*) filter (where a.place = 3)::integer as third_place,
           count(*)::integer as total
    from public.store_awards a, bounds b
    where coalesce(p_period, 'all') <> 'month' or coalesce(a.event_date, (a.created_at at time zone 'Asia/Jakarta')::date) >= b.m_start
       and coalesce(a.event_date, (a.created_at at time zone 'Asia/Jakarta')::date) < b.m_end
    group by a.member_id
  ), ranked as (
    select c.*, case coalesce(p_by, 'first') when 'second' then c.second_place when 'third' then c.third_place when 'total' then c.total else c.first_place end as score
    from counts c
  )
  select (row_number() over (order by r.score desc, r.first_place desc, r.second_place desc, r.third_place desc, p.full_name))::integer,
         p.player_tag, coalesce(nullif(trim(p.full_name), ''), 'Member'), public.player_avatar(p.id),
         r.first_place, r.second_place, r.third_place, r.total
  from ranked r join public.profiles p on p.id = r.member_id
  where r.score > 0 and (p.approved or p.role <> 'member')
  order by 1
  limit 50;
$$;
revoke all on function public.store_leaderboard(text, text) from public;
grant execute on function public.store_leaderboard(text, text) to anon, authenticated;

notify pgrst, 'reload schema';
