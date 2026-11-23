create table public.pos_businesses (
 id uuid primary key default gen_random_uuid(),
 owner_id uuid not null default auth.uid() references auth.users(id),
 name text not null check (length(trim(name)) between 1 and 90)
);
create table public.pos_members (
 business_id uuid references public.pos_businesses(id) on delete cascade,
 user_id uuid references auth.users(id) on delete cascade,
 role text not null check(role in ('Admin','Manager','Cashier','Accountant','Staff')),
 primary key(business_id,user_id)
);
create table public.pos_snapshots (
 business_id uuid references public.pos_businesses(id) on delete cascade,
 id uuid primary key default gen_random_uuid(),
 created_at timestamptz not null default now(),
 payload jsonb not null check(jsonb_typeof(payload)='object' and octet_length(payload::text)<=16000000)
);
alter table public.pos_businesses enable row level security;
alter table public.pos_members enable row level security;
alter table public.pos_snapshots enable row level security;
create function public.pos_role(b uuid) returns text language sql stable security definer set search_path='' as $$
 select case when exists(select from public.pos_businesses where id=b and owner_id=auth.uid()) then 'Owner'
 else (select role from public.pos_members where business_id=b and user_id=auth.uid()) end
$$;
revoke all on function public.pos_role(uuid) from public,anon;
grant execute on function public.pos_role(uuid) to authenticated;
revoke all on public.pos_businesses,public.pos_members,public.pos_snapshots from anon,authenticated;
grant select,insert(name) on public.pos_businesses to authenticated;
grant select,insert(business_id,user_id,role),update(role),delete on public.pos_members to authenticated;
grant select,insert(business_id,payload) on public.pos_snapshots to authenticated;
create policy business_read on public.pos_businesses for select to authenticated using(public.pos_role(id) is not null);
create policy business_create on public.pos_businesses for insert to authenticated with check(owner_id=auth.uid());
create policy membership_read on public.pos_members for select to authenticated using(user_id=auth.uid() or public.pos_role(business_id)='Owner');
create policy membership_manage on public.pos_members for all to authenticated using(public.pos_role(business_id)='Owner') with check(public.pos_role(business_id)='Owner' and user_id<>auth.uid());
create policy snapshot_read on public.pos_snapshots for select to authenticated using(public.pos_role(business_id) in ('Owner','Admin'));
create policy snapshot_create on public.pos_snapshots for insert to authenticated with check(public.pos_role(business_id) in ('Owner','Admin'));
create index pos_snapshots_business_time on public.pos_snapshots(business_id,created_at desc);
