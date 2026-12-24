-- =============================================================================
-- Mokhtalat Kheir (MKMS) — Increment 02 Financial Schema & Derived Views (T008)
-- Domains: MOD-03 (Donations), MOD-04 (Expenses & Reimbursements), MOD-05 (Custody & Transfers),
--          MOD-02 Closure/Carryover, XCT-02 Reversals & Audit Integrity
-- Non-negotiables:
--   - Zero editable balance columns (all balances derived live via SQL functions).
--   - Exact fixed-precision NUMERIC(14,2) for EGP (NUMERIC(18,6) unit price pre-rounding).
--   - Rejects NaN, +Infinity, -Infinity, and negative values on every monetary column.
--   - Strict default-deny RLS; zero direct client INSERT/UPDATE/DELETE privileges.
--   - Immutable append-only audit & financial records (compensating reversals only).
-- =============================================================================

begin;

-- 1. Enums
do $$ begin
  create type public.donation_kind as enum ('cash', 'in_kind');
exception when duplicate_object then null; end $$;

do $$ begin
  create type public.expense_review_status as enum ('pending_review', 'reviewed', 'disputed', 'resolved');
exception when duplicate_object then null; end $$;

do $$ begin
  create type public.transfer_status as enum (
    'pending_confirmation',
    'confirmed',
    'cancelled',
    'rejected',
    'disputed_reserved'
  );
exception when duplicate_object then null; end $$;

do $$ begin
  create type public.financial_reversal_target as enum (
    'donation',
    'expense',
    'reimbursement_settlement',
    'internal_transfer'
  );
exception when duplicate_object then null; end $$;

-- 2. Tables (UUID PKs, UTC timestamptz, ON DELETE RESTRICT)

-- MOD-03: Cash & In-Kind Donations
create table if not exists public.donations (
  id uuid primary key default gen_random_uuid(),
  campaign_id uuid not null references public.campaigns(id) on delete restrict,
  donation_kind public.donation_kind not null,
  donation_date date not null,
  collector_user_id uuid not null references public.user_profiles(id) on delete restrict,
  recorded_by uuid not null references public.user_profiles(id) on delete restrict,
  custodian_kind public.custodian_kind not null,
  custodian_user_id uuid references public.user_profiles(id) on delete restrict,
  -- Cash donations only (positive finite EGP; reversal rows keep positive magnitude + is_reversal = true)
  amount_egp numeric(14,2),
  -- In-kind donations only (strictly separated from cash balances — BR-003)
  item_name text,
  quantity numeric(14,3),
  unit_of_measure text,
  estimated_value_egp numeric(14,2),
  -- Optional donor metadata (privacy-friendly, anonymous supported)
  is_anonymous boolean not null default false,
  donor_name text,
  donor_phone text,
  purpose_tag text,
  source_reference text,
  notes text,
  idempotency_key text not null,
  is_reversal boolean not null default false,
  reversal_of uuid references public.donations(id) on delete restrict,
  reversal_reason text,
  created_at timestamptz not null default now(),
  constraint donations_custodian_match check (
    (custodian_kind = 'treasury' and custodian_user_id is null)
    or (custodian_kind = 'member' and custodian_user_id is not null)
  ),
  constraint donations_kind_payload check (
    (
      donation_kind = 'cash'
      and amount_egp is not null
      and amount_egp <> 'NaN'::numeric
      and amount_egp < 'Infinity'::numeric
      and amount_egp > '-Infinity'::numeric
      and amount_egp > 0
      and item_name is null
      and quantity is null
      and unit_of_measure is null
      and estimated_value_egp is null
    )
    or (
      donation_kind = 'in_kind'
      and amount_egp is null
      and item_name is not null and char_length(trim(item_name)) >= 2
      and quantity is not null
      and quantity <> 'NaN'::numeric
      and quantity < 'Infinity'::numeric
      and quantity > '-Infinity'::numeric
      and quantity > 0
      and unit_of_measure is not null and char_length(trim(unit_of_measure)) >= 1
      and (
        estimated_value_egp is null
        or (
          estimated_value_egp <> 'NaN'::numeric
          and estimated_value_egp < 'Infinity'::numeric
          and estimated_value_egp > '-Infinity'::numeric
          and estimated_value_egp >= 0
        )
      )
    )
  ),
  constraint donations_reversal_consistency check (
    (is_reversal = false and reversal_of is null)
    or (is_reversal = true and reversal_of is not null and reversal_reason is not null and char_length(trim(reversal_reason)) >= 5)
  ),
  constraint donations_idempotency_unique unique (idempotency_key)
);

create unique index if not exists idx_donations_single_reversal
  on public.donations (reversal_of)
  where reversal_of is not null;

create index if not exists idx_donations_campaign_date
  on public.donations (campaign_id, donation_date desc, created_at desc);

create index if not exists idx_donations_custodian
  on public.donations (campaign_id, custodian_kind, custodian_user_id);

