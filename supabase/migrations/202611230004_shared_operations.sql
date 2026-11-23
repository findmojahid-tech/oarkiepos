create table public.pos_journal(
 business_id uuid not null references public.pos_businesses(id), id uuid not null,
 created_at timestamptz not null default now(), actor uuid not null, kind text not null,
 account text not null, amount bigint not null, party text not null, note text not null,
 product uuid, quantity integer, ticket uuid, request jsonb not null,
 primary key(business_id,id), foreign key(business_id,product) references public.pos_items(business_id,id),
 foreign key(business_id,ticket) references public.pos_tickets(business_id,ticket_id)
);
alter table public.pos_journal enable row level security;
revoke all on public.pos_journal from public,anon,authenticated;
grant select on public.pos_journal to authenticated;
create function public.pos_can_operate(b uuid,k text) returns boolean language sql stable set search_path='' as $$
 select coalesce(case public.pos_role(b)
 when 'Owner' then true when 'Admin' then true
 when 'Manager' then k in ('purchase','return','purchase_return','attendance','customer_due','collection','expense','income','supplier_payment','supplier_credit')
 when 'Accountant' then k in ('purchase','purchase_return','return','collection','customer_due','supplier_payment','supplier_credit','expense','income','salary')
 when 'Cashier' then k in ('collection','customer_due')
 when 'Staff' then k='attendance' else false end,false)
$$;
revoke all on function public.pos_can_operate(uuid,text) from public,anon;
grant execute on function public.pos_can_operate(uuid,text) to authenticated;
create policy journal_read on public.pos_journal for select to authenticated using(
 public.pos_can_operate(business_id,kind) and (public.pos_role(business_id) not in ('Cashier','Staff') or actor=auth.uid()));
create function public.pos_record_event(b uuid,event_id uuid,detail jsonb) returns uuid
language plpgsql security definer set search_path='' as $$
declare
 k text=detail->>'kind'; party_name text=trim(coalesce(detail->>'party','')); note_text text=trim(coalesce(detail->>'note',''));
 acct text=coalesce(detail->>'account','Cash'); value_paid bigint=(detail->>'amount')::bigint;
 item_id uuid=nullif(detail->>'product','')::uuid; sale_id uuid=nullif(detail->>'ticket','')::uuid; qty integer=(detail->>'quantity')::integer;
 original public.pos_tickets; prior public.pos_journal; item public.pos_items; invoice_line jsonb; balance bigint; already bigint; max_refund bigint;
begin
 if not public.pos_can_operate(b,k) or k not in ('purchase','purchase_return','return','collection','customer_due','supplier_payment','supplier_credit','expense','income','attendance','salary') then raise exception 'Permission required';end if;
 if event_id is null or value_paid is null or value_paid not between 0 and 1000000000 or acct not in ('Cash','Card','Bank','bKash','Nagad') or length(note_text)>240 or length(party_name)>100 then raise exception 'Invalid entry';end if;
 perform 1 from public.pos_businesses where id=b for update;
 select * into prior from public.pos_journal where business_id=b and id=event_id;
 if found then
  if prior.actor<>auth.uid() or prior.request<>detail then raise exception 'Operation ID conflict';end if;
  return event_id;
 end if;
 if k in ('customer_due','collection','supplier_credit','supplier_payment','purchase','purchase_return','salary') and party_name='' then raise exception 'Choose a named party';end if;
 if k='attendance' then party_name=auth.uid()::text;value_paid=0;end if;
 if k in ('collection','supplier_payment') then
  select coalesce(sum(case when kind in ('customer_due','supplier_credit') then amount else -amount end),0) into balance
  from public.pos_journal where business_id=b and lower(party)=lower(party_name)
  and ((k='collection' and kind in ('customer_due','collection')) or (k='supplier_payment' and kind in ('supplier_credit','supplier_payment')));
  if value_paid>balance then raise exception 'Payment exceeds outstanding balance';end if;
 end if;
 if k in ('purchase','purchase_return','return') then
  if qty is null or qty not between 1 and 999999 then raise exception 'Invalid quantity';end if;
  select * into strict item from public.pos_items where business_id=b and id=item_id for update;
  if k='return' then
   select * into strict original from public.pos_tickets where business_id=b and ticket_id=sale_id;
   select line into invoice_line from jsonb_array_elements(original.receipt->'lines') line where line->>'id'=item_id::text;
   if invoice_line is null then raise exception 'Product not on invoice';end if;
   select coalesce(sum(quantity),0),coalesce(sum(amount),0) into already,balance from public.pos_journal where business_id=b and ticket=sale_id and product=item_id and kind='return';
   if (already+qty)*1000>(invoice_line->>'qty')::bigint then raise exception 'Quantity exceeds invoice';end if;
   max_refund=coalesce(round((invoice_line->>'price')::numeric*(already+qty)*((original.receipt->>'total')::bigint-(original.receipt->>'shipping')::bigint)/nullif((original.receipt->>'subtotal')::bigint,0)),0);
   if value_paid+balance>max_refund then raise exception 'Refund exceeds adjusted item value';end if;
   select coalesce(sum(amount),0) into balance from public.pos_journal where business_id=b and kind='return' and ticket=sale_id;
   if balance+value_paid>(original.receipt->>'total')::bigint then raise exception 'Refund exceeds invoice';end if;
  elsif k='purchase_return' then
   select coalesce(sum(case when kind='purchase' then quantity else -quantity end),0),coalesce(sum(case when kind='purchase' then amount else -amount end),0)
    into already,balance from public.pos_journal where business_id=b and product=item_id and lower(party)=lower(party_name) and kind in ('purchase','purchase_return');
   if qty>already or qty>item.stock or value_paid>balance then raise exception 'Purchase return exceeds available quantity or value';end if;
  end if;
  update public.pos_items set stock=stock+case when k='purchase_return' then -qty else qty end where business_id=b and id=item_id;
 else item_id=null;qty=null;end if;
 if k<>'return' then sale_id=null;end if;
 insert into public.pos_journal(business_id,id,actor,kind,account,amount,party,note,product,quantity,ticket,request)
 values(b,event_id,auth.uid(),k,acct,value_paid,party_name,note_text,item_id,qty,sale_id,detail);
 return event_id;
end$$;
revoke all on function public.pos_record_event(uuid,uuid,jsonb) from public,anon;
grant execute on function public.pos_record_event(uuid,uuid,jsonb) to authenticated;
