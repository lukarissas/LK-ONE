create function public.lk_book_appointment(p_org uuid,p_branch uuid,p_customer uuid,p_service uuid,p_local_start timestamp)
returns uuid language plpgsql security invoker set search_path='' as $$
declare t timestamptz; candidate record; result uuid;
begin
 if not lk_private.has_role(p_org,array['owner','admin']::text[]) then raise exception 'No autorizado'; end if;
 select p_local_start at time zone b.timezone into t from public.branches b where b.organization_id=p_org and b.id=p_branch;
 perform pg_advisory_xact_lock(hashtextextended(p_branch::text,0));
 select * into candidate from public.lk_available_professionals(p_org,p_branch,p_customer,p_service,t) limit 1;
 if not found then raise exception 'No hay profesional disponible'; end if;
 insert into public.appointments(organization_id,branch_id,customer_id,service_id,employee_id,starts_at,ends_at,status)
 values(p_org,p_branch,p_customer,p_service,candidate.employee_id,t,candidate.ends_at,'pending') returning id into result;
 return result;
end $$;
revoke all on function public.lk_book_appointment(uuid,uuid,uuid,uuid,timestamp) from public,anon;
grant execute on function public.lk_book_appointment(uuid,uuid,uuid,uuid,timestamp) to authenticated;
grant insert(organization_id,branch_id,customer_id,service_id,employee_id,starts_at,ends_at,status) on public.appointments to authenticated;
create policy lk_book_validated on public.appointments for insert to authenticated with check (lk_private.has_role(organization_id,array['owner','admin']::text[]) and status='pending' and exists(select 1 from public.lk_available_professionals(organization_id,branch_id,customer_id,service_id,starts_at) v where v.employee_id=appointments.employee_id and v.ends_at=appointments.ends_at));