-- MOD-04: Record-First Expenses (Campaign / Personal / Explicit Manual Mixed Split)
create table if not exists public.expenses (
  id uuid primary key default gen_random_uuid(),
  campaign_id uuid not null references public.campaigns(id) on delete restrict,
  category text not null check (char_length(trim(category)) >= 2),
  description text not null check (char_length(trim(description)) >= 2),
  expense_date date not null,
  purchaser_user_id uuid not null references public.user_profiles(id) on delete restrict,
  recorded_by uuid not null references public.user_profiles(id) on delete restrict,
  payment_custodian_kind public.custodian_kind,
  payment_custodian_user_id uuid references public.user_profiles(id) on delete restrict,
  -- High-precision optional qty x unit_price retained prior to ROUND_HALF_UP (OQ-36)
  quantity numeric(14,3),
  unit_price numeric(18,6),
  supplier_name text,
  notes text,
  receipt_storage_path text,
  source_reference text,
  campaign_funded_egp numeric(14,2) not null check (
    campaign_funded_egp <> 'NaN'::numeric
    and campaign_funded_egp < 'Infinity'::numeric
    and campaign_funded_egp > '-Infinity'::numeric
    and campaign_funded_egp >= 0
  ),
  personal_funded_egp numeric(14,2) not null check (
    personal_funded_egp <> 'NaN'::numeric
    and personal_funded_egp < 'Infinity'::numeric
    and personal_funded_egp > '-Infinity'::numeric
    and personal_funded_egp >= 0
  ),
  total_egp numeric(14,2) not null check (
    total_egp <> 'NaN'::numeric
    and total_egp < 'Infinity'::numeric
    and total_egp > '-Infinity'::numeric
    and total_egp > 0
  ),
  review_status public.expense_review_status not null default 'pending_review',
  reviewed_by uuid references public.user_profiles(id) on delete restrict,
  reviewed_at timestamptz,
  idempotency_key text not null,
  is_reversal boolean not null default false,
  reversal_of uuid references public.expenses(id) on delete restrict,
  reversal_reason text,
  created_at timestamptz not null default now(),
  constraint expenses_split_sum check (campaign_funded_egp + personal_funded_egp = total_egp),
  constraint expenses_custodian_match check (
    (campaign_funded_egp = 0 and payment_custodian_kind is null and payment_custodian_user_id is null)
    or (
      campaign_funded_egp > 0
      and (
        (payment_custodian_kind = 'treasury' and payment_custodian_user_id is null)
        or (payment_custodian_kind = 'member' and payment_custodian_user_id is not null)
      )
    )
  ),
  constraint expenses_qty_price_valid check (
    (quantity is null or (quantity <> 'NaN'::numeric and quantity < 'Infinity'::numeric and quantity > '-Infinity'::numeric and quantity > 0))
    and (unit_price is null or (unit_price <> 'NaN'::numeric and unit_price < 'Infinity'::numeric and unit_price > '-Infinity'::numeric and unit_price >= 0))
  ),
  constraint expenses_reversal_consistency check (
    (is_reversal = false and reversal_of is null)
    or (is_reversal = true and reversal_of is not null and reversal_reason is not null and char_length(trim(reversal_reason)) >= 5)
  ),
  constraint expenses_idempotency_unique unique (idempotency_key)
);

create unique index if not exists idx_expenses_single_reversal
  on public.expenses (reversal_of)
  where reversal_of is not null;

create index if not exists idx_expenses_campaign_date
  on public.expenses (campaign_id, expense_date desc, created_at desc);

create index if not exists idx_expenses_review_status
  on public.expenses (campaign_id, review_status);

create index if not exists idx_expenses_custodian
  on public.expenses (campaign_id, payment_custodian_kind, payment_custodian_user_id);

-- MOD-04: Append-Only Expense Review Events
create table if not exists public.expense_review_events (
  id uuid primary key default gen_random_uuid(),
  expense_id uuid not null references public.expenses(id) on delete restrict,
  campaign_id uuid not null references public.campaigns(id) on delete restrict,
  reviewer_id uuid not null references public.user_profiles(id) on delete restrict,
  from_status public.expense_review_status not null,
  to_status public.expense_review_status not null,
  reason text,
  created_at timestamptz not null default now()
);

create index if not exists idx_expense_review_events_expense
  on public.expense_review_events (expense_id, created_at desc);

-- MOD-04: Reimbursement Obligations (created automatically once per personal/mixed expense)
create table if not exists public.reimbursement_obligations (
  id uuid primary key default gen_random_uuid(),
  expense_id uuid not null unique references public.expenses(id) on delete restrict,
  campaign_id uuid not null references public.campaigns(id) on delete restrict,
  paying_member_id uuid not null references public.user_profiles(id) on delete restrict,
  original_amount_egp numeric(14,2) not null check (
    original_amount_egp <> 'NaN'::numeric
    and original_amount_egp < 'Infinity'::numeric
    and original_amount_egp > '-Infinity'::numeric
    and original_amount_egp > 0
  ),
  created_at timestamptz not null default now()
);

