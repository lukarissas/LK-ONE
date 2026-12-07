-- Apply after the LK ONE appointments schema is installed.
-- Applied in staging as Supabase migration 20261207193211.
set local lock_timeout = '2s';
create index appointments_organization_starts_at_idx
  on public.appointments (organization_id, starts_at);
