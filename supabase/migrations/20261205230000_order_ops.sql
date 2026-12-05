alter table lk_order_private.stores
  add column welcome text not null default '' check (length(welcome)<=240),
  add column accent text not null default '#a9c5e5' check (accent ~ '^#[0-9a-fA-F]{6}$');
alter table lk_order_private.items
  add column stock integer check (stock between 0 and 1000000),
  add column category text not null default '' check(length(category)<=60),
  add column description text not null default '' check(length(description)<=240);
alter table lk_order_private.batches
  add column mode text check (mode in ('restaurant','bar','nightclub','food_court','stall'));

-- Existing tickets predate mode snapshots. Keep their stored orders and place them
-- under the store mode in use at migration time.
update lk_order_private.batches b set mode=s.mode
from lk_order_private.locations l join lk_order_private.stores s on s.id=l.store_id
where l.id=b.location_id;
alter table lk_order_private.batches alter column mode set not null;

create table lk_order_private.stock_movements (
  id uuid primary key default gen_random_uuid(),
  item_id uuid not null references lk_order_private.items(id),
  previous_stock integer,
  next_stock integer,
  reason text not null check(length(btrim(reason)) between 1 and 120),
  batch_id uuid references lk_order_private.batches(id),
  actor_id uuid,
  created_at timestamptz not null default now()
);
create index on lk_order_private.stock_movements(item_id,created_at desc);

create function public.lk_order_stock(p_store uuid,p_item uuid,p_previous integer,p_stock integer,p_reason text) returns boolean
language plpgsql security definer set search_path = '' as $$
begin
  if not lk_order_private.order_owner(p_store) then raise exception 'Solo el propietario puede ajustar existencias' using errcode='42501'; end if;
  if p_stock is not null and p_stock not between 0 and 1000000 or coalesce(length(btrim(p_reason)),0) not between 1 and 120
  then raise exception 'Indica una cantidad y un motivo válidos' using errcode='22023'; end if;
  update lk_order_private.items set stock=p_stock where id=p_item and store_id=p_store and stock is not distinct from p_previous;
  if not found then raise exception 'La existencia cambió. Revisa la cantidad actual antes de guardar' using errcode='22023'; end if;
  if p_stock is distinct from p_previous then
    insert into lk_order_private.stock_movements(item_id,previous_stock,next_stock,reason,actor_id)
      values(p_item,p_previous,p_stock,btrim(p_reason),auth.uid());
  end if;
  return true;
end;
$$;

create function public.lk_order_brand(p_store uuid,p_name text,p_welcome text,p_accent text) returns boolean
language plpgsql security definer set search_path = '' as $$
begin
  if not lk_order_private.order_owner(p_store) then raise exception 'Solo el propietario puede personalizar la carta' using errcode='42501'; end if;
  if coalesce(length(btrim(p_name)),0) not between 1 and 100 or coalesce(length(p_welcome),241)>240
    or p_accent is null or p_accent !~ '^#[0-9a-fA-F]{6}$'
  then raise exception 'Revisa los datos de presentación' using errcode='22023'; end if;
  update lk_order_private.stores set name=btrim(p_name),welcome=btrim(p_welcome),accent=lower(p_accent) where id=p_store;
  return found;
end;
$$;

create function public.lk_order_catalog_details(p_store uuid,p_item uuid,p_category text,p_description text) returns boolean
language plpgsql security definer set search_path = '' as $$
begin
  if not lk_order_private.order_owner(p_store) then raise exception 'Solo el propietario puede editar la presentación' using errcode='42501'; end if;
  update lk_order_private.items set category=btrim(p_category),description=btrim(p_description) where store_id=p_store and id=p_item;
  return found;
end;
$$;

revoke all on function public.lk_order_stock(uuid,uuid,integer,integer,text),
  public.lk_order_brand(uuid,text,text,text),public.lk_order_catalog_details(uuid,uuid,text,text) from public,anon,authenticated;
grant execute on function public.lk_order_stock(uuid,uuid,integer,integer,text),
  public.lk_order_brand(uuid,text,text,text),public.lk_order_catalog_details(uuid,uuid,text,text) to authenticated;

create or replace function public.lk_order_public_menu(p_location uuid) returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('name',s.name,'location',l.name,'currency',s.currency,'product',s.product,
    'mode',s.mode,'welcome',s.welcome,'accent',s.accent,'menu_merchant',scope.merchant,'items',
    coalesce((select jsonb_agg(jsonb_build_object('id',i.id,'name',i.name,'merchant',i.merchant,'cents',i.cents,'category',i.category,'description',i.description,'available',(i.stock is null or i.stock>0))
      order by i.merchant,i.name) from lk_order_private.items i where i.store_id=s.id and i.active and (scope.merchant is null or i.merchant=scope.merchant)),'[]'::jsonb))
  from lk_order_private.locations l join lk_order_private.stores s on s.id=l.store_id
  cross join lateral (select lk_order_private.menu_scope(s.id,l.id) as merchant) scope
  where l.id=p_location and l.active and lk_order_private.enabled(s.id);
