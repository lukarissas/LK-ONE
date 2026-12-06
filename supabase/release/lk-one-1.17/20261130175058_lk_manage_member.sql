create function public.lk_manage_member(p_org uuid,p_user uuid,p_role text,p_active boolean) returns void language plpgsql security definer set search_path='' as $$
begin
 if auth.uid() is null or not lk_private.has_role(p_org,array['owner']::text[]) then raise exception 'No autorizado'; end if;
 if p_user=auth.uid() or p_role is null or p_active is null or p_role not in ('admin','reception','professional','cashier','warehouse','auditor') then raise exception 'Cambio no permitido'; end if;
 update public.organization_members set role=p_role,active=p_active where organization_id=p_org and user_id=p_user and role<>'owner';
 if not found then raise exception 'Cuenta no modificable'; end if;
end $$;
revoke all on function public.lk_manage_member(uuid,uuid,text,boolean) from public,anon;
grant execute on function public.lk_manage_member(uuid,uuid,text,boolean) to authenticated;
