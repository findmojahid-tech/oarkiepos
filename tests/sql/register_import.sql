begin;
insert into auth.users(id) values ('a0000000-0000-4000-8000-000000000001'),('a0000000-0000-4000-8000-000000000002');
insert into public.pos_businesses(id,name,owner_id) values ('a0000000-0000-4000-8000-000000000010','Opening stock','a0000000-0000-4000-8000-000000000001');
insert into public.pos_snapshots(id,business_id,payload) values ('a0000000-0000-4000-8000-000000000020','a0000000-0000-4000-8000-000000000010',
 '{"format":"posora-register-backup","state":{"shop":{"name":"Original","nextReceipt":43},"products":[{"unit":"each","name":"Rice","sku":"R","price":500,"stock":3000},{"unit":"kg","name":"Loose rice","sku":"K","price":100,"stock":1500}]},"receipts":[{"serial":41,"lines":[{"name":"Rice","qty":1000}]}]}'::jsonb);
set local role authenticated;
select set_config('request.jwt.claim.sub','a0000000-0000-4000-8000-000000000001',true);
do $$
declare b uuid='a0000000-0000-4000-8000-000000000010'; snap uuid='a0000000-0000-4000-8000-000000000020'; result jsonb; item uuid;
begin
 result=public.pos_import_register(b,snap,true);
 if result->>'skipped'<>'1' or result->>'nextSerial'<>'43' or exists(select from public.pos_items where business_id=b) then raise exception 'Preview failed';end if;
 perform public.pos_import_register(b,snap,false);perform public.pos_import_register(b,snap,false);
 select id into strict item from public.pos_items where business_id=b and stock=3;
 result=public.pos_checkout(b,gen_random_uuid(),jsonb_build_array(jsonb_build_object('id',item,'price',500,'quantity',1)),'Cash','',0,0,0);
 if result->>'serial'<>'43' or (select count(*) from public.pos_imported_invoices where business_id=b and serial=41)<>1 then raise exception 'Receipt numbering or history failed';end if;
end$$;
select set_config('request.jwt.claim.sub','a0000000-0000-4000-8000-000000000002',true);
do $$begin if exists(select from public.pos_imported_invoices) then raise exception 'Cross-business archive exposure';end if;end$$;
rollback;