$$;

create or replace function public.lk_order_submit(p_location uuid,p_receipt uuid,p_cart jsonb) returns boolean
language plpgsql security definer set search_path = '' as $$
declare
  store uuid;
  allowed_merchant text;
  current_mode text;
  entry record;
  previous lk_order_private.batches;
  inventory jsonb;
begin
  if p_receipt is null or p_receipt::text !~ '^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$'
    or jsonb_typeof(p_cart) is distinct from 'object' or length(p_cart::text)>5000 then
    raise exception 'Pedido inválido' using errcode='22023';
  end if;
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(p_receipt::text,0));
  select * into previous from lk_order_private.batches where id=p_receipt;
  if found then
    if previous.location_id=p_location and previous.submitted=p_cart then return true; end if;
    raise exception 'Pedido inválido' using errcode='22023';
  end if;
  select store_id into store from lk_order_private.locations where id=p_location and active and lk_order_private.enabled(store_id) for update;
  if not found then raise exception 'Este menú no recibe pedidos' using errcode='22023'; end if;
  select mode into current_mode from lk_order_private.stores where id=store for share;
  allowed_merchant := lk_order_private.menu_scope(store,p_location);
  if (select count(*) from lk_order_private.batches where location_id=p_location and created_at>now()-interval '1 minute')>=12 then
    raise exception 'Espera un momento para enviar otro pedido' using errcode='22023';
  end if;
  if (select count(*) from jsonb_object_keys(p_cart)) not between 1 and 30 then
    raise exception 'Pedido inválido' using errcode='22023';
  end if;
  if exists(select 1 from jsonb_each_text(p_cart) v where v.key !~ '^[0-9a-f-]{36}$' or v.value !~ '^([1-9]|1[0-9]|20)$') then
    raise exception 'Cantidad inválida' using errcode='22023';
  end if;
  -- Lock in UUID order so different mesas can't oversell or deadlock on carts.
  perform i.id from lk_order_private.items i
    join jsonb_each_text(p_cart) v on i.id::text=v.key
    where i.store_id=store order by i.id for update of i;
  select jsonb_agg(jsonb_build_object('merchant',i.merchant,'name',i.name,'cents',i.cents,'quantity',v.value::integer))
  into inventory from jsonb_each_text(p_cart) v join lk_order_private.items i on i.id::text=v.key
    where i.store_id=store and i.active and (i.stock is null or i.stock>=v.value::integer) and (allowed_merchant is null or i.merchant=allowed_merchant);
  if coalesce(jsonb_array_length(inventory),0)<>(select count(*) from jsonb_object_keys(p_cart)) then
    raise exception 'Revisa el carrito. Hay productos sin disponibilidad o existencias suficientes' using errcode='22023';
  end if;
  insert into lk_order_private.batches(id,location_id,submitted,mode) values(p_receipt,p_location,p_cart,current_mode);
  for entry in select i.id,i.stock,v.value::integer as qty from lk_order_private.items i
    join jsonb_each_text(p_cart) v on i.id::text=v.key where i.store_id=store and i.stock is not null
  loop
    update lk_order_private.items set stock=entry.stock-entry.qty where id=entry.id;
    insert into lk_order_private.stock_movements(item_id,previous_stock,next_stock,reason,batch_id)
      values(entry.id,entry.stock,entry.stock-entry.qty,'Pedido confirmado',p_receipt);
  end loop;
  insert into lk_order_private.tickets(batch_id,merchant,lines,total)
    select p_receipt, elem->>'merchant',jsonb_agg(elem),sum((elem->>'cents')::bigint*(elem->>'quantity')::integer)
    from jsonb_array_elements(inventory) elem group by elem->>'merchant';
  return true;
end;
$$;

