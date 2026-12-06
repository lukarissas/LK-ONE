create function public.lk_reschedule_appointment(p_org uuid,p_branch uuid,p_id uuid,p_local_start timestamp)
returns uuid language plpgsql security invoker set search_path='' as $$
declare a public.appointments%rowtype; result uuid;
begin
 if not lk_private.has_role(p_org,array['owner','admin']::text[]) then raise exception 'No autorizado'; end if;
 perform pg_advisory_xact_lock(hashtextextended(p_branch::text,0));
 select * into a from public.appointments where id=p_id and organization_id=p_org and branch_id=p_branch and status in ('pending','confirmed') for update;
 if not found then raise exception 'Cita no disponible para reprogramar'; end if;
 update public.appointments set status='cancelled' where id=a.id;
 result:=public.lk_book_appointment(p_org,p_branch,a.customer_id,a.service_id,p_local_start);
 return result;
end $$;
revoke all on function public.lk_reschedule_appointment(uuid,uuid,uuid,timestamp) from public,anon;
grant execute on function public.lk_reschedule_appointment(uuid,uuid,uuid,timestamp) to authenticated;
