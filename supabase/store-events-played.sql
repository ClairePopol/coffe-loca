-- LOCA MART "Total Event Played": events a member took part in = events whose result was saved (finalize_event_results
-- leaves one reason='event' point row per participant). Those rows survive the automatic deletion of old events, so the
-- number never shrinks. Run after event-participants.sql; re-runnable.

drop function if exists public.my_store_points();
create or replace function public.my_store_points()
returns table (balance integer, first_place integer, second_place integer, third_place integer, events_played integer)
language sql
stable
security invoker set search_path = public
as $$
  select ((select coalesce(sum(points), 0) from public.store_point_logs where member_id = (select auth.uid()))
          + coalesce((select carried from public.store_point_balances where member_id = (select auth.uid())), 0))::integer,
         (select count(*) from public.store_awards where member_id = (select auth.uid()) and place = 1)::integer,
         (select count(*) from public.store_awards where member_id = (select auth.uid()) and place = 2)::integer,
         (select count(*) from public.store_awards where member_id = (select auth.uid()) and place = 3)::integer,
         (select count(*) from public.store_point_logs where member_id = (select auth.uid()) and reason = 'event')::integer;
$$;
revoke all on function public.my_store_points() from public, anon;
grant execute on function public.my_store_points() to authenticated;

create or replace function public.player_card(p_tag text)
returns json
language sql
stable
security definer set search_path = public
as $$
  select json_build_object(
    'tag', p.player_tag,
    'full_name', coalesce(nullif(trim(p.full_name), ''), 'Member'),
    'avatar_url', public.player_avatar(p.id),
    'since', p.created_at,
    'first_place', (select count(*) from public.store_awards a where a.member_id = p.id and a.place = 1),
    'second_place', (select count(*) from public.store_awards a where a.member_id = p.id and a.place = 2),
    'third_place', (select count(*) from public.store_awards a where a.member_id = p.id and a.place = 3),
    'events_played', (select count(*) from public.store_point_logs l where l.member_id = p.id and l.reason = 'event'),
    'awards', coalesce((
      select json_agg(x order by x.created_at desc) from (
        select a.place, coalesce(e.title, a.event_title) as event_title, coalesce(e.event_date, a.event_date) as event_date, a.created_at
        from public.store_awards a left join public.events e on e.id = a.event_id
        where a.member_id = p.id order by a.created_at desc limit 12
      ) x), '[]'::json)
  )
  from public.profiles p
  where p.player_tag = p_tag and (p.approved or p.role <> 'member');
$$;
revoke all on function public.player_card(text) from public;
grant execute on function public.player_card(text) to anon, authenticated;

-- Admin member lookup: add the same number
drop function if exists public.store_member_search(text);
create or replace function public.store_member_search(p_query text)
returns table (member_id uuid, full_name text, contact text, balance integer, first_place integer, second_place integer, third_place integer, events_played integer)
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
           (select count(*) from public.store_awards a where a.member_id = p.id and a.place = 3)::integer,
           (select count(*) from public.store_point_logs l where l.member_id = p.id and l.reason = 'event')::integer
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

notify pgrst, 'reload schema';
