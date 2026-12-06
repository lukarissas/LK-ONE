create or replace function public.lk_order_workspace(p_store uuid) returns jsonb
language sql stable security definer set search_path = '' as $$
  select case when lk_order_private.member(p_store) then jsonb_build_object(
    'locations',coalesce((select jsonb_agg(l order by l.name) from lk_order_private.locations l where l.store_id=p_store),'[]'::jsonb),
    'location_activity',coalesce((select jsonb_object_agg(a.location_id,a.open_count) from (
      select b.location_id,count(*) as open_count from lk_order_private.batches b
      join lk_order_private.locations l on l.id=b.location_id
      where l.store_id=p_store and exists(select 1 from lk_order_private.tickets t where t.batch_id=b.id and (t.status<3 or not t.paid))
      group by b.location_id
    ) a),'{}'::jsonb),
    'items',coalesce((select jsonb_agg(i order by i.merchant,i.name) from lk_order_private.items i where i.store_id=p_store),'[]'::jsonb),
    'tickets',coalesce((select jsonb_agg(to_jsonb(q) order by q.created_at desc) from (
      select t.id,t.merchant,t.lines,t.total,t.paid,t.status,l.name as location,l.id as location_id,b.created_at
      from lk_order_private.tickets t join lk_order_private.batches b on b.id=t.batch_id
      join lk_order_private.locations l on l.id=b.location_id where l.store_id=p_store
      order by b.created_at desc,t.id limit 100
    ) q),'[]'::jsonb)) end;
$$;

