-- Welcome / birthday vouchers get an editable NAME and DESCRIPTION (admin writes what the voucher is for, not just a percent).
-- {persen} in either text is replaced by the discount percent. Run after auto-vouchers.sql; re-runnable.
alter table public.voucher_settings add column if not exists welcome_title text not null default 'Voucher Welcome {persen}%' check (char_length(welcome_title) between 1 and 80);
alter table public.voucher_settings add column if not exists welcome_detail text not null default 'Selamat datang di Coffee Loca! Diskon {persen}% untuk 1x transaksi. Tunjukkan QR voucher ini ke kasir.' check (char_length(welcome_detail) <= 240);
alter table public.voucher_settings add column if not exists birthday_title text not null default 'Voucher Ulang Tahun {persen}%' check (char_length(birthday_title) between 1 and 80);
alter table public.voucher_settings add column if not exists birthday_detail text not null default 'Selamat ulang tahun! Diskon {persen}% untuk 1x transaksi, hadiah dari Coffee Loca. Tunjukkan QR voucher ini ke kasir.' check (char_length(birthday_detail) <= 240);
grant select, update on public.voucher_settings to authenticated;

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
    v_title := replace(s.welcome_title, '{persen}', pct::text);
    v_detail := replace(s.welcome_detail, '{persen}', pct::text);
  elsif p_kind = 'birthday' then
    if not s.birthday_enabled then return null; end if;
    pct := s.birthday_percent;
    v_period := extract(year from today)::integer;
    v_expires := greatest((date_trunc('month', today::timestamp) + interval '1 month - 1 day')::date, today + 7);
    v_title := replace(s.birthday_title, '{persen}', pct::text);
    v_detail := replace(s.birthday_detail, '{persen}', pct::text);
  else
    raise exception 'Jenis voucher otomatis tidak dikenal';
  end if;

  insert into public.auto_voucher_grants (member_id, kind, period) values (p_member_id, p_kind, v_period)
  on conflict do nothing;
  if not found then return null; end if;

  insert into public.vouchers (title, detail, kind, discount_percent, period)
  values (v_title, v_detail, p_kind, pct, v_period)
  on conflict (kind, discount_percent, period) where kind is not null do update set title = excluded.title, detail = excluded.detail;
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
notify pgrst, 'reload schema';
