create table public.pos_tables (
 id uuid primary key default gen_random_uuid(), organization_id uuid not null, branch_id uuid not null,
 name text not null check(length(btrim(name)) between 1 and 80),
 unique(organization_id,branch_id,id), unique(branch_id,name),
 foreign key(organization_id,branch_id) references public.branches(organization_id,id)
);
create table public.pos_orders (
 id uuid primary key default gen_random_uuid(), organization_id uuid not null, branch_id uuid not null,
 table_id uuid, sale_id uuid unique, created_at timestamptz not null default now(),
 channel text not null check (channel in ('Mesa','Para llevar','Domicilio')),
 status text not null default 'Abierta' check(status in ('Abierta','En preparación','Lista','Cerrada','Cancelada')),
 check ((channel='Mesa')=(table_id is not null)),
 unique(organization_id,branch_id,id),
 foreign key(organization_id,branch_id) references public.branches(organization_id,id),
 foreign key(organization_id,branch_id,table_id) references public.pos_tables(organization_id,branch_id,id),
 foreign key(organization_id,branch_id,sale_id) references public.sales(organization_id,branch_id,id)
);
create unique index lk_pos_open_table on public.pos_orders(table_id)
 where status in ('Abierta','En preparación','Lista');
create table public.pos_lines (
 organization_id uuid not null, branch_id uuid not null, order_id uuid not null, product_id uuid not null,
 units integer not null check(units between 1 and 999), price numeric(14,2) not null check(price>=0),
 primary key(order_id,product_id),
 foreign key(organization_id,branch_id,order_id) references public.pos_orders(organization_id,branch_id,id),
 foreign key(organization_id,branch_id,product_id) references public.products(organization_id,branch_id,id)
);
do $$
declare name text;
begin
 foreach name in array array['pos_tables','pos_orders','pos_lines'] loop
  execute format('alter table public.%I enable row level security',name);
  execute format('revoke all on public.%I from public, anon, authenticated',name);
  execute format('grant select on public.%I to authenticated',name);
  execute format('create policy lk_pos_admin_read on public.%I for select to authenticated using (lk_private.has_role(organization_id,array[''owner'',''admin'']))',name);
 end loop;
end $$;
grant insert(organization_id,branch_id,name) on public.pos_tables to authenticated;
create policy lk_pos_table_insert on public.pos_tables for insert to authenticated
 with check (lk_private.has_role(organization_id,array['owner','admin']));

create function public.lk_open_pos_order(p_org uuid,p_branch uuid,p_channel text,p_table uuid)
returns uuid language plpgsql security definer set search_path='' as $$
declare result uuid;
begin
 if not lk_private.has_role(p_org,array['owner','admin']) then raise exception 'No autorizado'; end if;
 insert into public.pos_orders(organization_id,branch_id,channel,table_id)
 values(p_org,p_branch,p_channel,p_table) returning id into result;
 return result;
exception when unique_violation then raise exception 'La mesa ya tiene una cuenta abierta';
end $$;

create function public.lk_set_pos_line(p_org uuid,p_branch uuid,p_order uuid,p_product uuid,p_units integer)
returns void language plpgsql security definer set search_path='' as $$
declare product_price numeric;
begin
 if not lk_private.has_role(p_org,array['owner','admin']) then raise exception 'No autorizado'; end if;
 if p_units is null or p_units not between 0 and 999 then raise exception 'Cantidad inválida'; end if;
 perform 1 from public.pos_orders where organization_id=p_org and branch_id=p_branch and id=p_order and status='Abierta' for update;
 if not found then raise exception 'La cuenta ya no admite cambios'; end if;
 if p_units=0 then
   delete from public.pos_lines where order_id=p_order and product_id=p_product;
   return;
 end if;
 select round(price,2) into product_price from public.products where organization_id=p_org and branch_id=p_branch and id=p_product;
 if not found then raise exception 'Producto no disponible'; end if;
 insert into public.pos_lines(organization_id,branch_id,order_id,product_id,units,price)
 values(p_org,p_branch,p_order,p_product,p_units,product_price)
 on conflict(order_id,product_id) do update set units=excluded.units;
end $$;

create function public.lk_advance_pos_order(p_org uuid,p_branch uuid,p_order uuid,p_status text)
returns void language plpgsql security definer set search_path='' as $$
declare previous text;
begin
 if not lk_private.has_role(p_org,array['owner','admin']) then raise exception 'No autorizado'; end if;
 select status into previous from public.pos_orders where organization_id=p_org and branch_id=p_branch and id=p_order for update;
 if not found then raise exception 'Cuenta no disponible'; end if;
 if (previous='Abierta' and p_status='En preparación' and exists(select 1 from public.pos_lines where order_id=p_order))
 or (previous='En preparación' and p_status='Lista')
 or (previous in ('Abierta','En preparación','Lista') and p_status='Cancelada')
 then update public.pos_orders set status=p_status where id=p_order;
 else raise exception 'Cambio de estado inválido'; end if;
end $$;

create function public.lk_checkout_pos(p_org uuid,p_branch uuid,p_order uuid,p_method text,p_session uuid)
returns uuid language plpgsql security definer set search_path='' as $$
declare ord public.pos_orders%rowtype; item record; total_amount numeric; result uuid;
begin
 if not lk_private.has_role(p_org,array['owner','admin']) then raise exception 'No autorizado'; end if;
 select * into ord from public.pos_orders where organization_id=p_org and branch_id=p_branch and id=p_order for update;
 if not found then raise exception 'Cuenta no disponible'; end if;
 if ord.status='Cerrada' then return ord.sale_id; end if;
 if ord.status<>'Lista' then raise exception 'Marca la cuenta como lista antes de cobrar'; end if;
 select sum(units*price) into total_amount from public.pos_lines where order_id=p_order;
 if total_amount is null or total_amount<=0 then raise exception 'Total inválido'; end if;
 for item in select product_id,units from public.pos_lines where order_id=p_order order by product_id loop
   perform public.lk_move_stock(p_org,p_branch,item.product_id,'Salida',item.units,'Venta LK POS · '||p_order);
 end loop;
 result:=public.lk_create_sale(p_org,p_branch,null,'Cuenta LK POS · '||p_order,null,null,total_amount,total_amount,p_method,p_session);
 update public.pos_orders set status='Cerrada',sale_id=result where id=p_order;
 return result;
end $$;

revoke all on function public.lk_open_pos_order(uuid,uuid,text,uuid),public.lk_set_pos_line(uuid,uuid,uuid,uuid,integer),
 public.lk_advance_pos_order(uuid,uuid,uuid,text),public.lk_checkout_pos(uuid,uuid,uuid,text,uuid) from public,anon;
grant execute on function public.lk_open_pos_order(uuid,uuid,text,uuid),public.lk_set_pos_line(uuid,uuid,uuid,uuid,integer),
 public.lk_advance_pos_order(uuid,uuid,uuid,text),public.lk_checkout_pos(uuid,uuid,uuid,text,uuid) to authenticated;
