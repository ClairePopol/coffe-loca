-- LOCA MART public player cards: search (navbar), player preview and leaderboard.
--   • Players are identified publicly by profiles.player_tag (random 8 chars), NEVER by the account id: the id is what the
--     Coffee member QR encodes (stamps / reward redeem at the cashier), so it must not be discoverable.
--   • Only name, avatar, award counts and the latest awards are exposed. Approved members + staff are listed.
-- Run after store-event-cleanup.sql. Safe to re-run.

alter table public.profiles add column if not exists player_tag text;
update public.profiles set player_tag = substr(md5(random()::text || id::text || clock_timestamp()::text), 1, 8) where player_tag is null;
alter table public.profiles alter column player_tag set default substr(md5(random()::text || clock_timestamp()::text), 1, 8);
create unique index if not exists profiles_player_tag_key on public.profiles (player_tag);

create or replace function public.player_avatar(p_id uuid)
returns text
language sql
stable
security definer set search_path = public
as $$
  select nullif(u.raw_user_meta_data ->> 'avatar_url', '') from auth.users u where u.id = p_id;
$$;
revoke all on function public.player_avatar(uuid) from public, anon, authenticated;

-- Navbar autocomplete: up to 8 players whose name contains the query (2+ characters)
create or replace function public.search_players(p_query text)
returns table (tag text, full_name text, avatar_url text, first_place integer, second_place integer, third_place integer)
language sql
stable
security definer set search_path = public
as $$
  select p.player_tag, coalesce(nullif(trim(p.full_name), ''), 'Member'), public.player_avatar(p.id),
         (select count(*) from public.store_awards a where a.member_id = p.id and a.place = 1)::integer,
         (select count(*) from public.store_awards a where a.member_id = p.id and a.place = 2)::integer,
         (select count(*) from public.store_awards a where a.member_id = p.id and a.place = 3)::integer
  from public.profiles p
  where char_length(trim(coalesce(p_query, ''))) >= 2
    and (p.approved or p.role <> 'member')
    and p.full_name ilike '%' || replace(replace(replace(trim(p_query), '\', '\\'), '%', '\%'), '_', '\_') || '%'
  order by (p.full_name ilike trim(p_query) || '%') desc, p.full_name
  limit 8;
$$;
revoke all on function public.search_players(text) from public;
grant execute on function public.search_players(text) to anon, authenticated;

-- Player preview: name, avatar, counts and the latest 12 awards for the showcase shelf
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

-- Leaderboard: top 50 by gold trophies (juara 1), gold medals (juara 2), silver medals (juara 3) or all awards
create or replace function public.store_leaderboard(p_by text default 'first')
returns table (rank integer, tag text, full_name text, avatar_url text, first_place integer, second_place integer, third_place integer, total integer)
language sql
stable
security definer set search_path = public
as $$
  with counts as (
    select a.member_id,
           count(*) filter (where a.place = 1)::integer as first_place,
           count(*) filter (where a.place = 2)::integer as second_place,
           count(*) filter (where a.place = 3)::integer as third_place,
           count(*)::integer as total
    from public.store_awards a group by a.member_id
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
revoke all on function public.store_leaderboard(text) from public;
grant execute on function public.store_leaderboard(text) to anon, authenticated;

notify pgrst, 'reload schema';