create or replace function public.lk_order_workspace(p_store uuid) returns jsonb
language sql stable security definer set search_path = '' as $$
  select case when lk_order_private.member(p_store) then jsonb_build_object(
    'mode',(select s.mode from lk_order_private.stores s where s.id=p_store),
    'brand',(select jsonb_build_object('name',s.name,'welcome',s.welcome,'accent',s.accent) from lk_order_private.stores s where s.id=p_store),
    'inventory_movements',case when lk_order_private.order_owner(p_store) then coalesce(
      (select jsonb_agg(to_jsonb(m) order by m.created_at desc) from (
        select m.id,i.name,m.previous_stock,m.next_stock,m.reason,m.created_at
        from lk_order_private.stock_movements m join lk_order_private.items i on i.id=m.item_id
        where i.store_id=p_store order by m.created_at desc,m.id limit 50
      ) m),'[]'::jsonb) else '[]'::jsonb end,
    'summary',(select jsonb_build_object(
      'orders',count(distinct b.id),'open',count(*) filter(where t.status<3),
      'paid',coalesce(sum(t.total) filter(where t.paid),0),
      'due',coalesce(sum(t.total) filter(where not t.paid),0))
      from lk_order_private.tickets t join lk_order_private.batches b on b.id=t.batch_id
      join lk_order_private.locations l on l.id=b.location_id
      where l.store_id=p_store and b.mode=(select s.mode from lk_order_private.stores s where s.id=p_store)),
    'menu_merchant',(select s.menu_merchant from lk_order_private.stores s where s.id=p_store),
    'can_configure',lk_order_private.order_owner(p_store),
    'locations',coalesce((select jsonb_agg(l order by l.name) from lk_order_private.locations l where l.store_id=p_store),'[]'::jsonb),
    'location_activity',coalesce((select jsonb_object_agg(a.location_id,a.open_count) from (
      select b.location_id,count(*) as open_count from lk_order_private.batches b
      join lk_order_private.locations l on l.id=b.location_id
      where l.store_id=p_store and b.mode=(select s.mode from lk_order_private.stores s where s.id=p_store) and exists(select 1 from lk_order_private.tickets t where t.batch_id=b.id and (t.status<3 or not t.paid))
      group by b.location_id
    ) a),'{}'::jsonb),
    'items',coalesce((select jsonb_agg(i order by i.merchant,i.name) from lk_order_private.items i where i.store_id=p_store),'[]'::jsonb),
    'tickets',coalesce((select jsonb_agg(to_jsonb(q) order by q.created_at desc) from (
      select t.id,t.merchant,t.lines,t.total,t.paid,t.status,l.name as location,l.id as location_id,b.created_at
      from lk_order_private.tickets t join lk_order_private.batches b on b.id=t.batch_id
      join lk_order_private.locations l on l.id=b.location_id where l.store_id=p_store and b.mode=(select s.mode from lk_order_private.stores s where s.id=p_store)
      and (t.status<3 or not t.paid)
      order by b.created_at desc,t.id limit 100
    ) q),'[]'::jsonb)) end;
$$;

create or replace function public.lk_order_update(p_store uuid,p_ticket uuid,p_status integer,p_pay boolean) returns boolean
language plpgsql security definer set search_path = '' as $$
begin
  if not lk_order_private.member(p_store) then raise exception 'Acceso denegado' using errcode='42501'; end if;
  perform 1 from lk_order_private.stores where id=p_store for share;
  update lk_order_private.tickets t set status=coalesce(p_status,t.status),paid=t.paid or coalesce(p_pay,false)
    from lk_order_private.batches b join lk_order_private.locations l on l.id=b.location_id
    where t.id=p_ticket and t.batch_id=b.id and l.store_id=p_store and b.mode=(select s.mode from lk_order_private.stores s where s.id=p_store)
      and (p_status is null or (p_status between 1 and 3 and p_status=t.status+1));
  return found;
end;
$$;


create function public.lk_order_history(p_store uuid,p_page integer,p_merchant text,p_location uuid) returns jsonb
language sql stable security definer set search_path = '' as $$
  with scope as (
    select s.id,s.mode from lk_order_private.stores s where s.id=p_store and lk_order_private.member(s.id)
  ), filtered as (
    select t.id,t.merchant,t.lines,t.total,t.paid,t.status,l.name as location,l.id as location_id,b.created_at
    from scope s join lk_order_private.locations l on l.store_id=s.id
      join lk_order_private.batches b on b.location_id=l.id and b.mode=s.mode
      join lk_order_private.tickets t on t.batch_id=b.id
    where (p_merchant is null or t.merchant=p_merchant) and (p_location is null or l.id=p_location)
  ), page as (
    select * from filtered order by created_at desc,id limit 25 offset greatest(coalesce(p_page,0),0)::bigint*25
  )
  select case when exists(select 1 from scope) then jsonb_build_object(
    'total',(select count(*) from filtered),
    'tickets',coalesce((select jsonb_agg(to_jsonb(page) order by created_at desc,id) from page),'[]'::jsonb)
  ) end;
$$;
revoke all on function public.lk_order_history(uuid,integer,text,uuid) from public,anon,authenticated;
grant execute on function public.lk_order_history(uuid,integer,text,uuid) to authenticated;
