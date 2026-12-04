create table public.product_entitlements (
  organization_id uuid not null references public.organizations(id) on delete cascade,
  product text not null check (product in ('one','pos','order','loyalty','commerce')),
  state text not null check (state in ('active','trial','past_due','expired')),
  starts_at timestamptz not null default now(),
  ends_at timestamptz,
  allowed_roles text[] not null default array['owner','admin'],
  primary key (organization_id, product),
  check (ends_at is null or ends_at > starts_at),
  check (state <> 'trial' or (ends_at is not null and ends_at <= starts_at + interval '168 hours')),
  check (cardinality(allowed_roles) > 0 and array_position(allowed_roles,null) is null
    and allowed_roles <@ array['owner','admin','professional','reception','cashier','warehouse','auditor'])
);

alter table public.product_entitlements enable row level security;
revoke all on public.product_entitlements from public, anon, authenticated;
grant select on public.product_entitlements to authenticated;
grant select, insert, update, delete on public.product_entitlements to service_role;

create policy product_entitlements_read on public.product_entitlements
for select to authenticated using (
  exists (
    select 1 from public.organization_members as member
    where member.organization_id = product_entitlements.organization_id
      and member.user_id = (select auth.uid())
      and member.active
      and member.role::text = any(product_entitlements.allowed_roles)
  )
);

create function public.list_product_access()
returns table (organization_id uuid, product text, state text, ends_at timestamptz, can_open boolean)
language sql stable security invoker set search_path = ''
as $$
  select e.organization_id, e.product, e.state, e.ends_at,
    e.state in ('active','trial') and e.starts_at <= now()
      and (e.ends_at is null or e.ends_at > now())
  from public.product_entitlements as e
  order by e.organization_id, e.product;
$$;
revoke all on function public.list_product_access() from public, anon, authenticated;
grant execute on function public.list_product_access() to authenticated;
