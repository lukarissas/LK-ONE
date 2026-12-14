-- Non-destructive rollback: preserve documents and records. Disable writes.
begin;
drop policy if exists lk_crm_insert on public.customers;
drop policy if exists lk_crm_update on public.customers;
revoke insert (organization_id,branch_id,name,email,phone,document), update (name,email,phone,document) on public.customers from authenticated;
commit;
