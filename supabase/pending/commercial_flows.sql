alter table public.sales add column voided_at timestamptz;

create table public.quotes (
 id uuid primary key default gen_random_uuid(),
 organization_id uuid not null, branch_id uuid not null, customer_id uuid,
 description text not null check (length(btrim(description)) between 1 and 300),
 total numeric(14,2) not null check (total>0 and total<'Infinity'::numeric),
 valid_until date not null, sale_id uuid unique,
 created_at timestamptz not null default now(),
 foreign key(organization_id,branch_id) references public.branches(organization_id,id),
 foreign key(organization_id,branch_id,customer_id) references public.customers(organization_id,branch_id,id),
 foreign key(organization_id,branch_id,sale_id) references public.sales(organization_id,branch_id,id)
);
alter table public.quotes enable row level security;
revoke all on public.quotes from public, anon, authenticated;
grant select, insert(organization_id,branch_id,customer_id,description,total,valid_until) on public.quotes to authenticated;
create policy lk_quotes_read on public.quotes for select to authenticated
 using (lk_private.has_role(organization_id,array['owner','admin']));
create policy lk_quotes_insert on public.quotes for insert to authenticated
 with check (lk_private.has_role(organization_id,array['owner','admin']));

create function public.lk_convert_quote(p_org uuid,p_branch uuid,p_quote uuid)
returns uuid language plpgsql security definer set search_path='' as $$
declare quote_row public.quotes%rowtype; result uuid; branch_date date;
begin
 if not lk_private.has_role(p_org,array['owner','admin']) then raise exception 'No autorizado'; end if;
 select * into quote_row from public.quotes where organization_id=p_org and branch_id=p_branch and id=p_quote for update;
 if not found then raise exception 'Cotización no disponible'; end if;
 if quote_row.sale_id is not null then return quote_row.sale_id; end if;
 select (now() at time zone timezone)::date into branch_date from public.branches where organization_id=p_org and id=p_branch;
 if quote_row.valid_until < branch_date then raise exception 'La cotización venció'; end if;
 result:=public.lk_create_sale(p_org,p_branch,quote_row.customer_id,quote_row.description,null,null,quote_row.total,0,null,null);
 update public.quotes set sale_id=result where id=p_quote;
 return result;
end $$;

create function public.lk_void_sale(p_org uuid,p_branch uuid,p_sale uuid)
returns void language plpgsql security definer set search_path='' as $$
declare sale_row public.sales%rowtype;
begin
 if not lk_private.has_role(p_org,array['owner','admin']) then raise exception 'No autorizado'; end if;
 select * into sale_row from public.sales where organization_id=p_org and branch_id=p_branch and id=p_sale for update;
 if not found then raise exception 'Venta no disponible'; end if;
 if sale_row.voided_at is not null then return; end if;
 if exists(select 1 from public.sale_payments where sale_id=p_sale) then raise exception 'La venta tiene pagos registrados'; end if;
 if sale_row.product_id is not null then
  perform public.lk_move_stock(p_org,p_branch,sale_row.product_id,'Entrada',sale_row.units,'Anulación de venta · '||p_sale);
 end if;
 update public.sales set voided_at=now() where id=p_sale;
end $$;

create or replace function public.lk_add_sale_payment(p_org uuid,p_branch uuid,p_sale uuid,p_amount numeric,p_method text,p_session uuid)
returns void language plpgsql security definer set search_path='' as $$
declare sale_total numeric; paid numeric;
begin
 if not lk_private.has_role(p_org,array['owner','admin']) then raise exception 'No autorizado'; end if;
 if p_amount is null or p_amount<=0 or p_amount>=1000000000000 or p_amount<>round(p_amount,2)
   or p_method is null or p_method not in ('Efectivo','Transferencia','Tarjeta','Otro')
 then raise exception 'Pago inválido'; end if;
 select total into sale_total from public.sales where organization_id=p_org and branch_id=p_branch and id=p_sale and voided_at is null for update;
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

create function public.lk_branch_sales_report(p_org uuid,p_branch uuid,p_from date,p_to date)
returns table(currency text,sales_count bigint,gross numeric,collected numeric,outstanding numeric)
language sql stable security invoker set search_path='' as $$
 select s.currency,count(*),sum(s.total),sum(p.paid),sum(s.total-p.paid)
 from public.sales s
 join public.branches b on b.organization_id=s.organization_id and b.id=s.branch_id
 cross join lateral (select coalesce(sum(a.amount),0) paid from public.sale_payments a where a.sale_id=s.id) p
 where s.organization_id=p_org and s.branch_id=p_branch and s.voided_at is null
 and s.created_at >= p_from::timestamp at time zone b.timezone
 and s.created_at < (p_to+1)::timestamp at time zone b.timezone
 group by s.currency;
$$;
revoke all on function public.lk_convert_quote(uuid,uuid,uuid), public.lk_void_sale(uuid,uuid,uuid),
 public.lk_branch_sales_report(uuid,uuid,date,date) from public,anon;
grant execute on function public.lk_convert_quote(uuid,uuid,uuid), public.lk_void_sale(uuid,uuid,uuid),
 public.lk_branch_sales_report(uuid,uuid,date,date) to authenticated;
