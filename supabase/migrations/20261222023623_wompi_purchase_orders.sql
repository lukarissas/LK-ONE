create table public.wompi_purchase_orders (
  reference text primary key check (reference ~ '^lk(test|live)-[0-9a-f-]{36}$'),
  organization_id uuid not null references public.organizations(id),
  product text not null,
  plan text not null,
  billing_period text not null check (billing_period in ('monthly', 'annual')),
  amount_in_cents integer not null check (amount_in_cents > 0),
  created_at timestamptz not null default now(),
  transaction_id text unique,
  applied_at timestamptz,
  check ((transaction_id is null) = (applied_at is null)),
  check (
    (product = 'one' and plan in ('Starter', 'Professional', 'Enterprise')) or
    (product in ('pos', 'order') and plan in ('Basic', 'Professional', 'Business')) or
    (product = 'loyalty' and plan in ('Basic', 'Pro', 'Business'))
  )
);

alter table public.wompi_purchase_orders enable row level security;
revoke all on public.wompi_purchase_orders from public, anon, authenticated;
grant select, insert, update on public.wompi_purchase_orders to service_role;

create function public.apply_verified_wompi_purchase(
  purchase_reference text,
  verified_transaction_id text,
  verified_amount integer,
  verified_currency text,
  verified_status text
)
returns boolean
language plpgsql
security invoker
set search_path = ''
as $wompi$
declare
  purchase public.wompi_purchase_orders%rowtype;
  paid_duration interval;
begin
  if verified_status is distinct from 'APPROVED' or verified_currency is distinct from 'COP'
     or verified_transaction_id is null or verified_transaction_id !~ '^[A-Za-z0-9-]{1,100}$' then
    raise exception 'Expected a verified and approved COP transaction';
  end if;
  select * into purchase from public.wompi_purchase_orders
  where reference = purchase_reference for update;
  if not found or purchase.amount_in_cents is distinct from verified_amount then
    raise exception 'Payment does not match a stored purchase';
  end if;
  if purchase.applied_at is not null then
    if purchase.transaction_id is distinct from verified_transaction_id then
      raise exception 'Reference already applied to a different transaction';
    end if;
    return false;
  end if;
  paid_duration := case purchase.billing_period when 'annual' then interval '1 year' else interval '1 month' end;
  update public.wompi_purchase_orders
  set transaction_id = verified_transaction_id, applied_at = now()
  where reference = purchase_reference;

  insert into public.product_entitlements as current_entitlement
    (organization_id, product, state, starts_at, ends_at, loyalty_plan)
  values (purchase.organization_id, purchase.product, 'active', now(), now() + paid_duration,
    case when purchase.product = 'loyalty' then pg_catalog.lower(purchase.plan) end)
  on conflict (organization_id, product) do update set
    state = 'active',
    ends_at = greatest(current_entitlement.ends_at, now()) + paid_duration,
    loyalty_plan = excluded.loyalty_plan
  where current_entitlement.state <> 'active' or current_entitlement.ends_at is not null;
  return true;
end;
$wompi$;

revoke all on function public.apply_verified_wompi_purchase(text, text, integer, text, text) from public, anon, authenticated;
grant execute on function public.apply_verified_wompi_purchase(text, text, integer, text, text) to service_role;
