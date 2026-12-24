-- Apply after pin_server_validation and pin_login_eligibility.
alter table lk_private.employee_pin_credentials
  add column generation uuid not null default gen_random_uuid();

create function lk_private.rotate_pin_generation() returns trigger
language plpgsql set search_path = '' as $$
begin
  new.generation := gen_random_uuid();
  return new;
end;
$$;
create trigger lk_rotate_pin_generation before update of pin_hash
on lk_private.employee_pin_credentials for each row
execute function lk_private.rotate_pin_generation();

create table lk_private.employee_pin_sessions (
  session_id uuid primary key references auth.sessions(id) on delete cascade,
  organization_id uuid not null,
  user_id uuid not null,
  credential_generation uuid not null,
  member_role text not null check (member_role in ('professional', 'reception')),
  expires_at timestamptz not null default (now() + interval '8 hours')
);
alter table lk_private.employee_pin_sessions enable row level security;
revoke all on lk_private.employee_pin_sessions from public, anon, authenticated;

create function lk_private.pin_account_eligible(p_org uuid, p_user uuid)
returns boolean language sql stable set search_path = '' as $$
  select exists (
    select 1 from public.organization_members m
    where m.organization_id = p_org and m.user_id = p_user and m.active
      and m.role in ('professional', 'reception')
      and exists (
        select 1 from public.branch_members b
        where b.organization_id = p_org and b.user_id = p_user
          and (m.role = 'reception' or exists (
            select 1 from public.employees e
            where e.organization_id = p_org and e.branch_id = b.branch_id
              and e.user_id = p_user
          ))
      )
  ) and not exists (
    select 1 from public.organization_members m
    where m.user_id = p_user and m.active and m.organization_id <> p_org
  );
$$;
revoke all on function lk_private.pin_account_eligible(uuid,uuid) from public, anon, authenticated;

create function public.lk_pin_authenticate(p_org uuid, p_user uuid, p_pin text)
returns uuid language plpgsql security definer set search_path = '' as $$
declare generation_id uuid;
begin
  if not lk_private.pin_account_eligible(p_org, p_user) then return null; end if;
  select generation into generation_id from lk_private.employee_pin_credentials
  where organization_id = p_org and user_id = p_user for update;
  if generation_id is null or not public.lk_pin_login_check(p_org, p_user, p_pin)
  then return null; end if;
  return generation_id;
end;
$$;

create function public.lk_register_pin_session(
  p_org uuid, p_user uuid, p_generation uuid, p_session uuid
) returns boolean language plpgsql security definer set search_path = '' as $$
begin
  if not lk_private.pin_account_eligible(p_org, p_user) then return false; end if;
  insert into lk_private.employee_pin_sessions
    (session_id, organization_id, user_id, credential_generation, member_role)
  select s.id, p_org, p_user, c.generation, m.role
  from auth.sessions s
  join lk_private.employee_pin_credentials c
    on c.organization_id = p_org and c.user_id = p_user and c.generation = p_generation
  join public.organization_members m
    on m.organization_id = p_org and m.user_id = p_user and m.active
  where s.id = p_session and s.user_id = p_user
  on conflict (session_id) do nothing;
  return found;
end;
$$;
revoke all on function public.lk_pin_authenticate(uuid,uuid,text) from public, anon, authenticated;
revoke all on function public.lk_register_pin_session(uuid,uuid,uuid,uuid) from public, anon, authenticated;
grant execute on function public.lk_pin_authenticate(uuid,uuid,text) to service_role;
grant execute on function public.lk_register_pin_session(uuid,uuid,uuid,uuid) to service_role;

-- Reset credentials whenever a membership changes role or active status.
create function lk_private.invalidate_pin_on_membership_change() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  delete from lk_private.employee_pin_credentials
  where organization_id = old.organization_id and user_id = old.user_id;
  return new;
end;
$$;
create trigger lk_invalidate_pin_on_membership_change
after update of role, active on public.organization_members for each row
when (old.role is distinct from new.role or old.active is distinct from new.active)
execute function lk_private.invalidate_pin_on_membership_change();

create or replace function lk_private.has_role(org uuid, allowed text[])
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.organization_members m
    join auth.sessions a
      on a.id = (auth.jwt()->>'session_id')::uuid and a.user_id = m.user_id
    left join lk_private.employee_pin_sessions s on s.session_id = a.id
    where m.organization_id = org and m.user_id = auth.uid() and m.active
      and m.role = any(allowed) and (
        (m.role in ('owner', 'admin') and s.session_id is null)
        or (
          m.role in ('professional', 'reception') and s.organization_id = org
          and s.user_id = m.user_id and s.member_role = m.role and s.expires_at > now()
          and lk_private.pin_account_eligible(org, m.user_id)
          and exists (
            select 1 from lk_private.employee_pin_credentials c
            where c.organization_id = org and c.user_id = m.user_id
              and c.generation = s.credential_generation
          )
        )
      )
  );
$$;
