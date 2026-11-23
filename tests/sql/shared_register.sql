begin;
insert into auth.users(id) values ('10000000-1111-4444-8888-000000000001'),('10000000-1111-4444-8888-000000000002'),('10000000-1111-4444-8888-000000000003');
insert into public.pos_businesses(id,name,owner_id) values ('10000000-1111-4444-8888-000000000010','Register fixture','10000000-1111-4444-8888-000000000001');
insert into public.pos_members values ('10000000-1111-4444-8888-000000000010','10000000-1111-4444-8888-000000000002','Cashier');
insert into public.pos_items(business_id,id,sku,name,price,stock) values ('10000000-1111-4444-8888-000000000010','10000000-1111-4444-8888-000000000020','B2','Rice',6500,3);
set local role authenticated;
select set_config('request.jwt.claim.sub','10000000-1111-4444-8888-000000000002',true);
do $$
declare
 b uuid='10000000-1111-4444-8888-000000000010'; t uuid=gen_random_uuid(); r jsonb; again jsonb;
 c jsonb='[{"id":"10000000-1111-4444-8888-000000000020","quantity":2,"price":6500}]';rejected boolean=false;
begin
 r=public.pos_checkout(b,t,c,'Cash','',100,150,200);
 again=public.pos_checkout(b,t,c,'Cash','',100,150,200);
 if again<>r or (r->>'total')::integer<>13250 or (select stock from public.pos_items where business_id=b)<>1 then raise exception 'Retry did not preserve stock/totals';end if;
 begin perform public.pos_checkout(b,gen_random_uuid(),c,'Cash','',0,0,0);exception when raise_exception then rejected=true;end;
 if not rejected or (select count(ticket_id) from public.pos_tickets where business_id=b)<>1 then raise exception 'Oversell check failed';end if;
end$$;
select set_config('request.jwt.claim.sub','10000000-1111-4444-8888-000000000001',true);
do $$
declare b uuid='10000000-1111-4444-8888-000000000010'; item uuid='10000000-1111-4444-8888-000000000020'; t uuid; event uuid=gen_random_uuid(); d jsonb; rejected boolean=false;
begin
 select ticket_id into strict t from public.pos_tickets where business_id=b;
 d=jsonb_build_object('kind','return','product',item,'ticket',t,'quantity',1,'amount',6000);
 perform public.pos_record_event(b,event,d);perform public.pos_record_event(b,event,d);
 if(select stock from public.pos_items where business_id=b and id=item)<>2 then raise exception 'Stock after return';end if;
 perform public.pos_record_event(b,gen_random_uuid(),jsonb_build_object('kind','purchase','product',item,'quantity',4,'amount',12000,'party','Supplier'));
 perform public.pos_record_event(b,gen_random_uuid(),jsonb_build_object('kind','purchase_return','product',item,'quantity',1,'amount',3000,'party','Supplier'));
 if(select stock from public.pos_items where business_id=b and id=item)<>5 then raise exception 'Purchase stock';end if;
 perform public.pos_record_event(b,gen_random_uuid(),'{"kind":"customer_due","party":"Buyer","amount":8000}');
 perform public.pos_record_event(b,gen_random_uuid(),'{"kind":"collection","party":"Buyer","amount":7000}');
 begin perform public.pos_record_event(b,gen_random_uuid(),'{"kind":"collection","party":"Buyer","amount":1001}');exception when raise_exception then rejected=true;end;
 if not rejected then raise exception 'Overcollection allowed';end if;
 insert into public.pos_items(business_id,sku,name,price,stock) values(b,'C2','Cup',8000,2);
 select id into item from public.pos_items where business_id=b and sku='C2';
 event=gen_random_uuid();
 select public.pos_exchange(b,event,t,'10000000-1111-4444-8888-000000000020',1,item,1,8000,'Cash',1475) into d from (select 1) fixture;
 if (d->>'difference')::integer<>1475 then raise exception 'Exchange delta incorrect';end if;
 perform public.pos_exchange(b,event,t,'10000000-1111-4444-8888-000000000020',1,item,1,8000,'Cash',1475);
 if(select stock from public.pos_items where business_id=b and id=item)<>1 then raise exception 'Replacement stock mismatch';end if;
end$$;
select set_config('request.jwt.claim.sub','10000000-1111-4444-8888-000000000003',true);
do $$begin if exists(select 1 from public.pos_items) or exists(select ticket_id from public.pos_tickets) then raise exception 'Cross-tenant read';end if;end$$;
rollback;
