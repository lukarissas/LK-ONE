alter table lk_order_private.stores
  add column mode text not null default 'restaurant' check (mode in ('restaurant','bar','nightclub','food_court','stall')),
  add column menu_merchant text;
alter table lk_order_private.locations add column menu_merchant text;

-- Preserve the existing multi-restaurant experience when enabling explicit modes.
update lk_order_private.stores s set mode='food_court'
where s.product='order' and (select count(distinct i.merchant) from lk_order_private.items i where i.store_id=s.id)>1;

create function lk_order_private.order_owner(p_store uuid) returns boolean
language sql stable set search_path = '' as $$
  select lk_order_private.member(p_store) and exists(
    select 1 from lk_order_private.stores s join public.organization_members m
      on m.organization_id=s.organization_id
    where s.id=p_store and s.product='order' and m.active and m.role::text='owner' and m.user_id=auth.uid()
  );
$$;

create function lk_order_private.menu_scope(p_store uuid,p_location uuid) returns text
language sql stable set search_path = '' as $$
  select case
    when s.product <> 'order' then null
    when s.mode='food_court' then l.menu_merchant
    else coalesce(s.menu_merchant,(select min(i.merchant) from lk_order_private.items i where i.store_id=s.id))
  end
  from lk_order_private.stores s join lk_order_private.locations l on l.store_id=s.id
  where s.id=p_store and l.id=p_location;
$$;

create function public.lk_order_mode(p_store uuid,p_mode text,p_merchant text) returns boolean
language plpgsql security definer set search_path = '' as $$
begin
  if not lk_order_private.order_owner(p_store) then raise exception 'Solo el propietario puede cambiar el modo' using errcode='42501'; end if;
  if p_mode is null or p_mode not in ('restaurant','bar','nightclub','food_court','stall')
    or (p_merchant is not null and not exists (
      select 1 from lk_order_private.items i where i.store_id=p_store and i.merchant=p_merchant
    )) then raise exception 'Selecciona un modo y un menú válidos' using errcode='22023'; end if;
  update lk_order_private.stores set mode=p_mode, menu_merchant=case when p_mode='food_court' then null else p_merchant end
    where id=p_store;
  return found;
end;
$$;

create function public.lk_order_location_scope(p_store uuid,p_location uuid,p_merchant text) returns boolean
language plpgsql security definer set search_path = '' as $$
begin
  if not lk_order_private.order_owner(p_store) then raise exception 'Solo el propietario puede cambiar el alcance del QR' using errcode='42501'; end if;
  if p_merchant is not null and not exists (
    select 1 from lk_order_private.items i where i.store_id=p_store and i.merchant=p_merchant
  ) then raise exception 'Selecciona un restaurante válido' using errcode='22023'; end if;
  update lk_order_private.locations set menu_merchant=p_merchant
    where store_id=p_store and id=p_location;
  return found;
end;
$$;

revoke all on function public.lk_order_mode(uuid,text,text),public.lk_order_location_scope(uuid,uuid,text) from public,anon,authenticated;
grant execute on function public.lk_order_mode(uuid,text,text),public.lk_order_location_scope(uuid,uuid,text) to authenticated;

create or replace function public.lk_order_public_menu(p_location uuid) returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('name',s.name,'location',l.name,'currency',s.currency,'product',s.product,
    'mode',s.mode,'menu_merchant',scope.merchant,'items',
    coalesce((select jsonb_agg(jsonb_build_object('id',i.id,'name',i.name,'merchant',i.merchant,'cents',i.cents)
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
  perform 1 from lk_order_private.stores where id=store for share;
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
  select jsonb_agg(jsonb_build_object('merchant',i.merchant,'name',i.name,'cents',i.cents,'quantity',v.value::integer))
  into inventory from jsonb_each_text(p_cart) v join lk_order_private.items i on i.id::text=v.key
    where i.store_id=store and i.active and (allowed_merchant is null or i.merchant=allowed_merchant);
  if coalesce(jsonb_array_length(inventory),0)<>(select count(*) from jsonb_object_keys(p_cart)) then
    raise exception 'Actualiza el menú. Algunos productos ya no están disponibles' using errcode='22023';
  end if;
  insert into lk_order_private.batches(id,location_id,submitted) values(p_receipt,p_location,p_cart);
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
    'menu_merchant',(select s.menu_merchant from lk_order_private.stores s where s.id=p_store),
    'can_configure',lk_order_private.order_owner(p_store),
    'locations',coalesce((select jsonb_agg(l order by l.name) from lk_order_private.locations l where l.store_id=p_store),'[]'::jsonb),
    'location_activity',coalesce((select jsonb_object_agg(a.location_id,a.open_count) from (
      select b.location_id,count(*) as open_count from lk_order_private.batches b
      join lk_order_private.locations l on l.id=b.location_id
      where l.store_id=p_store and exists(select 1 from lk_order_private.tickets t where t.batch_id=b.id and (t.status<3 or not t.paid))
      group by b.location_id
    ) a),'{}'::jsonb),
    'items',coalesce((select jsonb_agg(i order by i.merchant,i.name) from lk_order_private.items i where i.store_id=p_store),'[]'::jsonb),
    'tickets',coalesce((select jsonb_agg(to_jsonb(q) order by q.created_at desc) from (
      select t.id,t.merchant,t.lines,t.total,t.paid,t.status,l.name as location,l.id as location_id,b.created_at
      from lk_order_private.tickets t join lk_order_private.batches b on b.id=t.batch_id
      join lk_order_private.locations l on l.id=b.location_id where l.store_id=p_store
      order by b.created_at desc,t.id limit 100
    ) q),'[]'::jsonb)) end;
$$;