create index if not exists idx_reimb_obligations_campaign
  on public.reimbursement_obligations (campaign_id, paying_member_id);

-- MOD-04: Reimbursement Settlements (1 payment -> 1..N expense allocations; never creates a 2nd expense)
create table if not exists public.reimbursement_settlements (
  id uuid primary key default gen_random_uuid(),
  campaign_id uuid not null references public.campaigns(id) on delete restrict,
  payer_custodian_kind public.custodian_kind not null,
  payer_custodian_user_id uuid references public.user_profiles(id) on delete restrict,
  recipient_member_id uuid not null references public.user_profiles(id) on delete restrict,
  total_paid_egp numeric(14,2) not null check (
    total_paid_egp <> 'NaN'::numeric
    and total_paid_egp < 'Infinity'::numeric
    and total_paid_egp > '-Infinity'::numeric
    and total_paid_egp > 0
  ),
  settlement_date date not null,
  recorded_by uuid not null references public.user_profiles(id) on delete restrict,
  source_reference text,
  notes text,
  idempotency_key text not null,
  is_reversal boolean not null default false,
  reversal_of uuid references public.reimbursement_settlements(id) on delete restrict,
  reversal_reason text,
  created_at timestamptz not null default now(),
  constraint reimb_settlements_payer_match check (
    (payer_custodian_kind = 'treasury' and payer_custodian_user_id is null)
    or (payer_custodian_kind = 'member' and payer_custodian_user_id is not null)
  ),
  constraint reimb_settlements_reversal_consistency check (
    (is_reversal = false and reversal_of is null)
    or (is_reversal = true and reversal_of is not null and reversal_reason is not null and char_length(trim(reversal_reason)) >= 5)
  ),
  constraint reimb_settlements_idempotency_unique unique (idempotency_key)
);

create unique index if not exists idx_reimb_settlements_single_reversal
  on public.reimbursement_settlements (reversal_of)
  where reversal_of is not null;

create index if not exists idx_reimb_settlements_campaign
  on public.reimbursement_settlements (campaign_id, settlement_date desc, created_at desc);

create table if not exists public.reimbursement_allocations (
  id uuid primary key default gen_random_uuid(),
  settlement_id uuid not null references public.reimbursement_settlements(id) on delete restrict,
  obligation_id uuid not null references public.reimbursement_obligations(id) on delete restrict,
  expense_id uuid not null references public.expenses(id) on delete restrict,
  campaign_id uuid not null references public.campaigns(id) on delete restrict,
  allocated_amount_egp numeric(14,2) not null check (
    allocated_amount_egp <> 'NaN'::numeric
    and allocated_amount_egp < 'Infinity'::numeric
    and allocated_amount_egp > '-Infinity'::numeric
    and allocated_amount_egp > 0
  ),
  is_reversal boolean not null default false,
  created_at timestamptz not null default now()
);

create index if not exists idx_reimb_allocations_obligation
  on public.reimbursement_allocations (obligation_id);

create index if not exists idx_reimb_allocations_settlement
  on public.reimbursement_allocations (settlement_id);

-- MOD-05: Internal Custody Transfers (No auto-expiry; recipient-only confirm; disputed stays reserved)
create table if not exists public.internal_transfers (
  id uuid primary key default gen_random_uuid(),
  campaign_id uuid not null references public.campaigns(id) on delete restrict,
  from_custodian_kind public.custodian_kind not null,
  from_custodian_user_id uuid references public.user_profiles(id) on delete restrict,
  to_custodian_kind public.custodian_kind not null,
  to_custodian_user_id uuid references public.user_profiles(id) on delete restrict,
  amount_egp numeric(14,2) not null check (
    amount_egp <> 'NaN'::numeric
    and amount_egp < 'Infinity'::numeric
    and amount_egp > '-Infinity'::numeric
    and amount_egp > 0
  ),
  transfer_date date not null,
  initiated_by uuid not null references public.user_profiles(id) on delete restrict,
  status public.transfer_status not null default 'pending_confirmation',
  handover_claimed boolean not null default false,
  handover_claimed_at timestamptz,
  confirmed_by uuid references public.user_profiles(id) on delete restrict,
  confirmed_at timestamptz,
  action_by uuid references public.user_profiles(id) on delete restrict,
  action_at timestamptz,
  resolution_reason text,
  resolved_by uuid references public.user_profiles(id) on delete restrict,
  resolved_at timestamptz,
  notes text,
  idempotency_key text not null,
  is_reversal boolean not null default false,
  reversal_of uuid references public.internal_transfers(id) on delete restrict,
  reversal_reason text,
  created_at timestamptz not null default now(),
  constraint transfers_from_match check (
    (from_custodian_kind = 'treasury' and from_custodian_user_id is null)
    or (from_custodian_kind = 'member' and from_custodian_user_id is not null)
  ),
  constraint transfers_to_match check (
    (to_custodian_kind = 'treasury' and to_custodian_user_id is null)
    or (to_custodian_kind = 'member' and to_custodian_user_id is not null)
  ),
  constraint transfers_distinct_accounts check (
    not (
      from_custodian_kind = to_custodian_kind
      and coalesce(from_custodian_user_id, '00000000-0000-0000-0000-000000000000'::uuid)
        = coalesce(to_custodian_user_id, '00000000-0000-0000-0000-000000000000'::uuid)
    )
  ),
  constraint transfers_reversal_consistency check (
    (is_reversal = false and reversal_of is null)
    or (is_reversal = true and reversal_of is not null and reversal_reason is not null and char_length(trim(reversal_reason)) >= 5)
  ),
  constraint transfers_idempotency_unique unique (idempotency_key)
);

