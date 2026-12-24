create or replace function public.lk_set_employee_pin(p_org uuid,p_user uuid,p_pin text)
returns void language plpgsql security definer set search_path='' as $$
begin
 if not lk_private.has_role(p_org,array['owner','admin']) then raise exception 'No autorizado'; end if;
 if p_pin is null or p_pin !~ '^[0-9]{6}$' then raise exception 'PIN inválido'; end if;
 if not lk_private.pin_account_eligible(p_org,p_user) then raise exception 'Vincula una cuenta elegible antes de asignar el PIN'; end if;
 insert into lk_private.employee_pin_credentials(organization_id,user_id,pin_hash)
 values(p_org,p_user,extensions.crypt(p_pin,extensions.gen_salt('bf',12)))
 on conflict(organization_id,user_id) do update set pin_hash=excluded.pin_hash,failed_attempts=0,locked_until=null,updated_at=now();
 insert into lk_private.employee_pin_audit(organization_id,user_id,event) values(p_org,p_user,'assigned');
end $$;

create or replace function public.lk_revoke_employee_pin(p_org uuid,p_user uuid)
returns void language plpgsql security definer set search_path='' as $$
begin
 if not lk_private.has_role(p_org,array['owner','admin']) then raise exception 'No autorizado'; end if;
 if not exists(select 1 from public.organization_members where organization_id=p_org and user_id=p_user and role in ('professional','reception')) then raise exception 'Cuenta no elegible'; end if;
 delete from lk_private.employee_pin_credentials where organization_id=p_org and user_id=p_user;
 if found then insert into lk_private.employee_pin_audit(organization_id,user_id,event) values(p_org,p_user,'revoked'); end if;
end $$;

create function public.lk_create_staff_access(p_org uuid,p_employee uuid,p_user uuid,p_role text,p_pin text)
returns void language plpgsql security definer set search_path='' as $$
declare branch uuid;
begin
 if not lk_private.has_role(p_org,array['owner','admin']) then raise exception 'No autorizado'; end if;
 if p_role is null or p_role not in ('professional','reception') then raise exception 'Rol no permitido'; end if;
 if not exists(select 1 from auth.users u where u.id=p_user
   and u.raw_app_meta_data->>'lk_created_by'=auth.uid()::text
   and u.raw_app_meta_data->>'lk_org'=p_org::text
   and u.raw_app_meta_data->>'lk_employee'=p_employee::text)
 then raise exception 'Cuenta no autorizada'; end if;
 select branch_id into branch from public.employees
 where organization_id=p_org and id=p_employee and user_id is null for update;
 if branch is null then raise exception 'El empleado ya tiene acceso o no existe'; end if;
 insert into public.organization_members(organization_id,user_id,role,active) values(p_org,p_user,p_role,true);
 insert into public.branch_members(organization_id,branch_id,user_id) values(p_org,branch,p_user);
 update public.employees set user_id=p_user where organization_id=p_org and id=p_employee;
 perform public.lk_set_employee_pin(p_org,p_user,p_pin);
end $$;
revoke all on function public.lk_create_staff_access(uuid,uuid,uuid,text,text) from public,anon;
grant execute on function public.lk_create_staff_access(uuid,uuid,uuid,text,text) to authenticated;
