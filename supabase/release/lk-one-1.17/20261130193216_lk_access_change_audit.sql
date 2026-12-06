create table lk_private.access_change_audit (
 id uuid primary key default gen_random_uuid(),
 actor_id uuid,
 organization_id uuid not null,
 target_user_id uuid,
 entity text not null,
 operation text not null,
 old_state jsonb,
 new_state jsonb,
 created_at timestamptz not null default now()
);
alter table lk_private.access_change_audit enable row level security;
revoke all on lk_private.access_change_audit from public,anon,authenticated;
create function lk_private.audit_access_change() returns trigger language plpgsql security definer set search_path='' as $$
begin
 if tg_table_name='organization_members' then
 if old.role is distinct from new.role or old.active is distinct from new.active then
 insert into lk_private.access_change_audit(actor_id,organization_id,target_user_id,entity,operation,old_state,new_state) values(auth.uid(),new.organization_id,new.user_id,tg_table_name,tg_op,jsonb_build_object('role',old.role,'active',old.active),jsonb_build_object('role',new.role,'active',new.active));
 end if;
 elsif tg_table_name='employees' and old.user_id is distinct from new.user_id then
 insert into lk_private.access_change_audit(actor_id,organization_id,target_user_id,entity,operation,old_state,new_state) values(auth.uid(),new.organization_id,new.user_id,tg_table_name,tg_op,jsonb_build_object('user_id',old.user_id),jsonb_build_object('user_id',new.user_id,'employee_id',new.id,'branch_id',new.branch_id));
 end if;
 return new;
end $$;
revoke all on function lk_private.audit_access_change() from public,anon,authenticated;
create trigger lk_audit_member_change after update of role,active on public.organization_members for each row execute function lk_private.audit_access_change();
create trigger lk_audit_employee_link after update of user_id on public.employees for each row execute function lk_private.audit_access_change();