create unique index if not exists idx_internal_transfers_single_reversal
  on public.internal_transfers (reversal_of)
  where reversal_of is not null;

create index if not exists idx_internal_transfers_campaign_status
  on public.internal_transfers (campaign_id, status, created_at desc);

create index if not exists idx_internal_transfers_from
  on public.internal_transfers (campaign_id, from_custodian_kind, from_custodian_user_id, status);

create index if not exists idx_internal_transfers_to
  on public.internal_transfers (campaign_id, to_custodian_kind, to_custodian_user_id, status);

-- MOD-02 / MOD-05: Campaign Carryover (distinct from donations & expenses — BR-032)
create table if not exists public.campaign_carryovers (
  id uuid primary key default gen_random_uuid(),
  source_campaign_id uuid not null references public.campaigns(id) on delete restrict,
  target_campaign_id uuid not null references public.campaigns(id) on delete restrict,
  source_custodian_kind public.custodian_kind not null,
  source_custodian_user_id uuid references public.user_profiles(id) on delete restrict,
  target_custodian_kind public.custodian_kind not null,
  target_custodian_user_id uuid references public.user_profiles(id) on delete restrict,
  amount_egp numeric(14,2) not null check (
    amount_egp <> 'NaN'::numeric
    and amount_egp < 'Infinity'::numeric
    and amount_egp > '-Infinity'::numeric
    and amount_egp > 0
  ),
  purpose_restriction_tag text not null check (char_length(trim(purpose_restriction_tag)) >= 3),
  notes text,
  approved_by uuid not null references public.user_profiles(id) on delete restrict,
  approved_at timestamptz not null default now(),
  idempotency_key text not null unique,
  constraint carryovers_distinct_campaigns check (source_campaign_id <> target_campaign_id),
  constraint carryovers_source_match check (
    (source_custodian_kind = 'treasury' and source_custodian_user_id is null)
    or (source_custodian_kind = 'member' and source_custodian_user_id is not null)
  ),
  constraint carryovers_target_match check (
    (target_custodian_kind = 'treasury' and target_custodian_user_id is null)
    or (target_custodian_kind = 'member' and target_custodian_user_id is not null)
  )
);

-- MOD-02: Append-Only Campaign Closure Reconciliation Snapshots (OQ-18 / BR-032)
create table if not exists public.campaign_closure_snapshots (
  id uuid primary key default gen_random_uuid(),
  campaign_id uuid not null references public.campaigns(id) on delete restrict,
  closed_by uuid not null references public.user_profiles(id) on delete restrict,
  total_cash_egp numeric(14,2) not null,
  treasury_available_egp numeric(14,2) not null,
  member_custody_total_egp numeric(14,2) not null,
  reserved_transfers_egp numeric(14,2) not null,
  outstanding_reimbursements_egp numeric(14,2) not null,
  pending_expenses_count integer not null default 0,
  disputed_expenses_count integer not null default 0,
  surplus_disposition text not null check (surplus_disposition in ('zero', 'retained', 'carryover')),
  notes text,
  created_at timestamptz not null default now()
);

create index if not exists idx_closure_snapshots_campaign
  on public.campaign_closure_snapshots (campaign_id, created_at desc);

-- 3. Immutability Triggers (Strict Append-Only Financial Records — P04 / P08 / BR-012)

create or replace function public.prevent_financial_record_mutation()
returns trigger
language plpgsql
set search_path = public, pg_temp
as $$
begin
  raise exception 'Financial records in % are strictly immutable; use Admin compensating reversals.', tg_table_name
    using errcode = '42501';
end;
$$;

create or replace function public.guard_expense_update()
returns trigger
language plpgsql
set search_path = public, pg_temp
as $$
begin
  if new.id <> old.id
     or new.campaign_id <> old.campaign_id
     or new.category <> old.category
     or new.description <> old.description
     or new.expense_date <> old.expense_date
     or new.purchaser_user_id <> old.purchaser_user_id
     or new.recorded_by <> old.recorded_by
     or new.payment_custodian_kind is distinct from old.payment_custodian_kind
     or new.payment_custodian_user_id is distinct from old.payment_custodian_user_id
     or new.campaign_funded_egp <> old.campaign_funded_egp
     or new.personal_funded_egp <> old.personal_funded_egp
     or new.total_egp <> old.total_egp
     or new.is_reversal <> old.is_reversal
     or new.reversal_of is distinct from old.reversal_of
     or new.idempotency_key <> old.idempotency_key
     or new.receipt_storage_path is distinct from old.receipt_storage_path then
    raise exception 'Expense core financial fields are immutable; only review_status updates via review_expense() are permitted.'
      using errcode = '42501';
  end if;
  return new;
