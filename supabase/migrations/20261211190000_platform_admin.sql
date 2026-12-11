create table public.platform_admins (
  user_id uuid primary key references auth.users(id) on delete cascade
);

alter table public.platform_admins enable row level security;
revoke all on public.platform_admins from public, anon, authenticated;

create function public.list_platform_businesses(search_name text default '', start_at integer default 0)
returns table (
  id uuid,
  name text,
  created_at timestamptz,
  requests jsonb,
  entitlements jsonb
)
language plpgsql stable security definer set search_path = ''
as $$
begin
  if (auth.jwt()->>'is_anonymous')::boolean is true or not exists (
    select 1 from public.platform_admins as a where a.user_id = auth.uid()
  ) then
    raise exception 'Se requiere acceso de administración de Lukaris' using errcode = '42501';
  end if;

  return query
    select o.id, o.name, o.created_at,
      coalesce((
        select jsonb_agg(jsonb_build_object(
          'product', r.product, 'plan', r.plan, 'billing_period', r.billing_period,
          'updated_at', r.updated_at
        ) order by r.product)
        from public.subscription_requests as r where r.organization_id = o.id
      ), '[]'::jsonb),
      coalesce((
        select jsonb_agg(jsonb_build_object(
          'product', e.product, 'state', e.state, 'starts_at', e.starts_at, 'ends_at', e.ends_at
        ) order by e.product)
        from public.product_entitlements as e where e.organization_id = o.id
      ), '[]'::jsonb)
    from public.organizations as o
    where strpos(lower(o.name), lower(left(btrim(coalesce(search_name, '')), 160))) > 0
    order by o.created_at desc, o.id
    limit 21 offset greatest(coalesce(start_at, 0), 0);
end;
$$;

revoke all on function public.list_platform_businesses(text, integer) from public, anon, authenticated;
grant execute on function public.list_platform_businesses(text, integer) to authenticated;
