create extension if not exists btree_gist with schema extensions;
alter table public.appointments add constraint lk_no_employee_overlap exclude using gist (employee_id with =, tstzrange(starts_at,ends_at,'[)') with &&) where (status in ('pending','confirmed'));
