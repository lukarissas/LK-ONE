create function public.lk_pin_login_check(p_org uuid,p_user uuid,p_pin text) returns boolean language plpgsql security definer set search_path='' as $$
begin
 if exists(select 1 from public.organization_members where user_id=p_user and active and (organization_id<>p_org or role not in ('professional','reception','cashier','warehouse'))) then return false; end if;
 return public.lk_verify_employee_pin(p_org,p_user,p_pin);
end $$;
revoke all on function public.lk_pin_login_check(uuid,uuid,text) from public,anon,authenticated;
grant execute on function public.lk_pin_login_check(uuid,uuid,text) to service_role;
