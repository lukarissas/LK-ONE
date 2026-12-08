-- Temporary administrative beta gate; original role policies remain intact.
create or replace function lk_private.has_role(org uuid, allowed text[]) returns boolean language sql stable security definer set search_path='' as $$
select exists(select 1 from public.organization_members m where m.organization_id=org and m.user_id=(select auth.uid()) and m.active and m.role=any(allowed) and m.role in ('owner','admin'))
$$;
-- Self-membership/profile policies intentionally retain access to own identity metadata.
