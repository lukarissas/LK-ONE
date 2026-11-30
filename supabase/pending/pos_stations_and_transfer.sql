alter table public.products add column station text not null default 'Cocina'
 check(station in ('Cocina','Bebidas','Postres','Barra'));
alter table public.pos_lines add column station text not null default 'Cocina'
 check(station in ('Cocina','Bebidas','Postres','Barra')), add column ready boolean not null default false;
update public.pos_lines l set ready=true from public.pos_orders o where o.id=l.order_id and o.status in ('Lista','Cerrada');
grant insert(station) on public.products to authenticated;
grant update(station) on public.products to authenticated;
create policy lk_admin_product_station on public.products for update to authenticated
 using(lk_private.has_role(organization_id,array['owner','admin']))
 with check(lk_private.has_role(organization_id,array['owner','admin']));

create or replace function public.lk_set_pos_line(p_org uuid,p_branch uuid,p_order uuid,p_product uuid,p_units integer)
returns void language plpgsql security definer set search_path='' as $$
declare product_price numeric; product_station text;
begin
 if not lk_private.has_role(p_org,array['owner','admin']) then raise exception 'No autorizado'; end if;
 if p_units is null or p_units not between 0 and 999 then raise exception 'Cantidad inválida'; end if;
 perform 1 from public.pos_orders where organization_id=p_org and branch_id=p_branch and id=p_order and status='Abierta' for update;
 if not found then raise exception 'La cuenta ya no admite cambios'; end if;
 if p_units=0 then
   delete from public.pos_lines where order_id=p_order and product_id=p_product;
   return;
 end if;
 select round(price,2),station into product_price,product_station from public.products where organization_id=p_org and branch_id=p_branch and id=p_product;
 if not found then raise exception 'Producto no disponible'; end if;
 insert into public.pos_lines(organization_id,branch_id,order_id,product_id,units,price,station)
 values(p_org,p_branch,p_order,p_product,p_units,product_price,product_station)
 on conflict(order_id,product_id) do update set units=excluded.units;
end $$;

create or replace function public.lk_advance_pos_order(p_org uuid,p_branch uuid,p_order uuid,p_status text)
returns void language plpgsql security definer set search_path='' as $$
declare previous text;
begin
 if not lk_private.has_role(p_org,array['owner','admin']) then raise exception 'No autorizado'; end if;
 select status into previous from public.pos_orders where organization_id=p_org and branch_id=p_branch and id=p_order for update;
 if not found then raise exception 'Cuenta no disponible'; end if;
 if (previous='Abierta' and p_status='En preparación' and exists(select 1 from public.pos_lines where order_id=p_order))
 or (previous='En preparación' and p_status='Lista' and not exists(select 1 from public.pos_lines where order_id=p_order and not ready))
 or (previous in ('Abierta','En preparación','Lista') and p_status='Cancelada')
 then update public.pos_orders set status=p_status where id=p_order;
 else raise exception 'Cambio de estado inválido'; end if;
end $$;

create function public.lk_ready_pos_station(p_org uuid,p_branch uuid,p_order uuid,p_station text)
returns void language plpgsql security definer set search_path='' as $$
begin
 if not lk_private.has_role(p_org,array['owner','admin']) then raise exception 'No autorizado'; end if;
 perform 1 from public.pos_orders where organization_id=p_org and branch_id=p_branch and id=p_order and status='En preparación' for update;
 if not found then raise exception 'La comanda no está en preparación'; end if;
 update public.pos_lines set ready=true where order_id=p_order and station=p_station;
 if not found then raise exception 'Estación sin productos en esta comanda'; end if;
 if not exists(select 1 from public.pos_lines where order_id=p_order and not ready) then
   update public.pos_orders set status='Lista' where id=p_order;
 end if;
end $$;

create function public.lk_transfer_pos_table(p_org uuid,p_branch uuid,p_order uuid,p_table uuid)
returns void language plpgsql security definer set search_path='' as $$
begin
 if not lk_private.has_role(p_org,array['owner','admin']) then raise exception 'No autorizado'; end if;
 if p_table is null then raise exception 'Selecciona una mesa'; end if;
 update public.pos_orders set table_id=p_table
 where organization_id=p_org and branch_id=p_branch and id=p_order and channel='Mesa'
 and status in ('Abierta','En preparación','Lista');
 if not found then raise exception 'Cuenta de mesa no disponible'; end if;
exception when unique_violation then raise exception 'La mesa de destino está ocupada';
end $$;

revoke all on function public.lk_ready_pos_station(uuid,uuid,uuid,text),public.lk_transfer_pos_table(uuid,uuid,uuid,uuid) from public,anon;
grant execute on function public.lk_ready_pos_station(uuid,uuid,uuid,text),public.lk_transfer_pos_table(uuid,uuid,uuid,uuid) to authenticated;
