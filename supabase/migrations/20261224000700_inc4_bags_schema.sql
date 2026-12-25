-- =============================================================================
-- Mokhtalat Kheir (MKMS) — Increment 04 Schema Migration (T022)
-- Domains: MOD-07 (Bag Requests), MOD-08 (Preparation, Handover, Distribution, Issues)
-- Invariants:
--   - Exact Bag Conservation Law (BR-023): derived buckets only, zero editable totals.
--   - Non-negative counts, row-locked atomic transitions, idempotency keys.
--   - Partial in-kind consumption link (OQ-35 / BR-030) without warehouse SKU/bin bloat.
--   - Pending/disputed returns, damage, loss stay reserved until confirmed/resolved (OQ-20/OQ-32).
--   - All mutations via SECURITY DEFINER RPCs; default-deny RLS on all tables.
-- =============================================================================

begin;

-- 1. Enums
do $$ begin
  create type public.bag_request_status as enum ('pending', 'partially_approved', 'approved', 'rejected', 'cancelled');
exception when duplicate_object then null; end $$;

do $$ begin
  create type public.bag_distribution_kind as enum ('named', 'unnamed');
exception when duplicate_object then null; end $$;

do $$ begin
  create type public.bag_link_proposal_status as enum ('pending', 'approved', 'rejected');
exception when duplicate_object then null; end $$;

do $$ begin
  create type public.bag_issue_kind as enum ('return', 'damage', 'loss');
exception when duplicate_object then null; end $$;

do $$ begin
  create type public.bag_issue_source as enum ('member_custody', 'available_stock');
exception when duplicate_object then null; end $$;

do $$ begin
  create type public.bag_issue_status as enum ('pending', 'confirmed', 'rejected', 'disputed', 'resolved');
exception when duplicate_object then null; end $$;

do $$ begin
  create type public.bag_issue_resolution_outcome as enum (
    'restored_to_available',
    'confirmed_loss_damage',
    'returned_to_custody'
  );
exception when duplicate_object then null; end $$;

-- 2. Tables

