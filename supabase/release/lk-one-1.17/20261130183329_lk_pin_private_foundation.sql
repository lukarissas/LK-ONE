create table lk_private.employee_pin_credentials (
 organization_id uuid not null,
 user_id uuid not null,
 pin_hash text not null,
 failed_attempts integer not null default 0 check(failed_attempts between 0 and 5),
 locked_until timestamptz,
 updated_at timestamptz not null default now(),
 primary key(organization_id,user_id),
 foreign key(organization_id,user_id) references public.organization_members(organization_id,user_id) on delete cascade
);
alter table lk_private.employee_pin_credentials enable row level security;
revoke all on lk_private.employee_pin_credentials from public,anon,authenticated;
create table lk_private.employee_pin_audit (
 id uuid primary key default gen_random_uuid(),
 organization_id uuid not null,user_id uuid not null,
 event text not null check(event in ('assigned','revoked','failed','locked','verified')),
 created_at timestamptz not null default now()
);
alter table lk_private.employee_pin_audit enable row level security;
revoke all on lk_private.employee_pin_audit from public,anon,authenticated;
