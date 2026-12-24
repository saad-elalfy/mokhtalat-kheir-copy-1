-- =============================================================================
-- Mokhtalat Kheir (MKMS) — Increment 01 Foundation Migration (T003)
-- Domains: MOD-01 (Auth & Team), MOD-02 (Campaigns & Opening Balances), XCT-02 (Audit Log)
-- Hardening: Pre-migration audit fixes (M-01, M-03, L-01) + opening-balance uniqueness
-- Status: Ready to apply to NON-PRODUCTION dev Supabase (mokhtalat-kheir-dev) ONLY.
-- Do NOT include financial transactions, beneficiaries, ID storage, bags, or Excel tables here.
-- =============================================================================

begin;

create extension if not exists pgcrypto;

-- 1. Enums
do $$ begin
  create type public.user_status as enum ('active', 'deactivated');
exception when duplicate_object then null; end $$;

do $$ begin
  create type public.campaign_role as enum ('admin', 'supervisor', 'member');
exception when duplicate_object then null; end $$;

do $$ begin
  create type public.campaign_status as enum ('draft', 'active', 'closing', 'closed', 'archived');
exception when duplicate_object then null; end $$;

do $$ begin
  create type public.custodian_kind as enum ('treasury', 'member');
exception when duplicate_object then null; end $$;

-- 2. Tables (UUID PKs, UTC timestamptz, RESTRICT deletes to preserve history — P05/P08/NFR-012)

create table if not exists public.user_profiles (
  id uuid primary key references auth.users(id) on delete restrict,
  full_name text not null check (char_length(trim(full_name)) >= 2),
  email text not null,
  phone text,
  status public.user_status not null default 'deactivated',
  -- Locked system-level admin flag (never trust mutable auth user_metadata).
  -- Editable ONLY by trusted one-time owner bootstrap SQL or privileged admin RPC.
  is_system_admin boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  deactivated_at timestamptz,
  deactivated_by uuid references public.user_profiles(id) on delete restrict,
  constraint user_profiles_deactivated_consistency check (
    (status = 'deactivated') or (deactivated_at is null)
  )
);

create unique index if not exists idx_user_profiles_email_lower
  on public.user_profiles (lower(email));

create table if not exists public.admin_bootstrap_state (
  id smallint primary key check (id = 1),
  admin_user_id uuid not null references public.user_profiles(id) on delete restrict,
  bootstrapped_at timestamptz not null default now()
);

create table if not exists public.campaigns (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(trim(name)) >= 2),
  campaign_type text not null default 'حملة شنط غذائية' check (char_length(trim(campaign_type)) >= 2),
  description text,
  objectives text,
  start_date date not null,
  end_date date,
  status public.campaign_status not null default 'draft',
  created_by uuid not null references public.user_profiles(id) on delete restrict,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  reopened_at timestamptz,
  reopened_by uuid references public.user_profiles(id) on delete restrict,
  reopen_reason text,
  constraint campaigns_dates_valid check (end_date is null or end_date >= start_date)
);

create unique index if not exists idx_campaigns_name_start_unique
  on public.campaigns (lower(trim(name)), start_date);

create table if not exists public.campaign_memberships (
  id uuid primary key default gen_random_uuid(),
  campaign_id uuid not null references public.campaigns(id) on delete restrict,
  user_id uuid not null references public.user_profiles(id) on delete restrict,
  role public.campaign_role not null default 'member',
  is_active boolean not null default true,
  -- Separated explicit grants (default Deny — FR-005 / OQ-33 / permission-matrix.md)
  grant_id_view boolean not null default false,
  grant_treasury_custodian boolean not null default false,
  grant_reimburse_payer boolean not null default false,
  grant_bag_prep boolean not null default false,
  grant_cross_campaign_aid_history boolean not null default false,
  grant_pii_export boolean not null default false,
  assigned_by uuid not null references public.user_profiles(id) on delete restrict,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint campaign_memberships_unique_user_campaign unique (campaign_id, user_id)
);

create index if not exists idx_campaign_memberships_user
  on public.campaign_memberships (user_id, is_active);