-- MOD-07: Quantity-first Bag Requests (optional names collapsed — OQ-10 / BR-014 / BR-020)
create table if not exists public.bag_requests (
  id uuid primary key default gen_random_uuid(),
  campaign_id uuid not null references public.campaigns(id) on delete restrict,
  requester_user_id uuid not null references public.user_profiles(id) on delete restrict,
  request_date date not null default current_date,
  requested_qty integer not null check (requested_qty > 0 and requested_qty <= 100000),
  approved_qty integer not null default 0 check (approved_qty >= 0 and approved_qty <= requested_qty),
  status public.bag_request_status not null default 'pending',
  beneficiary_hints text,
  notes text,
  decision_notes text,
  reviewed_by uuid references public.user_profiles(id) on delete restrict,
  reviewed_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_bag_requests_campaign
  on public.bag_requests (campaign_id, status, created_at desc);

-- MOD-08: Bag Preparation Batches (BR-015)
create table if not exists public.bag_preparation_batches (
  id uuid primary key default gen_random_uuid(),
  campaign_id uuid not null references public.campaigns(id) on delete restrict,
  qty_prepared integer not null check (qty_prepared > 0 and qty_prepared <= 100000),
  batch_date date not null default current_date,
  batch_ref text,
  notes text,
  prepared_by uuid not null references public.user_profiles(id) on delete restrict,
  created_at timestamptz not null default now()
);

create index if not exists idx_bag_prep_campaign
  on public.bag_preparation_batches (campaign_id, batch_date desc);

-- MOD-03 / MOD-08: Simple Partial/Full In-Kind Consumption Links (OQ-35 / BR-030)
create table if not exists public.in_kind_consumption_links (
  id uuid primary key default gen_random_uuid(),
  campaign_id uuid not null references public.campaigns(id) on delete restrict,
  preparation_batch_id uuid not null references public.bag_preparation_batches(id) on delete restrict,
  donation_id uuid not null references public.donations(id) on delete restrict,
  consumed_qty numeric(14,3) not null check (
    consumed_qty <> 'NaN'::numeric
    and consumed_qty < 'Infinity'::numeric
    and consumed_qty > 0
  ),
  recorded_by uuid not null references public.user_profiles(id) on delete restrict,
  created_at timestamptz not null default now(),
  constraint in_kind_consumption_unique_batch_donation unique (preparation_batch_id, donation_id)
);

create index if not exists idx_in_kind_consumption_donation
  on public.in_kind_consumption_links (donation_id);

-- MOD-08: Handover from Available Stock -> Member Bag Custody (BR-016)
create table if not exists public.bag_handovers (
  id uuid primary key default gen_random_uuid(),
  campaign_id uuid not null references public.campaigns(id) on delete restrict,
  request_id uuid references public.bag_requests(id) on delete restrict,
  member_user_id uuid not null references public.user_profiles(id) on delete restrict,
  handed_over_by uuid not null references public.user_profiles(id) on delete restrict,
  qty_handed_over integer not null check (qty_handed_over > 0 and qty_handed_over <= 100000),
  handover_date date not null default current_date,
  notes text,
  created_at timestamptz not null default now()
);

create index if not exists idx_bag_handovers_campaign_member
  on public.bag_handovers (campaign_id, member_user_id, created_at desc);

create index if not exists idx_bag_handovers_request
  on public.bag_handovers (request_id)
  where request_id is not null;

-- MOD-08: Final Distributions (Named + Unnamed; source_unnamed_id preserves conservation — BR-017..019)
create table if not exists public.bag_distributions (
  id uuid primary key default gen_random_uuid(),
  campaign_id uuid not null references public.campaigns(id) on delete restrict,
  distribution_kind public.bag_distribution_kind not null,
  beneficiary_id uuid references public.beneficiaries(id) on delete restrict,
  member_user_id uuid not null references public.user_profiles(id) on delete restrict,
  recorded_by uuid not null references public.user_profiles(id) on delete restrict,
  qty integer not null check (qty > 0 and qty <= 100000),
  distribution_date date not null default current_date,
  area text,
  notes text,
  is_additional_delivery boolean not null default false,
  additional_reason text,
  -- Non-null ONLY for rows reclassified from an existing unnamed distribution (AC-023)
  source_unnamed_id uuid references public.bag_distributions(id) on delete restrict,
  created_at timestamptz not null default now(),
  constraint bag_dist_kind_match check (
    (distribution_kind = 'named' and beneficiary_id is not null)
    or (distribution_kind = 'unnamed' and beneficiary_id is null and source_unnamed_id is null)
  ),
  constraint bag_dist_additional_reason check (
    not is_additional_delivery or (additional_reason is not null and char_length(trim(additional_reason)) >= 3)
  )
);

create index if not exists idx_bag_distributions_campaign
  on public.bag_distributions (campaign_id, distribution_date desc);

create index if not exists idx_bag_distributions_beneficiary
  on public.bag_distributions (campaign_id, beneficiary_id)
  where beneficiary_id is not null;

create index if not exists idx_bag_distributions_source_unnamed
  on public.bag_distributions (source_unnamed_id)
  where source_unnamed_id is not null;

-- MOD-08: Unnamed -> Named Link Proposals (OQ-21 / OQ-33 / PM #33)
create table if not exists public.bag_link_proposals (
  id uuid primary key default gen_random_uuid(),
  campaign_id uuid not null references public.campaigns(id) on delete restrict,
  source_unnamed_id uuid not null references public.bag_distributions(id) on delete restrict,
  beneficiary_id uuid not null references public.beneficiaries(id) on delete restrict,
  qty integer not null check (qty > 0 and qty <= 100000),
  status public.bag_link_proposal_status not null default 'pending',
  notes text,
  proposed_by uuid not null references public.user_profiles(id) on delete restrict,
  reviewed_by uuid references public.user_profiles(id) on delete restrict,
  reviewed_at timestamptz,
  review_reason text,
  resulting_distribution_id uuid references public.bag_distributions(id) on delete restrict,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_bag_link_proposals_campaign
  on public.bag_link_proposals (campaign_id, status, created_at desc);

-- MOD-08: Bag Returns, Damage & Loss (OQ-20 / OQ-32 / BR-021..022 / BR-031 / PM #34-#35)
create table if not exists public.bag_issues (
  id uuid primary key default gen_random_uuid(),
  campaign_id uuid not null references public.campaigns(id) on delete restrict,
  issue_kind public.bag_issue_kind not null,
  source_kind public.bag_issue_source not null,
  member_user_id uuid references public.user_profiles(id) on delete restrict,
  qty integer not null check (qty > 0 and qty <= 100000),
  issue_date date not null default current_date,
  status public.bag_issue_status not null default 'pending',
  resolution_outcome public.bag_issue_resolution_outcome,
  reason text not null check (char_length(trim(reason)) >= 3),
  recorded_by uuid not null references public.user_profiles(id) on delete restrict,
  reviewed_by uuid references public.user_profiles(id) on delete restrict,
  reviewed_at timestamptz,
  review_reason text,
  resolved_by uuid references public.user_profiles(id) on delete restrict,
  resolved_at timestamptz,
  resolution_reason text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint bag_issues_source_match check (
    (source_kind = 'member_custody' and member_user_id is not null)
    or (source_kind = 'available_stock' and member_user_id is null and issue_kind in ('damage', 'loss'))
  )
);

create index if not exists idx_bag_issues_campaign
  on public.bag_issues (campaign_id, status, created_at desc);

-- Idempotency table for Increment 04 bag mutations
create table if not exists public.bag_idempotency_keys (
  idempotency_key text primary key check (char_length(trim(idempotency_key)) between 8 and 128),
  actor_id uuid not null references public.user_profiles(id) on delete restrict,
  campaign_id uuid not null references public.campaigns(id) on delete restrict,
  operation text not null,
  result_id uuid not null,
  created_at timestamptz not null default now()
);

-- 3. Triggers (updated_at + immutability / no hard deletes)

drop trigger if exists trg_bag_requests_updated_at on public.bag_requests;
create trigger trg_bag_requests_updated_at
  before update on public.bag_requests
  for each row execute function public.set_updated_at();

drop trigger if exists trg_bag_link_proposals_updated_at on public.bag_link_proposals;
create trigger trg_bag_link_proposals_updated_at
  before update on public.bag_link_proposals
  for each row execute function public.set_updated_at();

drop trigger if exists trg_bag_issues_updated_at on public.bag_issues;
create trigger trg_bag_issues_updated_at
  before update on public.bag_issues
  for each row execute function public.set_updated_at();

create or replace function public.prevent_bag_ledger_mutation()
returns trigger
language plpgsql
set search_path = public, pg_temp
as $$
begin
  raise exception 'Bag ledger entries are immutable; UPDATE and DELETE are prohibited.'
    using errcode = '42501';
end;
$$;

revoke all on function public.prevent_bag_ledger_mutation() from public, anon, authenticated;

drop trigger if exists trg_bag_prep_immutable on public.bag_preparation_batches;
create trigger trg_bag_prep_immutable
  before update or delete on public.bag_preparation_batches
  for each row execute function public.prevent_bag_ledger_mutation();

drop trigger if exists trg_in_kind_consumption_immutable on public.in_kind_consumption_links;
create trigger trg_in_kind_consumption_immutable
  before update or delete on public.in_kind_consumption_links
  for each row execute function public.prevent_bag_ledger_mutation();

drop trigger if exists trg_bag_handovers_immutable on public.bag_handovers;
create trigger trg_bag_handovers_immutable
  before update or delete on public.bag_handovers
  for each row execute function public.prevent_bag_ledger_mutation();

drop trigger if exists trg_bag_distributions_immutable on public.bag_distributions;
create trigger trg_bag_distributions_immutable
  before update or delete on public.bag_distributions
  for each row execute function public.prevent_bag_ledger_mutation();

-- 4. Internal Conservation Helper Functions (NOT callable by clients)

create or replace function public.compute_member_bag_custody_internal(
  p_campaign_id uuid,
  p_member_user_id uuid
)
returns table (
  handed_over_qty integer,
  delivered_named_qty integer,
  delivered_unnamed_net_qty integer,
  delivered_total_qty integer,
  confirmed_returned_qty integer,
  confirmed_damage_loss_qty integer,
  reserved_pending_qty integer,
  reserved_disputed_qty integer,
  available_custody_qty integer,
  total_custody_including_reserved_qty integer
)
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  with vals as (
    select
      coalesce((
        select sum(h.qty_handed_over)
        from public.bag_handovers h
        where h.campaign_id = p_campaign_id and h.member_user_id = p_member_user_id
      ), 0)::integer as v_handed,

      -- Reclassified named rows (source_unnamed_id IS NOT NULL) count as named,
      -- while original unnamed rows are reduced by linked qty so total NEVER double counts!
      coalesce((
        select sum(d.qty)
        from public.bag_distributions d
        where d.campaign_id = p_campaign_id
          and d.distribution_kind = 'named'
          and (
            (d.source_unnamed_id is null and d.member_user_id = p_member_user_id)
            or exists (
              select 1 from public.bag_distributions src
              where src.id = d.source_unnamed_id and src.member_user_id = p_member_user_id
            )
          )
      ), 0)::integer as v_named,

      greatest(0, coalesce((
        select sum(d.qty)
        from public.bag_distributions d
        where d.campaign_id = p_campaign_id
          and d.distribution_kind = 'unnamed'
          and d.member_user_id = p_member_user_id
      ), 0) - coalesce((
        select sum(l.qty)
        from public.bag_distributions l
        join public.bag_distributions src on src.id = l.source_unnamed_id
        where l.campaign_id = p_campaign_id
          and src.member_user_id = p_member_user_id
      ), 0))::integer as v_unnamed_net,

      coalesce((
        select sum(i.qty)
        from public.bag_issues i
        where i.campaign_id = p_campaign_id
          and i.source_kind = 'member_custody'
          and i.member_user_id = p_member_user_id
          and (
            (i.issue_kind = 'return' and i.status = 'confirmed')
            or (i.status = 'resolved' and i.resolution_outcome = 'restored_to_available')
          )
      ), 0)::integer as v_ret_conf,

      coalesce((
        select sum(i.qty)
        from public.bag_issues i
        where i.campaign_id = p_campaign_id
          and i.source_kind = 'member_custody'
          and i.member_user_id = p_member_user_id
          and (
            (i.issue_kind in ('damage', 'loss') and i.status = 'confirmed')
            or (i.status = 'resolved' and i.resolution_outcome = 'confirmed_loss_damage')
          )
      ), 0)::integer as v_dmg_conf,

      coalesce((
        select sum(i.qty)
        from public.bag_issues i
        where i.campaign_id = p_campaign_id
          and i.source_kind = 'member_custody'
          and i.member_user_id = p_member_user_id
          and i.status = 'pending'
      ), 0)::integer as v_pend,

      coalesce((
        select sum(i.qty)
        from public.bag_issues i
        where i.campaign_id = p_campaign_id
          and i.source_kind = 'member_custody'
          and i.member_user_id = p_member_user_id
          and i.status = 'disputed'
      ), 0)::integer as v_disp
  )
  select
    v_handed,
    v_named,
    v_unnamed_net,
    (v_named + v_unnamed_net)::integer,
    v_ret_conf,
    v_dmg_conf,
    v_pend,
    v_disp,
    (v_handed - (v_named + v_unnamed_net) - v_ret_conf - v_dmg_conf - v_pend - v_disp)::integer,
    (v_handed - (v_named + v_unnamed_net) - v_ret_conf - v_dmg_conf)::integer
  from vals;
$$;

create or replace function public.compute_campaign_available_bags_internal(
  p_campaign_id uuid
)
returns integer
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  select (
    coalesce((select sum(qty_prepared) from public.bag_preparation_batches where campaign_id = p_campaign_id), 0)
    - coalesce((select sum(qty_handed_over) from public.bag_handovers where campaign_id = p_campaign_id), 0)
    + coalesce((
      select sum(qty) from public.bag_issues
      where campaign_id = p_campaign_id
        and source_kind = 'member_custody'
        and (
          (issue_kind = 'return' and status = 'confirmed')
          or (status = 'resolved' and resolution_outcome = 'restored_to_available')
        )
    ), 0)
    - coalesce((
      select sum(qty) from public.bag_issues
      where campaign_id = p_campaign_id
        and source_kind = 'available_stock'
        and status in ('pending', 'confirmed', 'disputed')
    ), 0)
    - coalesce((
      select sum(qty) from public.bag_issues
      where campaign_id = p_campaign_id
        and source_kind = 'available_stock'
        and status = 'resolved'
        and resolution_outcome = 'confirmed_loss_damage'
    ), 0)
  )::integer;
$$;

revoke all on function public.compute_member_bag_custody_internal(uuid, uuid) from public, anon, authenticated;
revoke all on function public.compute_campaign_available_bags_internal(uuid) from public, anon, authenticated;

-- 5. Enable RLS & Revoke Direct Client Access (Default Deny)

alter table public.bag_requests enable row level security;
alter table public.bag_preparation_batches enable row level security;
alter table public.in_kind_consumption_links enable row level security;
alter table public.bag_handovers enable row level security;
alter table public.bag_distributions enable row level security;
alter table public.bag_link_proposals enable row level security;
alter table public.bag_issues enable row level security;
alter table public.bag_idempotency_keys enable row level security;

revoke all on table public.bag_requests from public, anon, authenticated;
revoke all on table public.bag_preparation_batches from public, anon, authenticated;
revoke all on table public.in_kind_consumption_links from public, anon, authenticated;
revoke all on table public.bag_handovers from public, anon, authenticated;
revoke all on table public.bag_distributions from public, anon, authenticated;
revoke all on table public.bag_link_proposals from public, anon, authenticated;
revoke all on table public.bag_issues from public, anon, authenticated;
revoke all on table public.bag_idempotency_keys from public, anon, authenticated;

-- All reads and mutations flow strictly through role-scoped RPCs in 20261224000800_inc4_bags_rpcs.sql.

commit;
