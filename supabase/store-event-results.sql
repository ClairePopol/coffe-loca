-- LOCA MART event results, simplified (run after store-players.sql / store-event-cleanup.sql; re-runnable).
--   • finalize_event_results(event, juara1, juara2, juara3): ONE podium per event (exactly one member per place, any may be
--     left empty). Points are automatic: every registrant gets 1 point, the juara 1 gets 2 (not 3). Awards: juara 1 gold
--     trophy, juara 2 gold medal, juara 3 silver medal. Saving again REPLACES the event's earlier automatic result, so a
--     mistake is fixed by saving again. Manual adjustments (reason 'manual') are never touched.
--   • Member management for Admin Store ke atas (can_manage_store()): find a member, see balance / awards / point history,
--     add or deduct points (give_store_points, negative amount) or take an award back (delete_store_award).

-- Points tied to an event result
alter table public.store_point_logs drop constraint if exists store_point_logs_reason_check;
alter table public.store_point_logs add constraint store_point_logs_reason_check check (reason in ('manual', 'redeem', 'event'));
create unique index if not exists store_point_logs_event_once on public.store_point_logs (member_id, event_id) where reason = 'event' and event_id is not null;
-- One member per place per event
create unique index if not exists store_awards_one_place on public.store_awards (event_id, place) where event_id is not null;

create or replace function public.finalize_event_results(p_event_id bigint, p_first uuid, p_second uuid, p_third uuid)
returns void
language plpgsql
security definer set search_path = public
as $$
declare
  ev public.events;
  podium uuid[] := array[p_first, p_second, p_third];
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

  -- replace the previous automatic result of this event
  delete from public.store_point_logs where event_id = p_event_id and reason = 'event';
  delete from public.store_awards where event_id = p_event_id;

  insert into public.store_point_logs (member_id, points, reason, event_id, note, created_by)
  select r.member_id,
         case when r.member_id = p_first then 2 else 1 end,
         'event', p_event_id,
         'Event: ' || ev.title || case r.member_id when p_first then ' (Juara 1)' when p_second then ' (Juara 2)' when p_third then ' (Juara 3)' else '' end,
         auth.uid()
  from public.event_registrations r where r.event_id = p_event_id;

  for i in 1..3 loop
    if podium[i] is not null then
      insert into public.store_awards (member_id, event_id, place, event_title, event_date, created_by)
      values (podium[i], p_event_id, i, ev.title, ev.event_date, auth.uid());
    end if;
  end loop;
end;
$$;
revoke all on function public.finalize_event_results(bigint, uuid, uuid, uuid) from public, anon;
grant execute on function public.finalize_event_results(bigint, uuid, uuid, uuid) to authenticated;

-- Replaced by the single podium above
drop function if exists public.set_event_award(bigint, uuid, smallint);

-- Member management ---------------------------------------------------------------------------------------------
create or replace function public.store_member_search(p_query text)
returns table (member_id uuid, full_name text, contact text, balance integer, first_place integer, second_place integer, third_place integer)
language plpgsql
stable
security definer set search_path = public
as $$
begin
  if not public.can_manage_store() then raise exception 'Hanya Admin Store ke atas'; end if;
  return query
    select p.id, coalesce(nullif(trim(p.full_name), ''), 'Member'), coalesce(p.phone, ''),
           ((select coalesce(sum(l.points), 0) from public.store_point_logs l where l.member_id = p.id)
             + coalesce((select b.carried from public.store_point_balances b where b.member_id = p.id), 0))::integer,
           (select count(*) from public.store_awards a where a.member_id = p.id and a.place = 1)::integer,
           (select count(*) from public.store_awards a where a.member_id = p.id and a.place = 2)::integer,
           (select count(*) from public.store_awards a where a.member_id = p.id and a.place = 3)::integer
    from public.profiles p
    where char_length(trim(coalesce(p_query, ''))) >= 2
      and (p.full_name ilike '%' || replace(replace(replace(trim(p_query), '\', '\\'), '%', '\%'), '_', '\_') || '%'
           or p.phone ilike '%' || replace(replace(replace(trim(p_query), '\', '\\'), '%', '\%'), '_', '\_') || '%')
    order by p.full_name
    limit 20;
end;
$$;
revoke all on function public.store_member_search(text) from public, anon;
grant execute on function public.store_member_search(text) to authenticated;

create or replace function public.store_member_detail(p_member uuid)
returns json
language plpgsql
stable
security definer set search_path = public
as $$
begin
  if not public.can_manage_store() then raise exception 'Hanya Admin Store ke atas'; end if;
  return json_build_object(
    'awards', coalesce((select json_agg(x order by x.created_at desc) from (
        select a.id, a.place, coalesce(e.title, a.event_title) as event_title, coalesce(e.event_date, a.event_date) as event_date, a.created_at
        from public.store_awards a left join public.events e on e.id = a.event_id where a.member_id = p_member order by a.created_at desc limit 100) x), '[]'::json),
    'logs', coalesce((select json_agg(y order by y.created_at desc) from (
        select l.id, l.points, l.reason, l.note, l.created_at from public.store_point_logs l where l.member_id = p_member order by l.created_at desc limit 100) y), '[]'::json),
    'carried', coalesce((select carried from public.store_point_balances where member_id = p_member), 0));
end;
$$;
revoke all on function public.store_member_detail(uuid) from public, anon;
grant execute on function public.store_member_detail(uuid) to authenticated;

create or replace function public.delete_store_award(p_award_id bigint)
returns void
language plpgsql
security definer set search_path = public
as $$
begin
  if not public.can_manage_store() then raise exception 'Hanya Admin Store ke atas yang bisa menghapus piala / medali'; end if;
  delete from public.store_awards where id = p_award_id;
end;
$$;
revoke all on function public.delete_store_award(bigint) from public, anon;
grant execute on function public.delete_store_award(bigint) to authenticated;

notify pgrst, 'reload schema';
