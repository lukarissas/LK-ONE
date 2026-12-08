create table public.lk_user_preferences (
 organization_id uuid not null references public.organizations(id) on delete cascade,
 user_id uuid not null references auth.users(id) on delete cascade,
 appearance jsonb not null default '{}'::jsonb check(jsonb_typeof(appearance)='object'),
 primary key(organization_id,user_id)
);
alter table public.lk_user_preferences enable row level security;
revoke all on public.lk_user_preferences from anon,authenticated;
grant select,insert,update on public.lk_user_preferences to authenticated;
create policy own_preferences on public.lk_user_preferences for all to authenticated
using (user_id=(select auth.uid()) and exists(select 1 from public.organization_members m where m.organization_id=lk_user_preferences.organization_id and m.user_id=(select auth.uid()) and m.active))
with check (user_id=(select auth.uid()) and exists(select 1 from public.organization_members m where m.organization_id=lk_user_preferences.organization_id and m.user_id=(select auth.uid()) and m.active));
create table public.lk_automation_settings (
 organization_id uuid primary key references public.organizations(id) on delete cascade,
 rules jsonb not null default '{}'::jsonb check(jsonb_typeof(rules)='object')
);
alter table public.lk_automation_settings enable row level security;
revoke all on public.lk_automation_settings from anon,authenticated;
grant select,insert,update on public.lk_automation_settings to authenticated;
create policy admin_rules on public.lk_automation_settings for all to authenticated
using (lk_private.has_role(organization_id,array['owner','admin']))
with check (lk_private.has_role(organization_id,array['owner','admin']));
alter table public.customers add column if not exists birthday date;
