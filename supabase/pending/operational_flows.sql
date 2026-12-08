-- Branch-scoped operations for the authenticated staging workspace.
alter table public.products add column cost numeric(14,2) not null default 0 check(cost>=0);
alter table public.sales add column description text, add column product_id uuid, add column units integer check(units>0),
  add foreign key(organization_id,branch_id,product_id) references public.products(organization_id,branch_id,id);
alter table public.cash_sessions add column opening_amount numeric(14,2) not null default 0 check(opening_amount>=0),
  add column counted_amount numeric(14,2) check(counted_amount>=0);
create unique index lk_one_open_session_per_register on public.cash_sessions(register_id) where closed_at is null;

create table public.inventory_movements (
 id uuid primary key default gen_random_uuid(),
 organization_id uuid not null, branch_id uuid not null, product_id uuid not null,
 kind text not null check(kind in ('Entrada','Salida','Ajuste','Merma')),
 quantity numeric(14,3) not null,
 resulting_quantity numeric(14,3) not null check(resulting_quantity>=0),
 reason text not null, created_at timestamptz not null default now(),
 foreign key(organization_id,branch_id,product_id) references public.products(organization_id,branch_id,id)
);
create table public.sale_payments (
 id uuid primary key default gen_random_uuid(),
 organization_id uuid not null, branch_id uuid not null, sale_id uuid not null, session_id uuid,
 method text not null check(method in ('Efectivo','Transferencia','Tarjeta','Otro')),
 amount numeric(14,2) not null check(amount>0), created_at timestamptz not null default now(),
 foreign key(organization_id,branch_id,sale_id) references public.sales(organization_id,branch_id,id),
 foreign key(organization_id,branch_id,session_id) references public.cash_sessions(organization_id,branch_id,id)
);
create index lk_sale_payments_sale on public.sale_payments(sale_id);
create index lk_sale_payments_session on public.sale_payments(session_id);
create table public.work_orders (
 id uuid primary key default gen_random_uuid(),
 organization_id uuid not null, branch_id uuid not null, customer_id uuid,
 description text not null check(length(btrim(description)) between 1 and 300),
 status text not null default 'Recibido' check(status in ('Recibido','En proceso','Esperando repuesto','Listo para entregar','Entregado')),
 created_at timestamptz not null default now(),
 foreign key(organization_id,branch_id) references public.branches(organization_id,id),
 foreign key(organization_id,branch_id,customer_id) references public.customers(organization_id,branch_id,id)
);

do $$
declare name text;
begin
 foreach name in array array['inventory_movements','sale_payments','work_orders'] loop
  execute format('alter table public.%I enable row level security',name);
  execute format('revoke all on public.%I from public, anon, authenticated',name);
  execute format('grant select on public.%I to authenticated',name);
  execute format('create policy lk_operations_admin_read on public.%I for select to authenticated using (lk_private.has_role(organization_id,array[''owner'',''admin'']))',name);
 end loop;
 foreach name in array array['products','cash_registers','work_orders'] loop
  execute format('create policy lk_operations_admin_insert on public.%I for insert to authenticated with check (lk_private.has_role(organization_id,array[''owner'',''admin'']))',name);
 end loop;
end $$;

grant insert(organization_id,branch_id,name,sku,price,cost) on public.products to authenticated;
grant insert(organization_id,branch_id,name) on public.cash_registers to authenticated;
grant insert(organization_id,branch_id,customer_id,description),update(status) on public.work_orders to authenticated;
create policy lk_admin_order_status on public.work_orders for update to authenticated
 using (lk_private.has_role(organization_id,array['owner','admin']))
 with check (lk_private.has_role(organization_id,array['owner','admin']));

create function public.lk_move_stock(p_org uuid,p_branch uuid,p_product uuid,p_kind text,p_quantity numeric,p_reason text)
returns void language plpgsql security definer set search_path='' as $$
declare previous numeric; balance numeric;
begin
 if not lk_private.has_role(p_org,array['owner','admin']) then raise exception 'No autorizado'; end if;
 if p_kind is null or p_kind not in ('Entrada','Salida','Ajuste','Merma') or p_quantity is null
   or p_quantity<0 or p_quantity>=100000000000 or p_quantity<>round(p_quantity,3)
   or (p_quantity=0 and p_kind<>'Ajuste') or length(btrim(coalesce(p_reason,''))) not between 1 and 300
 then raise exception 'Movimiento inválido'; end if;
 perform 1 from public.products where organization_id=p_org and branch_id=p_branch and id=p_product for update;
 if not found then raise exception 'Producto no disponible'; end if;
 select coalesce(quantity,0) into previous from public.inventory_levels
 where organization_id=p_org and branch_id=p_branch and product_id=p_product;
 previous:=coalesce(previous,0);
 balance:=case p_kind when 'Entrada' then previous+p_quantity when 'Ajuste' then p_quantity else previous-p_quantity end;
 if balance<0 then raise exception 'Stock insuficiente'; end if;
 insert into public.inventory_levels(organization_id,branch_id,product_id,quantity)
 values(p_org,p_branch,p_product,balance)
 on conflict(branch_id,product_id) do update set quantity=excluded.quantity;
 insert into public.inventory_movements(organization_id,branch_id,product_id,kind,quantity,resulting_quantity,reason)
 values(p_org,p_branch,p_product,p_kind,p_quantity,balance,btrim(p_reason));
end $$;