end;
$$;

create or replace function public.guard_transfer_update()
returns trigger
language plpgsql
set search_path = public, pg_temp
as $$
begin
  if new.id <> old.id
     or new.campaign_id <> old.campaign_id
     or new.from_custodian_kind <> old.from_custodian_kind
     or new.from_custodian_user_id is distinct from old.from_custodian_user_id
     or new.to_custodian_kind <> old.to_custodian_kind
     or new.to_custodian_user_id is distinct from old.to_custodian_user_id
     or new.amount_egp <> old.amount_egp
     or new.transfer_date <> old.transfer_date
     or new.initiated_by <> old.initiated_by
     or new.is_reversal <> old.is_reversal
     or new.reversal_of is distinct from old.reversal_of
     or new.idempotency_key <> old.idempotency_key then
    raise exception 'Transfer core fields are immutable; only status transitions via respond_internal_transfer() are permitted.'
      using errcode = '42501';
  end if;
  if old.status in ('confirmed', 'cancelled', 'rejected') and new.status <> old.status then
    raise exception 'Finalized internal transfer cannot change status; use Admin reversal for confirmed transfers.'
      using errcode = '42501';
  end if;
  return new;
end;
$$;

drop trigger if exists trg_donations_immutable on public.donations;
create trigger trg_donations_immutable
  before update or delete on public.donations
  for each row execute function public.prevent_financial_record_mutation();

drop trigger if exists trg_expenses_no_delete on public.expenses;
create trigger trg_expenses_no_delete
  before delete on public.expenses
  for each row execute function public.prevent_financial_record_mutation();

drop trigger if exists trg_expenses_guard_update on public.expenses;
create trigger trg_expenses_guard_update
  before update on public.expenses
  for each row execute function public.guard_expense_update();

drop trigger if exists trg_expense_review_events_immutable on public.expense_review_events;
create trigger trg_expense_review_events_immutable
  before update or delete on public.expense_review_events
  for each row execute function public.prevent_financial_record_mutation();

drop trigger if exists trg_reimb_obligations_immutable on public.reimbursement_obligations;
create trigger trg_reimb_obligations_immutable
  before update or delete on public.reimbursement_obligations
  for each row execute function public.prevent_financial_record_mutation();

drop trigger if exists trg_reimb_settlements_immutable on public.reimbursement_settlements;
create trigger trg_reimb_settlements_immutable
  before update or delete on public.reimbursement_settlements
  for each row execute function public.prevent_financial_record_mutation();

drop trigger if exists trg_reimb_allocations_immutable on public.reimbursement_allocations;
create trigger trg_reimb_allocations_immutable
  before update or delete on public.reimbursement_allocations
  for each row execute function public.prevent_financial_record_mutation();

drop trigger if exists trg_internal_transfers_no_delete on public.internal_transfers;
create trigger trg_internal_transfers_no_delete
  before delete on public.internal_transfers
  for each row execute function public.prevent_financial_record_mutation();

drop trigger if exists trg_internal_transfers_guard_update on public.internal_transfers;
create trigger trg_internal_transfers_guard_update
  before update on public.internal_transfers
  for each row execute function public.guard_transfer_update();

drop trigger if exists trg_carryovers_immutable on public.campaign_carryovers;
create trigger trg_carryovers_immutable
  before update or delete on public.campaign_carryovers
  for each row execute function public.prevent_financial_record_mutation();

drop trigger if exists trg_closure_snapshots_immutable on public.campaign_closure_snapshots;
create trigger trg_closure_snapshots_immutable
  before update or delete on public.campaign_closure_snapshots
  for each row execute function public.prevent_financial_record_mutation();

revoke all on function public.prevent_financial_record_mutation() from public, anon, authenticated;
revoke all on function public.guard_expense_update() from public, anon, authenticated;
revoke all on function public.guard_transfer_update() from public, anon, authenticated;

-- 4. Authorization Helpers (SECURITY DEFINER, locked search_path)

create or replace function public.is_campaign_supervisor_or_admin(target_campaign_id uuid)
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
      and m.role in ('admin', 'supervisor')
      and p.status = 'active'
  );
$$;

create or replace function public.has_campaign_grant(target_campaign_id uuid, grant_name text)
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
      and case grant_name
        when 'treasury_custodian' then m.grant_treasury_custodian
        when 'reimburse_payer' then m.grant_reimburse_payer
        when 'bag_prep' then m.grant_bag_prep
        else false
      end
  );
$$;

create or replace function public.can_access_custodian(
  target_campaign_id uuid,
  p_kind public.custodian_kind,
  p_user_id uuid
)
returns boolean
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  select case
    when p_kind = 'treasury' then (
      public.is_campaign_admin(target_campaign_id)
      or public.has_campaign_grant(target_campaign_id, 'treasury_custodian')
    )
    when p_kind = 'member' then (
      public.is_campaign_member(target_campaign_id)
      and p_user_id = auth.uid()
    )
    else false
  end;
