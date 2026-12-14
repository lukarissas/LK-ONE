create table public.customer_trial_registrations (
  user_id uuid primary key references auth.users(id) on delete cascade,
  organization_id uuid unique references public.organizations(id) on delete set null
);

alter table public.customer_trial_registrations enable row level security;
revoke all on public.customer_trial_registrations from public, anon, authenticated;

create function public.create_customer_trial(business_name text)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  customer_id uuid := auth.uid();
  trial_org uuid;
  confirmed_at timestamptz;
  clean_name text := pg_catalog.btrim(business_name);
  trial_start timestamptz := pg_catalog.now();
begin
  select email_confirmed_at into confirmed_at
  from auth.users
  where id = customer_id
  for update;

  if confirmed_at is null or (auth.jwt()->>'is_anonymous')::boolean is true then
    raise exception 'Se requiere un correo confirmado' using errcode = '42501';
  end if;

  select organization_id into trial_org
  from public.customer_trial_registrations where user_id = customer_id;

  if found then
    if trial_org is null or not exists (
      select 1 from public.organization_members m
      where m.organization_id = trial_org and m.user_id = customer_id and m.active
    ) then
      raise exception 'La prueba ya fue utilizada' using errcode = '42501';
    end if;
    return trial_org;
  end if;

  if exists (select 1 from public.organization_members m where m.user_id = customer_id) then
    raise exception 'La cuenta ya está asociada con un negocio' using errcode = '42501';
  end if;

  if clean_name is null or pg_catalog.char_length(clean_name) not between 2 and 100 then
    raise exception 'El nombre debe tener entre 2 y 100 caracteres' using errcode = '22023';
  end if;

  insert into public.organizations(name) values (clean_name) returning id into trial_org;
  insert into public.organization_members(organization_id, user_id, role, active)
    values (trial_org, customer_id, 'owner', true);
  insert into public.organization_settings(organization_id) values (trial_org)
    on conflict (organization_id) do nothing;
  insert into public.product_entitlements(organization_id, product, state, starts_at, ends_at)
    values (trial_org, 'one', 'trial', trial_start, trial_start + interval '168 hours');
  insert into public.customer_trial_registrations(user_id, organization_id) values (customer_id, trial_org);
  return trial_org;
end;
$$;

revoke all on function public.create_customer_trial(text) from public, anon, authenticated;
grant execute on function public.create_customer_trial(text) to authenticated;
