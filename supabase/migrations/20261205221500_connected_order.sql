create schema lk_order_private;
revoke all on schema lk_order_private from public, anon, authenticated;

create table lk_order_private.stores (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id),
  product text not null check (product in ('order','commerce')),
  name text not null,
  currency text not null default 'COP' check (currency ~ '^[A-Z]{3}$'),
  unique (organization_id, product)
);
create table lk_order_private.locations (
  id uuid primary key default gen_random_uuid(),
  store_id uuid not null references lk_order_private.stores(id),
  name text not null check(length(btrim(name)) between 1 and 80),
  active boolean not null default true,
  unique(store_id,name)
);
create table lk_order_private.items (
  id uuid primary key default gen_random_uuid(),
  store_id uuid not null references lk_order_private.stores(id),
  merchant text not null check(length(btrim(merchant)) between 1 and 80),
  name text not null check(length(btrim(name)) between 1 and 100),
  cents integer not null check(cents between 1 and 100000000),
  active boolean not null default true
);
create table lk_order_private.batches (
  id uuid primary key,
  location_id uuid not null references lk_order_private.locations(id),
  submitted jsonb not null,
  created_at timestamptz not null default now()
);
create table lk_order_private.tickets (
  id uuid primary key default gen_random_uuid(),
  batch_id uuid not null references lk_order_private.batches(id),
  merchant text not null,
  lines jsonb not null,
  total bigint not null,
  status integer not null default 0 check(status between 0 and 3),
  paid boolean not null default false
);
create index on lk_order_private.batches(location_id,created_at desc);
create index on lk_order_private.tickets(batch_id);

create function lk_order_private.member(p_store uuid) returns boolean
language sql stable set search_path = '' as $$
  select exists(
    select 1 from lk_order_private.stores s
    join public.organization_members m on m.organization_id=s.organization_id
    join public.product_entitlements e on e.organization_id=s.organization_id and e.product=s.product
    where s.id=p_store and m.user_id=auth.uid() and m.active and m.role::text=any(e.allowed_roles)
      and e.state in ('active','trial') and e.starts_at<=now() and (e.ends_at is null or e.ends_at>now())
  );
$$;

create function public.lk_order_stores(p_product text) returns jsonb
language sql stable security definer set search_path = '' as $$
  select coalesce(jsonb_agg(jsonb_build_object('id',s.id,'name',s.name,'currency',s.currency)), '[]'::jsonb)
  from lk_order_private.stores s where s.product=p_product and lk_order_private.member(s.id);
$$;

create function lk_order_private.enabled(p_store uuid) returns boolean
language sql stable set search_path = '' as $$
  select exists (select 1 from lk_order_private.stores s join public.product_entitlements e
    on e.organization_id=s.organization_id and e.product=s.product
    where s.id=p_store and e.state in ('active','trial') and e.starts_at<=now()
      and (e.ends_at is null or e.ends_at>now()));
$$;

create function public.lk_order_public_menu(p_location uuid) returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('name',s.name,'location',l.name,'currency',s.currency,'product',s.product,'items',
    coalesce((select jsonb_agg(jsonb_build_object('id',i.id,'name',i.name,'merchant',i.merchant,'cents',i.cents)
      order by i.merchant,i.name) from lk_order_private.items i where i.store_id=s.id and i.active),'[]'::jsonb))
  from lk_order_private.locations l join lk_order_private.stores s on s.id=l.store_id
  where l.id=p_location and l.active and lk_order_private.enabled(s.id);
$$;

create function public.lk_order_submit(p_location uuid,p_receipt uuid,p_cart jsonb) returns boolean
language plpgsql security definer set search_path = '' as $$
declare
  store uuid;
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
    where i.store_id=store and i.active;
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

create function public.lk_order_receipt(p_location uuid,p_receipt uuid) returns jsonb
language sql stable security definer set search_path = '' as $$
  select coalesce(jsonb_agg(jsonb_build_object('id',t.id,'merchant',t.merchant,'total',t.total,'status',t.status,'paid',t.paid)
    order by t.merchant), '[]'::jsonb)
  from lk_order_private.tickets t join lk_order_private.batches b on b.id=t.batch_id
  where b.id=p_receipt and b.location_id=p_location;
