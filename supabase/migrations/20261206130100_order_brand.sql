alter table lk_order_private.stores
  add column logo_url text not null default '' check (logo_url = '' or (length(logo_url) <= 500 and logo_url ~ '^https://[^[:space:]]+$')),
  add column checkout_title text not null default '' check (length(checkout_title) <= 60),
  add column receipt_footer text not null default '' check (length(receipt_footer) <= 240);

create function lk_order_private.brand_owner(p_store uuid) returns boolean
language sql stable set search_path = '' as $$
  select lk_order_private.member(p_store) and exists (
    select 1 from lk_order_private.stores s
    join public.organization_members m on m.organization_id=s.organization_id
    where s.id=p_store and m.active and m.role::text='owner' and m.user_id=auth.uid()
  );
$$;
revoke all on function lk_order_private.brand_owner(uuid) from public, anon, authenticated;

create function public.lk_order_brand_full(p_store uuid,p_name text,p_welcome text,p_accent text,p_logo text,p_checkout text,p_footer text) returns boolean
language plpgsql security definer set search_path = '' as $$
begin
  if not lk_order_private.brand_owner(p_store) then raise exception 'Solo el propietario puede personalizar la carta' using errcode='42501'; end if;
  if coalesce(length(btrim(p_name)),0) not between 1 and 100 or coalesce(length(p_welcome),241)>240
    or p_accent is null or p_accent !~ '^#[0-9a-fA-F]{6}$'
  then raise exception 'Revisa los datos de presentación' using errcode='22023'; end if;
  update lk_order_private.stores set name=btrim(p_name),welcome=btrim(p_welcome),accent=lower(p_accent),logo_url=btrim(p_logo),checkout_title=btrim(p_checkout),receipt_footer=btrim(p_footer) where id=p_store;
  return found;
end;
$$;

revoke all on function public.lk_order_brand_full(uuid,text,text,text,text,text,text) from public;
grant execute on function public.lk_order_brand_full(uuid,text,text,text,text,text,text) to authenticated;

create or replace function public.lk_order_public_menu(p_location uuid) returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('name',s.name,'location',l.name,'currency',s.currency,'product',s.product,
    'mode',s.mode,'welcome',s.welcome,'accent',s.accent,'logo_url',s.logo_url,'receipt_footer',s.receipt_footer,'menu_merchant',scope.merchant,'items',
    coalesce((select jsonb_agg(jsonb_build_object('id',i.id,'name',i.name,'merchant',i.merchant,'cents',i.cents,'category',i.category,'description',i.description,'available',(i.stock is null or i.stock>0))
      order by i.merchant,i.name) from lk_order_private.items i where i.store_id=s.id and i.active and (scope.merchant is null or i.merchant=scope.merchant)),'[]'::jsonb))
  from lk_order_private.locations l join lk_order_private.stores s on s.id=l.store_id
  cross join lateral (select lk_order_private.menu_scope(s.id,l.id) as merchant) scope
  where l.id=p_location and l.active and lk_order_private.enabled(s.id);
$$;

create or replace function public.lk_order_workspace(p_store uuid) returns jsonb
language sql stable security definer set search_path = '' as $$
  select case when lk_order_private.member(p_store) then jsonb_build_object(
    'mode',(select s.mode from lk_order_private.stores s where s.id=p_store),
    'brand',(select jsonb_build_object('name',s.name,'welcome',s.welcome,'accent',s.accent,'logo_url',s.logo_url,'checkout_title',s.checkout_title,'receipt_footer',s.receipt_footer) from lk_order_private.stores s where s.id=p_store),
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
    'can_brand',lk_order_private.brand_owner(p_store),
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
