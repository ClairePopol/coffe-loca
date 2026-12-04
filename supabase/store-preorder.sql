-- LOCA MART Preorder: a product with preorder_closes_at is a preorder item (PREORDER tab, countdown on its card).
--   • preorder_opens_at (optional): before it the item shows "OPEN DALAM …" and can't be ordered.
--   • preorder_closes_at: after it the preorder is closed. Stock works as the preorder quota.
--   • place_order() refuses preorder items outside their window (the client hides the button, the server decides).
-- Run after store.sql. Safe to re-run.

alter table public.store_products add column if not exists preorder_opens_at timestamptz;
alter table public.store_products add column if not exists preorder_closes_at timestamptz;
alter table public.store_products drop constraint if exists store_products_preorder_window_check;
alter table public.store_products add constraint store_products_preorder_window_check
  check (preorder_opens_at is null or (preorder_closes_at is not null and preorder_opens_at < preorder_closes_at));

create or replace function public.place_order(items jsonb, order_note text default null)
returns bigint
language plpgsql
security definer set search_path = public
as $$
declare
  uid uuid := auth.uid();
  me public.profiles;
  line jsonb;
  prod public.store_products;
  wanted integer;
  merged jsonb := '{}'::jsonb;
  pid text;
  new_order_id bigint;
  running_total integer := 0;
begin
  if uid is null then raise exception 'Silakan masuk dulu untuk memesan'; end if;
  select * into me from public.profiles where id = uid;
  if not found or not (me.approved or me.role <> 'member') then raise exception 'Akunmu belum diverifikasi owner'; end if;
  if jsonb_typeof(items) <> 'array' or jsonb_array_length(items) = 0 then raise exception 'Keranjang kosong'; end if;
  if jsonb_array_length(items) > 30 then raise exception 'Maksimal 30 jenis barang per pesanan'; end if;

  for line in select * from jsonb_array_elements(items) loop
    wanted := coalesce((line->>'qty')::integer, 0);
    if wanted < 1 or wanted > 99 or (line->>'product_id') is null then raise exception 'Data keranjang tidak valid'; end if;
    merged := jsonb_set(merged, array[line->>'product_id'], to_jsonb(coalesce((merged->>(line->>'product_id'))::integer, 0) + wanted));
  end loop;

  insert into public.store_orders (user_id, buyer_name, buyer_phone, total, note)
  values (uid, me.full_name, me.phone, 0, nullif(left(trim(coalesce(order_note, '')), 300), ''))
  returning id into new_order_id;

  for pid in select jsonb_object_keys(merged) order by 1 loop
    wanted := (merged->>pid)::integer;
    select * into prod from public.store_products where id = pid::bigint for share;
    if not found or not prod.is_active then raise exception 'Ada produk yang sudah tidak tersedia'; end if;
    if prod.preorder_closes_at is not null then
      if prod.preorder_opens_at is not null and now() < prod.preorder_opens_at then raise exception 'Preorder "%" belum dibuka', prod.name; end if;
      if now() >= prod.preorder_closes_at then raise exception 'Preorder "%" sudah ditutup', prod.name; end if;
    end if;
    if prod.stock < wanted then raise exception 'Stok "%" tinggal %', prod.name, prod.stock; end if;
    insert into public.store_order_items (order_id, product_id, name, price, qty) values (new_order_id, prod.id, prod.name, prod.price, wanted);
    running_total := running_total + prod.price * wanted;
  end loop;

  update public.store_orders set total = running_total where id = new_order_id;
  return new_order_id;
end;
$$;
revoke all on function public.place_order(jsonb, text) from public, anon;
grant execute on function public.place_order(jsonb, text) to authenticated;

notify pgrst, 'reload schema';
