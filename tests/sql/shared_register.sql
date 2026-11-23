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
select set_config('request.jwt.claim.sub','10000000-1111-4444-8888-000000000003',true);
do $$begin if exists(select 1 from public.pos_items) or exists(select ticket_id from public.pos_tickets) then raise exception 'Cross-tenant read';end if;end$$;
rollback;
