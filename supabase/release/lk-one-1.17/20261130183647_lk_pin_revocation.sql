create function public.lk_revoke_employee_pin(p_org uuid,p_user uuid) returns void language plpgsql security definer set search_path='' as $$
begin
 if auth.uid() is null or not lk_private.has_role(p_org,array['owner']::text[]) then raise exception 'No autorizado'; end if;
 delete from lk_private.employee_pin_credentials where organization_id=p_org and user_id=p_user;
 if found then insert into lk_private.employee_pin_audit(organization_id,user_id,event) values(p_org,p_user,'revoked'); end if;
end $$;
revoke all on function public.lk_revoke_employee_pin(uuid,uuid) from public,anon;
grant execute on function public.lk_revoke_employee_pin(uuid,uuid) to authenticated;
