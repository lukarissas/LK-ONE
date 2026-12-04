create or replace function public.lk_pin_request_allowed() returns boolean language plpgsql security definer set search_path='' as $$
declare n integer;
begin
delete from lk_private.pin_request_limits where bucket < now()-interval '24 hours';
insert into lk_private.pin_request_limits(bucket,attempts) values(date_trunc('minute',now()),1) on conflict(bucket) do update set attempts=lk_private.pin_request_limits.attempts+1 where lk_private.pin_request_limits.attempts<60 returning attempts into n;
return n is not null;
end $$;
revoke all on function public.lk_pin_request_allowed() from public,anon,authenticated;
grant execute on function public.lk_pin_request_allowed() to service_role;
