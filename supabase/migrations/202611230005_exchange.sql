create or replace function public.pos_exchange(b uuid,event_id uuid,original_ticket uuid,returned uuid,return_qty integer,
 replacement uuid,new_qty integer,expected_price integer,account_name text,expected_difference bigint)
returns jsonb language plpgsql security definer set search_path='' as $$
declare original public.pos_tickets; line jsonb; replacement_item public.pos_items; credit bigint; sale jsonb; before_qty bigint; refunded bigint; old public.pos_journal; request_detail jsonb;
begin
 if coalesce(public.pos_role(b),'') not in ('Owner','Admin','Manager') then raise exception 'Exchange permission required';end if;
 if original_ticket=event_id or returned=replacement or event_id is null or return_qty is null or new_qty is null or least(return_qty,new_qty)<1 or greatest(return_qty,new_qty)>999999 then raise exception 'Invalid exchange';end if;
 perform 1 from public.pos_businesses where id=b for update;
 request_detail=jsonb_build_array(original_ticket,returned,return_qty,replacement,new_qty,expected_price,account_name,expected_difference);
 select * into old from public.pos_journal where business_id=b and id=event_id;
 if found then
  if old.actor<>auth.uid() or old.request->'exchange' is distinct from request_detail then raise exception 'Operation ID conflict';end if;
  select receipt into strict sale from public.pos_tickets where business_id=b and ticket_id=event_id;
  return jsonb_build_object('receipt',sale,'credit',old.amount,'difference',(sale->>'total')::bigint-old.amount);
 end if;
 select * into strict original from public.pos_tickets where business_id=b and ticket_id=original_ticket;
 select l into line from jsonb_array_elements(original.receipt->'lines') l where l->>'id'=returned::text;
 if line is null then raise exception 'Product not on original invoice';end if;
 select coalesce(sum(quantity),0),coalesce(sum(amount),0) into before_qty,refunded from public.pos_journal where business_id=b and ticket=original_ticket and product=returned and kind='return';
 credit=coalesce(round((line->>'price')::numeric*(before_qty+return_qty)*((original.receipt->>'total')::bigint-(original.receipt->>'shipping')::bigint)/nullif((original.receipt->>'subtotal')::integer,0)),0)
 -coalesce(round((line->>'price')::numeric*before_qty*((original.receipt->>'total')::bigint-(original.receipt->>'shipping')::bigint)/nullif((original.receipt->>'subtotal')::integer,0)),0);
 select * into strict replacement_item from public.pos_items where business_id=b and id=replacement;
 if expected_price is distinct from replacement_item.price or expected_difference is distinct from replacement_item.price::bigint*new_qty-credit then raise exception 'Exchange amount changed. Review settlement again.';end if;
 perform public.pos_record_event(b,event_id,jsonb_build_object('kind','return','product',returned,'ticket',original_ticket,'quantity',return_qty,'amount',credit,'account',account_name,'note','Exchange against invoice '||original.serial,'exchange',request_detail));
 sale=public.pos_checkout(b,event_id,jsonb_build_array(jsonb_build_object('id',replacement,'quantity',new_qty,'price',expected_price)),account_name,original.receipt->>'customer',0,0,0);
 return jsonb_build_object('receipt',sale,'credit',credit,'difference',(sale->>'total')::bigint-credit);
end$$;
revoke all on function public.pos_exchange(uuid,uuid,uuid,uuid,integer,uuid,integer,integer,text,bigint) from public,anon;
grant execute on function public.pos_exchange(uuid,uuid,uuid,uuid,integer,uuid,integer,integer,text,bigint) to authenticated;
