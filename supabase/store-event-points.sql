-- LOCA Point per event: how many points a participant gets (default 1) and the juara 1 gets (default 2) are set per event
-- in the result panel and stored on the event. Run after store-loca-point.sql; re-runnable.
alter table public.events add column if not exists participation_points integer not null default 1 check (participation_points between 1 and 100);
alter table public.events add column if not exists first_place_points integer not null default 2 check (first_place_points between 1 and 100);

drop function if exists public.finalize_event_results(bigint, uuid, uuid, uuid, integer, integer, integer);
create or replace function public.finalize_event_results(p_event_id bigint, p_first uuid, p_second uuid, p_third uuid,
                                                         p_bonus1 integer default 0, p_bonus2 integer default 0, p_bonus3 integer default 0,
                                                         p_participation integer default 1, p_first_points integer default 2)
returns void
language plpgsql
security definer set search_path = public
as $$
declare
  ev public.events;
  podium uuid[] := array[p_first, p_second, p_third];
  bonus integer[] := array[coalesce(p_bonus1, 0), coalesce(p_bonus2, 0), coalesce(p_bonus3, 0)];
  part integer := coalesce(p_participation, 1);
  firstpts integer := coalesce(p_first_points, 2);
  m uuid;
  i integer;
begin
  if not public.can_manage_store() then raise exception 'Hanya Admin Store ke atas yang bisa menyimpan hasil event'; end if;
  select * into ev from public.events where id = p_event_id;
  if not found then raise exception 'Event tidak ditemukan'; end if;
  if ev.event_date > (now() at time zone 'Asia/Jakarta')::date then raise exception 'Event ini belum dimulai'; end if;
  if part not between 1 and 100 or firstpts not between 1 and 100 then raise exception 'LOCA Point peserta / juara 1 harus 1 sampai 100'; end if;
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

  update public.events set participation_points = part, first_place_points = firstpts where id = p_event_id;
  delete from public.store_point_logs where event_id = p_event_id and reason in ('event', 'event_bonus');
  delete from public.store_awards where event_id = p_event_id;

  insert into public.store_point_logs (member_id, points, reason, event_id, note, created_by)
  select r.member_id, case when r.member_id = p_first then firstpts else part end, 'event', p_event_id,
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
revoke all on function public.finalize_event_results(bigint, uuid, uuid, uuid, integer, integer, integer, integer, integer) from public, anon;
grant execute on function public.finalize_event_results(bigint, uuid, uuid, uuid, integer, integer, integer, integer, integer) to authenticated;

notify pgrst, 'reload schema';
