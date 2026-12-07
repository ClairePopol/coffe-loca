-- Welcome / birthday vouchers can now be a percent discount, a fixed rupiah amount off, or a free product
-- (same three kinds as staff-made vouchers, supabase/voucher-value.sql). Run after auto-voucher-text.sql and voucher-value.sql; re-runnable.
--   voucher_settings: welcome_type / welcome_amount / welcome_product and birthday_* (welcome_percent / birthday_percent stay the percent value)
--   texts: {persen} = the percent number, {nilai} = the value as written for the member ("10%", "Rp 10.000", "1 Es Kopi Susu")
--   vouchers: auto vouchers now also carry value_type / value_amount / free_product; one catalogue row per kind + period + value.

alter table public.voucher_settings add column if not exists welcome_type text not null default 'percent';
alter table public.voucher_settings add column if not exists welcome_amount integer;
alter table public.voucher_settings add column if not exists welcome_product text;
alter table public.voucher_settings add column if not exists birthday_type text not null default 'percent';
alter table public.voucher_settings add column if not exists birthday_amount integer;
alter table public.voucher_settings add column if not exists birthday_product text;

alter table public.voucher_settings drop constraint if exists voucher_settings_value_check;
alter table public.voucher_settings add constraint voucher_settings_value_check check (
  welcome_type in ('percent', 'amount', 'product') and birthday_type in ('percent', 'amount', 'product')
  and (welcome_type <> 'amount' or welcome_amount between 1 and 100000000)
  and (birthday_type <> 'amount' or birthday_amount between 1 and 100000000)
  and (welcome_type <> 'product' or char_length(btrim(coalesce(welcome_product, ''))) between 1 and 80)
  and (birthday_type <> 'product' or char_length(btrim(coalesce(birthday_product, ''))) between 1 and 80)
);

-- Existing automatic vouchers are percent vouchers: fill the new value columns, then key the catalogue on the value.
update public.vouchers set value_type = 'percent', value_amount = discount_percent
where kind is not null and value_type is null and discount_percent is not null;
drop index if exists public.vouchers_auto_key;
create unique index if not exists vouchers_auto_value_key on public.vouchers
  (kind, period, value_type, (coalesce(value_amount, 0)), (coalesce(free_product, ''))) where kind is not null;

create or replace function public.grant_auto_voucher(p_member_id uuid, p_kind text)
returns bigint
language plpgsql
security definer set search_path = public
as $$
declare
  s public.voucher_settings;
  today date := (now() at time zone 'Asia/Jakarta')::date;
  pct integer;
  v_type text;
  v_amount integer;
  v_product text;
  v_label text;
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
    pct := s.welcome_percent; v_type := s.welcome_type; v_amount := s.welcome_amount; v_product := btrim(s.welcome_product);
    v_period := 0;
    v_expires := today + s.welcome_valid_days;
    v_title := s.welcome_title; v_detail := s.welcome_detail;
  elsif p_kind = 'birthday' then
    if not s.birthday_enabled then return null; end if;
    pct := s.birthday_percent; v_type := s.birthday_type; v_amount := s.birthday_amount; v_product := btrim(s.birthday_product);
    v_period := extract(year from today)::integer;
    v_expires := greatest((date_trunc('month', today::timestamp) + interval '1 month - 1 day')::date, today + 7);
    v_title := s.birthday_title; v_detail := s.birthday_detail;
  else
    raise exception 'Jenis voucher otomatis tidak dikenal';
  end if;

  if v_type = 'percent' then v_amount := pct; v_product := null; v_label := pct::text || '%';
  elsif v_type = 'amount' then v_product := null; v_label := 'Rp ' || replace(to_char(v_amount, 'FM999,999,999'), ',', '.');
  else v_amount := null; v_label := v_product; end if;
  v_title := replace(replace(v_title, '{persen}', pct::text), '{nilai}', v_label);
  v_detail := replace(replace(v_detail, '{persen}', pct::text), '{nilai}', v_label);

  insert into public.auto_voucher_grants (member_id, kind, period) values (p_member_id, p_kind, v_period)
  on conflict do nothing;
  if not found then return null; end if;

  insert into public.vouchers (title, detail, kind, discount_percent, period, value_type, value_amount, free_product)
  values (v_title, v_detail, p_kind, case when v_type = 'percent' then pct end, v_period, v_type, v_amount, v_product)
  on conflict (kind, period, value_type, (coalesce(value_amount, 0)), (coalesce(free_product, ''))) where kind is not null
  do update set title = excluded.title, detail = excluded.detail;
  select id into v_id from public.vouchers
  where kind = p_kind and period = v_period and value_type = v_type
    and value_amount is not distinct from v_amount and free_product is not distinct from v_product;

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
