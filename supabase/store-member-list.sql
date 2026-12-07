-- Admin Store → Member: an empty search now lists EVERY member with their LOCA Point balance (highest first),
-- so staff can pick anyone and add / deduct points without typing a name. A typed query (2+ chars) still filters, up to 50 hits.
-- Re-runnable; same return shape as before.

create or replace function public.store_member_search(p_query text)
returns table (member_id uuid, full_name text, contact text, balance integer, first_place integer, second_place integer, third_place integer, events_played integer)
language plpgsql
stable
security definer set search_path = public
as $$
declare
  q text := trim(coalesce(p_query, ''));
  pat text := '%' || replace(replace(replace(q, '\', '\\'), '%', '\%'), '_', '\_') || '%';
begin
  if not public.can_manage_store() then raise exception 'Hanya Admin Store ke atas'; end if;
  if q <> '' and char_length(q) < 2 then return; end if;
  return query
    select * from (
      select p.id as member_id, coalesce(nullif(trim(p.full_name), ''), 'Member') as full_name, coalesce(p.phone, '') as contact,
             ((select coalesce(sum(l.points), 0) from public.store_point_logs l where l.member_id = p.id)
               + coalesce((select b.carried from public.store_point_balances b where b.member_id = p.id), 0))::integer as balance,
             (select count(*) from public.store_awards a where a.member_id = p.id and a.place = 1)::integer as first_place,
             (select count(*) from public.store_awards a where a.member_id = p.id and a.place = 2)::integer as second_place,
             (select count(*) from public.store_awards a where a.member_id = p.id and a.place = 3)::integer as third_place,
             (select count(*) from public.store_point_logs l where l.member_id = p.id and l.reason = 'event')::integer as events_played
      from public.profiles p
      where q = '' or p.full_name ilike pat or p.phone ilike pat
    ) t
    order by t.balance desc, t.full_name
    limit case when q = '' then 1000 else 50 end;
end;
$$;
revoke all on function public.store_member_search(text) from public, anon;
grant execute on function public.store_member_search(text) to authenticated;

notify pgrst, 'reload schema';