create index if not exists idx_campaign_memberships_campaign
  on public.campaign_memberships (campaign_id, is_active);

create table if not exists public.opening_balances (
  id uuid primary key default gen_random_uuid(),
  campaign_id uuid not null references public.campaigns(id) on delete restrict,
  custodian_kind public.custodian_kind not null,
  custodian_user_id uuid references public.user_profiles(id) on delete restrict,
  -- M-01: Reject NaN, +Infinity, -Infinity, and negative values at the DB constraint level (P04)
  amount_egp numeric(14,2) not null check (
    amount_egp <> 'NaN'::numeric
    and amount_egp < 'Infinity'::numeric
    and amount_egp > '-Infinity'::numeric
    and amount_egp >= 0
  ),
  no_prior_custody_verified boolean not null default false,
  source_reference text,
  notes text,
  approved_by uuid not null references public.user_profiles(id) on delete restrict,
  approved_at timestamptz not null default now(),
  created_at timestamptz not null default now(),
  constraint opening_balances_custodian_match check (
    (custodian_kind = 'treasury' and custodian_user_id is null)
    or (custodian_kind = 'member' and custodian_user_id is not null)
  ),
  -- OQ-09 / BR-004 / M-01: Finite non-negative; zero ONLY when verified no prior custody exists; > 0 requires source reference
  constraint opening_balances_oq09_rule check (
    amount_egp <> 'NaN'::numeric
    and amount_egp < 'Infinity'::numeric
    and amount_egp > '-Infinity'::numeric
    and (
      (amount_egp = 0 and no_prior_custody_verified = true)
      or (amount_egp > 0 and source_reference is not null and char_length(trim(source_reference)) >= 3)
    )
  )
);

-- Guard against duplicate opening balances per campaign & custodian (handles NULL treasury custodian safely)
create unique index if not exists idx_opening_balances_unique_treasury
  on public.opening_balances (campaign_id)
  where custodian_kind = 'treasury' and custodian_user_id is null;

create unique index if not exists idx_opening_balances_unique_member
  on public.opening_balances (campaign_id, custodian_user_id)
  where custodian_kind = 'member' and custodian_user_id is not null;

create index if not exists idx_opening_balances_campaign
  on public.opening_balances (campaign_id);

