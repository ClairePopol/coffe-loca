-- Voucher value: a staff-made voucher is now either a DISCOUNT (percent or a fixed rupiah amount) or a FREE PRODUCT.
--   value_type  'percent' | 'amount' | 'product' (null = old voucher: only title / detail, or the auto welcome / birthday
--               vouchers that keep using discount_percent)
--   value_amount  percent (1..100) or rupiah (1..100.000.000), depending on value_type
--   free_product  name of the free product (value_type = 'product')
-- scan_voucher also returns the value so the cashier sees it on the scan. Additive and re-runnable.

alter table public.vouchers add column if not exists value_type text;
alter table public.vouchers add column if not exists value_amount integer;
alter table public.vouchers add column if not exists free_product text;

alter table public.vouchers drop constraint if exists vouchers_value_check;
alter table public.vouchers add constraint vouchers_value_check check (
  value_type is null
  or (value_type = 'percent' and value_amount between 1 and 100 and free_product is null)
  or (value_type = 'amount'  and value_amount between 1 and 100000000 and free_product is null)
  or (value_type = 'product' and value_amount is null and char_length(btrim(coalesce(free_product, ''))) between 1 and 80)
);

create or replace function public.scan_voucher(p_member_voucher_id bigint)
returns jsonb
language plpgsql
stable
security definer set search_path = public
as $$
declare
  mv public.member_vouchers;
  v public.vouchers;
  who text;
begin
  if not public.can_manage_coffee() then raise exception 'Hanya admin yang bisa scan voucher'; end if;
  select * into mv from public.member_vouchers where id = p_member_voucher_id;
  if mv.id is null then raise exception 'QR ini tidak cocok dengan voucher mana pun'; end if;
  select * into v from public.vouchers where id = mv.voucher_id;
  select full_name into who from public.profiles where id = mv.member_id;
  return jsonb_build_object(
    'id', mv.id, 'title', v.title, 'member_name', who, 'status', mv.status,
    'uses_left', mv.uses_left, 'uses_total', mv.uses_total,
    'expires_at', coalesce(mv.expires_at, v.expires_at), 'is_active', v.is_active,
    'value_type', v.value_type, 'value_amount', v.value_amount, 'free_product', v.free_product, 'discount_percent', v.discount_percent
  );
end;
$$;
revoke all on function public.scan_voucher(bigint) from public, anon;
grant execute on function public.scan_voucher(bigint) to authenticated;

notify pgrst, 'reload schema';