$$;

-- Helper for expenses RLS without recursion
create or replace function public.is_own_expense(target_expense_id uuid)
returns boolean
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  select exists (
    select 1
    from public.expenses e
    where e.id = target_expense_id
      and (e.recorded_by = auth.uid() or e.purchaser_user_id = auth.uid())
      and public.is_campaign_member(e.campaign_id)
  );
$$;

revoke all on function public.is_campaign_supervisor_or_admin(uuid) from public, anon;
revoke all on function public.has_campaign_grant(uuid, text) from public, anon;
revoke all on function public.can_access_custodian(uuid, public.custodian_kind, uuid) from public, anon;
revoke all on function public.is_own_expense(uuid) from public, anon;
grant execute on function public.is_campaign_supervisor_or_admin(uuid) to authenticated;
grant execute on function public.has_campaign_grant(uuid, text) to authenticated;
grant execute on function public.can_access_custodian(uuid, public.custodian_kind, uuid) to authenticated;
grant execute on function public.is_own_expense(uuid) to authenticated;

-- 5. Enable RLS & Default-Deny Writes on ALL Increment 02 Tables

alter table public.donations enable row level security;
alter table public.expenses enable row level security;
alter table public.expense_review_events enable row level security;
alter table public.reimbursement_obligations enable row level security;
alter table public.reimbursement_settlements enable row level security;
alter table public.reimbursement_allocations enable row level security;
alter table public.internal_transfers enable row level security;
alter table public.campaign_carryovers enable row level security;
alter table public.campaign_closure_snapshots enable row level security;

revoke all on table public.donations from public, anon, authenticated;
revoke all on table public.expenses from public, anon, authenticated;
revoke all on table public.expense_review_events from public, anon, authenticated;
revoke all on table public.reimbursement_obligations from public, anon, authenticated;
revoke all on table public.reimbursement_settlements from public, anon, authenticated;
revoke all on table public.reimbursement_allocations from public, anon, authenticated;
revoke all on table public.internal_transfers from public, anon, authenticated;
revoke all on table public.campaign_carryovers from public, anon, authenticated;
revoke all on table public.campaign_closure_snapshots from public, anon, authenticated;

grant select on table public.donations to authenticated;
grant select on table public.expenses to authenticated;
grant select on table public.expense_review_events to authenticated;
grant select on table public.reimbursement_obligations to authenticated;
grant select on table public.reimbursement_settlements to authenticated;
grant select on table public.reimbursement_allocations to authenticated;
grant select on table public.internal_transfers to authenticated;
grant select on table public.campaign_carryovers to authenticated;
grant select on table public.campaign_closure_snapshots to authenticated;

-- SELECT Policies (Strict Campaign Isolation & Least Privilege)

drop policy if exists donations_select_scoped on public.donations;
create policy donations_select_scoped
  on public.donations
  for select
  to authenticated
  using (
    public.is_campaign_supervisor_or_admin(campaign_id)
    or (
      public.is_campaign_member(campaign_id)
      and (recorded_by = auth.uid() or collector_user_id = auth.uid() or custodian_user_id = auth.uid())
    )
  );

drop policy if exists expenses_select_scoped on public.expenses;
create policy expenses_select_scoped
  on public.expenses
  for select
  to authenticated
  using (
    public.is_campaign_supervisor_or_admin(campaign_id)
    or (
      public.is_campaign_member(campaign_id)
      and (recorded_by = auth.uid() or purchaser_user_id = auth.uid())
    )
  );

drop policy if exists expense_review_events_select_scoped on public.expense_review_events;
create policy expense_review_events_select_scoped
  on public.expense_review_events
  for select
  to authenticated
  using (
    public.is_campaign_supervisor_or_admin(campaign_id)
    or public.is_own_expense(expense_id)
  );

drop policy if exists reimb_obligations_select_scoped on public.reimbursement_obligations;
create policy reimb_obligations_select_scoped
  on public.reimbursement_obligations
  for select
  to authenticated
  using (
    public.is_campaign_supervisor_or_admin(campaign_id)
    or public.has_campaign_grant(campaign_id, 'reimburse_payer')
    or (public.is_campaign_member(campaign_id) and paying_member_id = auth.uid())
  );

drop policy if exists reimb_settlements_select_scoped on public.reimbursement_settlements;
create policy reimb_settlements_select_scoped
  on public.reimbursement_settlements
  for select
  to authenticated
  using (
    public.is_campaign_supervisor_or_admin(campaign_id)
    or (
      public.is_campaign_member(campaign_id)
      and (recipient_member_id = auth.uid() or payer_custodian_user_id = auth.uid() or recorded_by = auth.uid())
    )
  );

