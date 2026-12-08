alter table public.employees add column phone text check (phone is null or length(phone) <= 40);
grant insert(phone), update(phone) on public.employees to authenticated;
