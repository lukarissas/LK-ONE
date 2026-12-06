create function public.lk_assign_employee_access(p_org uuid,p_branch uuid,p_employee uuid,p_user uuid) returns void language plpgsql security definer set search_path='' as $$
begin
 if auth.uid() is null or not lk_private.has_role(p_org,array['owner']::text[]) then raise exception 'No autorizado'; end if;
 perform pg_advisory_xact_lock(hashtextextended(p_org::text,0));
 if not exists(select 1 from public.organization_members where organization_id=p_org and user_id=p_user and active and role in ('professional','reception','cashier','warehouse')) then raise exception 'Cuenta de empleado no válida'; end if;
 if not exists(select 1 from public.employees where organization_id=p_org and branch_id=p_branch and id=p_employee and (user_id is null or user_id=p_user)) then raise exception 'Empleado no disponible'; end if;
 if exists(select 1 from public.employees where organization_id=p_org and branch_id=p_branch and user_id=p_user and id<>p_employee) then raise exception 'Cuenta ya vinculada en esta sucursal'; end if;
 insert into public.branch_members(organization_id,branch_id,user_id) values(p_org,p_branch,p_user) on conflict do nothing;
 update public.employees set user_id=p_user where organization_id=p_org and branch_id=p_branch and id=p_employee;
end $$;
revoke all on function public.lk_assign_employee_access(uuid,uuid,uuid,uuid) from public,anon;
grant execute on function public.lk_assign_employee_access(uuid,uuid,uuid,uuid) to authenticated;