$$;

create function public.lk_order_workspace(p_store uuid) returns jsonb
language sql stable security definer set search_path = '' as $$
  select case when lk_order_private.member(p_store) then jsonb_build_object(
    'locations',coalesce((select jsonb_agg(l order by l.name) from lk_order_private.locations l where l.store_id=p_store),'[]'::jsonb),
    'items',coalesce((select jsonb_agg(i order by i.merchant,i.name) from lk_order_private.items i where i.store_id=p_store),'[]'::jsonb),
    'tickets',coalesce((select jsonb_agg(to_jsonb(q) order by q.created_at desc) from (
      select t.id,t.merchant,t.lines,t.total,t.paid,t.status,l.name as location,b.created_at
      from lk_order_private.tickets t join lk_order_private.batches b on b.id=t.batch_id
      join lk_order_private.locations l on l.id=b.location_id where l.store_id=p_store
      order by b.created_at desc,t.id limit 100
    ) q),'[]'::jsonb)) end;
$$;

create function public.lk_order_update(p_store uuid,p_ticket uuid,p_status integer,p_pay boolean) returns boolean
language plpgsql security definer set search_path = '' as $$
begin
  if not lk_order_private.member(p_store) then raise exception 'Acceso denegado' using errcode='42501'; end if;
  update lk_order_private.tickets t set status=coalesce(p_status,t.status),paid=t.paid or coalesce(p_pay,false)
    from lk_order_private.batches b join lk_order_private.locations l on l.id=b.location_id
    where t.id=p_ticket and t.batch_id=b.id and l.store_id=p_store
      and (p_status is null or (p_status between 1 and 3 and p_status=t.status+1));
  return found;
end;
$$;

create function public.lk_order_item(p_store uuid,p_item uuid,p_name text,p_merchant text,p_cents integer,p_active boolean) returns boolean
language plpgsql security definer set search_path = '' as $$
begin
  if not lk_order_private.member(p_store) then raise exception 'Acceso denegado' using errcode='42501'; end if;
  if p_item is null then
    insert into lk_order_private.items(store_id,name,merchant,cents,active) values(p_store,btrim(p_name),btrim(p_merchant),p_cents,p_active);
  else
    update lk_order_private.items set name=btrim(p_name),merchant=btrim(p_merchant),cents=p_cents,active=p_active where id=p_item and store_id=p_store;
  end if;
  return found;
end;
$$;

create function public.lk_order_location(p_store uuid,p_location uuid,p_name text,p_active boolean) returns boolean
language plpgsql security definer set search_path = '' as $$
begin
  if not lk_order_private.member(p_store) then raise exception 'Acceso denegado' using errcode='42501'; end if;
  if p_location is null then
    insert into lk_order_private.locations(store_id,name,active) values(p_store,btrim(p_name),p_active);
  else
    update lk_order_private.locations set name=btrim(p_name),active=p_active where store_id=p_store and id=p_location;
  end if;
  return found;
end;
$$;

revoke all on function public.lk_order_stores(text),public.lk_order_public_menu(uuid),public.lk_order_submit(uuid,uuid,jsonb),
  public.lk_order_receipt(uuid,uuid),public.lk_order_workspace(uuid),public.lk_order_update(uuid,uuid,integer,boolean),
  public.lk_order_item(uuid,uuid,text,text,integer,boolean),public.lk_order_location(uuid,uuid,text,boolean)
  from public, anon, authenticated;
grant execute on function public.lk_order_public_menu(uuid),public.lk_order_submit(uuid,uuid,jsonb),public.lk_order_receipt(uuid,uuid) to anon,authenticated;
grant execute on function public.lk_order_stores(text),public.lk_order_workspace(uuid),public.lk_order_update(uuid,uuid,integer,boolean),
  public.lk_order_item(uuid,uuid,text,text,integer,boolean),public.lk_order_location(uuid,uuid,text,boolean) to authenticated;
