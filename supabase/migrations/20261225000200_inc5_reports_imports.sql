-- =============================================================================
-- Mokhtalat Kheir (MKMS) — Increment 05: Dashboard, Reports & Excel Imports
-- Migration: 20261225000200_inc5_reports_imports.sql
-- Forward-only migration (preserves all existing rows and DEC-052 rules).
-- =============================================================================

begin;

-- 1. Enums for Staged Historical Excel Imports (MOD-10 / OQ-08 / OQ-23 / OQ-34)
do $$
begin
  if not exists (select 1 from pg_type where typname = 'import_domain') then
    create type public.import_domain as enum ('donations', 'expenses', 'beneficiaries', 'bag_requests');
  end if;
  if not exists (select 1 from pg_type where typname = 'import_batch_status') then
    create type public.import_batch_status as enum ('staged', 'confirmed', 'cancelled');
  end if;
  if not exists (select 1 from pg_type where typname = 'import_row_type') then
    create type public.import_row_type as enum ('data', 'summary', 'invalid');
  end if;
  if not exists (select 1 from pg_type where typname = 'import_duplicate_status') then
    create type public.import_duplicate_status as enum ('none', 'hard_duplicate', 'overlap_duplicate', 'same_file_repeat');
  end if;
  if not exists (select 1 from pg_type where typname = 'import_row_decision') then
    create type public.import_row_decision as enum ('pending', 'import', 'skip');
  end if;
end $$;