drop policy if exists reimb_allocations_select_scoped on public.reimbursement_allocations;
create policy reimb_allocations_select_scoped
  on public.reimbursement_allocations
  for select
  to authenticated
  using (
    public.is_campaign_supervisor_or_admin(campaign_id)
    or public.is_own_expense(expense_id)
  );

-- PM #14 & #15: M sees ONLY own transfers; S/A see all campaign transfers
drop policy if exists internal_transfers_select_scoped on public.internal_transfers;
create policy internal_transfers_select_scoped
  on public.internal_transfers
  for select
  to authenticated
  using (
    public.is_campaign_supervisor_or_admin(campaign_id)
    or (
      public.is_campaign_member(campaign_id)
      and (
        from_custodian_user_id = auth.uid()
        or to_custodian_user_id = auth.uid()
        or initiated_by = auth.uid()
        or (from_custodian_kind = 'treasury' and public.has_campaign_grant(campaign_id, 'treasury_custodian'))
        or (to_custodian_kind = 'treasury' and public.has_campaign_grant(campaign_id, 'treasury_custodian'))
      )
    )
  );

drop policy if exists campaign_carryovers_select_scoped on public.campaign_carryovers;
create policy campaign_carryovers_select_scoped
  on public.campaign_carryovers
  for select
  to authenticated
  using (
    public.is_campaign_supervisor_or_admin(source_campaign_id)
    or public.is_campaign_supervisor_or_admin(target_campaign_id)
  );

drop policy if exists closure_snapshots_select_scoped on public.campaign_closure_snapshots;
create policy closure_snapshots_select_scoped
  on public.campaign_closure_snapshots
  for select
  to authenticated
  using (
    public.is_campaign_supervisor_or_admin(campaign_id)
  );

-- 6. Single-Source-of-Truth Balance Derivation Function (Internal & Trusted — BR-013 / data-model.md §2)
create or replace function public.compute_custody_balance_internal(
  p_campaign_id uuid,
  p_kind public.custodian_kind,
  p_user_id uuid
)
returns table (
  opening_egp numeric(14,2),
  cash_donations_egp numeric(14,2),
  transfers_in_egp numeric(14,2),
  transfers_out_confirmed_egp numeric(14,2),
  transfers_out_reserved_egp numeric(14,2),
  transfers_in_pending_egp numeric(14,2),
  expenses_funded_egp numeric(14,2),
  reimbursements_paid_egp numeric(14,2),
  carryover_in_egp numeric(14,2),
  carryover_out_egp numeric(14,2),
  available_egp numeric(14,2),
  total_including_reserved_egp numeric(14,2)
)
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  with vals as (
    select
      coalesce((
        select sum(ob.amount_egp)
        from public.opening_balances ob
        where ob.campaign_id = p_campaign_id
          and ob.custodian_kind = p_kind
          and ob.custodian_user_id is not distinct from p_user_id
      ), 0)::numeric(14,2) as v_opening,

      coalesce((
        select sum(case when d.is_reversal then -d.amount_egp else d.amount_egp end)
        from public.donations d
        where d.campaign_id = p_campaign_id
          and d.donation_kind = 'cash'
          and d.custodian_kind = p_kind
          and d.custodian_user_id is not distinct from p_user_id
      ), 0)::numeric(14,2) as v_donations,

      coalesce((
        select sum(t.amount_egp)
        from public.internal_transfers t
        where t.campaign_id = p_campaign_id
          and t.status = 'confirmed'
          and t.to_custodian_kind = p_kind
          and t.to_custodian_user_id is not distinct from p_user_id
      ), 0)::numeric(14,2) as v_transfers_in,

      coalesce((
        select sum(t.amount_egp)
        from public.internal_transfers t
        where t.campaign_id = p_campaign_id
          and t.status = 'confirmed'
          and t.from_custodian_kind = p_kind
          and t.from_custodian_user_id is not distinct from p_user_id
      ), 0)::numeric(14,2) as v_transfers_out_conf,

      coalesce((
        select sum(t.amount_egp)
        from public.internal_transfers t
        where t.campaign_id = p_campaign_id
          and t.status in ('pending_confirmation', 'disputed_reserved')
          and t.from_custodian_kind = p_kind
          and t.from_custodian_user_id is not distinct from p_user_id
      ), 0)::numeric(14,2) as v_transfers_out_res,

      coalesce((
        select sum(t.amount_egp)
        from public.internal_transfers t
        where t.campaign_id = p_campaign_id
          and t.status in ('pending_confirmation', 'disputed_reserved')
          and t.to_custodian_kind = p_kind
          and t.to_custodian_user_id is not distinct from p_user_id
      ), 0)::numeric(14,2) as v_transfers_in_pend,

      coalesce((
        select sum(case when e.is_reversal then -e.campaign_funded_egp else e.campaign_funded_egp end)
        from public.expenses e
        where e.campaign_id = p_campaign_id
          and e.campaign_funded_egp > 0
          and e.payment_custodian_kind = p_kind
          and e.payment_custodian_user_id is not distinct from p_user_id
      ), 0)::numeric(14,2) as v_expenses,

      coalesce((
        select sum(case when s.is_reversal then -s.total_paid_egp else s.total_paid_egp end)
        from public.reimbursement_settlements s
        where s.campaign_id = p_campaign_id
          and s.payer_custodian_kind = p_kind
          and s.payer_custodian_user_id is not distinct from p_user_id
      ), 0)::numeric(14,2) as v_reimb_paid,

      coalesce((
        select sum(c.amount_egp)
        from public.campaign_carryovers c
        where c.target_campaign_id = p_campaign_id
          and c.target_custodian_kind = p_kind
          and c.target_custodian_user_id is not distinct from p_user_id
      ), 0)::numeric(14,2) as v_carry_in,

      coalesce((
        select sum(c.amount_egp)
        from public.campaign_carryovers c
        where c.source_campaign_id = p_campaign_id
          and c.source_custodian_kind = p_kind
          and c.source_custodian_user_id is not distinct from p_user_id
      ), 0)::numeric(14,2) as v_carry_out
  )
  select
    v_opening,
    v_donations,
    v_transfers_in,
    v_transfers_out_conf,
    v_transfers_out_res,
    v_transfers_in_pend,
    v_expenses,
    v_reimb_paid,
    v_carry_in,
    v_carry_out,
    (v_opening + v_donations + v_transfers_in - v_transfers_out_conf - v_transfers_out_res - v_expenses - v_reimb_paid + v_carry_in - v_carry_out)::numeric(14,2),
    (v_opening + v_donations + v_transfers_in - v_transfers_out_conf - v_expenses - v_reimb_paid + v_carry_in - v_carry_out)::numeric(14,2)
  from vals;
