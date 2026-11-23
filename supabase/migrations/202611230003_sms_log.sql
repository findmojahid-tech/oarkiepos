create table public.pos_sms_log (
 business_id uuid not null references public.pos_businesses(id),
 fingerprint text not null,
 created_at timestamptz not null default now(),
 recipient text not null,
 status text not null check(status in ('pending','submitted','rejected','unknown')),
 provider_code integer,
 primary key (business_id,fingerprint)
);
alter table public.pos_sms_log enable row level security;
revoke all on public.pos_sms_log from public,anon,authenticated;
grant select on public.pos_sms_log to authenticated;
create policy pos_sms_read on public.pos_sms_log for select to authenticated using(public.pos_role(business_id) in ('Owner','Admin'));
