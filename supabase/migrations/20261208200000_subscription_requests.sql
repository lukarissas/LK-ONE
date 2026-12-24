create table public.subscription_requests (
  organization_id uuid not null references public.organizations(id) on delete cascade,
  product text not null,
  plan text not null,
  billing_period text not null check (billing_period in ('monthly', 'annual')),
  updated_at timestamptz not null default now(),
  primary key (organization_id, product),
  check (
    (product = 'one' and plan in ('Starter','Professional','Enterprise'))
    or (product = 'pos' and plan in ('Basic','Professional','Business'))
    or (product = 'order' and plan in ('Basic','Professional','Business'))
    or (product = 'loyalty' and plan in ('Basic','Pro','Business'))
    or (product = 'commerce' and plan in ('Basic','Pro','Business'))
  )
);
alter table public.subscription_requests enable row level security;
revoke all on public.subscription_requests from public, anon, authenticated;
grant select on public.subscription_requests to authenticated;
create policy subscription_requests_owner on public.subscription_requests
  for select to authenticated using (exists (
    select 1 from public.organization_members m
    where m.organization_id = subscription_requests.organization_id
      and m.user_id = (select auth.uid()) and m.active and m.role = 'owner'
  ));

create function public.save_subscription_request(
  requested_product text, requested_plan text, requested_period text,
  target_organization uuid default null, business_name text default null
) returns uuid
language plpgsql security definer set search_path = ''
as $$
declare
  customer_id uuid := auth.uid();
  confirmed_at timestamptz;
  clean_name text := pg_catalog.btrim(business_name);
  business_id uuid := target_organization;
begin
  select email_confirmed_at into confirmed_at from auth.users where id = customer_id for update;
  if confirmed_at is null or (auth.jwt()->>'is_anonymous')::boolean is true then
    raise exception 'Se requiere un correo confirmado' using errcode = '42501';
  end if;
  if business_id is null then
    if exists (select 1 from public.organization_members where user_id = customer_id) then
      raise exception 'Selecciona el negocio desde Mis aplicaciones' using errcode = '42501';
    end if;
    if clean_name is null or pg_catalog.char_length(clean_name) not between 2 and 100 then
      raise exception 'El nombre debe tener entre 2 y 100 caracteres' using errcode = '22023';
    end if;
    insert into public.organizations(name) values (clean_name) returning id into business_id;
    insert into public.organization_members(organization_id,user_id,role,active)
      values (business_id,customer_id,'owner',true);
    insert into public.organization_settings(organization_id) values (business_id)
      on conflict (organization_id) do nothing;
  end if;
  if not exists (select 1 from public.organization_members m where m.organization_id = business_id
      and m.user_id = customer_id and m.active and m.role = 'owner') then
    raise exception 'Solo el propietario puede guardar la solicitud' using errcode = '42501';
  end if;
  insert into public.subscription_requests(organization_id,product,plan,billing_period)
    values (business_id,requested_product,requested_plan,requested_period)
    on conflict (organization_id,product) do update set
      plan = excluded.plan, billing_period = excluded.billing_period, updated_at = pg_catalog.now();
  return business_id;
end;
$$;
revoke all on function public.save_subscription_request(text,text,text,uuid,text) from public, anon, authenticated;
grant execute on function public.save_subscription_request(text,text,text,uuid,text) to authenticated;
