-- LOCA MART: public participant list per event + admin "kick" (run after store-event-results.sql; re-runnable).
--   • event_participants(): names (and the public player tag, never the account id) of approved members registered for
--     active events, newest events first; at most 200 per event, with the real total, plus the profile picture. Shown on the EVENT tab.
--   • kick_event_registrant(event, member): Admin Store ke atas removes a registration. If a result was already saved,
--     that member's automatic point row and award for the event are removed too (a podium spot becomes empty).

drop function if exists public.event_participants();
create or replace function public.event_participants()
returns table (event_id bigint, tag text, full_name text, avatar_url text, total integer)
language sql
stable
security definer set search_path = public
as $$
  with regs as (
    select r.event_id, p.player_tag, coalesce(nullif(trim(p.full_name), ''), 'Member') as full_name, p.avatar_url, r.created_at,
           row_number() over (partition by r.event_id order by r.created_at) as rn,
           count(*) over (partition by r.event_id) as total
    from public.event_registrations r
    join public.events e on e.id = r.event_id and e.is_active
    join public.profiles p on p.id = r.member_id and (p.approved or p.role <> 'member')
  )
  select event_id, player_tag, full_name, avatar_url, total::integer from regs where rn <= 200 order by event_id, created_at;
$$;
revoke all on function public.event_participants() from public;
grant execute on function public.event_participants() to anon, authenticated;

create or replace function public.kick_event_registrant(p_event_id bigint, p_member_id uuid)
returns void
language plpgsql
security definer set search_path = public
as $$
begin
  if not public.can_manage_store() then raise exception 'Hanya Admin Store ke atas yang bisa mengeluarkan peserta'; end if;
  delete from public.event_registrations where event_id = p_event_id and member_id = p_member_id;
  delete from public.store_point_logs where event_id = p_event_id and member_id = p_member_id and reason = 'event';
  delete from public.store_awards where event_id = p_event_id and member_id = p_member_id;
end;
$$;
revoke all on function public.kick_event_registrant(bigint, uuid) from public, anon;
grant execute on function public.kick_event_registrant(bigint, uuid) to authenticated;

notify pgrst, 'reload schema';
