create index if not exists lk_pos_active_orders_by_branch
 on public.pos_orders (organization_id, branch_id, created_at desc)
 where status in ('Abierta','En preparación','Lista');
