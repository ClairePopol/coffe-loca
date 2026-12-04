-- Profile pictures (Coffee /profile + LOCA MART /store/profile, public player cards).
--   • Files live in the public "avatars" bucket under <player_tag>/<random>.webp — the folder is the public player tag,
--     never the account id (the id is what the Coffee member QR encodes).
--   • Members can only write inside their own folder; WebP only, max 512 KB (the browser crops to 400×400 first).
--   • profiles.avatar_url is set only through set_my_avatar(), which accepts nothing but a URL inside the caller's
--     folder of this project's bucket. Public cards read profiles.avatar_url (not user_metadata, which users can set to
--     anything).
-- Run after store-players.sql. Safe to re-run.

alter table public.profiles add column if not exists avatar_url text;
alter table public.profiles drop constraint if exists profiles_avatar_url_check;
alter table public.profiles add constraint profiles_avatar_url_check check (avatar_url is null or (char_length(avatar_url) <= 500 and avatar_url ~ '^https://'));

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('avatars', 'avatars', true, 524288, array['image/webp'])
on conflict (id) do update set public = true, file_size_limit = 524288, allowed_mime_types = array['image/webp'];

-- the caller's own folder name
create or replace function public.my_player_tag()
returns text
language sql
stable
security definer set search_path = public
as $$
  select player_tag from public.profiles where id = auth.uid();
$$;
revoke all on function public.my_player_tag() from public, anon;
grant execute on function public.my_player_tag() to authenticated;

drop policy if exists "Members upload own avatar" on storage.objects;
create policy "Members upload own avatar" on storage.objects for insert to authenticated
  with check (bucket_id = 'avatars' and (storage.foldername(name))[1] = (select public.my_player_tag()));
drop policy if exists "Members update own avatar" on storage.objects;
create policy "Members update own avatar" on storage.objects for update to authenticated
  using (bucket_id = 'avatars' and (storage.foldername(name))[1] = (select public.my_player_tag()));
drop policy if exists "Members delete own avatar" on storage.objects;
create policy "Members delete own avatar" on storage.objects for delete to authenticated
  using (bucket_id = 'avatars' and (storage.foldername(name))[1] = (select public.my_player_tag()));

-- p_url: public URL of a file in the caller's avatars folder, or null to remove the picture
create or replace function public.set_my_avatar(p_url text)
returns text
language plpgsql
security definer set search_path = public
as $$
declare
  tag text;
  prefix text;
begin
  if auth.uid() is null then raise exception 'Silakan masuk dulu'; end if;
  select player_tag into tag from public.profiles where id = auth.uid();
  if tag is null then raise exception 'Profil tidak ditemukan'; end if;
  if p_url is not null then
    prefix := '/storage/v1/object/public/avatars/' || tag || '/';
    if p_url !~ '^https://[a-z0-9]+\.supabase\.co/' or position(prefix in p_url) = 0 or p_url ~ '\.\.' or char_length(p_url) > 500 then
      raise exception 'Foto profil tidak valid';
    end if;
  end if;
  update public.profiles set avatar_url = p_url, updated_at = now() where id = auth.uid();
  return p_url;
end;
$$;
revoke all on function public.set_my_avatar(text) from public, anon;
grant execute on function public.set_my_avatar(text) to authenticated;

-- Public cards: only the validated profile picture
create or replace function public.player_avatar(p_id uuid)
returns text
language sql
stable
security definer set search_path = public
as $$
  select avatar_url from public.profiles where id = p_id;
$$;
revoke all on function public.player_avatar(uuid) from public, anon, authenticated;

notify pgrst, 'reload schema';
