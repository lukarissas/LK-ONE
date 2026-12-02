create function public.lk_book_waitlist(p_org uuid,p_branch uuid,p_id uuid,p_local_start timestamp) returns uuid language plpgsql security definer set search_path='' as $$
declare w public.appointment_waitlist%rowtype; a uuid;
begin
if not lk_private.has_role(p_org,array['owner','admin']::text[]) then raise exception 'No autorizado'; end if;
select * into w from public.appointment_waitlist where id=p_id and organization_id=p_org and branch_id=p_branch and status in ('waiting','offered') for update;
if not found then raise exception 'Solicitud no disponible'; end if;
a:=public.lk_book_appointment(p_org,p_branch,w.customer_id,w.service_id,p_local_start);
update public.appointment_waitlist set status='booked' where id=w.id;
return a;
end $$;
revoke all on function public.lk_book_waitlist(uuid,uuid,uuid,timestamp) from public,anon;
grant execute on function public.lk_book_waitlist(uuid,uuid,uuid,timestamp) to authenticated;
