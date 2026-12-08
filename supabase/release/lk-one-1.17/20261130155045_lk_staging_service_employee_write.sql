grant insert (organization_id,branch_id,name,duration_minutes,price), update (name,duration_minutes,price) on public.services to authenticated;
create policy lk_services_insert on public.services for insert to authenticated with check (lk_private.has_role(organization_id,array['owner','admin']::text[]));
create policy lk_services_update on public.services for update to authenticated using (lk_private.has_role(organization_id,array['owner','admin']::text[])) with check (lk_private.has_role(organization_id,array['owner','admin']::text[]));
grant insert (organization_id,branch_id,name), update (name) on public.employees to authenticated;
create policy lk_employees_insert on public.employees for insert to authenticated with check (lk_private.has_role(organization_id,array['owner','admin']::text[]));
create policy lk_employees_update on public.employees for update to authenticated using (lk_private.has_role(organization_id,array['owner','admin']::text[])) with check (lk_private.has_role(organization_id,array['owner','admin']::text[]));
