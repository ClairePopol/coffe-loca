-- ---------------------------------------------------------------------------
-- Automatic vouchers. Run after content.sql, promo-claim.sql, rewards.sql, account-approval.sql and birthday.sql.
--   Welcome   a new member gets "Voucher Welcome N%" once, the moment their account is verified (approved).
--             Members verified before this file ran don't get one retroactively.
--   Birthday  a verified member gets "Voucher Ulang Tahun N%" once a year, the first time they open their profile
--             in their birth month (claim_birthday_voucher, called by /profile; no cron needed). Valid until the
--             end of that month, but never shorter than 7 days.
-- Both are 1x use and show up in the member's gift bubble like any other voucher; the cashier scans them as usual.
-- N% and the other switches live in voucher_settings (one row), managed by Admin Umum / Owner in the admin panel
-- (Coffee → Konten → Voucher otomatis). A change only affects vouchers granted after it.
-- Safe to re-run.
-- ---------------------------------------------------------------------------

-- Settings (exactly one row)
create table if not exists public.voucher_settings (
  id boolean primary key default true check (id),
  welcome_enabled boolean not null default true,
  welcome_percent integer not null default 10 check (welcome_percent between 1 and 100),
  welcome_valid_days integer not null default 30 check (welcome_valid_days between 1 and 365),
  birthday_enabled boolean not null default true,
  birthday_percent integer not null default 10 check (birthday_percent between 1 and 100),
  updated_by uuid references public.profiles(id) on delete set null,
  updated_at timestamptz not null default now()
);
insert into public.voucher_settings (id) values (true) on conflict (id) do nothing;
create index if not exists voucher_settings_updated_by_idx on public.voucher_settings (updated_by);

alter table public.voucher_settings enable row level security;
drop policy if exists "Read voucher settings" on public.voucher_settings;
create policy "Read voucher settings" on public.voucher_settings for select to authenticated using (true);
drop policy if exists "Admin update voucher settings" on public.voucher_settings;
create policy "Admin update voucher settings" on public.voucher_settings for update to authenticated
  using ((select public.is_admin_up())) with check ((select public.is_admin_up()));
-- Only read + update from the API (the row is never inserted or deleted).
revoke all on public.voucher_settings from anon, authenticated;
grant select, update on public.voucher_settings to authenticated;

-- Who changed the settings, and when (set by the database, not trusted from the client).
create or replace function public.touch_voucher_settings()
returns trigger
language plpgsql
set search_path = public
as $$
begin
  new.id := true;
  new.updated_at := now();
  new.updated_by := auth.uid();
  return new;
end;
$$;
revoke all on function public.touch_voucher_settings() from public, anon, authenticated;
drop trigger if exists voucher_settings_touch on public.voucher_settings;
create trigger voucher_settings_touch before update on public.voucher_settings
  for each row execute function public.touch_voucher_settings();

-- System vouchers in the catalogue: one row per kind + percent + period (birthday: the year, welcome: 0), so a
-- member can get a new birthday voucher every year despite member_vouchers' unique (voucher_id, member_id).
-- kind is null for vouchers made by staff.
alter table public.vouchers add column if not exists kind text check (kind in ('welcome', 'birthday'));
alter table public.vouchers add column if not exists discount_percent integer check (discount_percent between 1 and 100);
alter table public.vouchers add column if not exists period integer;
create unique index if not exists vouchers_auto_key on public.vouchers (kind, discount_percent, period) where kind is not null;

-- One row per automatic grant: makes "once per member (per year)" hold even if the voucher is used, expired,
-- the percent changes, or two requests arrive at the same time. Only the functions below touch it.
create table if not exists public.auto_voucher_grants (
  member_id uuid not null references public.profiles(id) on delete cascade,
  kind text not null check (kind in ('welcome', 'birthday')),
  period integer not null,
  member_voucher_id bigint references public.member_vouchers(id) on delete set null,
  granted_at timestamptz not null default now(),
  primary key (member_id, kind, period)
);
create index if not exists auto_voucher_grants_member_voucher_idx on public.auto_voucher_grants (member_voucher_id);
alter table public.auto_voucher_grants enable row level security;
revoke all on public.auto_voucher_grants from anon, authenticated;

-- Grants one automatic voucher to a member. Internal (approval trigger, claim_birthday_voucher), not callable from
-- the API. Returns the new member_vouchers id, or null when switched off / already granted for this period.
create or replace function public.grant_auto_voucher(p_member_id uuid, p_kind text)
returns bigint
language plpgsql
security definer set search_path = public
as $$
declare
  s public.voucher_settings;
  today date := (now() at time zone 'Asia/Jakarta')::date;
  pct integer;
  v_period integer;
  v_expires date;
  v_title text;
  v_detail text;
  v_id bigint;
  mv_id bigint;
