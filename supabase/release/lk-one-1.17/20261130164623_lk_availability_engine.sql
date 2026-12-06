create function public.lk_available_professionals(p_org uuid,p_branch uuid,p_customer uuid,p_service uuid,p_start timestamptz)
returns table(employee_id uuid, employee_name text, ends_at timestamptz, daily_count bigint, weekly_count bigint)
language sql stable security invoker set search_path='' as $$
with context as (
 select b.timezone tz,c.preferred_employee_id pref,p_start+make_interval(mins=>s.duration_minutes) finish
 from public.branches b join public.customers c on c.organization_id=b.organization_id and c.branch_id=b.id
 join public.services s on s.organization_id=b.organization_id and s.branch_id=b.id
 where b.organization_id=p_org and b.id=p_branch and c.id=p_customer and s.id=p_service and lk_private.has_role(p_org,array['owner','admin']::text[]) and p_start>=now()
), local_times as (
 select *,p_start at time zone tz local_start,finish at time zone tz local_end from context
)
select e.id,e.name,x.finish,
 count(a.id) filter(where (a.starts_at at time zone x.tz)::date=x.local_start::date),
 count(a.id) filter(where date_trunc('week',a.starts_at at time zone x.tz)=date_trunc('week',x.local_start))
from local_times x join public.employees e on e.organization_id=p_org and e.branch_id=p_branch
left join public.appointments a on a.employee_id=e.id and a.organization_id=p_org and a.branch_id=p_branch and a.status in ('pending','confirmed','completed')
where (x.pref is null or e.id=x.pref)
and exists(select 1 from public.employee_services es where es.organization_id=p_org and es.branch_id=p_branch and es.employee_id=e.id and es.service_id=p_service)
and x.local_start::date=x.local_end::date
and exists(select 1 from public.employee_schedules h where h.organization_id=p_org and h.branch_id=p_branch and h.employee_id=e.id and h.weekday=extract(dow from x.local_start) and h.starts_at<=x.local_start::time and h.ends_at>=x.local_end::time)
and not exists(select 1 from public.employee_time_off t where t.organization_id=p_org and t.branch_id=p_branch and t.employee_id=e.id and t.starts_at<x.finish and t.ends_at>p_start)
and not exists(select 1 from public.appointments z where z.organization_id=p_org and z.branch_id=p_branch and z.employee_id=e.id and z.status in ('pending','confirmed') and z.starts_at<x.finish and z.ends_at>p_start)
group by e.id,e.name,x.finish,x.tz,x.local_start
order by 4,5,e.id;
$$;
revoke all on function public.lk_available_professionals(uuid,uuid,uuid,uuid,timestamptz) from public,anon;
grant execute on function public.lk_available_professionals(uuid,uuid,uuid,uuid,timestamptz) to authenticated;
