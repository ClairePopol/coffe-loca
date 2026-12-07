-- LOCA MART housekeeping + multi-photo products (run after store-preorder.sql; re-runnable).
--   • Cancelled orders are deleted 30 days after they were cancelled (updated_at = the moment of the status change; stock
--     was already returned to the shelf when the order was cancelled). Daily at 00:10 WIB via pg_cron.
--   • store_products.image_urls: up to 8 photos per product; image_url stays the cover (= first photo) so everything that
--     only knows one photo keeps working.

create or replace function public.prune_cancelled_orders()
returns integer
language plpgsql
security definer set search_path = public
as $$
declare removed integer;
begin
  delete from public.store_orders where status = 'cancelled' and updated_at < now() - interval '30 days';
  get diagnostics removed = row_count;
  return removed;
end;
$$;
revoke all on function public.prune_cancelled_orders() from public, anon, authenticated;

do $$ begin
  if exists (select 1 from cron.job where jobname = 'loca-prune-cancelled-orders') then
    perform cron.unschedule('loca-prune-cancelled-orders');
  end if;
  perform cron.schedule('loca-prune-cancelled-orders', '10 17 * * *', 'select public.prune_cancelled_orders()');  -- 17:10 UTC = 00:10 WIB
end $$;

alter table public.store_products add column if not exists image_urls text[] not null default '{}';
alter table public.store_products drop constraint if exists store_products_image_urls_check;
alter table public.store_products add constraint store_products_image_urls_check check (cardinality(image_urls) <= 8);
update public.store_products set image_urls = array[image_url] where cardinality(image_urls) = 0 and image_url is not null;

notify pgrst, 'reload schema';
