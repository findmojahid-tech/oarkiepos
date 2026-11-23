create table public.pos_register_imports (
 business_id uuid primary key references public.pos_businesses(id),
 snapshot_id uuid not null references public.pos_snapshots(id),
 result jsonb not null, next_serial integer not null check(next_serial>0)
);
create table public.pos_imported_invoices (
 business_id uuid not null references public.pos_businesses(id), serial integer not null check(serial>0),
 receipt jsonb not null, primary key(business_id,serial)
);
alter table public.pos_register_imports enable row level security;
alter table public.pos_imported_invoices enable row level security;
revoke all on public.pos_register_imports,public.pos_imported_invoices from public,anon,authenticated;
grant select on public.pos_imported_invoices to authenticated;
create policy pos_imported_invoice_access on public.pos_imported_invoices for select to authenticated
 using(public.pos_role(business_id) in ('Owner','Admin','Manager','Accountant'));
create function public.pos_import_register(b uuid,snapshot uuid,preview boolean default true) returns jsonb
language plpgsql security definer set search_path='' as $$
declare
 backup jsonb; product jsonb; receipt jsonb; skipped integer=0; added integer=0; history integer=0;
 next_number integer; result jsonb; existing public.pos_register_imports; can_import boolean;
begin
 if coalesce(public.pos_role(b),'') not in ('Owner','Admin') then raise exception 'Owner or Admin required'; end if;
 perform 1 from public.pos_businesses where id=b for update;
 select * into existing from public.pos_register_imports where business_id=b;
 if found then
  if existing.snapshot_id=snapshot then return existing.result||jsonb_build_object('imported',true);end if;
  raise exception 'This shared register already has an opening import';
 end if;
 select payload into strict backup from public.pos_snapshots where business_id=b and id=snapshot;
 if backup->>'format' is distinct from 'posora-register-backup' or jsonb_typeof(backup#>'{state,products}') is distinct from 'array' or jsonb_typeof(backup->'receipts') is distinct from 'array' then raise exception 'Invalid register backup';end if;
 if exists(select 1 from public.pos_items where business_id=b) or exists(select 1 from public.pos_tickets where business_id=b) or exists(select 1 from public.pos_journal where business_id=b) then raise exception 'Choose an empty shared register to import opening records';end if;
 next_number=greatest(1,coalesce((backup#>>'{state,shop,nextReceipt}')::integer,1));
 for product in select value from jsonb_array_elements(backup#>'{state,products}') loop
  can_import=coalesce(product->>'unit'='each' and length(trim(product->>'name')) between 1 and 90 and length(trim(product->>'sku')) between 1 and 48
   and (product->>'stock')::bigint between 0 and 999999999 and mod((product->>'stock')::bigint,1000)=0 and (product->>'price')::bigint between 0 and 1000000000,false);
  if can_import then
   added=added+1;
   if preview is false then insert into public.pos_items(business_id,sku,name,price,stock) values (b,trim(product->>'sku'),trim(product->>'name'),(product->>'price')::integer,((product->>'stock')::bigint/1000)::integer);end if;
  else skipped=skipped+1;end if;
 end loop;
 for receipt in select value from jsonb_array_elements(backup->'receipts') loop
  if (receipt->>'serial')::integer is null or (receipt->>'serial')::integer<1 or jsonb_typeof(receipt->'lines') is distinct from 'array' or jsonb_array_length(receipt->'lines')=0 then raise exception 'Receipt cannot be imported';end if;
  next_number=greatest(next_number,(receipt->>'serial')::integer+1);
  history=history+1;
  if preview is false then insert into public.pos_imported_invoices values(b,(receipt->>'serial')::integer,receipt);end if;
 end loop;
 result=jsonb_build_object('business',backup#>>'{state,shop,name}','products',added,'skipped',skipped,'receipts',history,'nextSerial',next_number,'imported',preview is false);
 if preview is false then insert into public.pos_register_imports values(b,snapshot,result,next_number);end if;
 return result;
end$$;
revoke all on function public.pos_import_register(uuid,uuid,boolean) from public,anon;
grant execute on function public.pos_import_register(uuid,uuid,boolean) to authenticated;

create or replace function public.pos_checkout(b uuid,ticket uuid,cart jsonb,method text,customer text,discount integer,vat integer,shipping integer)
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
 select greatest(coalesce(max(serial),0)+1,coalesce((select next_serial from public.pos_register_imports where business_id=b),1)) into serial_no from public.pos_tickets where business_id=b;
 result=jsonb_build_object('id',ticket,'serial',serial_no,'created',floor(extract(epoch from clock_timestamp())*1000),
  'shopName',business_name,'lines',lines,'subtotal',subtotal,'discount',discount,'vat',vat,'shipping',shipping,'total',subtotal-discount+vat+shipping,'method',method,'customer',customer,'operator',auth.uid());
 insert into public.pos_tickets values(b,ticket,auth.uid(),serial_no,payload,result);
 return result;
end$$;
revoke all on function public.pos_checkout(uuid,uuid,jsonb,text,text,integer,integer,integer) from public,anon;
grant execute on function public.pos_checkout(uuid,uuid,jsonb,text,text,integer,integer,integer) to authenticated;