-- XCT-02: Strictly Append-Only Operational Audit Log (PM #41-#42 / P08 / FR-054)
create table if not exists public.audit_log (
  id uuid primary key default gen_random_uuid(),
  campaign_id uuid references public.campaigns(id) on delete restrict,
  actor_id uuid references public.user_profiles(id) on delete restrict,
  action text not null check (char_length(trim(action)) >= 2),
  entity_type text not null check (char_length(trim(entity_type)) >= 2),
  entity_id uuid,
  before_summary jsonb,
  after_summary jsonb,
  reason text,
  created_at timestamptz not null default now()
);

create index if not exists idx_audit_log_created_at
  on public.audit_log (created_at desc);

create index if not exists idx_audit_log_campaign
  on public.audit_log (campaign_id, created_at desc);

-- 3. Updated-at & Immutability Triggers

create or replace function public.set_updated_at()
returns trigger
language plpgsql
set search_path = public, pg_temp
as $$
begin
  new.updated_at := now();
  return new;
end;
$$;

drop trigger if exists trg_user_profiles_updated_at on public.user_profiles;
create trigger trg_user_profiles_updated_at
  before update on public.user_profiles
  for each row execute function public.set_updated_at();

drop trigger if exists trg_campaigns_updated_at on public.campaigns;
create trigger trg_campaigns_updated_at
  before update on public.campaigns
  for each row execute function public.set_updated_at();

drop trigger if exists trg_campaign_memberships_updated_at on public.campaign_memberships;
create trigger trg_campaign_memberships_updated_at
  before update on public.campaign_memberships
  for each row execute function public.set_updated_at();

-- Strictly forbid UPDATE or DELETE on audit_log (PM #42 / P08)
create or replace function public.prevent_audit_log_mutation()
returns trigger
language plpgsql
set search_path = public, pg_temp
as $$
begin
  raise exception 'audit_log is strictly append-only; UPDATE and DELETE are prohibited.'
    using errcode = '42501';
end;
$$;

drop trigger if exists trg_audit_log_immutable on public.audit_log;
create trigger trg_audit_log_immutable
  before update or delete on public.audit_log
  for each row execute function public.prevent_audit_log_mutation();

-- Prevent opening balance overwrite/deletion (BR-012 / P04)
create or replace function public.prevent_opening_balance_mutation()
returns trigger
language plpgsql
set search_path = public, pg_temp
as $$
begin
  raise exception 'opening_balances records are immutable once verified; use documented Admin corrections in Increment 2.'
    using errcode = '42501';
end;
$$;

drop trigger if exists trg_opening_balances_immutable on public.opening_balances;
create trigger trg_opening_balances_immutable
  before update or delete on public.opening_balances
  for each row execute function public.prevent_opening_balance_mutation();

-- Auto-create fail-closed deactivated user profile when an Auth user is invited/created.
-- Never trusts user_metadata for role or admin privileges (default Deny — P10).
create or replace function public.handle_new_auth_user()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_name text;
begin
  v_name := coalesce(nullif(trim(new.raw_user_meta_data ->> 'full_name'), ''), split_part(new.email, '@', 1), 'عضو جديد');
  if char_length(v_name) < 2 then
    v_name := 'عضو جديد';
  end if;

  insert into public.user_profiles (id, full_name, email, status, is_system_admin)
  values (new.id, v_name, coalesce(new.email, ''), 'deactivated', false)
  on conflict (id) do nothing;

  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_auth_user();

-- L-01: Defense-in-depth — revoke direct client execute privileges on trigger functions.
-- Normal trigger execution continues via table/trigger ownership context.
revoke all on function public.set_updated_at() from public, anon, authenticated;
revoke all on function public.prevent_audit_log_mutation() from public, anon, authenticated;
revoke all on function public.prevent_opening_balance_mutation() from public, anon, authenticated;
revoke all on function public.handle_new_auth_user() from public, anon, authenticated;

-- 4. Non-Recursive RLS Helper Functions (SECURITY DEFINER, locked search_path)

create or replace function public.is_active_user()
returns boolean
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  select exists (
    select 1
    from public.user_profiles p
    where p.id = auth.uid()
      and p.status = 'active'
  );
$$;

create or replace function public.is_system_admin()
returns boolean
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  select exists (
    select 1
    from public.user_profiles p
    where p.id = auth.uid()
      and p.status = 'active'
      and p.is_system_admin = true
  );
$$;

create or replace function public.is_campaign_member(target_campaign_id uuid)
returns boolean
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  select exists (
    select 1
    from public.campaign_memberships m
    join public.user_profiles p on p.id = m.user_id
    where m.campaign_id = target_campaign_id
      and m.user_id = auth.uid()
      and m.is_active = true
      and p.status = 'active'
  );
$$;

create or replace function public.is_campaign_admin(target_campaign_id uuid)
returns boolean
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  select exists (
    select 1
    from public.campaign_memberships m
    join public.user_profiles p on p.id = m.user_id
    where m.campaign_id = target_campaign_id
      and m.user_id = auth.uid()
      and m.is_active = true
      and m.role = 'admin'
      and p.status = 'active'
  );
$$;

revoke all on function public.is_active_user() from public, anon;
revoke all on function public.is_system_admin() from public, anon;
revoke all on function public.is_campaign_member(uuid) from public, anon;
revoke all on function public.is_campaign_admin(uuid) from public, anon;
grant execute on function public.is_active_user() to authenticated;
grant execute on function public.is_system_admin() to authenticated;
grant execute on function public.is_campaign_member(uuid) to authenticated;
grant execute on function public.is_campaign_admin(uuid) to authenticated;

-- 5. Enable Row Level Security (Default Deny on ALL tables)

alter table public.user_profiles enable row level security;
alter table public.admin_bootstrap_state enable row level security;
alter table public.campaigns enable row level security;
alter table public.campaign_memberships enable row level security;
alter table public.opening_balances enable row level security;
alter table public.audit_log enable row level security;

-- Lock down direct table write privileges; all mutations go through validated RPCs below
revoke all on table public.user_profiles from public, anon, authenticated;
revoke all on table public.admin_bootstrap_state from public, anon, authenticated;
revoke all on table public.campaigns from public, anon, authenticated;
revoke all on table public.campaign_memberships from public, anon, authenticated;
revoke all on table public.opening_balances from public, anon, authenticated;
revoke all on table public.audit_log from public, anon, authenticated;

grant select on table public.user_profiles to authenticated;
grant select on table public.campaigns to authenticated;
grant select on table public.campaign_memberships to authenticated;
grant select on table public.opening_balances to authenticated;
grant select on table public.audit_log to authenticated;

-- 6. RLS Policies (SELECT only — zero direct INSERT/UPDATE/DELETE from client)

-- user_profiles:
-- Active users see their own profile; active system Admins see the full team roster.
-- Deactivated users may read only their own minimal status so the UI shows the lockout screen;
-- ZERO operational tables are visible to deactivated accounts.
drop policy if exists user_profiles_select_self_or_admin on public.user_profiles;
create policy user_profiles_select_self_or_admin
  on public.user_profiles
  for select
  to authenticated
  using (
    id = auth.uid()
    or public.is_system_admin()
  );

-- admin_bootstrap_state: zero client access (default deny, no policies).

-- campaigns: strictly campaign-scoped (PM #7 / FR-004).
-- System Admins may see campaigns they administer (created campaigns automatically grant admin membership).
drop policy if exists campaigns_select_assigned on public.campaigns;
create policy campaigns_select_assigned
  on public.campaigns
  for select
  to authenticated
  using (
    public.is_campaign_member(id)
  );

-- campaign_memberships: active user sees own membership; campaign Admin / system Admin sees campaign roster.
drop policy if exists memberships_select_scoped on public.campaign_memberships;
create policy memberships_select_scoped
  on public.campaign_memberships
  for select
  to authenticated
  using (
    (user_id = auth.uid() and public.is_active_user())
    or public.is_campaign_admin(campaign_id)
    or public.is_system_admin()
  );

-- opening_balances: active campaign Admin and Supervisor read opening balances in their campaign (PM #6, #36-#37).
drop policy if exists opening_balances_select_scoped on public.opening_balances;
create policy opening_balances_select_scoped
  on public.opening_balances
  for select
  to authenticated
  using (
    public.is_campaign_admin(campaign_id)
    or (public.is_campaign_member(campaign_id) and (
      select m.role from public.campaign_memberships m
      where m.campaign_id = opening_balances.campaign_id
        and m.user_id = auth.uid()
        and m.is_active = true
      limit 1
    ) = 'supervisor')
  );

-- audit_log: STRICTLY system Admin only (PM #41). S and M denied server-side.
drop policy if exists audit_log_select_admin_only on public.audit_log;
create policy audit_log_select_admin_only
  on public.audit_log
  for select
  to authenticated
  using (
    public.is_system_admin()
  );

-- 7. Internal Audit Helper (NOT callable by clients)
create or replace function public.write_audit_event(
  p_campaign_id uuid,
  p_actor_id uuid,
  p_action text,
  p_entity_type text,
  p_entity_id uuid,
  p_before jsonb default null,
  p_after jsonb default null,
  p_reason text default null
)
returns void
language plpgsql
security definer
set search_path = public, pg_temp
as $$
begin
  insert into public.audit_log (
    campaign_id, actor_id, action, entity_type, entity_id, before_summary, after_summary, reason
  )
  values (
    p_campaign_id, p_actor_id, p_action, p_entity_type, p_entity_id, p_before, p_after, p_reason
  );
end;
$$;

revoke all on function public.write_audit_event(uuid, uuid, text, text, uuid, jsonb, jsonb, text) from public, anon, authenticated;

commit;
