create function public.platform_admin_overview(period_days integer default 30)
returns jsonb
language plpgsql stable security definer set search_path = ''
as $$
declare
  as_of timestamptz := now();
  period_start timestamptz;
  today date := (as_of at time zone 'UTC')::date;
  overview jsonb;
begin
  if (auth.jwt()->>'is_anonymous')::boolean is true or not exists (
    select 1 from public.platform_admins as a where a.user_id = auth.uid()
  ) then
    raise exception 'Se requiere acceso de administración de Lukaris' using errcode = '42501';
  end if;
  if period_days is null or period_days not in (7, 30, 90) then
    raise exception 'Periodo no válido' using errcode = '22023';
  end if;

  period_start := ((today - (period_days - 1))::timestamp at time zone 'UTC');

  with events as (
    select organization_id, created_at, 'appointments' as kind
    from public.appointments where created_at between period_start and as_of
    union all
    select organization_id, created_at, 'sales'
    from public.sales where created_at between period_start and as_of
    union all
    select organization_id, created_at, 'pos'
    from public.pos_orders where created_at between period_start and as_of
  ), by_business as (
    select o.id, o.name, count(*) filter (where kind = 'appointments') as appointments,
      count(*) filter (where kind = 'sales') as sales,
      count(*) filter (where kind = 'pos') as pos, max(e.created_at) as last_activity
    from events e join public.organizations o on o.id = e.organization_id
    group by o.id, o.name
  ), daily_counts as (
    select (e.created_at at time zone 'UTC')::date as day, count(*) as total
    from events e group by 1
  ), access as (
    select e.*, e.starts_at <= as_of and (e.ends_at is null or e.ends_at > as_of) as current_window
    from public.product_entitlements e
  ), product_counts as (
    select p.product,
      count(*) filter (where a.state = 'active' and a.current_window) as active,
      count(*) filter (where a.state = 'trial' and a.current_window) as trial,
      count(*) filter (where a.state = 'trial' and a.current_window and a.ends_at <= as_of + interval '7 days') as trials_ending
    from unnest(array['one', 'pos', 'order', 'loyalty', 'commerce']) as p(product)
    left join access a on a.product = p.product
    group by p.product
  )
  select jsonb_build_object(
    'businesses', (select count(*) from public.organizations),
    'new_businesses', (select count(*) from public.organizations where created_at between period_start and as_of),
    'businesses_with_activity', (select count(*) from by_business),
    'businesses_with_access', (select count(distinct organization_id) from access where current_window and state in ('active', 'trial')),
    'activities', (select jsonb_build_object(
      'appointments', count(*) filter (where kind = 'appointments'),
      'sales', count(*) filter (where kind = 'sales'),
      'pos', count(*) filter (where kind = 'pos')
    ) from events),
    'loyalty_movements', (select count(*) from public.loyalty_movements where created_at between period_start and as_of),
    'products', (select jsonb_object_agg(p.product, jsonb_build_object(
      'active', p.active, 'trial', p.trial, 'trials_ending', p.trials_ending,
      'requests', (select count(*) from public.subscription_requests r
        where r.product = p.product and r.updated_at between period_start and as_of)
    )) from product_counts p),
    'daily', (select jsonb_agg(jsonb_build_object('day', today - (period_days - 1 - n),
      'total', coalesce(d.total, 0)) order by n)
      from generate_series(0, period_days - 1) as g(n)
      left join daily_counts d on d.day = today - (period_days - 1 - n)),
    'recent_businesses', (select coalesce(jsonb_agg(to_jsonb(b) order by b.last_activity desc, b.id), '[]'::jsonb)
      from (select * from by_business order by last_activity desc, id limit 20) b)
  ) into overview;

  return overview;
end;
$$;

revoke all on function public.platform_admin_overview(integer) from public, anon, authenticated;
grant execute on function public.platform_admin_overview(integer) to authenticated;
