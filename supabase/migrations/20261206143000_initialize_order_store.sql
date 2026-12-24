create function public.lk_order_initialize(p_org uuid, p_product text) returns boolean
language plpgsql security definer set search_path = '' as $$
begin
  if p_product not in ('order', 'commerce') or p_product is null then
    raise exception 'Producto inválido' using errcode = '22023';
  end if;

  insert into lk_order_private.stores(organization_id, product, name, currency)
  select o.id, p_product, coalesce(nullif(btrim(s.business_profile->>'commercial_name'), ''), o.name),
    coalesce(case when s.currency ~ '^[A-Z]{3}$' then s.currency end, 'COP')
  from public.organizations o
  left join public.organization_settings s on s.organization_id = o.id
  join public.organization_members m on m.organization_id = o.id
  join public.product_entitlements e on e.organization_id = o.id and e.product = p_product
  where o.id = p_org and m.user_id = auth.uid() and m.active and m.role::text = 'owner'
    and m.role::text = any(e.allowed_roles) and e.state in ('active', 'trial')
    and e.starts_at <= now() and (e.ends_at is null or e.ends_at > now())
  on conflict (organization_id, product) do nothing;

  return exists (
    select 1 from lk_order_private.stores
    where organization_id = p_org and product = p_product and lk_order_private.brand_owner(id)
  );
end;
$$;

revoke all on function public.lk_order_initialize(uuid, text) from public;
grant execute on function public.lk_order_initialize(uuid, text) to authenticated;