create function public.lk_open_cash(p_org uuid,p_branch uuid,p_register uuid,p_amount numeric)
returns uuid language plpgsql security definer set search_path='' as $$
declare result uuid;
begin
 if not lk_private.has_role(p_org,array['owner','admin']) then raise exception 'No autorizado'; end if;
 if p_amount is null or p_amount<0 or p_amount>=1000000000000 or p_amount<>round(p_amount,2) then raise exception 'Monto inválido'; end if;
 insert into public.cash_sessions(organization_id,branch_id,register_id,opened_at,opening_amount)
 values(p_org,p_branch,p_register,now(),p_amount) returning id into result;
 return result;
exception when unique_violation then raise exception 'Esta caja ya está abierta';
end $$;

create function public.lk_close_cash(p_org uuid,p_branch uuid,p_session uuid,p_amount numeric)
returns void language plpgsql security definer set search_path='' as $$
begin
 if not lk_private.has_role(p_org,array['owner','admin']) then raise exception 'No autorizado'; end if;
 if p_amount is null or p_amount<0 or p_amount>=1000000000000 or p_amount<>round(p_amount,2) then raise exception 'Monto inválido'; end if;
 update public.cash_sessions set closed_at=now(),counted_amount=p_amount
 where organization_id=p_org and branch_id=p_branch and id=p_session and closed_at is null;
 if not found then raise exception 'Caja no disponible'; end if;
end $$;

create function public.lk_add_sale_payment(p_org uuid,p_branch uuid,p_sale uuid,p_amount numeric,p_method text,p_session uuid)
returns void language plpgsql security definer set search_path='' as $$
declare sale_total numeric; paid numeric;
begin
 if not lk_private.has_role(p_org,array['owner','admin']) then raise exception 'No autorizado'; end if;
 if p_amount is null or p_amount<=0 or p_amount>=1000000000000 or p_amount<>round(p_amount,2)
   or p_method is null or p_method not in ('Efectivo','Transferencia','Tarjeta','Otro')
 then raise exception 'Pago inválido'; end if;
 select total into sale_total from public.sales where organization_id=p_org and branch_id=p_branch and id=p_sale for update;
 if not found then raise exception 'Venta no disponible'; end if;
 select coalesce(sum(amount),0) into paid from public.sale_payments where sale_id=p_sale;
 if paid+p_amount>sale_total then raise exception 'El pago supera el saldo pendiente'; end if;
 if p_method='Efectivo' then
   perform 1 from public.cash_sessions where organization_id=p_org and branch_id=p_branch and id=p_session and closed_at is null for update;
   if not found then raise exception 'Selecciona una caja abierta para recibir efectivo'; end if;
 elsif p_session is not null then raise exception 'Solo el efectivo se registra en caja'; end if;
 insert into public.sale_payments(organization_id,branch_id,sale_id,session_id,method,amount)
 values(p_org,p_branch,p_sale,p_session,p_method,p_amount);
end $$;

create function public.lk_create_sale(p_org uuid,p_branch uuid,p_customer uuid,p_description text,p_product uuid,p_units integer,
 p_total numeric,p_initial numeric,p_method text,p_session uuid)
returns uuid language plpgsql security definer set search_path='' as $$
declare result uuid; sale_currency text; total_amount numeric;
begin
 if not lk_private.has_role(p_org,array['owner','admin']) then raise exception 'No autorizado'; end if;
 if length(btrim(coalesce(p_description,''))) not between 1 and 300
   or p_initial is null or p_initial<0 then raise exception 'Venta inválida'; end if;
 select currency into sale_currency from public.organization_settings where organization_id=p_org;
 if sale_currency is null then raise exception 'Configura primero la moneda de la empresa'; end if;
 if p_product is not null then
   if p_units is null or p_units<=0 then raise exception 'Cantidad inválida'; end if;
   select round(price*p_units,2) into total_amount from public.products
   where organization_id=p_org and branch_id=p_branch and id=p_product for update;
   if not found then raise exception 'Producto no disponible'; end if;
   perform public.lk_move_stock(p_org,p_branch,p_product,'Salida',p_units,'Venta · '||left(btrim(p_description),290));
 else
   if p_units is not null then raise exception 'Selecciona un producto'; end if;
   total_amount:=p_total;
 end if;
 if total_amount is null or total_amount<=0 or total_amount>=1000000000000 or total_amount<>round(total_amount,2)
 then raise exception 'Total inválido'; end if;
 insert into public.sales(organization_id,branch_id,customer_id,description,product_id,units,total,currency)
 values(p_org,p_branch,p_customer,btrim(p_description),p_product,p_units,total_amount,sale_currency) returning id into result;
 if p_initial>0 then perform public.lk_add_sale_payment(p_org,p_branch,result,p_initial,p_method,p_session); end if;
 return result;
end $$;

revoke all on function public.lk_move_stock(uuid,uuid,uuid,text,numeric,text), public.lk_open_cash(uuid,uuid,uuid,numeric),
 public.lk_close_cash(uuid,uuid,uuid,numeric), public.lk_add_sale_payment(uuid,uuid,uuid,numeric,text,uuid),
 public.lk_create_sale(uuid,uuid,uuid,text,uuid,integer,numeric,numeric,text,uuid) from public,anon;
grant execute on function public.lk_move_stock(uuid,uuid,uuid,text,numeric,text), public.lk_open_cash(uuid,uuid,uuid,numeric),
 public.lk_close_cash(uuid,uuid,uuid,numeric), public.lk_add_sale_payment(uuid,uuid,uuid,numeric,text,uuid),
 public.lk_create_sale(uuid,uuid,uuid,text,uuid,integer,numeric,numeric,text,uuid) to authenticated;
