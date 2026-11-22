-- OarkieOS CLOUD FOUNDATION (NOT YET DEPLOYED)
-- Intended for a NEW dedicated Supabase project, not the existing HR projects.
-- Strictly conservative RLS: no public client can alter memberships or account history.
-- This is a prepared schema. A future release must add a trusted sync processor,
-- auth onboarding, member invitation flow and cross-tenant integration tests.

begin;

create table if not exists public.oarkie_workspaces (
 id uuid primary key default gen_random_uuid(),
 owner_user_id uuid not null references auth.users(id) on delete restrict,
 name text not null check (char_length(btrim(name)) between 2 and 120),
 created_at timestamptz not null default now()
);

create table if not exists public.oarkie_memberships (
 workspace_id uuid not null references public.oarkie_workspaces(id) on delete cascade,
 user_id uuid not null references auth.users(id) on delete cascade,
 role text not null check (role in ('owner','admin','manager','cashier','accountant','inventory','employee')),
 active boolean not null default true,
 joined_at timestamptz not null default now(),
 primary key (workspace_id,user_id)
);

-- Append-only offline changes. Saving an event does not mean the server
-- accepted a financial posting; a trusted processor must validate its payload.
create table if not exists public.oarkie_pending_changes (
 workspace_id uuid not null references public.oarkie_workspaces(id) on delete restrict,
 business_id uuid not null,
 operation_id uuid not null,
 actor_user_id uuid not null default auth.uid() references auth.users(id),
 change_type text not null check (change_type in (
    'business_snapshot_proposal','sale_proposal','inventory_adjustment_proposal',
    'purchase_proposal','payment_proposal','return_proposal')),
 payload jsonb not null check (jsonb_typeof(payload) = 'object' and pg_column_size(payload) <= 1048576),
 created_at timestamptz not null default now(),
 primary key (workspace_id,operation_id)
);
create index if not exists oarkie_pending_changes_stream
 on public.oarkie_pending_changes (workspace_id,business_id,created_at);

alter table public.oarkie_workspaces enable row level security;
alter table public.oarkie_memberships enable row level security;
alter table public.oarkie_pending_changes enable row level security;

-- Authenticated accounts only. No JWT user_metadata authorization.
revoke all on table public.oarkie_workspaces from anon, authenticated;
revoke all on table public.oarkie_memberships from anon, authenticated;
revoke all on table public.oarkie_pending_changes from anon, authenticated;
grant select, insert on public.oarkie_workspaces to authenticated;
grant select, insert on public.oarkie_memberships to authenticated;
grant select, insert on public.oarkie_pending_changes to authenticated;

-- SELECT owner/member must not recurse into own table's RLS.
create policy "oarkie_workspaces_read_own" on public.oarkie_workspaces
 for select to authenticated
 using (
   (select auth.uid()) is not null and
   (owner_user_id=(select auth.uid()) or exists (
      select 1 from public.oarkie_memberships m
      where m.workspace_id=id and m.user_id=(select auth.uid()) and m.active
   ))
 );

create policy "oarkie_workspaces_create_own" on public.oarkie_workspaces
 for insert to authenticated with check (
    owner_user_id=(select auth.uid()) and (select auth.uid()) is not null
 );

-- A user can read their OWN membership; client self-enrollment can only
-- set owner for a workspace that the same user already owns.
-- Staff invitation requires a separate trusted server endpoint.
create policy "oarkie_memberships_read_self" on public.oarkie_memberships
 for select to authenticated
 using (user_id=(select auth.uid()) and active);

create policy "oarkie_memberships_owner_bootstrap" on public.oarkie_memberships
 for insert to authenticated with check (
   user_id=(select auth.uid()) and role='owner' and active and
   exists (
     select 1 from public.oarkie_workspaces w
     where w.id=workspace_id and w.owner_user_id=(select auth.uid())
   )
 );

create policy "oarkie_pending_changes_read_members" on public.oarkie_pending_changes
 for select to authenticated
 using (
   exists (select 1 from public.oarkie_memberships m
    where m.workspace_id=oarkie_pending_changes.workspace_id
      and m.user_id=(select auth.uid()) and m.active)
 );

create policy "oarkie_pending_changes_insert_editor" on public.oarkie_pending_changes
 for insert to authenticated with check (
   actor_user_id=(select auth.uid()) and
   exists (select 1 from public.oarkie_memberships m
    where m.workspace_id=oarkie_pending_changes.workspace_id
      and m.user_id=(select auth.uid()) and m.active
      and m.role in ('owner','admin','manager'))
 );

-- No UPDATE/DELETE privileges or policies on monetary events,
-- workspace ownership or membership roles from browser clients.
-- RLS enforces tenant isolation, and operation_id gives insert idempotency.
-- No generic SECURITY DEFINER functions are exposed from public.

commit;
