-- Random voucher: only VERIFIED members (profiles.approved) are drawn, matching the "member memenuhi syarat" count in the
-- admin panel. Before, pending (unverified) accounts could be picked and received a voucher they could not use.
-- Also returns an error instead of 0 silently when the voucher is an automatic one (welcome / birthday). Re-runnable.
create or replace function public.grant_voucher_random(p_voucher_id bigint, p_count integer)
returns integer
language plpgsql
security definer set search_path = public
as $$
declare
  granted integer;
begin
  if not public.is_admin_up() then raise exception 'Hanya Admin Umum atau Owner yang bisa memberi voucher'; end if;
  if not exists (select 1 from public.vouchers where id = p_voucher_id and is_active and kind is null) then
    raise exception 'Voucher tidak ditemukan, sudah nonaktif, atau voucher otomatis (welcome / ulang tahun)';
  end if;
  if p_count is null or p_count < 1 or p_count > 500 then raise exception 'Jumlah acak harus 1 sampai 500'; end if;

  insert into public.member_vouchers (voucher_id, member_id, granted_by)
  select p_voucher_id, p.id, auth.uid()
  from public.profiles p
  where p.role = 'member' and p.approved
    and not exists (select 1 from public.member_vouchers mv where mv.voucher_id = p_voucher_id and mv.member_id = p.id)
  order by random()
  limit p_count;
  get diagnostics granted = row_count;
  return granted;
end;
$$;
revoke all on function public.grant_voucher_random(bigint, integer) from public, anon;
grant execute on function public.grant_voucher_random(bigint, integer) to authenticated;
notify pgrst, 'reload schema';
