create table public.pos_items(
 business_id uuid not null references public.pos_businesses(id), id uuid default gen_random_uuid(),
 sku text not null check(length(trim(sku)) between 1 and 48), name text not null check(length(trim(name)) between 1 and 90),
 price integer not null check(price between 0 and 1000000000), stock integer not null check(stock>=0),
 primary key(business_id,id)
);
create unique index pos_items_sku on public.pos_items(business_id,lower(trim(sku)));
create table public.pos_tickets(
 business_id uuid not null references public.pos_businesses(id), ticket_id uuid not null,
 cashier uuid not null, serial integer not null check(serial>0), request jsonb not null, receipt jsonb not null,
 primary key(business_id,ticket_id), unique(business_id,serial)
);
alter table public.pos_items enable row level security;
alter table public.pos_tickets enable row level security;
revoke all on public.pos_items,public.pos_tickets from anon,authenticated;
grant select on public.pos_items to authenticated;
grant insert(business_id,sku,name,price,stock) on public.pos_items to authenticated;
grant select(business_id,ticket_id,cashier,serial,receipt) on public.pos_tickets to authenticated;
create policy pos_items_read on public.pos_items for select to authenticated using(public.pos_role(business_id) is not null);
create policy pos_items_add on public.pos_items for insert to authenticated with check(public.pos_role(business_id) in ('Owner','Admin','Manager'));
create policy pos_tickets_read on public.pos_tickets for select to authenticated using(
 public.pos_role(business_id) in ('Owner','Admin','Manager','Accountant') or
 (public.pos_role(business_id)='Cashier' and cashier=auth.uid()));
create function public.pos_checkout(b uuid,ticket uuid,cart jsonb,method text,customer text,discount integer,vat integer,shipping integer)
returns jsonb language plpgsql security definer set search_path='' as $$
declare
 item public.pos_items; prior public.pos_tickets; line jsonb; lines jsonb='[]'; subtotal bigint=0;
 qty integer; amount bigint; serial_no integer; result jsonb; payload jsonb; business_name text;
begin
 if coalesce(public.pos_role(b),'') not in ('Owner','Admin','Manager','Cashier') then raise exception 'Checkout permission required'; end if;
 if ticket is null or method is null or method not in ('Cash','Bank','Card','bKash','Nagad') or customer is null or length(customer)>80 or
 discount is null or vat is null or shipping is null or least(discount,vat,shipping)<0 then raise exception 'Invalid payment details'; end if;
 if cart is null or jsonb_typeof(cart)<>'array' then raise exception 'Invalid cart'; end if;
 if jsonb_array_length(cart) not between 1 and 80 then raise exception 'Choose between 1 and 80 items'; end if;
 payload=jsonb_build_array(cart,method,customer,discount,vat,shipping);
 -- Serialize ticket allocation and inventory changes for this business only.
 select name into strict business_name from public.pos_businesses where id=b for update;
 select * into prior from public.pos_tickets where business_id=b and ticket_id=ticket;
 if found then
  if prior.cashier<>auth.uid() or prior.request<>payload then raise exception 'Ticket already used for another sale'; end if;
  return prior.receipt;
 end if;
 if (select count(distinct value->>'id') from jsonb_array_elements(cart))<>jsonb_array_length(cart) then raise exception 'Duplicate or missing product'; end if;
 for line in select value from jsonb_array_elements(cart) loop
  qty=(line->>'quantity')::integer;
  select * into strict item from public.pos_items where business_id=b and id=(line->>'id')::uuid for update;
  if qty is null or qty<1 or qty>item.stock then raise exception 'Insufficient stock for %',item.name; end if;
  if item.price is distinct from (line->>'price')::integer then raise exception 'Price changed for %',item.name; end if;
  amount=item.price::bigint*qty;
  subtotal=subtotal+amount;
  if subtotal>1000000000 or qty>999999 then raise exception 'Sale exceeds register limit'; end if;
  lines=lines||jsonb_build_array(jsonb_build_object('id',item.id,'name',item.name,'sku',item.sku,'qty',qty*1000,'unit','each','price',item.price,'amount',amount));
  update public.pos_items set stock=stock-qty where business_id=b and id=item.id;
 end loop;
 if discount>subtotal or subtotal-discount+vat+shipping>1000000000 then raise exception 'Invalid sale total'; end if;
 select coalesce(max(serial),0)+1 into serial_no from public.pos_tickets where business_id=b;
 result=jsonb_build_object('id',ticket,'serial',serial_no,'created',floor(extract(epoch from clock_timestamp())*1000),
  'shopName',business_name,'lines',lines,'subtotal',subtotal,'discount',discount,'vat',vat,'shipping',shipping,'total',subtotal-discount+vat+shipping,'method',method,'customer',customer,'operator',auth.uid());
 insert into public.pos_tickets values(b,ticket,auth.uid(),serial_no,payload,result);
 return result;
end$$;
revoke all on function public.pos_checkout(uuid,uuid,jsonb,text,text,integer,integer,integer) from public,anon;
grant execute on function public.pos_checkout(uuid,uuid,jsonb,text,text,integer,integer,integer) to authenticated;
