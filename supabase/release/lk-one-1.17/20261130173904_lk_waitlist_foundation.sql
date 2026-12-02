create table public.appointment_waitlist(
 id uuid primary key default gen_random_uuid(),
 organization_id uuid not null, branch_id uuid not null,
 customer_id uuid not null, service_id uuid not null,
 preferred_date date not null,
 status text not null default 'waiting' check(status in ('waiting','offered','booked','cancelled')),
 created_at timestamptz not null default now(),
 foreign key(organization_id,branch_id,customer_id) references public.customers(organization_id,branch_id,id),
 foreign key(organization_id,branch_id,service_id) references public.services(organization_id,branch_id,id)
);
create unique index lk_waitlist_active_unique on public.appointment_waitlist(organization_id,branch_id,customer_id,service_id,preferred_date) where status in ('waiting','offered');
alter table public.appointment_waitlist enable row level security;
revoke all on public.appointment_waitlist from anon,authenticated;
grant select,insert(organization_id,branch_id,customer_id,service_id,preferred_date),update(status) on public.appointment_waitlist to authenticated;
create policy lk_waitlist_read on public.appointment_waitlist for select to authenticated using(lk_private.has_role(organization_id,array['owner','admin']::text[]));
create policy lk_waitlist_insert on public.appointment_waitlist for insert to authenticated with check(lk_private.has_role(organization_id,array['owner','admin']::text[]) and status='waiting');
create policy lk_waitlist_update on public.appointment_waitlist for update to authenticated using(lk_private.has_role(organization_id,array['owner','admin']::text[]) and status in ('waiting','offered')) with check(lk_private.has_role(organization_id,array['owner','admin']::text[]) and status in ('offered','cancelled'));
