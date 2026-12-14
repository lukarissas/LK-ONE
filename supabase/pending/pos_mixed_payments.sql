create function public.lk_checkout_pos_split(p_org uuid,p_branch uuid,p_order uuid,p_payments jsonb)
returns uuid language plpgsql security definer set search_path='' as $$
declare ord public.pos_orders%rowtype; item record; total_amount numeric; result uuid; payment jsonb; paid numeric:=0;
begin
 if not lk_private.has_role(p_org,array['owner','admin']) then raise exception 'No autorizado'; end if;
 select * into ord from public.pos_orders where organization_id=p_org and branch_id=p_branch and id=p_order for update;
 if not found then raise exception 'Cuenta no disponible'; end if;
 if ord.status='Cerrada' then return ord.sale_id; end if;
 if ord.status<>'Lista' then raise exception 'Marca la cuenta como lista antes de cobrar'; end if;
 select sum(units*price) into total_amount from public.pos_lines where order_id=p_order;
 if total_amount is null or total_amount<=0 then raise exception 'Total inválido'; end if;
 if jsonb_typeof(p_payments) is distinct from 'array' then raise exception 'Agrega los pagos'; end if;
 if jsonb_array_length(p_payments) not between 1 and 8 then raise exception 'Cantidad de pagos inválida'; end if;
 for payment in select value from jsonb_array_elements(p_payments) loop
   if jsonb_typeof(payment->'amount') is distinct from 'number' or (payment->>'amount')::numeric<=0
     or round((payment->>'amount')::numeric,2)<>(payment->>'amount')::numeric
   then raise exception 'Importe de pago inválido'; end if;
   paid:=paid+(payment->>'amount')::numeric;
 end loop;
 if paid<>total_amount then raise exception 'Los pagos deben sumar el total de la cuenta'; end if;
 for item in select product_id,units from public.pos_lines where order_id=p_order order by product_id loop
   perform public.lk_move_stock(p_org,p_branch,item.product_id,'Salida',item.units,'Venta LK POS · '||p_order);
 end loop;
 result:=public.lk_create_sale(p_org,p_branch,null,'Cuenta LK POS · '||p_order,null,null,total_amount,0,null,null);
 for payment in select value from jsonb_array_elements(p_payments) order by value->>'session' loop
   perform public.lk_add_sale_payment(p_org,p_branch,result,(payment->>'amount')::numeric,payment->>'method',nullif(payment->>'session','')::uuid);
 end loop;
 update public.pos_orders set status='Cerrada',sale_id=result where id=p_order;
 return result;
end $$;
revoke all on function public.lk_checkout_pos_split(uuid,uuid,uuid,jsonb) from public,anon;
grant execute on function public.lk_checkout_pos_split(uuid,uuid,uuid,jsonb) to authenticated;