$$;

revoke all on function public.compute_custody_balance_internal(uuid, public.custodian_kind, uuid) from public, anon, authenticated;

-- 7. Private Storage Bucket for Optional Expense Receipts (T010 / F-01 / OQ-33 / OQ-36)
create or replace function public.can_upload_expense_receipt(p_object_name text)
returns boolean
language plpgsql
stable
security definer
set search_path = public, pg_temp
as $$
declare
  v_parts text[];
  v_camp_id uuid;
begin
  v_parts := string_to_array(coalesce(p_object_name, ''), '/');
  if array_length(v_parts, 1) <> 3 or position('..' in coalesce(p_object_name, '')) > 0 then
    return false;
  end if;
  if v_parts[2] <> coalesce(auth.uid()::text, '') then
    return false;
  end if;
  begin
    v_camp_id := v_parts[1]::uuid;
  exception when invalid_text_representation then
    return false;
  end;
  return public.is_campaign_member(v_camp_id);
end;
$$;

create or replace function public.can_read_expense_receipt(p_object_name text)
returns boolean
language plpgsql
stable
security definer
set search_path = public, pg_temp
as $$
declare
  v_parts text[];
  v_camp_id uuid;
begin
  v_parts := string_to_array(coalesce(p_object_name, ''), '/');
  if array_length(v_parts, 1) <> 3 or position('..' in coalesce(p_object_name, '')) > 0 then
    return false;
  end if;
  begin
    v_camp_id := v_parts[1]::uuid;
  exception when invalid_text_representation then
    return false;
  end;
  if public.is_campaign_supervisor_or_admin(v_camp_id) then
    return true;
  end if;
  return (v_parts[2] = coalesce(auth.uid()::text, '') and public.is_campaign_member(v_camp_id));
end;
$$;

revoke all on function public.can_upload_expense_receipt(text) from public, anon;
revoke all on function public.can_read_expense_receipt(text) from public, anon;
grant execute on function public.can_upload_expense_receipt(text) to authenticated;
grant execute on function public.can_read_expense_receipt(text) to authenticated;

do $$
begin
  if exists (select 1 from information_schema.tables where table_schema = 'storage' and table_name = 'buckets') then
    insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
    values (
      'expense-receipts',
      'expense-receipts',
      false,
      5242880,
      array['image/jpeg', 'image/png', 'image/webp', 'application/pdf']
    )
    on conflict (id) do nothing;
  end if;
exception when insufficient_privilege then
  raise notice 'Skipping storage.buckets insert due to privilege scope; verify expense-receipts bucket manually in Dashboard.';
end $$;

do $$
begin
  if exists (select 1 from information_schema.tables where table_schema = 'storage' and table_name = 'objects') then
    drop policy if exists expense_receipts_insert_member on storage.objects;
    create policy expense_receipts_insert_member
      on storage.objects
      for insert
      to authenticated
      with check (
        bucket_id = 'expense-receipts'
        and public.can_upload_expense_receipt(name)
      );

    drop policy if exists expense_receipts_select_scoped on storage.objects;
    create policy expense_receipts_select_scoped
      on storage.objects
      for select
      to authenticated
      using (
        bucket_id = 'expense-receipts'
        and public.can_read_expense_receipt(name)
      );
  end if;
exception when insufficient_privilege then
  raise notice 'Skipping storage.objects policies due to privilege scope; apply manually via Dashboard Storage Policies if needed.';
end $$;

commit;