begin
  select * into s from public.voucher_settings where id;
  if s.id is null then return null; end if;

  if p_kind = 'welcome' then
    if not s.welcome_enabled then return null; end if;
    pct := s.welcome_percent;
    v_period := 0;
    v_expires := today + s.welcome_valid_days;
    v_title := format('Voucher Welcome %s%%', pct);
    v_detail := format('Selamat datang di Coffee Loca! Diskon %s%% untuk 1x transaksi.', pct);
  elsif p_kind = 'birthday' then
    if not s.birthday_enabled then return null; end if;
    pct := s.birthday_percent;
    v_period := extract(year from today)::integer;
    v_expires := greatest((date_trunc('month', today::timestamp) + interval '1 month - 1 day')::date, today + 7);
    v_title := format('Voucher Ulang Tahun %s%%', pct);
    v_detail := format('Selamat ulang tahun! Diskon %s%% untuk 1x transaksi, hadiah dari Coffee Loca.', pct);
  else
    raise exception 'Jenis voucher otomatis tidak dikenal';
  end if;

  -- claim the (member, kind, period) slot first: a second, simultaneous call stops here
  insert into public.auto_voucher_grants (member_id, kind, period) values (p_member_id, p_kind, v_period)
  on conflict do nothing;
  if not found then return null; end if;

  insert into public.vouchers (title, detail, kind, discount_percent, period)
  values (v_title, v_detail, p_kind, pct, v_period)
  on conflict (kind, discount_percent, period) where kind is not null do nothing;
  select id into v_id from public.vouchers where kind = p_kind and discount_percent = pct and period = v_period;

  insert into public.member_vouchers (voucher_id, member_id, granted_by, uses_total, uses_left, expires_at)
  values (v_id, p_member_id, null, 1, 1, v_expires)
  on conflict (voucher_id, member_id) do nothing
  returning id into mv_id;

  update public.auto_voucher_grants set member_voucher_id = mv_id
  where member_id = p_member_id and kind = p_kind and period = v_period;
  return mv_id;
end;
$$;
revoke all on function public.grant_auto_voucher(uuid, text) from public, anon, authenticated;

-- Welcome voucher when a member account is verified (set_member_approval flips profiles.approved false → true).
-- A voucher problem must never block the verification itself, so errors only become a warning.
create or replace function public.grant_welcome_voucher_on_approval()
returns trigger
language plpgsql
security definer set search_path = public
as $$
begin
  if new.role = 'member' then
    begin
      perform public.grant_auto_voucher(new.id, 'welcome');
    exception when others then
      raise warning 'welcome voucher for % failed: %', new.id, sqlerrm;
    end;
  end if;
  return new;
end;
$$;
revoke all on function public.grant_welcome_voucher_on_approval() from public, anon, authenticated;
drop trigger if exists profiles_welcome_voucher on public.profiles;
create trigger profiles_welcome_voucher after update of approved on public.profiles
  for each row when (new.approved and not old.approved)
  execute function public.grant_welcome_voucher_on_approval();

-- Called by /profile on load. In the member's birth month (Asia/Jakarta) it grants this year's birthday voucher
-- (once), and returns it — new or granted earlier this year — so the page can greet the member. Otherwise null.
create or replace function public.claim_birthday_voucher()
returns jsonb
language plpgsql
security definer set search_path = public
as $$
declare
  uid uuid := auth.uid();
  p public.profiles;
  today date := (now() at time zone 'Asia/Jakarta')::date;
  mv_id bigint;
  result jsonb;
begin
  if uid is null then raise exception 'Silakan login dulu'; end if;
  select * into p from public.profiles where id = uid;
  if p.id is null or p.birth_date is null or not (p.approved or p.role <> 'member') then return null; end if;
  if extract(month from p.birth_date) <> extract(month from today) then return null; end if;

  perform public.grant_auto_voucher(uid, 'birthday');

  select g.member_voucher_id into mv_id from public.auto_voucher_grants g
  where g.member_id = uid and g.kind = 'birthday' and g.period = extract(year from today)::integer;
  if mv_id is null then return null; end if;

  select jsonb_build_object(
    'member_voucher_id', mv.id, 'title', v.title, 'percent', v.discount_percent,
    'expires_at', mv.expires_at, 'uses_left', mv.uses_left, 'status', mv.status
  ) into result
  from public.member_vouchers mv join public.vouchers v on v.id = mv.voucher_id
  where mv.id = mv_id;
  return result;
end;
$$;
revoke all on function public.claim_birthday_voucher() from public, anon;
grant execute on function public.claim_birthday_voucher() to authenticated;

notify pgrst, 'reload schema';