-- 2. Staged Import Tables (RLS Enabled, Direct Client Writes Revoked)
create table if not exists public.import_batches (
  id uuid primary key default gen_random_uuid(),
  campaign_id uuid not null references public.campaigns(id) on delete restrict,
  domain public.import_domain not null,
  file_name text not null check (char_length(trim(file_name)) >= 1),
  file_hash text not null check (char_length(trim(file_hash)) >= 16),
  sheet_name text,
  column_mapping jsonb not null default '{}'::jsonb,
  status public.import_batch_status not null default 'staged',
  total_rows integer not null default 0 check (total_rows >= 0),
  valid_rows integer not null default 0 check (valid_rows >= 0),
  summary_rows integer not null default 0 check (summary_rows >= 0),
  invalid_rows integer not null default 0 check (invalid_rows >= 0),
  duplicate_rows integer not null default 0 check (duplicate_rows >= 0),
  overlap_rows integer not null default 0 check (overlap_rows >= 0),
  repeat_rows integer not null default 0 check (repeat_rows >= 0),
  committed_rows integer not null default 0 check (committed_rows >= 0),
  reconciliation_expected_egp numeric(14,2),
  reconciliation_computed_egp numeric(14,2),
  opening_balance_overlap_warning boolean not null default false,
  notes text,
  imported_by uuid not null references public.user_profiles(id) on delete restrict,
  confirmed_by uuid references public.user_profiles(id) on delete restrict,
  confirmed_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- Repeat-batch guard: cannot confirm the exact same file hash twice for the same (campaign, domain)
create unique index if not exists idx_import_batches_confirmed_hash_unique
  on public.import_batches (campaign_id, domain, file_hash)
  where status = 'confirmed';

create index if not exists idx_import_batches_campaign
  on public.import_batches (campaign_id, created_at desc);

create table if not exists public.import_staged_rows (
  id uuid primary key default gen_random_uuid(),
  batch_id uuid not null references public.import_batches(id) on delete cascade,
  campaign_id uuid not null references public.campaigns(id) on delete restrict,
  row_number integer not null check (row_number > 0),
  row_type public.import_row_type not null,
  duplicate_status public.import_duplicate_status not null default 'none',
  match_key text,
  normalized_payload jsonb not null default '{}'::jsonb,
  raw_payload jsonb not null default '{}'::jsonb,
  validation_errors jsonb not null default '[]'::jsonb,
  reviewer_decision public.import_row_decision not null default 'pending',
  committed_entity_id uuid,
  created_at timestamptz not null default now(),
  constraint import_staged_rows_unique_row unique (batch_id, row_number)
);

create index if not exists idx_import_staged_rows_batch
  on public.import_staged_rows (batch_id, row_number asc);

-- RLS & Privilege Lockdown
alter table public.import_batches enable row level security;
alter table public.import_staged_rows enable row level security;

revoke all on table public.import_batches from public, anon, authenticated;
revoke all on table public.import_staged_rows from public, anon, authenticated;

-- Admin-only read policies (mutations strictly via RPCs)
drop policy if exists import_batches_select_admin on public.import_batches;
create policy import_batches_select_admin
  on public.import_batches for select
  to authenticated
  using (public.is_campaign_admin(campaign_id));

drop policy if exists import_staged_rows_select_admin on public.import_staged_rows;
create policy import_staged_rows_select_admin
  on public.import_staged_rows for select
  to authenticated
  using (public.is_campaign_admin(campaign_id));

grant select on table public.import_batches to authenticated;
grant select on table public.import_staged_rows to authenticated;

drop trigger if exists trg_import_batches_updated_at on public.import_batches;
create trigger trg_import_batches_updated_at
  before update on public.import_batches
  for each row execute function public.set_updated_at();

-- Helper: Check PII Export Permission (PM #40: Admin OR Supervisor w/ explicit grant_pii_export)
create or replace function public.can_export_pii(target_campaign_id uuid)
returns boolean
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  select
    public.is_campaign_admin(target_campaign_id)
    or (
      public.is_campaign_supervisor_or_admin(target_campaign_id)
      and public.has_campaign_grant(target_campaign_id, 'pii_export')
    );
$$;

revoke all on function public.can_export_pii(uuid) from public, anon;
grant execute on function public.can_export_pii(uuid) to authenticated;

-- 3. Role-Based Dashboard Stats RPC (T028 / DEC-052 / PM #14–#15, #36)
create or replace function public.get_campaign_dashboard_stats(p_campaign_id uuid)
returns jsonb
language plpgsql
stable
security definer
set search_path = public, pg_temp
as $$
declare
  v_actor uuid := auth.uid();
  v_is_sa boolean := false;
  v_is_treasurer boolean := false;
  v_my_custody jsonb := null;
  v_treasury jsonb := null;
  v_my_bag_custody jsonb := null;
  v_fin_summary jsonb := null;
  v_expenses_by_source jsonb := null;
  v_beneficiary_stats jsonb := null;
  v_bag_stats jsonb := null;
  v_my_pending_in bigint := 0;
  v_my_pending_out bigint := 0;
  v_treasury_pending_in bigint := 0;
  v_treasury_pending_out bigint := 0;
  v_approved_unsettled_obligations numeric(14,2) := 0;
  v_member_custody_total numeric(14,2) := 0;
  v_member_custody_available numeric(14,2) := 0;
  v_has_treasurer boolean := false;
begin
  if v_actor is null or not public.is_campaign_member(p_campaign_id) then
    raise exception 'غير مصرح لك بالوصول إلى لوحة هذه الحملة.' using errcode = '42501';
  end if;

  v_is_sa := public.is_campaign_supervisor_or_admin(p_campaign_id);
  v_is_treasurer := public.has_campaign_grant(p_campaign_id, 'treasury_custodian');
  v_has_treasurer := public.has_active_treasury_custodian(p_campaign_id);

  -- Own member cash custody (always visible to active member)
  select to_jsonb(r) into v_my_custody
  from public.get_campaign_custody_balances(p_campaign_id) r
  where r.custodian_kind = 'member' and r.custodian_user_id = v_actor
  limit 1;

  -- Own pending transfers
  select
    count(*) filter (where to_custodian_kind = 'member' and to_custodian_user_id = v_actor),
    count(*) filter (where from_custodian_kind = 'member' and from_custodian_user_id = v_actor)
  into v_my_pending_in, v_my_pending_out
  from public.internal_transfers
  where campaign_id = p_campaign_id
    and status in ('pending_confirmation', 'disputed_reserved');

  -- Own bag custody
  select to_jsonb(b) into v_my_bag_custody
  from public.get_member_bag_custody(p_campaign_id) b
  where b.member_user_id = v_actor
  limit 1;

  -- Central Treasury card (strictly visible to S/A OR explicit treasury_custodian per DEC-052)
  if v_is_sa or v_is_treasurer then
    select to_jsonb(r) into v_treasury
    from public.get_campaign_custody_balances(p_campaign_id) r
    where r.custodian_kind = 'treasury'
    limit 1;

    select
      count(*) filter (where to_custodian_kind = 'treasury'),
      count(*) filter (where from_custodian_kind = 'treasury')
    into v_treasury_pending_in, v_treasury_pending_out
    from public.internal_transfers
    where campaign_id = p_campaign_id
      and status in ('pending_confirmation', 'disputed_reserved');

    select coalesce(sum(o.outstanding_amount_egp), 0)::numeric(14,2)
    into v_approved_unsettled_obligations
    from public.get_reimbursement_obligations_summary(p_campaign_id) o
    where o.expense_review_status = 'reviewed' and not o.is_expense_reversed;
  end if;

  -- Campaign-wide aggregates (strictly S/A ONLY — PM #36)
  if v_is_sa then
    select to_jsonb(s) into v_fin_summary
    from public.get_campaign_financial_summary(p_campaign_id) s
    limit 1;

    select
      coalesce(sum(r.total_including_reserved_egp), 0)::numeric(14,2),
      coalesce(sum(r.available_egp), 0)::numeric(14,2)
    into v_member_custody_total, v_member_custody_available
    from public.get_campaign_custody_balances(p_campaign_id) r
    where r.custodian_kind = 'member';

    select jsonb_build_object(
      'campaign_only_egp', coalesce(sum(case when is_reversal then -total_egp else total_egp end) filter (where campaign_funded_egp > 0 and personal_funded_egp = 0), 0)::numeric(14,2),
      'campaign_only_count', count(*) filter (where not is_reversal and campaign_funded_egp > 0 and personal_funded_egp = 0 and not exists (select 1 from public.expenses rx where rx.reversal_of = expenses.id)),
      'personal_only_egp', coalesce(sum(case when is_reversal then -total_egp else total_egp end) filter (where personal_funded_egp > 0 and campaign_funded_egp = 0), 0)::numeric(14,2),
      'personal_only_count', count(*) filter (where not is_reversal and personal_funded_egp > 0 and campaign_funded_egp = 0 and not exists (select 1 from public.expenses rx where rx.reversal_of = expenses.id)),
      'mixed_egp', coalesce(sum(case when is_reversal then -total_egp else total_egp end) filter (where campaign_funded_egp > 0 and personal_funded_egp > 0), 0)::numeric(14,2),
      'mixed_count', count(*) filter (where not is_reversal and campaign_funded_egp > 0 and personal_funded_egp > 0 and not exists (select 1 from public.expenses rx where rx.reversal_of = expenses.id))
    )
    into v_expenses_by_source
    from public.expenses
    where campaign_id = p_campaign_id;

    select jsonb_build_object(
      'total_in_campaign', (select count(*) from public.campaign_beneficiaries cb join public.beneficiaries b on b.id = cb.beneficiary_id where cb.campaign_id = p_campaign_id and b.merged_into_id is null),
      'active_in_campaign', (select count(*) from public.campaign_beneficiaries cb join public.beneficiaries b on b.id = cb.beneficiary_id where cb.campaign_id = p_campaign_id and cb.status = 'active' and b.merged_into_id is null),
      'unique_delivered', (select count(distinct bd.beneficiary_id) from public.bag_distributions bd where bd.campaign_id = p_campaign_id and bd.distribution_kind = 'named'),
      'with_national_id', (select count(*) from public.campaign_beneficiaries cb join public.beneficiaries b on b.id = cb.beneficiary_id where cb.campaign_id = p_campaign_id and b.merged_into_id is null and b.national_id_normalized is not null),
      'with_id_documents', (select count(distinct d.beneficiary_id) from public.beneficiary_id_documents d where d.campaign_id = p_campaign_id and d.is_current = true)
    )
    into v_beneficiary_stats;
  end if;

  -- Bag conservation summary (available to all campaign members, BR-023)
  select to_jsonb(bs) into v_bag_stats
  from public.get_bag_conservation_summary(p_campaign_id) bs
  limit 1;

  return jsonb_build_object(
    'scope', case when v_is_sa then 'campaign' when v_is_treasurer then 'treasurer' else 'member' end,
    'has_active_treasurer', v_has_treasurer,
    'my_custody', v_my_custody,
    'my_pending_transfers_in', v_my_pending_in,
    'my_pending_transfers_out', v_my_pending_out,
    'my_bag_custody', v_my_bag_custody,
    'treasury', v_treasury,
    'treasury_pending_transfers_in', v_treasury_pending_in,
    'treasury_pending_transfers_out', v_treasury_pending_out,
    'approved_unsettled_obligations_egp', v_approved_unsettled_obligations,
    'member_custody_total_egp', v_member_custody_total,
    'member_custody_available_egp', v_member_custody_available,
    'financial_summary', v_fin_summary,
    'expenses_by_source', v_expenses_by_source,
    'beneficiary_stats', v_beneficiary_stats,
    'bag_stats', v_bag_stats
  );
end;
$$;

revoke all on function public.get_campaign_dashboard_stats(uuid) from public, anon;
grant execute on function public.get_campaign_dashboard_stats(uuid) to authenticated;

-- 4. Full Filtered Reports RPC — 11 Authoritative Reports (Supervisor/Admin ONLY — PM #36–#37)
create or replace function public.get_campaign_reports_data(
  p_campaign_id uuid,
  p_date_from date default null,
  p_date_to date default null,
  p_member_user_id uuid default null,
  p_status text default null
)
returns jsonb
language plpgsql
stable
security definer
set search_path = public, pg_temp
as $$
declare
  v_actor uuid := auth.uid();
  v_fin_summary jsonb;
  v_custody jsonb;
  v_donations jsonb;
  v_expenses jsonb;
  v_transfers jsonb;
  v_obligations jsonb;
  v_settlements jsonb;
  v_beneficiaries jsonb;
  v_bag_requests jsonb;
  v_distributions jsonb;
  v_team_distribution jsonb;
  v_bag_summary jsonb;
  v_historical jsonb;
  v_can_pii_export boolean;
begin
  if v_actor is null or not public.is_campaign_supervisor_or_admin(p_campaign_id) then
    raise exception 'التقارير الشاملة متاحة للمشرفين والمدير فقط.' using errcode = '42501';
  end if;

  v_can_pii_export := public.can_export_pii(p_campaign_id);

  select to_jsonb(s) into v_fin_summary
  from public.get_campaign_financial_summary(p_campaign_id) s limit 1;

  select coalesce(jsonb_agg(to_jsonb(c) order by case when c.custodian_kind = 'treasury' then 0 else 1 end, c.custodian_label), '[]'::jsonb)
  into v_custody
  from public.get_campaign_custody_balances(p_campaign_id) c
  where p_member_user_id is null
     or (c.custodian_kind = 'member' and c.custodian_user_id = p_member_user_id);

  select coalesce(jsonb_agg(row_to_json(x) order by x.donation_date desc, x.created_at desc), '[]'::jsonb)
  into v_donations
  from (
    select
      d.id, d.donation_kind, d.donation_date, d.amount_egp, d.item_name, d.quantity,
      d.unit_of_measure, d.estimated_value_egp, d.is_anonymous,
      case when d.is_anonymous then 'متبرع فاعل خير' else coalesce(d.donor_name, '—') end as donor_display,
      d.purpose_tag, d.source_reference, d.notes, d.is_reversal, d.reversal_reason,
      d.collector_user_id, cp.full_name as collector_name,
      d.recorded_by, rp.full_name as recorded_by_name,
      d.custodian_kind,
      case when d.custodian_kind = 'treasury' then 'الخزينة المركزية' else coalesce(kp.full_name, '—') end as custodian_name,
      d.created_at
    from public.donations d
    join public.user_profiles cp on cp.id = d.collector_user_id
    join public.user_profiles rp on rp.id = d.recorded_by
    left join public.user_profiles kp on kp.id = d.custodian_user_id
    where d.campaign_id = p_campaign_id
      and (p_date_from is null or d.donation_date >= p_date_from)
      and (p_date_to is null or d.donation_date <= p_date_to)
      and (p_member_user_id is null or d.collector_user_id = p_member_user_id or d.custodian_user_id = p_member_user_id)
      and (p_status is null or p_status = '' or d.donation_kind::text = p_status or (p_status = 'reversal' and d.is_reversal = true))
  ) x;

  select coalesce(jsonb_agg(row_to_json(x) order by x.expense_date desc, x.created_at desc), '[]'::jsonb)
  into v_expenses
  from (
    select
      e.id, e.category, e.description, e.expense_date,
      e.total_egp, e.campaign_funded_egp, e.personal_funded_egp,
      case
        when e.campaign_funded_egp > 0 and e.personal_funded_egp > 0 then 'mixed'
        when e.personal_funded_egp > 0 then 'personal'
        else 'campaign'
      end as payment_source_mode,
      e.payment_custodian_kind,
      case
        when e.payment_custodian_kind = 'treasury' then 'الخزينة المركزية'
        when e.payment_custodian_kind = 'member' then coalesce(kp.full_name, '—')
        else 'مالي الخاص'
      end as payment_source_label,
      e.purchaser_user_id, pp.full_name as purchaser_name,
      e.recorded_by, rp.full_name as recorded_by_name,
      e.supplier_name, e.source_reference, e.notes,
      e.review_status, e.reviewed_at, revp.full_name as reviewed_by_name,
      e.is_reversal, e.reversal_reason, e.created_at
    from public.expenses e
    join public.user_profiles pp on pp.id = e.purchaser_user_id
    join public.user_profiles rp on rp.id = e.recorded_by
    left join public.user_profiles kp on kp.id = e.payment_custodian_user_id
    left join public.user_profiles revp on revp.id = e.reviewed_by
    where e.campaign_id = p_campaign_id
      and (p_date_from is null or e.expense_date >= p_date_from)
      and (p_date_to is null or e.expense_date <= p_date_to)
      and (p_member_user_id is null or e.purchaser_user_id = p_member_user_id or e.payment_custodian_user_id = p_member_user_id)
      and (p_status is null or p_status = '' or e.review_status::text = p_status or (p_status = 'reversal' and e.is_reversal = true))
  ) x;

  select coalesce(jsonb_agg(row_to_json(x) order by x.transfer_date desc, x.created_at desc), '[]'::jsonb)
  into v_transfers
  from (
    select
      t.id, t.transfer_date, t.amount_egp, t.status, t.handover_claimed,
      t.from_custodian_kind,
      case when t.from_custodian_kind = 'treasury' then 'الخزينة المركزية' else coalesce(fp.full_name, '—') end as from_label,
      t.to_custodian_kind,
      case when t.to_custodian_kind = 'treasury' then 'الخزينة المركزية' else coalesce(tp.full_name, '—') end as to_label,
      ip.full_name as initiated_by_name,
      cp.full_name as confirmed_by_name,
      t.confirmed_at, t.resolution_reason, t.notes, t.is_reversal, t.created_at
    from public.internal_transfers t
    left join public.user_profiles fp on fp.id = t.from_custodian_user_id
    left join public.user_profiles tp on tp.id = t.to_custodian_user_id
    join public.user_profiles ip on ip.id = t.initiated_by
    left join public.user_profiles cp on cp.id = t.confirmed_by
    where t.campaign_id = p_campaign_id
      and (p_date_from is null or t.transfer_date >= p_date_from)
      and (p_date_to is null or t.transfer_date <= p_date_to)
      and (p_member_user_id is null or t.from_custodian_user_id = p_member_user_id or t.to_custodian_user_id = p_member_user_id)
      and (p_status is null or p_status = '' or t.status::text = p_status)
  ) x;

  select coalesce(jsonb_agg(to_jsonb(o) order by o.expense_date desc), '[]'::jsonb)
  into v_obligations
  from public.get_reimbursement_obligations_summary(p_campaign_id) o
  where (p_date_from is null or o.expense_date >= p_date_from)
    and (p_date_to is null or o.expense_date <= p_date_to)
    and (p_member_user_id is null or o.paying_member_id = p_member_user_id)
    and (
      p_status is null or p_status = ''
      or (p_status = 'outstanding' and o.outstanding_amount_egp > 0 and not o.is_expense_reversed)
      or (p_status = 'settled' and o.outstanding_amount_egp = 0 and not o.is_expense_reversed)
      or o.expense_review_status::text = p_status
    );

  select coalesce(jsonb_agg(row_to_json(x) order by x.settlement_date desc, x.created_at desc), '[]'::jsonb)
  into v_settlements
  from (
    select
      s.id, s.settlement_date, s.total_paid_egp, s.payer_custodian_kind,
      case when s.payer_custodian_kind = 'treasury' then 'الخزينة المركزية' else coalesce(pp.full_name, '—') end as payer_label,
      rp.full_name as recipient_name,
      recp.full_name as recorded_by_name,
      s.source_reference, s.notes, s.is_reversal, s.reversal_reason, s.created_at
    from public.reimbursement_settlements s
    left join public.user_profiles pp on pp.id = s.payer_custodian_user_id
    join public.user_profiles rp on rp.id = s.recipient_member_id
    join public.user_profiles recp on recp.id = s.recorded_by
    where s.campaign_id = p_campaign_id
      and (p_date_from is null or s.settlement_date >= p_date_from)
      and (p_date_to is null or s.settlement_date <= p_date_to)
      and (p_member_user_id is null or s.recipient_member_id = p_member_user_id or s.payer_custodian_user_id = p_member_user_id)
  ) x;

  -- Beneficiaries report: ALWAYS masked national IDs, ZERO ID image URLs or storage keys
  select coalesce(jsonb_agg(row_to_json(x) order by x.full_name asc), '[]'::jsonb)
  into v_beneficiaries
  from (
    select
      b.id, b.full_name, b.address,
      public.mask_national_id(b.national_id_normalized) as national_id_masked,
      cb.status as allocation_status,
      cb.source_reference,
      coalesce((select sum(bd.qty) from public.bag_distributions bd where bd.campaign_id = p_campaign_id and bd.beneficiary_id = b.id and bd.distribution_kind = 'named'), 0)::integer as bags_delivered,
      case
        when exists (select 1 from public.bag_distributions bd where bd.campaign_id = p_campaign_id and bd.beneficiary_id = b.id and bd.distribution_kind = 'named') then 'تم التسليم'
        when coalesce(cb.notes, '') ilike '%غير محدد%' then 'غير محدد'
        else 'لم يُسجَّل تسليم'
      end as delivery_status_label
    from public.campaign_beneficiaries cb
    join public.beneficiaries b on b.id = cb.beneficiary_id
    where cb.campaign_id = p_campaign_id
      and b.merged_into_id is null
      and (p_status is null or p_status = '' or cb.status::text = p_status)
  ) x;

  select coalesce(jsonb_agg(to_jsonb(r) order by r.request_date desc, r.created_at desc), '[]'::jsonb)
  into v_bag_requests
  from public.list_bag_requests(p_campaign_id) r
  where (p_date_from is null or r.request_date >= p_date_from)
    and (p_date_to is null or r.request_date <= p_date_to)
    and (p_member_user_id is null or r.requester_user_id = p_member_user_id)
    and (p_status is null or p_status = '' or r.status::text = p_status);

  select coalesce(jsonb_agg(row_to_json(x) order by x.distribution_date desc, x.created_at desc), '[]'::jsonb)
  into v_distributions
  from (
    select
      bd.id, bd.distribution_kind, bd.distribution_date, bd.qty,
      case
        when bd.distribution_kind = 'unnamed' then greatest(0, bd.qty - coalesce((select sum(l.qty) from public.bag_distributions l where l.source_unnamed_id = bd.id), 0))::integer
        else 0
      end as remaining_unnamed_qty,
      case when bd.distribution_kind = 'named' then coalesce(b.full_name, '—') else 'توزيع عام (بدون اسم)' end as recipient_label,
      public.mask_national_id(b.national_id_normalized) as national_id_masked,
      mp.full_name as member_name,
      bd.member_user_id, bd.area, bd.is_additional_delivery, bd.additional_reason,
      bd.source_unnamed_id, bd.notes, bd.created_at
    from public.bag_distributions bd
    left join public.beneficiaries b on b.id = bd.beneficiary_id
    join public.user_profiles mp on mp.id = bd.member_user_id
    where bd.campaign_id = p_campaign_id
      and (p_date_from is null or bd.distribution_date >= p_date_from)
      and (p_date_to is null or bd.distribution_date <= p_date_to)
      and (p_member_user_id is null or bd.member_user_id = p_member_user_id)
      and (p_status is null or p_status = '' or bd.distribution_kind::text = p_status)
  ) x;

  select coalesce(jsonb_agg(to_jsonb(t) order by t.full_name asc), '[]'::jsonb)
  into v_team_distribution
  from public.get_member_bag_custody(p_campaign_id) t
  where p_member_user_id is null or t.member_user_id = p_member_user_id;

  select to_jsonb(bs) into v_bag_summary
  from public.get_bag_conservation_summary(p_campaign_id) bs limit 1;

  -- Historical campaigns comparison (strictly campaigns where caller is S/A — P10)
  select coalesce(jsonb_agg(row_to_json(hc) order by hc.start_date desc), '[]'::jsonb)
  into v_historical
  from (
    select
      c.id as campaign_id,
      c.name,
      c.campaign_type,
      c.status,
      c.start_date,
      c.end_date,
      coalesce((select sum(case when d.is_reversal then -d.amount_egp else d.amount_egp end) from public.donations d where d.campaign_id = c.id and d.donation_kind = 'cash'), 0)::numeric(14,2) as cash_donations_egp,
      coalesce((select sum(case when e.is_reversal then -e.total_egp else e.total_egp end) from public.expenses e where e.campaign_id = c.id), 0)::numeric(14,2) as expenses_total_egp,
      coalesce((select sum(p.qty_prepared) from public.bag_preparation_batches p where p.campaign_id = c.id), 0)::integer as bags_prepared,
      coalesce((select sum(bd.qty) from public.bag_distributions bd where bd.campaign_id = c.id and bd.distribution_kind = 'named'), 0)::integer as bags_named,
      coalesce((
        select greatest(0,
          coalesce(sum(bd.qty) filter (where bd.distribution_kind = 'unnamed'), 0)
          - coalesce(sum(bd.qty) filter (where bd.source_unnamed_id is not null), 0)
        )
        from public.bag_distributions bd where bd.campaign_id = c.id
      ), 0)::integer as bags_unnamed,
      (select count(distinct bd.beneficiary_id) from public.bag_distributions bd where bd.campaign_id = c.id and bd.distribution_kind = 'named')::integer as unique_beneficiaries
    from public.campaigns c
    where public.is_campaign_supervisor_or_admin(c.id)
  ) hc;

  return jsonb_build_object(
    'can_export_pii', v_can_pii_export,
    'financial_summary', v_fin_summary,
    'custody_balances', v_custody,
    'donations', v_donations,
    'expenses', v_expenses,
    'transfers', v_transfers,
    'obligations', v_obligations,
    'settlements', v_settlements,
    'beneficiaries', v_beneficiaries,
    'bag_requests', v_bag_requests,
    'distributions', v_distributions,
    'team_distribution', v_team_distribution,
    'bag_summary', v_bag_summary,
    'historical_comparison', v_historical
  );
end;
$$;

revoke all on function public.get_campaign_reports_data(uuid, date, date, uuid, text) from public, anon;
grant execute on function public.get_campaign_reports_data(uuid, date, date, uuid, text) to authenticated;

-- 5. Permission-Gated PII Beneficiary Export RPC (PM #40 — NO ID images or raw bytes)
create or replace function public.get_beneficiaries_pii_export(p_campaign_id uuid)
returns table (
  full_name text,
  nickname text,
  phone text,
  phone_owner text,
  address text,
  referral text,
  family_info text,
  national_id_masked text,
  allocation_status text,
  bags_delivered integer,
  delivery_status_label text,
  notes text
)
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_actor uuid := auth.uid();
  v_count integer := 0;
begin
  if v_actor is null or not public.can_export_pii(p_campaign_id) then
    raise exception 'تصدير بيانات المستحقين الشخصية يتطلب صلاحية المدير أو إذن تصدير صريح.' using errcode = '42501';
  end if;

  select count(*)::integer into v_count
  from public.campaign_beneficiaries cb
  join public.beneficiaries b on b.id = cb.beneficiary_id
  where cb.campaign_id = p_campaign_id and b.merged_into_id is null;

  insert into public.audit_log (campaign_id, actor_id, action, entity_type, entity_id, after_summary, reason)
  values (
    p_campaign_id, v_actor, 'pii_export_beneficiaries', 'campaign_beneficiaries', p_campaign_id,
    jsonb_build_object('exported_rows', v_count, 'id_images_included', false, 'national_id_masked', true),
    'تصدير مصرح لبيانات المستحقين بدون صور البطاقات'
  );

  return query
  select
    b.full_name,
    b.nickname,
    b.phone,
    b.phone_owner,
    b.address,
    b.referral,
    b.family_info,
    public.mask_national_id(b.national_id_normalized) as national_id_masked,
    cb.status::text as allocation_status,
    coalesce((select sum(bd.qty) from public.bag_distributions bd where bd.campaign_id = p_campaign_id and bd.beneficiary_id = b.id and bd.distribution_kind = 'named'), 0)::integer as bags_delivered,
    case
      when exists (select 1 from public.bag_distributions bd where bd.campaign_id = p_campaign_id and bd.beneficiary_id = b.id and bd.distribution_kind = 'named') then 'تم التسليم'
      when coalesce(cb.notes, '') ilike '%غير محدد%' then 'غير محدد'
      else 'لم يُسجَّل تسليم'
    end as delivery_status_label,
    cb.notes
  from public.campaign_beneficiaries cb
  join public.beneficiaries b on b.id = cb.beneficiary_id
  where cb.campaign_id = p_campaign_id and b.merged_into_id is null
  order by b.full_name asc;
end;
$$;

revoke all on function public.get_beneficiaries_pii_export(uuid) from public, anon;
grant execute on function public.get_beneficiaries_pii_export(uuid) to authenticated;

-- 6. Staged Historical Excel Import RPCs (Admin ONLY — PM #38 / BR-026 / OQ-34)
create or replace function public.stage_import_batch(
  p_campaign_id uuid,
  p_domain public.import_domain,
  p_file_name text,
  p_file_hash text,
  p_sheet_name text,
  p_column_mapping jsonb,
  p_rows jsonb,
  p_expected_total_egp numeric default null,
  p_notes text default null
)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_actor uuid := auth.uid();
  v_batch_id uuid;
  v_campaign public.campaigns%rowtype;
  v_row jsonb;
  v_row_num integer;
  v_row_type public.import_row_type;
  v_dup_status public.import_duplicate_status;
  v_decision public.import_row_decision;
  v_match_key text;
  v_norm jsonb;
  v_raw jsonb;
  v_errs jsonb;
  v_total integer := 0;
  v_valid integer := 0;
  v_summary integer := 0;
  v_invalid integer := 0;
  v_dup integer := 0;
  v_overlap integer := 0;
  v_repeat integer := 0;
  v_computed_egp numeric(14,2) := 0;
  v_seen_keys text[] := '{}';
  v_exists_live boolean;
  v_nid_norm text;
  v_opening_warning boolean := false;
begin
  if v_actor is null or not public.is_campaign_admin(p_campaign_id) then
    raise exception 'استيراد ملفات Excel التاريخية متاح لمدير الحملة فقط.' using errcode = '42501';
  end if;

  select * into v_campaign from public.campaigns where id = p_campaign_id for share;
  if not found then
    raise exception 'الحملة غير موجودة.' using errcode = '22023';
  end if;
  if v_campaign.status = 'archived' then
    raise exception 'لا يمكن الاستيراد إلى حملة مؤرشفة.' using errcode = '22023';
  end if;

  -- Block repeat confirmed batch upload (same campaign + domain + file hash)
  if exists (
    select 1 from public.import_batches
    where campaign_id = p_campaign_id
      and domain = p_domain
      and file_hash = lower(trim(p_file_hash))
      and status = 'confirmed'
  ) then
    raise exception 'تم استيراد هذا الملف واعتماده مسبقاً لنفس الحملة والنوع (منع تكرار الاستيراد).' using errcode = '23505';
  end if;

  if jsonb_typeof(coalesce(p_rows, '[]'::jsonb)) <> 'array' or jsonb_array_length(p_rows) = 0 then
    raise exception 'لا توجد صفوف صالحة للفحص داخل الملف.' using errcode = '22023';
  end if;
  if jsonb_array_length(p_rows) > 2000 then
    raise exception 'الحد الأقصى للاستيراد في الدفعة الواحدة هو 2000 صف.' using errcode = '22023';
  end if;

  -- Check if campaign already has non-zero opening balance (EC-014 warning on donations)
  if p_domain = 'donations' then
    select exists (
      select 1 from public.opening_balances
      where campaign_id = p_campaign_id and amount_egp > 0
    ) into v_opening_warning;
  end if;

  insert into public.import_batches (
    campaign_id, domain, file_name, file_hash, sheet_name, column_mapping, status,
    reconciliation_expected_egp, opening_balance_overlap_warning, notes, imported_by
  )
  values (
    p_campaign_id, p_domain, trim(p_file_name), lower(trim(p_file_hash)),
    nullif(trim(coalesce(p_sheet_name, '')), ''), coalesce(p_column_mapping, '{}'::jsonb), 'staged',
    case when p_expected_total_egp is not null then round(p_expected_total_egp, 2) else null end,
    v_opening_warning, nullif(trim(coalesce(p_notes, '')), ''), v_actor
  )
  returning id into v_batch_id;

  for v_row in select * from jsonb_array_elements(p_rows)
  loop
    v_total := v_total + 1;
    v_row_num := coalesce((v_row->>'row_number')::integer, v_total);
    v_row_type := coalesce(nullif(v_row->>'row_type', ''), 'data')::public.import_row_type;
    v_match_key := nullif(trim(coalesce(v_row->>'match_key', '')), '');
    v_norm := coalesce(v_row->'normalized_payload', '{}'::jsonb);
    v_raw := coalesce(v_row->'raw_payload', '{}'::jsonb);
    v_errs := coalesce(v_row->'validation_errors', '[]'::jsonb);
    v_dup_status := 'none';
    v_decision := 'skip';

    if v_row_type = 'summary' then
      v_summary := v_summary + 1;
      v_decision := 'skip';
    elsif v_row_type = 'invalid' then
      v_invalid := v_invalid + 1;
      v_decision := 'skip';
    else
      v_exists_live := false;

      if p_domain = 'donations' then
        if (v_norm->>'donation_kind') = 'cash' and (v_norm->>'amount_egp') is not null then
          v_computed_egp := (v_computed_egp + round((v_norm->>'amount_egp')::numeric, 2))::numeric(14,2);
          select exists (
            select 1 from public.donations d
            where d.campaign_id = p_campaign_id
              and d.donation_kind = 'cash'
              and d.is_reversal = false
              and d.donation_date = (v_norm->>'donation_date')::date
              and d.amount_egp = round((v_norm->>'amount_egp')::numeric, 2)
              and (
                (nullif(trim(coalesce(v_norm->>'source_reference', '')), '') is not null and d.source_reference = nullif(trim(v_norm->>'source_reference'), ''))
                or public.normalize_arabic_match(coalesce(d.donor_name, '')) = public.normalize_arabic_match(coalesce(v_norm->>'donor_name', ''))
              )
          ) into v_exists_live;
        end if;
      elsif p_domain = 'expenses' then
        if (v_norm->>'total_egp') is not null then
          v_computed_egp := (v_computed_egp + round((v_norm->>'total_egp')::numeric, 2))::numeric(14,2);
          select exists (
            select 1 from public.expenses e
            where e.campaign_id = p_campaign_id
              and e.is_reversal = false
              and e.expense_date = (v_norm->>'expense_date')::date
              and e.total_egp = round((v_norm->>'total_egp')::numeric, 2)
              and public.normalize_arabic_match(e.description) = public.normalize_arabic_match(coalesce(v_norm->>'description', ''))
          ) into v_exists_live;
        end if;
      elsif p_domain = 'beneficiaries' then
        v_nid_norm := public.normalize_national_id(v_norm->>'national_id');
        if v_nid_norm is not null and exists (
          select 1 from public.beneficiaries b
          where b.merged_into_id is null and b.national_id_normalized = v_nid_norm
        ) then
          v_dup_status := 'hard_duplicate';
          v_dup := v_dup + 1;
          v_decision := 'skip';
        else
          select exists (
            select 1 from public.beneficiaries b
            where b.merged_into_id is null
              and b.full_name_norm = public.normalize_arabic_match(coalesce(v_norm->>'full_name', ''))
              and (
                (public.normalize_phone_digits(v_norm->>'phone') is not null and b.phone_norm = public.normalize_phone_digits(v_norm->>'phone'))
                or (public.normalize_arabic_match(v_norm->>'address') <> '' and b.address_norm = public.normalize_arabic_match(v_norm->>'address'))
              )
          ) into v_exists_live;
        end if;
      elsif p_domain = 'bag_requests' then
        select exists (
          select 1 from public.bag_requests br
          where br.campaign_id = p_campaign_id
            and br.request_date = (v_norm->>'request_date')::date
            and br.requested_qty = (v_norm->>'requested_qty')::integer
            and br.requester_user_id = coalesce(nullif(v_norm->>'requester_user_id', '')::uuid, v_actor)
        ) into v_exists_live;
      end if;

      if v_dup_status = 'none' then
        if v_exists_live then
          v_dup_status := 'overlap_duplicate';
          v_overlap := v_overlap + 1;
          v_decision := 'pending';
        elsif v_match_key is not null and v_match_key = any(v_seen_keys) then
          v_dup_status := 'same_file_repeat';
          v_repeat := v_repeat + 1;
          -- Legitimate same-file repeats default to import (flagged for explicit review — never silently collapsed!)
          v_decision := 'import';
        else
          v_decision := 'import';
        end if;
      end if;

      if v_match_key is not null then
        v_seen_keys := array_append(v_seen_keys, v_match_key);
      end if;
      v_valid := v_valid + 1;
    end if;

    insert into public.import_staged_rows (
      batch_id, campaign_id, row_number, row_type, duplicate_status, match_key,
      normalized_payload, raw_payload, validation_errors, reviewer_decision
    )
    values (
      v_batch_id, p_campaign_id, v_row_num, v_row_type, v_dup_status, v_match_key,
      v_norm, v_raw, v_errs, v_decision
    );
  end loop;

  update public.import_batches
  set total_rows = v_total,
      valid_rows = v_valid,
      summary_rows = v_summary,
      invalid_rows = v_invalid,
      duplicate_rows = v_dup,
      overlap_rows = v_overlap,
      repeat_rows = v_repeat,
      reconciliation_computed_egp = v_computed_egp
  where id = v_batch_id;

  insert into public.audit_log (campaign_id, actor_id, action, entity_type, entity_id, after_summary, reason)
  values (
    p_campaign_id, v_actor, 'import_batch_staged', 'import_batches', v_batch_id,
    jsonb_build_object(
      'domain', p_domain, 'file_name', p_file_name, 'total_rows', v_total,
      'valid_rows', v_valid, 'summary_rows', v_summary, 'invalid_rows', v_invalid,
      'duplicate_rows', v_dup, 'overlap_rows', v_overlap, 'repeat_rows', v_repeat,
      'computed_egp', v_computed_egp, 'opening_warning', v_opening_warning
    ),
    'فحص وتجهيز دفعة استيراد Excel تاريخية بدون تعديل البيانات الفعلية'
  );

  return jsonb_build_object(
    'batch_id', v_batch_id,
    'total_rows', v_total,
    'valid_rows', v_valid,
    'summary_rows', v_summary,
    'invalid_rows', v_invalid,
    'duplicate_rows', v_dup,
    'overlap_rows', v_overlap,
    'repeat_rows', v_repeat,
    'reconciliation_computed_egp', v_computed_egp,
    'opening_balance_overlap_warning', v_opening_warning
  );
end;
$$;

revoke all on function public.stage_import_batch(uuid, public.import_domain, text, text, text, jsonb, jsonb, numeric, text) from public, anon;
grant execute on function public.stage_import_batch(uuid, public.import_domain, text, text, text, jsonb, jsonb, numeric, text) to authenticated;

create or replace function public.list_import_batches(p_campaign_id uuid)
returns table (
  id uuid,
  domain public.import_domain,
  file_name text,
  file_hash text,
  sheet_name text,
  status public.import_batch_status,
  total_rows integer,
  valid_rows integer,
  summary_rows integer,
  invalid_rows integer,
  duplicate_rows integer,
  overlap_rows integer,
  repeat_rows integer,
  committed_rows integer,
  reconciliation_expected_egp numeric(14,2),
  reconciliation_computed_egp numeric(14,2),
  opening_balance_overlap_warning boolean,
  imported_by_name text,
  confirmed_by_name text,
  confirmed_at timestamptz,
  created_at timestamptz
)
language plpgsql
stable
security definer
set search_path = public, pg_temp
as $$
begin
  if not public.is_campaign_admin(p_campaign_id) then
    raise exception 'سجل الاستيراد متاح لمدير الحملة فقط.' using errcode = '42501';
  end if;

  return query
  select
    ib.id, ib.domain, ib.file_name, ib.file_hash, ib.sheet_name, ib.status,
    ib.total_rows, ib.valid_rows, ib.summary_rows, ib.invalid_rows,
    ib.duplicate_rows, ib.overlap_rows, ib.repeat_rows, ib.committed_rows,
    ib.reconciliation_expected_egp, ib.reconciliation_computed_egp,
    ib.opening_balance_overlap_warning,
    ip.full_name, cp.full_name, ib.confirmed_at, ib.created_at
  from public.import_batches ib
  join public.user_profiles ip on ip.id = ib.imported_by
  left join public.user_profiles cp on cp.id = ib.confirmed_by
  where ib.campaign_id = p_campaign_id
  order by ib.created_at desc;
end;
$$;

revoke all on function public.list_import_batches(uuid) from public, anon;
grant execute on function public.list_import_batches(uuid) to authenticated;

create or replace function public.get_import_batch_rows(p_batch_id uuid)
returns table (
  id uuid,
  row_number integer,
  row_type public.import_row_type,
  duplicate_status public.import_duplicate_status,
  normalized_payload jsonb,
  raw_payload jsonb,
  validation_errors jsonb,
  reviewer_decision public.import_row_decision,
  committed_entity_id uuid
)
language plpgsql
stable
security definer
set search_path = public, pg_temp
as $$
declare
  v_campaign_id uuid;
begin
  select campaign_id into v_campaign_id from public.import_batches where id = p_batch_id;
  if v_campaign_id is null then
    raise exception 'دفعة الاستيراد غير موجودة.' using errcode = '22023';
  end if;
  if not public.is_campaign_admin(v_campaign_id) then
    raise exception 'غير مصرح لك بعرض صفوف الاستيراد.' using errcode = '42501';
  end if;

  return query
  select
    r.id, r.row_number, r.row_type, r.duplicate_status, r.normalized_payload,
    r.raw_payload, r.validation_errors, r.reviewer_decision, r.committed_entity_id
  from public.import_staged_rows r
  where r.batch_id = p_batch_id
  order by r.row_number asc;
end;
$$;

revoke all on function public.get_import_batch_rows(uuid) from public, anon;
grant execute on function public.get_import_batch_rows(uuid) to authenticated;

create or replace function public.cancel_import_batch(p_batch_id uuid)
returns void
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_actor uuid := auth.uid();
  v_batch public.import_batches%rowtype;
begin
  select * into v_batch from public.import_batches where id = p_batch_id for update;
  if not found then
    raise exception 'دفعة الاستيراد غير موجودة.' using errcode = '22023';
  end if;
  if v_actor is null or not public.is_campaign_admin(v_batch.campaign_id) then
    raise exception 'إلغاء دفعة الاستيراد متاح لمدير الحملة فقط.' using errcode = '42501';
  end if;
  if v_batch.status <> 'staged' then
    raise exception 'لا يمكن إلغاء دفعة مؤكدة أو ملغاة بالفعل.' using errcode = '22023';
  end if;

  update public.import_batches set status = 'cancelled' where id = p_batch_id;
  insert into public.audit_log (campaign_id, actor_id, action, entity_type, entity_id, reason)
  values (v_batch.campaign_id, v_actor, 'import_batch_cancelled', 'import_batches', p_batch_id, 'إلغاء دفعة استيراد قبل الاعتماد');
end;
$$;

revoke all on function public.cancel_import_batch(uuid) from public, anon;
grant execute on function public.cancel_import_batch(uuid) to authenticated;

create or replace function public.commit_import_batch(
  p_batch_id uuid,
  p_decisions jsonb default '{}'::jsonb
)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_actor uuid := auth.uid();
  v_batch public.import_batches%rowtype;
  v_row public.import_staged_rows%rowtype;
  v_decision public.import_row_decision;
  v_norm jsonb;
  v_source_ref text;
  v_idemp text;
  v_collector uuid;
  v_purchaser uuid;
  v_cust_kind public.custodian_kind;
  v_cust_user uuid;
  v_entity_id uuid;
  v_committed integer := 0;
  v_skipped integer := 0;
  v_don public.donations;
  v_exp public.expenses;
  v_nid_norm text;
  v_delivery_note text;
  v_raw_decision text;
begin
  select * into v_batch from public.import_batches where id = p_batch_id for update;
  if not found then
    raise exception 'دفعة الاستيراد غير موجودة.' using errcode = '22023';
  end if;
  if v_actor is null or not public.is_campaign_admin(v_batch.campaign_id) then
    raise exception 'اعتماد دفعة الاستيراد متاح لمدير الحملة فقط.' using errcode = '42501';
  end if;
  if v_batch.status <> 'staged' then
    raise exception 'تم اعتماد هذه الدفعة أو إلغاؤها مسبقاً.' using errcode = '22023';
  end if;

  -- Lock campaign row consistently for financial writes
  perform 1 from public.campaigns where id = v_batch.campaign_id for update;

  for v_row in
    select * from public.import_staged_rows
    where batch_id = p_batch_id
    order by row_number asc
    for update
  loop
    v_raw_decision := nullif(trim(coalesce(p_decisions->>v_row.id::text, '')), '');
    if v_raw_decision in ('import', 'skip') then
      v_decision := v_raw_decision::public.import_row_decision;
    else
      v_decision := v_row.reviewer_decision;
    end if;

    if v_row.row_type <> 'data' or v_row.duplicate_status = 'hard_duplicate' or v_decision = 'skip' then
      update public.import_staged_rows set reviewer_decision = 'skip' where id = v_row.id;
      v_skipped := v_skipped + 1;
      continue;
    end if;

    if v_decision = 'pending' then
      raise exception 'يرجى تحديد قرار (استيراد أو تخطي) لكل الصفوف المتشابهة قبل الاعتماد (صف %).', v_row.row_number using errcode = '22023';
    end if;

    v_norm := v_row.normalized_payload;
    v_source_ref := coalesce(
      nullif(trim(coalesce(v_norm->>'source_reference', '')), ''),
      format('import:%s:%s', left(p_batch_id::text, 8), v_row.row_number)
    );
    v_idemp := format('imp_%s_%s', replace(p_batch_id::text, '-', ''), v_row.row_number);
    v_entity_id := null;

    if v_batch.domain = 'donations' then
      -- DEC-052: Always enters collector's member custody (NO direct-to-treasury bypass)
      v_collector := coalesce(nullif(v_norm->>'collector_user_id', '')::uuid, v_actor);
      v_don := public.record_donation(
        p_campaign_id => v_batch.campaign_id,
        p_donation_kind => (v_norm->>'donation_kind')::public.donation_kind,
        p_donation_date => (v_norm->>'donation_date')::date,
        p_collector_user_id => v_collector,
        p_custodian_kind => 'member'::public.custodian_kind,
        p_custodian_user_id => v_collector,
        p_idempotency_key => v_idemp,
        p_amount_egp => case when (v_norm->>'donation_kind') = 'cash' then (v_norm->>'amount_egp')::numeric else null end,
        p_item_name => case when (v_norm->>'donation_kind') = 'in_kind' then v_norm->>'item_name' else null end,
        p_quantity => case when (v_norm->>'donation_kind') = 'in_kind' then nullif(v_norm->>'quantity', '')::numeric else null end,
        p_unit_of_measure => case when (v_norm->>'donation_kind') = 'in_kind' then v_norm->>'unit_of_measure' else null end,
        p_estimated_value_egp => case when (v_norm->>'donation_kind') = 'in_kind' then nullif(v_norm->>'estimated_value_egp', '')::numeric else null end,
        p_is_anonymous => coalesce((v_norm->>'is_anonymous')::boolean, false),
        p_donor_name => nullif(v_norm->>'donor_name', ''),
        p_donor_phone => nullif(v_norm->>'donor_phone', ''),
        p_purpose_tag => nullif(v_norm->>'purpose_tag', ''),
        p_source_reference => v_source_ref,
        p_notes => nullif(v_norm->>'notes', '')
      );
      v_entity_id := v_don.id;

    elsif v_batch.domain = 'expenses' then
      v_purchaser := coalesce(nullif(v_norm->>'purchaser_user_id', '')::uuid, v_actor);
      if coalesce((v_norm->>'campaign_funded_egp')::numeric, 0) > 0 then
        v_cust_kind := coalesce(nullif(v_norm->>'payment_custodian_kind', ''), 'member')::public.custodian_kind;
        v_cust_user := case when v_cust_kind = 'treasury' then null else coalesce(nullif(v_norm->>'payment_custodian_user_id', '')::uuid, v_purchaser) end;
      else
        v_cust_kind := null;
        v_cust_user := null;
      end if;

      v_exp := public.record_expense(
        p_campaign_id => v_batch.campaign_id,
        p_category => coalesce(nullif(trim(coalesce(v_norm->>'category', '')), ''), 'مشتريات مستوردة'),
        p_description => v_norm->>'description',
        p_expense_date => (v_norm->>'expense_date')::date,
        p_purchaser_user_id => v_purchaser,
        p_campaign_funded_egp => (v_norm->>'campaign_funded_egp')::numeric,
        p_personal_funded_egp => (v_norm->>'personal_funded_egp')::numeric,
        p_idempotency_key => v_idemp,
        p_payment_custodian_kind => v_cust_kind,
        p_payment_custodian_user_id => v_cust_user,
        p_quantity => nullif(v_norm->>'quantity', '')::numeric,
        p_unit_price => nullif(v_norm->>'unit_price', '')::numeric,
        p_supplier_name => nullif(v_norm->>'supplier_name', ''),
        p_notes => nullif(v_norm->>'notes', ''),
        p_receipt_storage_path => null,
        p_source_reference => v_source_ref
      );
      v_entity_id := v_exp.id;

    elsif v_batch.domain = 'beneficiaries' then
      v_nid_norm := public.normalize_national_id(v_norm->>'national_id');
      -- Preserve blank historical delivery statuses strictly as 'غير محدد' (OQ-23 / OQ-34)
      v_delivery_note := case
        when nullif(trim(coalesce(v_norm->>'delivery_status', '')), '') is null then 'حالة التسليم التاريخية: غير محدد'
        else 'حالة التسليم التاريخية: ' || trim(v_norm->>'delivery_status')
      end;

      insert into public.beneficiaries (
        full_name, nickname, phone, phone_owner, address, referral, family_info,
        notes, national_id_normalized, created_by, updated_by
      )
      values (
        trim(v_norm->>'full_name'),
        nullif(trim(coalesce(v_norm->>'nickname', '')), ''),
        nullif(trim(coalesce(v_norm->>'phone', '')), ''),
        nullif(trim(coalesce(v_norm->>'phone_owner', '')), ''),
        nullif(trim(coalesce(v_norm->>'address', '')), ''),
        nullif(trim(coalesce(v_norm->>'referral', '')), ''),
        nullif(trim(coalesce(v_norm->>'family_info', '')), ''),
        nullif(trim(coalesce(v_norm->>'notes', '')), ''),
        v_nid_norm,
        v_actor, v_actor
      )
      returning id into v_entity_id;

      insert into public.campaign_beneficiaries (
        campaign_id, beneficiary_id, status, notes, source_reference, added_by
      )
      values (
        v_batch.campaign_id, v_entity_id, 'active', v_delivery_note, v_source_ref, v_actor
      )
      on conflict (campaign_id, beneficiary_id) do nothing;

    elsif v_batch.domain = 'bag_requests' then
      v_collector := coalesce(nullif(v_norm->>'requester_user_id', '')::uuid, v_actor);
      insert into public.bag_requests (
        campaign_id, requester_user_id, request_date, requested_qty, approved_qty,
        status, beneficiary_hints, notes
      )
      values (
        v_batch.campaign_id, v_collector, (v_norm->>'request_date')::date,
        (v_norm->>'requested_qty')::integer, 0, 'pending',
        nullif(trim(coalesce(v_norm->>'beneficiary_hints', '')), ''),
        concat_ws(' | ', nullif(trim(coalesce(v_norm->>'notes', '')), ''), 'المصدر: ' || v_source_ref)
      )
      returning id into v_entity_id;
    end if;

    update public.import_staged_rows
    set reviewer_decision = 'import',
        committed_entity_id = v_entity_id
    where id = v_row.id;

    v_committed := v_committed + 1;
  end loop;

  update public.import_batches
  set status = 'confirmed',
      committed_rows = v_committed,
      confirmed_by = v_actor,
      confirmed_at = now()
  where id = p_batch_id;

  insert into public.audit_log (campaign_id, actor_id, action, entity_type, entity_id, after_summary, reason)
  values (
    v_batch.campaign_id, v_actor, 'import_batch_confirmed', 'import_batches', p_batch_id,
    jsonb_build_object(
      'domain', v_batch.domain, 'file_name', v_batch.file_name,
      'committed_rows', v_committed, 'skipped_rows', v_skipped
    ),
    'اعتماد دفعة استيراد Excel تاريخية ذرياً'
  );

  return jsonb_build_object(
    'batch_id', p_batch_id,
    'status', 'confirmed',
    'committed_rows', v_committed,
    'skipped_rows', v_skipped
  );
end;
$$;

revoke all on function public.commit_import_batch(uuid, jsonb) from public, anon;
grant execute on function public.commit_import_batch(uuid, jsonb) to authenticated;

notify pgrst, 'reload schema';

commit;
