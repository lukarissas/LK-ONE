-- Pending review. Run only in independently verified staging. No automatic deployment.
begin;
alter table public.customers enable row level security;
alter table public.customers add column document text;
alter table public.customers add constraint lk_crm_name_nonempty check (length(btrim(name)) between 1 and 200);
create unique index lk_crm_document_unique on public.customers (organization_id, lower(btrim(document))) where nullif(btrim(document),'') is not null;
grant insert (organization_id,branch_id,name,email,phone,document), update (name,email,phone,document) on public.customers to authenticated;
create policy lk_crm_insert on public.customers for insert to authenticated with check (lk_private.has_role(organization_id,array['owner','admin']::text[]));
create policy lk_crm_update on public.customers for update to authenticated using (lk_private.has_role(organization_id,array['owner','admin']::text[])) with check (lk_private.has_role(organization_id,array['owner','admin']::text[]));
commit;
