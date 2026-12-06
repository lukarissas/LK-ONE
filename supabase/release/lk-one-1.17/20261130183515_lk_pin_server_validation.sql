create function public.lk_set_employee_pin(p_org uuid,p_user uuid,p_pin text) returns void language plpgsql security definer set search_path='' as $$
begin
 if auth.uid() is null or not lk_private.has_role(p_org,array['owner']::text[]) then raise exception 'No autorizado'; end if;
 if p_pin is null or p_pin !~ '^[0-9]{6}$' then raise exception 'PIN inválido'; end if;
 if not exists(select 1 from public.organization_members where organization_id=p_org and user_id=p_user and active and role in ('professional','reception','cashier','warehouse')) then raise exception 'Cuenta no elegible'; end if;
 insert into lk_private.employee_pin_credentials(organization_id,user_id,pin_hash) values(p_org,p_user,extensions.crypt(p_pin,extensions.gen_salt('bf',12))) on conflict(organization_id,user_id) do update set pin_hash=excluded.pin_hash,failed_attempts=0,locked_until=null,updated_at=now();
 insert into lk_private.employee_pin_audit(organization_id,user_id,event) values(p_org,p_user,'assigned');
end $$;
revoke all on function public.lk_set_employee_pin(uuid,uuid,text) from public,anon;
grant execute on function public.lk_set_employee_pin(uuid,uuid,text) to authenticated;
create function public.lk_verify_employee_pin(p_org uuid,p_user uuid,p_pin text) returns boolean language plpgsql security definer set search_path='' as $$
declare c lk_private.employee_pin_credentials%rowtype; n integer;
begin
 if p_pin is null or p_pin !~ '^[0-9]{6}$' then return false; end if;
 select * into c from lk_private.employee_pin_credentials where organization_id=p_org and user_id=p_user for update;
 if not found then return false; end if;
 if c.locked_until>now() then return false; end if;
 if not exists(select 1 from public.organization_members where organization_id=p_org and user_id=p_user and active and role in ('professional','reception','cashier','warehouse')) then return false; end if;
 if extensions.crypt(p_pin,c.pin_hash)=c.pin_hash then
 update lk_private.employee_pin_credentials set failed_attempts=0,locked_until=null where organization_id=p_org and user_id=p_user;
 insert into lk_private.employee_pin_audit(organization_id,user_id,event) values(p_org,p_user,'verified'); return true;
 end if;
 n:=case when c.locked_until is not null then 1 else c.failed_attempts+1 end;
 update lk_private.employee_pin_credentials set failed_attempts=n,locked_until=case when n>=5 then now()+interval '15 minutes' else null end where organization_id=p_org and user_id=p_user;
 insert into lk_private.employee_pin_audit(organization_id,user_id,event) values(p_org,p_user,case when n>=5 then 'locked' else 'failed' end);
 return false;
end $$;
revoke all on function public.lk_verify_employee_pin(uuid,uuid,text) from public,anon,authenticated;
grant execute on function public.lk_verify_employee_pin(uuid,uuid,text) to service_role;
