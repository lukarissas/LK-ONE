CREATE OR REPLACE FUNCTION public.lk_available_professionals(p_org uuid, p_branch uuid, p_customer uuid, p_service uuid, p_start timestamp with time zone)
 RETURNS TABLE(employee_id uuid, employee_name text, ends_at timestamp with time zone, daily_count bigint, weekly_count bigint)
 LANGUAGE sql
 STABLE
 SET search_path TO ''
AS $function$
with context as (
 select b.timezone tz,c.preferred_employee_id pref,p_start+make_interval(mins=>s.duration_minutes) finish
 from public.branches b join public.customers c on c.organization_id=b.organization_id and c.branch_id=b.id
 join public.services s on s.organization_id=b.organization_id and s.branch_id=b.id
 where b.organization_id=p_org and b.id=p_branch and c.id=p_customer and s.id=p_service and (lk_private.has_role(p_org,array['owner','admin']::text[]) or (lk_private.has_role(p_org,array['reception']::text[]) and exists(select 1 from public.branch_members bm where bm.organization_id=p_org and bm.branch_id=p_branch and bm.user_id=auth.uid()))) and p_start>=now()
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
$function$
;
CREATE OR REPLACE FUNCTION public.lk_book_appointment(p_org uuid, p_branch uuid, p_customer uuid, p_service uuid, p_local_start timestamp without time zone)
 RETURNS uuid
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$
declare t timestamptz; candidate record; result uuid;
begin
 if not (lk_private.has_role(p_org,array['owner','admin']::text[]) or (lk_private.has_role(p_org,array['reception']::text[]) and exists(select 1 from public.branch_members bm where bm.organization_id=p_org and bm.branch_id=p_branch and bm.user_id=auth.uid()))) then raise exception 'No autorizado'; end if;
 select p_local_start at time zone b.timezone into t from public.branches b where b.organization_id=p_org and b.id=p_branch;
 perform pg_advisory_xact_lock(hashtextextended(p_branch::text,0));
 select * into candidate from public.lk_available_professionals(p_org,p_branch,p_customer,p_service,t) limit 1;
 if not found then raise exception 'No hay profesional disponible'; end if;
 insert into public.appointments(organization_id,branch_id,customer_id,service_id,employee_id,starts_at,ends_at,status)
 values(p_org,p_branch,p_customer,p_service,candidate.employee_id,t,candidate.ends_at,'pending') returning id into result;
 return result;
end $function$
;
CREATE OR REPLACE FUNCTION public.lk_book_waitlist(p_org uuid, p_branch uuid, p_id uuid, p_local_start timestamp without time zone)
 RETURNS uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare w public.appointment_waitlist%rowtype; a uuid;
begin
if not (lk_private.has_role(p_org,array['owner','admin']::text[]) or (lk_private.has_role(p_org,array['reception']::text[]) and exists(select 1 from public.branch_members bm where bm.organization_id=p_org and bm.branch_id=p_branch and bm.user_id=auth.uid()))) then raise exception 'No autorizado'; end if;
select * into w from public.appointment_waitlist where id=p_id and organization_id=p_org and branch_id=p_branch and status in ('waiting','offered') for update;
if not found then raise exception 'Solicitud no disponible'; end if;
a:=public.lk_book_appointment(p_org,p_branch,w.customer_id,w.service_id,p_local_start);
update public.appointment_waitlist set status='booked' where id=w.id;
return a;
end $function$
;
CREATE OR REPLACE FUNCTION public.lk_reschedule_appointment(p_org uuid, p_branch uuid, p_id uuid, p_local_start timestamp without time zone)
 RETURNS uuid
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$
declare a public.appointments%rowtype; result uuid;
begin
 if not (lk_private.has_role(p_org,array['owner','admin']::text[]) or (lk_private.has_role(p_org,array['reception']::text[]) and exists(select 1 from public.branch_members bm where bm.organization_id=p_org and bm.branch_id=p_branch and bm.user_id=auth.uid()))) then raise exception 'No autorizado'; end if;
 perform pg_advisory_xact_lock(hashtextextended(p_branch::text,0));
 select * into a from public.appointments where id=p_id and organization_id=p_org and branch_id=p_branch and status in ('pending','confirmed') for update;
 if not found then raise exception 'Cita no disponible para reprogramar'; end if;
 update public.appointments set status='cancelled' where id=a.id;
 result:=public.lk_book_appointment(p_org,p_branch,a.customer_id,a.service_id,p_local_start);
 return result;
end $function$
;
create policy lk_reception_read on public.employee_services for select to authenticated using ((lk_private.has_role(employee_services.organization_id,array['reception']::text[]) and exists(select 1 from public.branch_members b where b.organization_id=employee_services.organization_id and b.branch_id=employee_services.branch_id and b.user_id=auth.uid())));
create policy lk_reception_read on public.employee_schedules for select to authenticated using ((lk_private.has_role(employee_schedules.organization_id,array['reception']::text[]) and exists(select 1 from public.branch_members b where b.organization_id=employee_schedules.organization_id and b.branch_id=employee_schedules.branch_id and b.user_id=auth.uid())));
create policy lk_reception_read on public.employee_time_off for select to authenticated using ((lk_private.has_role(employee_time_off.organization_id,array['reception']::text[]) and exists(select 1 from public.branch_members b where b.organization_id=employee_time_off.organization_id and b.branch_id=employee_time_off.branch_id and b.user_id=auth.uid())));
create policy lk_reception_insert on public.customers for insert to authenticated with check ((lk_private.has_role(customers.organization_id,array['reception']::text[]) and exists(select 1 from public.branch_members b where b.organization_id=customers.organization_id and b.branch_id=customers.branch_id and b.user_id=auth.uid())));
create policy lk_reception_update on public.customers for update to authenticated using ((lk_private.has_role(customers.organization_id,array['reception']::text[]) and exists(select 1 from public.branch_members b where b.organization_id=customers.organization_id and b.branch_id=customers.branch_id and b.user_id=auth.uid()))) with check ((lk_private.has_role(customers.organization_id,array['reception']::text[]) and exists(select 1 from public.branch_members b where b.organization_id=customers.organization_id and b.branch_id=customers.branch_id and b.user_id=auth.uid())));
create policy lk_reception_insert on public.appointments for insert to authenticated with check ((lk_private.has_role(appointments.organization_id,array['reception']::text[]) and exists(select 1 from public.branch_members b where b.organization_id=appointments.organization_id and b.branch_id=appointments.branch_id and b.user_id=auth.uid())) and status='pending' and exists(select 1 from public.lk_available_professionals(appointments.organization_id,appointments.branch_id,appointments.customer_id,appointments.service_id,appointments.starts_at) v where v.employee_id=appointments.employee_id and v.ends_at=appointments.ends_at));
create policy lk_reception_update on public.appointments for update to authenticated using ((lk_private.has_role(appointments.organization_id,array['reception']::text[]) and exists(select 1 from public.branch_members b where b.organization_id=appointments.organization_id and b.branch_id=appointments.branch_id and b.user_id=auth.uid())) and status in ('pending','confirmed')) with check ((lk_private.has_role(appointments.organization_id,array['reception']::text[]) and exists(select 1 from public.branch_members b where b.organization_id=appointments.organization_id and b.branch_id=appointments.branch_id and b.user_id=auth.uid())) and status in ('confirmed','completed','cancelled'));
create policy lk_reception_insert on public.appointment_waitlist for insert to authenticated with check ((lk_private.has_role(appointment_waitlist.organization_id,array['reception']::text[]) and exists(select 1 from public.branch_members b where b.organization_id=appointment_waitlist.organization_id and b.branch_id=appointment_waitlist.branch_id and b.user_id=auth.uid())) and status='waiting');
create policy lk_reception_update on public.appointment_waitlist for update to authenticated using ((lk_private.has_role(appointment_waitlist.organization_id,array['reception']::text[]) and exists(select 1 from public.branch_members b where b.organization_id=appointment_waitlist.organization_id and b.branch_id=appointment_waitlist.branch_id and b.user_id=auth.uid())) and status in ('waiting','offered')) with check ((lk_private.has_role(appointment_waitlist.organization_id,array['reception']::text[]) and exists(select 1 from public.branch_members b where b.organization_id=appointment_waitlist.organization_id and b.branch_id=appointment_waitlist.branch_id and b.user_id=auth.uid())) and status in ('offered','cancelled'));
