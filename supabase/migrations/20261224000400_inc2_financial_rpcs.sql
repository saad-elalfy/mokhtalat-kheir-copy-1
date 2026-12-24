-- =============================================================================
-- Mokhtalat Kheir (MKMS) — Increment 02 Trusted Financial RPCs (T008–T014)
-- Lock Ordering (deadlock prevention):
--   campaigns -> user_profiles -> campaign_memberships -> financial tables
-- Every mutation:
--   - Authenticates caller & active status + campaign scope server-side
--   - Checks non-archived/non-closed status where operational writes are forbidden
--   - Validates finite non-negative NUMERIC before ROUND_HALF_UP (P04 / M-01)
--   - Enforces idempotency_key deduplication (safe double-tap & network retry)
--   - Writes append-only audit_log event inside the same transaction
-- =============================================================================

begin;

-- 1. Scoped Team Directory (lets members pick collectors/recipients without exposing user_profiles globally)
create or replace function public.get_campaign_team_directory(p_campaign_id uuid)
returns table (
  user_id uuid,
  full_name text,
  role public.campaign_role,
  is_active boolean,
  grant_treasury_custodian boolean,
  grant_reimburse_payer boolean
)
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  select
    m.user_id,
    p.full_name,
    m.role,
    m.is_active,
    m.grant_treasury_custodian,
    m.grant_reimburse_payer
  from public.campaign_memberships m
  join public.user_profiles p on p.id = m.user_id
  where m.campaign_id = p_campaign_id
    and m.is_active = true
    and p.status = 'active'
    and public.is_campaign_member(p_campaign_id)
  order by p.full_name;
$$;

-- 2. Scoped Custody Balances Read RPC (PM #14 own / PM #15 S & A all + treasury)
create or replace function public.get_campaign_custody_balances(p_campaign_id uuid)
returns table (
  custodian_kind public.custodian_kind,
  custodian_user_id uuid,
  custodian_label text,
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
language plpgsql
stable
security definer
set search_path = public, pg_temp
as $$
declare
  v_actor uuid := auth.uid();
  v_can_see_all boolean;
begin
  if v_actor is null or not public.is_campaign_member(p_campaign_id) then
    raise exception 'غير مصرح لك بعرض أرصدة هذه الحملة.' using errcode = '42501';
  end if;

  v_can_see_all := public.is_campaign_supervisor_or_admin(p_campaign_id);

  if v_can_see_all then
    return query
    select
      'treasury'::public.custodian_kind,
      null::uuid,
      'الخزينة المركزية'::text,
      b.*
    from public.compute_custody_balance_internal(p_campaign_id, 'treasury', null) b
    union all
    select
      'member'::public.custodian_kind,
      p.id,
      p.full_name,
      b.*
    from (
      select distinct u.user_id
      from (
        select m.user_id from public.campaign_memberships m where m.campaign_id = p_campaign_id
        union
        select ob.custodian_user_id from public.opening_balances ob where ob.campaign_id = p_campaign_id and ob.custodian_user_id is not null
        union
        select d.custodian_user_id from public.donations d where d.campaign_id = p_campaign_id and d.custodian_user_id is not null
        union
        select t.from_custodian_user_id from public.internal_transfers t where t.campaign_id = p_campaign_id and t.from_custodian_user_id is not null
        union
        select t.to_custodian_user_id from public.internal_transfers t where t.campaign_id = p_campaign_id and t.to_custodian_user_id is not null
      ) u
    ) members
    join public.user_profiles p on p.id = members.user_id
    cross join lateral public.compute_custody_balance_internal(p_campaign_id, 'member', p.id) b;
  else
    -- Member sees ONLY own custody (PM #14) — never Treasury or others' custody
    return query
    select
      'member'::public.custodian_kind,
      p.id,
      p.full_name,
      b.*
    from public.user_profiles p
    cross join lateral public.compute_custody_balance_internal(p_campaign_id, 'member', p.id) b
    where p.id = v_actor;
  end if;
end;
$$;

-- 3. Campaign-Wide Financial Summary (Supervisor/Admin ONLY — PM #36)
create or replace function public.get_campaign_financial_summary(p_campaign_id uuid)
returns table (
  opening_total_egp numeric(14,2),
  cash_donations_egp numeric(14,2),
  expenses_total_egp numeric(14,2),
  campaign_funded_expenses_egp numeric(14,2),
  personal_funded_expenses_egp numeric(14,2),
  reimbursements_paid_egp numeric(14,2),
  outstanding_reimbursements_egp numeric(14,2),
  carryover_in_egp numeric(14,2),
  carryover_out_egp numeric(14,2),
  campaign_total_cash_egp numeric(14,2),
  total_available_cash_egp numeric(14,2),
  total_reserved_outgoing_egp numeric(14,2),
  pending_review_count bigint,
  disputed_expenses_count bigint,
  pending_transfers_count bigint,
  disputed_transfers_count bigint,
  in_kind_donations_count bigint,
  in_kind_estimated_total_egp numeric(14,2)
)
language plpgsql
stable
security definer
set search_path = public, pg_temp
as $$
declare
  v_actor uuid := auth.uid();
  v_opening numeric(14,2);
  v_donations numeric(14,2);
  v_exp_total numeric(14,2);
  v_exp_campaign numeric(14,2);
  v_exp_personal numeric(14,2);
  v_reimb_paid numeric(14,2);
  v_carry_in numeric(14,2);
  v_carry_out numeric(14,2);
  v_reserved numeric(14,2);
  v_total_cash numeric(14,2);
begin
  if v_actor is null or not public.is_campaign_supervisor_or_admin(p_campaign_id) then
    raise exception 'الملخص المالي للحملة متاح للمشرفين والمدير فقط.' using errcode = '42501';
  end if;

  select coalesce(sum(amount_egp), 0)::numeric(14,2) into v_opening
  from public.opening_balances where campaign_id = p_campaign_id;

  select coalesce(sum(case when is_reversal then -amount_egp else amount_egp end), 0)::numeric(14,2) into v_donations
  from public.donations where campaign_id = p_campaign_id and donation_kind = 'cash';

  select
    coalesce(sum(case when is_reversal then -total_egp else total_egp end), 0)::numeric(14,2),
    coalesce(sum(case when is_reversal then -campaign_funded_egp else campaign_funded_egp end), 0)::numeric(14,2),
    coalesce(sum(case when is_reversal then -personal_funded_egp else personal_funded_egp end), 0)::numeric(14,2)
  into v_exp_total, v_exp_campaign, v_exp_personal
  from public.expenses where campaign_id = p_campaign_id;

  select coalesce(sum(case when is_reversal then -total_paid_egp else total_paid_egp end), 0)::numeric(14,2) into v_reimb_paid
  from public.reimbursement_settlements where campaign_id = p_campaign_id;

  select coalesce(sum(amount_egp), 0)::numeric(14,2) into v_carry_in
  from public.campaign_carryovers where target_campaign_id = p_campaign_id;

  select coalesce(sum(amount_egp), 0)::numeric(14,2) into v_carry_out
  from public.campaign_carryovers where source_campaign_id = p_campaign_id;

  select coalesce(sum(amount_egp), 0)::numeric(14,2) into v_reserved
  from public.internal_transfers
  where campaign_id = p_campaign_id and status in ('pending_confirmation', 'disputed_reserved');

  -- Transfers always net to 0.00 EGP in campaign total cash (BR-005)
  v_total_cash := (v_opening + v_donations - v_exp_campaign - v_reimb_paid + v_carry_in - v_carry_out)::numeric(14,2);

  return query
  select
    v_opening,
    v_donations,
    v_exp_total,
    v_exp_campaign,
    v_exp_personal,
    v_reimb_paid,
    greatest(0, (v_exp_personal - v_reimb_paid))::numeric(14,2),
    v_carry_in,
    v_carry_out,
    v_total_cash,
    (v_total_cash - v_reserved)::numeric(14,2),
    v_reserved,
    (select count(*) from public.expenses e where e.campaign_id = p_campaign_id and e.is_reversal = false and e.review_status = 'pending_review' and not exists (select 1 from public.expenses r where r.reversal_of = e.id)),
    (select count(*) from public.expenses e where e.campaign_id = p_campaign_id and e.is_reversal = false and e.review_status = 'disputed' and not exists (select 1 from public.expenses r where r.reversal_of = e.id)),
    (select count(*) from public.internal_transfers t where t.campaign_id = p_campaign_id and t.status = 'pending_confirmation'),
    (select count(*) from public.internal_transfers t where t.campaign_id = p_campaign_id and t.status = 'disputed_reserved'),
    (select count(*) from public.donations d where d.campaign_id = p_campaign_id and d.donation_kind = 'in_kind' and d.is_reversal = false and not exists (select 1 from public.donations r where r.reversal_of = d.id)),
    coalesce((select sum(case when d.is_reversal then -coalesce(d.estimated_value_egp, 0) else coalesce(d.estimated_value_egp, 0) end) from public.donations d where d.campaign_id = p_campaign_id and d.donation_kind = 'in_kind'), 0)::numeric(14,2);
end;
$$;

-- 4. Reimbursement Obligations Read RPC (per-expense original / settled / outstanding)
create or replace function public.get_reimbursement_obligations_summary(p_campaign_id uuid)
returns table (
  obligation_id uuid,
  expense_id uuid,
  expense_description text,
  expense_date date,
  expense_review_status public.expense_review_status,
  paying_member_id uuid,
  paying_member_name text,
  original_amount_egp numeric(14,2),
  settled_amount_egp numeric(14,2),
  outstanding_amount_egp numeric(14,2),
  is_expense_reversed boolean
)
language plpgsql
stable
security definer
set search_path = public, pg_temp
as $$
declare
  v_actor uuid := auth.uid();
  v_can_see_all boolean;
begin
  if v_actor is null or not public.is_campaign_member(p_campaign_id) then
    raise exception 'غير مصرح لك بعرض مستحقات التعويض لهذه الحملة.' using errcode = '42501';
  end if;

  v_can_see_all := public.is_campaign_supervisor_or_admin(p_campaign_id)
    or public.has_campaign_grant(p_campaign_id, 'reimburse_payer');

  return query
  select
    o.id,
    o.expense_id,
    e.description,
    e.expense_date,
    e.review_status,
    o.paying_member_id,
    p.full_name,
    o.original_amount_egp,
    coalesce((
      select sum(case when a.is_reversal then -a.allocated_amount_egp else a.allocated_amount_egp end)
      from public.reimbursement_allocations a
      where a.obligation_id = o.id
    ), 0)::numeric(14,2) as settled,
    case
      when exists (select 1 from public.expenses r where r.reversal_of = e.id) then 0::numeric(14,2)
      else greatest(0, o.original_amount_egp - coalesce((
        select sum(case when a.is_reversal then -a.allocated_amount_egp else a.allocated_amount_egp end)
        from public.reimbursement_allocations a
        where a.obligation_id = o.id
      ), 0))::numeric(14,2)
    end as outstanding,
    exists (select 1 from public.expenses r where r.reversal_of = e.id)
  from public.reimbursement_obligations o
  join public.expenses e on e.id = o.expense_id
  join public.user_profiles p on p.id = o.paying_member_id
  where o.campaign_id = p_campaign_id
    and (v_can_see_all or o.paying_member_id = v_actor)
  order by e.expense_date desc, o.created_at desc;
end;
$$;

-- 5. Record Cash or In-Kind Donation (T009 — PM #8 / BR-002 / BR-003)
create or replace function public.record_donation(
  p_campaign_id uuid,
  p_donation_kind public.donation_kind,
  p_donation_date date,
  p_collector_user_id uuid,
  p_custodian_kind public.custodian_kind,
  p_custodian_user_id uuid,
  p_idempotency_key text,
  p_amount_egp numeric default null,
  p_item_name text default null,
  p_quantity numeric default null,
  p_unit_of_measure text default null,
  p_estimated_value_egp numeric default null,
  p_is_anonymous boolean default false,
  p_donor_name text default null,
  p_donor_phone text default null,
  p_purpose_tag text default null,
  p_source_reference text default null,
  p_notes text default null
)
returns public.donations
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_actor uuid := auth.uid();
  v_campaign public.campaigns;
  v_existing public.donations;
  v_amount numeric(14,2) := null;
  v_est numeric(14,2) := null;
  v_qty numeric(14,3) := null;
  v_row public.donations;
begin
  if v_actor is null or not public.is_campaign_member(p_campaign_id) then
    raise exception 'غير مصرح لك بتسجيل تبرعات في هذه الحملة.' using errcode = '42501';
  end if;

  if p_idempotency_key is null or char_length(trim(p_idempotency_key)) < 8 then
    raise exception 'مفتاح منع التكرار غير صالح.' using errcode = '22023';
  end if;

  select * into v_existing from public.donations where idempotency_key = trim(p_idempotency_key);
  if found then
    return v_existing;
  end if;

  select * into v_campaign from public.campaigns where id = p_campaign_id for share;
  if not found then
    raise exception 'الحملة غير موجودة.' using errcode = 'P0002';
  end if;
  if v_campaign.status <> 'active' then
    raise exception 'لا يمكن تسجيل تبرعات جديدة إلا في حملة نشطة.' using errcode = '22023';
  end if;

  if p_donation_date is null then
    raise exception 'تاريخ التبرع مطلوب.' using errcode = '22023';
  end if;

  -- Validate collector active membership
  perform 1
  from public.user_profiles p
  join public.campaign_memberships m on m.user_id = p.id
  where p.id = p_collector_user_id and p.status = 'active' and m.campaign_id = p_campaign_id and m.is_active = true;
  if not found then
    raise exception 'المحصل المحدد غير نشط أو غير مدرج في هذه الحملة.' using errcode = '22023';
  end if;

  if p_custodian_kind = 'member' then
    if p_custodian_user_id is null then
      raise exception 'يرجى تحديد العضو صاحب العهدة.' using errcode = '22023';
    end if;
    perform 1
    from public.user_profiles p
    join public.campaign_memberships m on m.user_id = p.id
    where p.id = p_custodian_user_id and p.status = 'active' and m.campaign_id = p_campaign_id and m.is_active = true;
    if not found then
      raise exception 'صاحب العهدة المحدد غير نشط أو غير مدرج في هذه الحملة.' using errcode = '22023';
    end if;
  end if;

  if p_donation_kind = 'cash' then
    if p_amount_egp is null
       or p_amount_egp = 'NaN'::numeric
       or p_amount_egp = 'Infinity'::numeric
       or p_amount_egp = '-Infinity'::numeric
       or p_amount_egp <= 0
       or p_amount_egp > 999999999999.99 then
      raise exception 'مبلغ التبرع النقدي يجب أن يكون رقماً مالياً موجباً ومنتهياً.' using errcode = '22023';
    end if;
    v_amount := round(p_amount_egp, 2);
    if v_amount <= 0 then
      raise exception 'مبلغ التبرع بعد التقريب يجب أن يكون أكبر من صفر.' using errcode = '22023';
    end if;
  elsif p_donation_kind = 'in_kind' then
    if p_item_name is null or char_length(trim(p_item_name)) < 2 then
      raise exception 'وصف الصنف العيني مطلوب.' using errcode = '22023';
    end if;
    if p_unit_of_measure is null or char_length(trim(p_unit_of_measure)) < 1 then
      raise exception 'وحدة القياس مطلوبة.' using errcode = '22023';
    end if;
    if p_quantity is null
       or p_quantity = 'NaN'::numeric
       or p_quantity = 'Infinity'::numeric
       or p_quantity = '-Infinity'::numeric
       or p_quantity <= 0
       or p_quantity > 999999999.999 then
      raise exception 'الكمية العينية يجب أن تكون رقماً موجباً ومنتهياً.' using errcode = '22023';
    end if;
    v_qty := round(p_quantity, 3);
    if p_estimated_value_egp is not null then
      if p_estimated_value_egp = 'NaN'::numeric
         or p_estimated_value_egp = 'Infinity'::numeric
         or p_estimated_value_egp = '-Infinity'::numeric
         or p_estimated_value_egp < 0
         or p_estimated_value_egp > 999999999999.99 then
        raise exception 'القيمة التقديرية يجب أن تكون رقماً منتهياً وغير سالب.' using errcode = '22023';
      end if;
      v_est := round(p_estimated_value_egp, 2);
    end if;
  else
    raise exception 'نوع التبرع غير صالح.' using errcode = '22023';
  end if;

  insert into public.donations (
    campaign_id, donation_kind, donation_date, collector_user_id, recorded_by,
    custodian_kind, custodian_user_id, amount_egp,
    item_name, quantity, unit_of_measure, estimated_value_egp,
    is_anonymous, donor_name, donor_phone, purpose_tag, source_reference, notes,
    idempotency_key
  )
  values (
    p_campaign_id, p_donation_kind, p_donation_date, p_collector_user_id, v_actor,
    p_custodian_kind, case when p_custodian_kind = 'member' then p_custodian_user_id else null end, v_amount,
    case when p_donation_kind = 'in_kind' then trim(p_item_name) else null end,
    case when p_donation_kind = 'in_kind' then v_qty else null end,
    case when p_donation_kind = 'in_kind' then trim(p_unit_of_measure) else null end,
    case when p_donation_kind = 'in_kind' then v_est else null end,
    coalesce(p_is_anonymous, false),
    case when coalesce(p_is_anonymous, false) then null else nullif(trim(coalesce(p_donor_name, '')), '') end,
    case when coalesce(p_is_anonymous, false) then null else nullif(trim(coalesce(p_donor_phone, '')), '') end,
    nullif(trim(coalesce(p_purpose_tag, '')), ''),
    nullif(trim(coalesce(p_source_reference, '')), ''),
    nullif(trim(coalesce(p_notes, '')), ''),
    trim(p_idempotency_key)
  )
  returning * into v_row;

  perform public.write_audit_event(
    p_campaign_id,
    v_actor,
    'donation.recorded',
    'donation',
    v_row.id,
    null,
    jsonb_build_object(
      'donation_kind', v_row.donation_kind,
      'amount_egp', v_row.amount_egp::text,
      'item_name', v_row.item_name,
      'quantity', v_row.quantity::text,
      'custodian_kind', v_row.custodian_kind,
      'custodian_user_id', v_row.custodian_user_id,
      'is_anonymous', v_row.is_anonymous
    ),
    v_row.notes
  );

  return v_row;
end;
$$;

-- 6. Record Expense (Record-First; Campaign / Personal / Explicit Mixed Split — T010 / PM #10 / OQ-24 / OQ-36)
create or replace function public.record_expense(
  p_campaign_id uuid,
  p_category text,
  p_description text,
  p_expense_date date,
  p_purchaser_user_id uuid,
  p_campaign_funded_egp numeric,
  p_personal_funded_egp numeric,
  p_idempotency_key text,
  p_payment_custodian_kind public.custodian_kind default null,
  p_payment_custodian_user_id uuid default null,
  p_quantity numeric default null,
  p_unit_price numeric default null,
  p_supplier_name text default null,
  p_notes text default null,
  p_receipt_storage_path text default null,
  p_source_reference text default null
)
returns public.expenses
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_actor uuid := auth.uid();
  v_campaign public.campaigns;
  v_existing public.expenses;
  v_camp_amt numeric(14,2);
  v_pers_amt numeric(14,2);
  v_total numeric(14,2);
  v_available numeric(14,2);
  v_qty numeric(14,3) := null;
  v_unit_price numeric(18,6) := null;
  v_row public.expenses;
  v_safe_receipt text := null;
begin
  if v_actor is null or not public.is_campaign_member(p_campaign_id) then
    raise exception 'غير مصرح لك بتسجيل مصروفات في هذه الحملة.' using errcode = '42501';
  end if;

  if p_idempotency_key is null or char_length(trim(p_idempotency_key)) < 8 then
    raise exception 'مفتاح منع التكرار غير صالح.' using errcode = '22023';
  end if;

  select * into v_existing from public.expenses where idempotency_key = trim(p_idempotency_key);
  if found then
    return v_existing;
  end if;

  -- Lock campaign row exclusively to prevent concurrent overspending races!
  select * into v_campaign from public.campaigns where id = p_campaign_id for update;
  if not found then
    raise exception 'الحملة غير موجودة.' using errcode = 'P0002';
  end if;
  if v_campaign.status <> 'active' then
    raise exception 'لا يمكن تسجيل مصروفات جديدة إلا في حملة نشطة.' using errcode = '22023';
  end if;

  if p_category is null or char_length(trim(p_category)) < 2 then
    raise exception 'فئة المصروف مطلوبة.' using errcode = '22023';
  end if;
  if p_description is null or char_length(trim(p_description)) < 2 then
    raise exception 'وصف المصروف مطلوب.' using errcode = '22023';
  end if;
  if p_expense_date is null then
    raise exception 'تاريخ المصروف مطلوب.' using errcode = '22023';
  end if;

  -- Finite non-negative validation BEFORE rounding (M-01)
  if p_campaign_funded_egp is null or p_personal_funded_egp is null
     or p_campaign_funded_egp = 'NaN'::numeric or p_campaign_funded_egp = 'Infinity'::numeric or p_campaign_funded_egp = '-Infinity'::numeric
     or p_personal_funded_egp = 'NaN'::numeric or p_personal_funded_egp = 'Infinity'::numeric or p_personal_funded_egp = '-Infinity'::numeric
     or p_campaign_funded_egp < 0 or p_personal_funded_egp < 0
     or p_campaign_funded_egp > 999999999999.99 or p_personal_funded_egp > 999999999999.99 then
    raise exception 'مبالغ المصروف يجب أن تكون أرقاماً مالية منتهية وغير سالبة.' using errcode = '22023';
  end if;

  v_camp_amt := round(p_campaign_funded_egp, 2);
  v_pers_amt := round(p_personal_funded_egp, 2);
  v_total := (v_camp_amt + v_pers_amt)::numeric(14,2);

  if v_total <= 0 then
    raise exception 'إجمالي المصروف يجب أن يكون أكبر من صفر.' using errcode = '22023';
  end if;

  if p_quantity is not null then
    if p_quantity = 'NaN'::numeric or p_quantity = 'Infinity'::numeric or p_quantity = '-Infinity'::numeric or p_quantity <= 0 then
      raise exception 'الكمية غير صالحة.' using errcode = '22023';
    end if;
    v_qty := round(p_quantity, 3);
  end if;
  if p_unit_price is not null then
    if p_unit_price = 'NaN'::numeric or p_unit_price = 'Infinity'::numeric or p_unit_price = '-Infinity'::numeric or p_unit_price < 0 then
      raise exception 'سعر الوحدة غير صالح.' using errcode = '22023';
    end if;
    v_unit_price := round(p_unit_price, 6);
  end if;

  -- Purchaser must be active member of campaign
  perform 1
  from public.user_profiles p
  join public.campaign_memberships m on m.user_id = p.id
  where p.id = p_purchaser_user_id and p.status = 'active' and m.campaign_id = p_campaign_id and m.is_active = true;
  if not found then
    raise exception 'المشتري المحدد غير نشط أو غير مدرج في هذه الحملة.' using errcode = '22023';
  end if;

  -- Check available custody strictly when campaign_funded_egp > 0
  if v_camp_amt > 0 then
    if p_payment_custodian_kind is null then
      raise exception 'يرجى تحديد مصدر الدفع من أموال الحملة.' using errcode = '22023';
    end if;
    if p_payment_custodian_kind = 'treasury' then
      if not (public.is_campaign_admin(p_campaign_id) or public.has_campaign_grant(p_campaign_id, 'treasury_custodian')) then
        raise exception 'الصرف من الخزينة المركزية متاح للمدير أو أمين الخزينة المخوّل فقط.' using errcode = '42501';
      end if;
    elsif p_payment_custodian_kind = 'member' then
      if p_payment_custodian_user_id is null then
        raise exception 'يرجى تحديد العضو صاحب العهدة.' using errcode = '22023';
      end if;
      -- Non-admins can spend from their own custody only
      if p_payment_custodian_user_id <> v_actor and not public.is_campaign_admin(p_campaign_id) then
        raise exception 'لا يمكنك الصرف من عهدة عضو آخر.' using errcode = '42501';
      end if;
    end if;

    select b.available_egp into v_available
    from public.compute_custody_balance_internal(
      p_campaign_id,
      p_payment_custodian_kind,
      case when p_payment_custodian_kind = 'member' then p_payment_custodian_user_id else null end
    ) b;

    if v_camp_amt > coalesce(v_available, 0) then
      raise exception 'الرصيد المتاح غير كافٍ (% ج.م متاح). يمكنك تأكيد تقسيم يدوي صريح بين أموال الحملة والمال الشخصي (OQ-24).', coalesce(v_available, 0)
        using errcode = '22023';
    end if;
  end if;

  -- Validate optional receipt path belongs to this campaign/caller prefix
  if p_receipt_storage_path is not null and trim(p_receipt_storage_path) <> '' then
    v_safe_receipt := trim(p_receipt_storage_path);
    if v_safe_receipt not like (p_campaign_id::text || '/' || v_actor::text || '/%') or position('..' in v_safe_receipt) > 0 then
      raise exception 'مسار الإيصال غير صالح.' using errcode = '22023';
    end if;
  end if;

  insert into public.expenses (
    campaign_id, category, description, expense_date, purchaser_user_id, recorded_by,
    payment_custodian_kind, payment_custodian_user_id,
    quantity, unit_price, supplier_name, notes, receipt_storage_path, source_reference,
    campaign_funded_egp, personal_funded_egp, total_egp, review_status,
    idempotency_key
  )
  values (
    p_campaign_id, trim(p_category), trim(p_description), p_expense_date, p_purchaser_user_id, v_actor,
    case when v_camp_amt > 0 then p_payment_custodian_kind else null end,
    case when v_camp_amt > 0 and p_payment_custodian_kind = 'member' then p_payment_custodian_user_id else null end,
    v_qty, v_unit_price,
    nullif(trim(coalesce(p_supplier_name, '')), ''),
    nullif(trim(coalesce(p_notes, '')), ''),
    v_safe_receipt,
    nullif(trim(coalesce(p_source_reference, '')), ''),
    v_camp_amt, v_pers_amt, v_total, 'pending_review',
    trim(p_idempotency_key)
  )
  returning * into v_row;

  -- Create reimbursement obligation once when personal portion explicitly confirmed (BR-009 / BR-028)
  if v_pers_amt > 0 then
    insert into public.reimbursement_obligations (
      expense_id, campaign_id, paying_member_id, original_amount_egp
    )
    values (
      v_row.id, p_campaign_id, p_purchaser_user_id, v_pers_amt
    );
  end if;

  perform public.write_audit_event(
    p_campaign_id,
    v_actor,
    'expense.recorded',
    'expense',
    v_row.id,
    null,
    jsonb_build_object(
      'category', v_row.category,
      'description', v_row.description,
      'campaign_funded_egp', v_row.campaign_funded_egp::text,
      'personal_funded_egp', v_row.personal_funded_egp::text,
      'total_egp', v_row.total_egp::text,
      'review_status', v_row.review_status
    ),
    v_row.notes
  );

  return v_row;
end;
$$;

-- 7. Review / Dispute / Resolve Expense (STRICT self-review prohibition — T011 / PM #11 / BR-027 / OQ-29)
create or replace function public.review_expense(
  p_expense_id uuid,
  p_next_status public.expense_review_status,
  p_reason text default null
)
returns public.expenses
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_actor uuid := auth.uid();
  v_exp public.expenses;
  v_updated public.expenses;
  v_is_admin boolean;
begin
  select * into v_exp from public.expenses where id = p_expense_id for update;
  if not found then
    raise exception 'المصروف غير موجود.' using errcode = 'P0002';
  end if;

  if v_actor is null or not public.is_campaign_supervisor_or_admin(v_exp.campaign_id) then
    raise exception 'مراجعة المصروفات متاحة للمشرفين والمدير فقط (PM #11).' using errcode = '42501';
  end if;

  if v_exp.is_reversal then
    raise exception 'لا يمكن مراجعة قيد عكسي.' using errcode = '22023';
  end if;

  if exists (select 1 from public.expenses r where r.reversal_of = v_exp.id) then
    raise exception 'لا يمكن تعديل حالة مراجعة مصروف تم عكسه مسبقاً.' using errcode = '22023';
  end if;

  -- Non-negotiable self-review ban across ALL roles (BR-027 / OQ-17)
  if v_exp.recorded_by = v_actor then
    raise exception 'لا يمكنك مراجعة مصروف قمت بتسجيله بنفسك (منع المراجعة الذاتية لجميع الأدوار — BR-027).' using errcode = '42501';
  end if;

  v_is_admin := public.is_campaign_admin(v_exp.campaign_id);

  if p_next_status is null then
    raise exception 'حالة المراجعة المطلوبة غير صالحة.' using errcode = '22023';
  end if;

  if p_next_status = 'disputed' and (p_reason is null or char_length(trim(p_reason)) < 3) then
    raise exception 'تسجيل اعتراض يتطلب سبباً واضحاً.' using errcode = '22023';
  end if;

  if p_next_status = 'resolved' then
    if v_exp.review_status <> 'disputed' then
      raise exception 'حالة "تمت التسوية" مخصصة للمصروفات المعترض عليها فقط.' using errcode = '22023';
    end if;
    if not v_is_admin then
      raise exception 'حل اعتراضات المصروفات متاح للمدير فقط (OQ-29).' using errcode = '42501';
    end if;
    if p_reason is null or char_length(trim(p_reason)) < 5 then
      raise exception 'حل الاعتراض يتطلب توثيق سبب وقرار المعالجة.' using errcode = '22023';
    end if;
  elsif v_exp.review_status = 'pending_review' and p_next_status in ('reviewed', 'disputed') then
    null; -- Valid transition
  elsif v_exp.review_status = 'reviewed' and p_next_status = 'disputed' then
    null; -- Valid transition
  else
    raise exception 'انتقال حالة المراجعة غير مسموح به.' using errcode = '22023';
  end if;

  update public.expenses
  set review_status = p_next_status,
      reviewed_by = v_actor,
      reviewed_at = now()
  where id = p_expense_id
  returning * into v_updated;

  insert into public.expense_review_events (
    expense_id, campaign_id, reviewer_id, from_status, to_status, reason
  )
  values (
    v_exp.id, v_exp.campaign_id, v_actor, v_exp.review_status, p_next_status, nullif(trim(coalesce(p_reason, '')), '')
  );

  perform public.write_audit_event(
    v_exp.campaign_id,
    v_actor,
    'expense.review_updated',
    'expense',
    v_exp.id,
    jsonb_build_object('review_status', v_exp.review_status),
    jsonb_build_object('review_status', p_next_status),
    nullif(trim(coalesce(p_reason, '')), '')
  );

  return v_updated;
end;
$$;

-- 8. Settle Personal-Purchase Reimbursement (Single or Multi-Expense — T012 / PM #12 / OQ-16 / OQ-28)
create or replace function public.settle_reimbursement(
  p_campaign_id uuid,
  p_payer_custodian_kind public.custodian_kind,
  p_payer_custodian_user_id uuid,
  p_recipient_member_id uuid,
  p_settlement_date date,
  p_allocations jsonb,
  p_idempotency_key text,
  p_source_reference text default null,
  p_notes text default null
)
returns public.reimbursement_settlements
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_actor uuid := auth.uid();
  v_campaign public.campaigns;
  v_existing public.reimbursement_settlements;
  v_is_admin boolean;
  v_can_pay boolean;
  v_total numeric(14,2) := 0;
  v_available numeric(14,2);
  v_item jsonb;
  v_ob_id uuid;
  v_alloc_raw numeric;
  v_alloc_amt numeric(14,2);
  v_ob public.reimbursement_obligations;
  v_exp public.expenses;
  v_settled numeric(14,2);
  v_outstanding numeric(14,2);
  v_settlement public.reimbursement_settlements;
  v_seen_ids uuid[] := array[]::uuid[];
begin
  if v_actor is null or not public.is_campaign_member(p_campaign_id) then
    raise exception 'غير مصرح لك بتنفيذ تسويات تعويض.' using errcode = '42501';
  end if;

  if p_idempotency_key is null or char_length(trim(p_idempotency_key)) < 8 then
    raise exception 'مفتاح منع التكرار غير صالح.' using errcode = '22023';
  end if;

  select * into v_existing from public.reimbursement_settlements where idempotency_key = trim(p_idempotency_key);
  if found then
    return v_existing;
  end if;

  v_is_admin := public.is_campaign_admin(p_campaign_id);
  v_can_pay := v_is_admin
    or public.has_campaign_grant(p_campaign_id, 'reimburse_payer')
    or (p_payer_custodian_kind = 'treasury' and public.has_campaign_grant(p_campaign_id, 'treasury_custodian'));

  if not v_can_pay then
    raise exception 'سداد التعويضات متاح للمدير أو من لديه صلاحية سداد صريحة (PM #12).' using errcode = '42501';
  end if;

  if p_payer_custodian_kind = 'treasury' then
    if not (v_is_admin or public.has_campaign_grant(p_campaign_id, 'treasury_custodian')) then
      raise exception 'الدفع من الخزينة يتطلب صلاحية أمين خزينة.' using errcode = '42501';
    end if;
  elsif p_payer_custodian_kind = 'member' then
    if p_payer_custodian_user_id is null then
      raise exception 'يرجى تحديد العضو الدافع.' using errcode = '22023';
    end if;
    if p_payer_custodian_user_id <> v_actor and not v_is_admin then
      raise exception 'لا يمكنك سداد تعويض من عهدة عضو آخر.' using errcode = '42501';
    end if;
  end if;

  select * into v_campaign from public.campaigns where id = p_campaign_id for update;
  if not found then
    raise exception 'الحملة غير موجودة.' using errcode = 'P0002';
  end if;
  if v_campaign.status not in ('active', 'closing') then
    raise exception 'لا يمكن سداد تعويضات إلا في حملة نشطة أو قيد المراجعة والإغلاق.' using errcode = '22023';
  end if;

  if p_allocations is null or jsonb_typeof(p_allocations) <> 'array' or jsonb_array_length(p_allocations) = 0 then
    raise exception 'يجب تحديد مصروف واحد على الأقل للتسوية.' using errcode = '22023';
  end if;

  -- First pass: validate all obligations, statuses, duplicate IDs & overpayment
  for v_item in select * from jsonb_array_elements(p_allocations) loop
    v_ob_id := (v_item ->> 'obligation_id')::uuid;
    v_alloc_raw := (v_item ->> 'amount_egp')::numeric;

    if v_ob_id = any(v_seen_ids) then
      raise exception 'تم تكرار نفس المصروف داخل نفس دفعة التعويض.' using errcode = '22023';
    end if;
    v_seen_ids := array_append(v_seen_ids, v_ob_id);

    if v_alloc_raw is null
       or v_alloc_raw = 'NaN'::numeric
       or v_alloc_raw = 'Infinity'::numeric
       or v_alloc_raw = '-Infinity'::numeric
       or v_alloc_raw <= 0
       or v_alloc_raw > 999999999999.99 then
      raise exception 'مبلغ التخصيص غير صالح.' using errcode = '22023';
    end if;
    v_alloc_amt := round(v_alloc_raw, 2);

    select * into v_ob from public.reimbursement_obligations where id = v_ob_id for share;
    if not found or v_ob.campaign_id <> p_campaign_id then
      raise exception 'التزام التعويض غير موجود في هذه الحملة.' using errcode = 'P0002';
    end if;
    if v_ob.paying_member_id <> p_recipient_member_id then
      raise exception 'جميع المصروفات المخصصة في دفعة واحدة يجب أن تخص نفس العضو المستحق.' using errcode = '22023';
    end if;

    select * into v_exp from public.expenses where id = v_ob.expense_id for share;
    if exists (select 1 from public.expenses r where r.reversal_of = v_exp.id) then
      raise exception 'لا يمكن تعويض مصروف تم عكسه.' using errcode = '22023';
    end if;
    if v_exp.review_status <> 'reviewed' then
      raise exception 'لا يُسمح بسداد تعويض مصروف إلا بعد اعتماده (حالة: تمت المراجعة) وفق OQ-16.' using errcode = '22023';
    end if;

    select coalesce(sum(case when a.is_reversal then -a.allocated_amount_egp else a.allocated_amount_egp end), 0)::numeric(14,2)
    into v_settled
    from public.reimbursement_allocations a
    where a.obligation_id = v_ob.id;

    v_outstanding := (v_ob.original_amount_egp - v_settled)::numeric(14,2);
    if v_alloc_amt > v_outstanding then
      raise exception 'المبلغ المخصص (%) يتجاوز المتبقي المستحق للمصروف (% ج.م).', v_alloc_amt, v_outstanding
        using errcode = '22023';
    end if;

    v_total := (v_total + v_alloc_amt)::numeric(14,2);
  end loop;

  select b.available_egp into v_available
  from public.compute_custody_balance_internal(
    p_campaign_id,
    p_payer_custodian_kind,
    case when p_payer_custodian_kind = 'member' then p_payer_custodian_user_id else null end
  ) b;

  if v_total > coalesce(v_available, 0) then
    raise exception 'رصيد الدافع غير كافٍ لسداد التعويض (% ج.م متاح).', coalesce(v_available, 0)
      using errcode = '22023';
  end if;

  insert into public.reimbursement_settlements (
    campaign_id, payer_custodian_kind, payer_custodian_user_id, recipient_member_id,
    total_paid_egp, settlement_date, recorded_by, source_reference, notes, idempotency_key
  )
  values (
    p_campaign_id,
    p_payer_custodian_kind,
    case when p_payer_custodian_kind = 'member' then p_payer_custodian_user_id else null end,
    p_recipient_member_id,
    v_total,
    coalesce(p_settlement_date, current_date),
    v_actor,
    nullif(trim(coalesce(p_source_reference, '')), ''),
    nullif(trim(coalesce(p_notes, '')), ''),
    trim(p_idempotency_key)
  )
  returning * into v_settlement;

  for v_item in select * from jsonb_array_elements(p_allocations) loop
    v_ob_id := (v_item ->> 'obligation_id')::uuid;
    v_alloc_amt := round((v_item ->> 'amount_egp')::numeric, 2);
    select * into v_ob from public.reimbursement_obligations where id = v_ob_id;

    insert into public.reimbursement_allocations (
      settlement_id, obligation_id, expense_id, campaign_id, allocated_amount_egp, is_reversal
    )
    values (
      v_settlement.id, v_ob.id, v_ob.expense_id, p_campaign_id, v_alloc_amt, false
    );
  end loop;

  perform public.write_audit_event(
    p_campaign_id,
    v_actor,
    'reimbursement.settled',
    'reimbursement_settlement',
    v_settlement.id,
    null,
    jsonb_build_object(
      'recipient_member_id', v_settlement.recipient_member_id,
      'payer_custodian_kind', v_settlement.payer_custodian_kind,
      'total_paid_egp', v_settlement.total_paid_egp::text,
      'allocations_count', jsonb_array_length(p_allocations)
    ),
    v_settlement.notes
  );

  return v_settlement;
end;
$$;

-- 9. Initiate Internal Custody Transfer (T013 — PM #16–#17 / BR-005 / BR-006)
create or replace function public.initiate_internal_transfer(
  p_campaign_id uuid,
  p_from_custodian_kind public.custodian_kind,
  p_from_custodian_user_id uuid,
  p_to_custodian_kind public.custodian_kind,
  p_to_custodian_user_id uuid,
  p_amount_egp numeric,
  p_transfer_date date,
  p_idempotency_key text,
  p_notes text default null
)
returns public.internal_transfers
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_actor uuid := auth.uid();
  v_campaign public.campaigns;
  v_existing public.internal_transfers;
  v_amount numeric(14,2);
  v_available numeric(14,2);
  v_row public.internal_transfers;
begin
  if v_actor is null or not public.is_campaign_member(p_campaign_id) then
    raise exception 'غير مصرح لك بتنفيذ تحويلات في هذه الحملة.' using errcode = '42501';
  end if;

  if p_idempotency_key is null or char_length(trim(p_idempotency_key)) < 8 then
    raise exception 'مفتاح منع التكرار غير صالح.' using errcode = '22023';
  end if;

  select * into v_existing from public.internal_transfers where idempotency_key = trim(p_idempotency_key);
  if found then
    return v_existing;
  end if;

  -- Check sender authorization (PM #16 own / PM #17 treasury explicit)
  if p_from_custodian_kind = 'treasury' then
    if not (public.is_campaign_admin(p_campaign_id) or public.has_campaign_grant(p_campaign_id, 'treasury_custodian')) then
      raise exception 'التحويل من الخزينة المركزية متاح للمدير أو أمين الخزينة المخوّل فقط (PM #17).' using errcode = '42501';
    end if;
  elsif p_from_custodian_kind = 'member' then
    if p_from_custodian_user_id is null or p_from_custodian_user_id <> v_actor then
      if not public.is_campaign_admin(p_campaign_id) then
        raise exception 'يمكنك بدء تحويل من عهدتك الشخصية فقط (PM #16).' using errcode = '42501';
      end if;
    end if;
  end if;

  -- Lock campaign exclusively to prevent double-spend / concurrent race!
  select * into v_campaign from public.campaigns where id = p_campaign_id for update;
  if not found then
    raise exception 'الحملة غير موجودة.' using errcode = 'P0002';
  end if;
  if v_campaign.status not in ('active', 'closing') then
    raise exception 'لا يمكن إجراء تحويلات مالية في حملة غير نشطة.' using errcode = '22023';
  end if;

  if p_amount_egp is null
     or p_amount_egp = 'NaN'::numeric
     or p_amount_egp = 'Infinity'::numeric
     or p_amount_egp = '-Infinity'::numeric
     or p_amount_egp <= 0
     or p_amount_egp > 999999999999.99 then
    raise exception 'مبلغ التحويل يجب أن يكون رقماً مالياً موجباً ومنتهياً.' using errcode = '22023';
  end if;
  v_amount := round(p_amount_egp, 2);

  if p_to_custodian_kind = 'member' then
    if p_to_custodian_user_id is null then
      raise exception 'يرجى تحديد العضو المستلم.' using errcode = '22023';
    end if;
    perform 1
    from public.user_profiles p
    join public.campaign_memberships m on m.user_id = p.id
    where p.id = p_to_custodian_user_id and p.status = 'active' and m.campaign_id = p_campaign_id and m.is_active = true;
    if not found then
      raise exception 'المستلم المحدد غير نشط أو غير مدرج في هذه الحملة.' using errcode = '22023';
    end if;
  end if;

  if p_from_custodian_kind = p_to_custodian_kind
     and coalesce(p_from_custodian_user_id, '00000000-0000-0000-0000-000000000000'::uuid)
       = coalesce(p_to_custodian_user_id, '00000000-0000-0000-0000-000000000000'::uuid) then
    raise exception 'لا يمكن التحويل لنفس حساب العهدة.' using errcode = '22023';
  end if;

  select b.available_egp into v_available
  from public.compute_custody_balance_internal(
    p_campaign_id,
    p_from_custodian_kind,
    case when p_from_custodian_kind = 'member' then p_from_custodian_user_id else null end
  ) b;

  if v_amount > coalesce(v_available, 0) then
    raise exception 'الرصيد المتاح غير كافٍ للتحويل (% ج.م متاح).', coalesce(v_available, 0)
      using errcode = '22023';
  end if;

  insert into public.internal_transfers (
    campaign_id, from_custodian_kind, from_custodian_user_id,
    to_custodian_kind, to_custodian_user_id,
    amount_egp, transfer_date, initiated_by, status, notes, idempotency_key
  )
  values (
    p_campaign_id,
    p_from_custodian_kind,
    case when p_from_custodian_kind = 'member' then p_from_custodian_user_id else null end,
    p_to_custodian_kind,
    case when p_to_custodian_kind = 'member' then p_to_custodian_user_id else null end,
    v_amount,
    coalesce(p_transfer_date, current_date),
    v_actor,
    'pending_confirmation',
    nullif(trim(coalesce(p_notes, '')), ''),
    trim(p_idempotency_key)
  )
  returning * into v_row;

  perform public.write_audit_event(
    p_campaign_id,
    v_actor,
    'transfer.initiated',
    'internal_transfer',
    v_row.id,
    null,
    jsonb_build_object(
      'from_kind', v_row.from_custodian_kind,
      'to_kind', v_row.to_custodian_kind,
      'amount_egp', v_row.amount_egp::text,
      'status', v_row.status
    ),
    v_row.notes
  );

  return v_row;
end;
$$;

-- 10. Respond to Internal Transfer (Confirm / Cancel / Reject / Handover / Admin Dispute Resolve — PM #18–#19 / OQ-15 / OQ-27)
create or replace function public.respond_internal_transfer(
  p_transfer_id uuid,
  p_action text,
  p_reason text default null
)
returns public.internal_transfers
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_actor uuid := auth.uid();
  v_tr public.internal_transfers;
  v_updated public.internal_transfers;
  v_is_admin boolean;
  v_is_sender boolean;
  v_is_recipient boolean;
begin
  select * into v_tr from public.internal_transfers where id = p_transfer_id for update;
  if not found then
    raise exception 'التحويل غير موجود.' using errcode = 'P0002';
  end if;

  if v_actor is null or not public.is_campaign_member(v_tr.campaign_id) then
    raise exception 'غير مصرح لك بالتعامل مع هذا التحويل.' using errcode = '42501';
  end if;

  v_is_admin := public.is_campaign_admin(v_tr.campaign_id);
  v_is_sender := (
    v_tr.initiated_by = v_actor
    or (v_tr.from_custodian_kind = 'member' and v_tr.from_custodian_user_id = v_actor)
    or (v_tr.from_custodian_kind = 'treasury' and (v_is_admin or public.has_campaign_grant(v_tr.campaign_id, 'treasury_custodian')))
  );
  v_is_recipient := (
    (v_tr.to_custodian_kind = 'member' and v_tr.to_custodian_user_id = v_actor)
    or (v_tr.to_custodian_kind = 'treasury' and (v_is_admin or public.has_campaign_grant(v_tr.campaign_id, 'treasury_custodian')))
  );

  if p_action = 'confirm' then
    if v_tr.status <> 'pending_confirmation' then
      raise exception 'تم البت في هذا التحويل مسبقاً (لا يمكن تأكيده مرتين).' using errcode = '22023';
    end if;
    if not v_is_recipient then
      raise exception 'تأكيد الاستلام متاح للمستلم أو أمين الخزينة المستلمة فقط (PM #18).' using errcode = '42501';
    end if;

    update public.internal_transfers
    set status = 'confirmed',
        confirmed_by = v_actor,
        confirmed_at = now(),
        action_by = v_actor,
        action_at = now()
    where id = v_tr.id
    returning * into v_updated;

  elsif p_action = 'mark_handover' then
    if v_tr.status <> 'pending_confirmation' then
      raise exception 'لا يمكن تسجيل التسليم اليدوي إلا لتحويل قيد الانتظار.' using errcode = '22023';
    end if;
    if not v_is_sender then
      raise exception 'تسجيل التسليم اليدوي متاح للمرسل فقط.' using errcode = '42501';
    end if;
    update public.internal_transfers
    set handover_claimed = true,
        handover_claimed_at = coalesce(handover_claimed_at, now())
    where id = v_tr.id
    returning * into v_updated;

  elsif p_action = 'cancel' then
    if v_tr.status <> 'pending_confirmation' then
      raise exception 'يمكن إلغاء التحويل وهو قيد الانتظار فقط.' using errcode = '22023';
    end if;
    if not v_is_sender then
      raise exception 'إلغاء التحويل متاح للمرسل فقط (PM #19).' using errcode = '42501';
    end if;
    if v_tr.handover_claimed then
      raise exception 'لا يمكن إلغاء التحويل بعد إثبات التسليم اليدوي؛ يبقى المبلغ محجوزاً حتى قرار المدير (OQ-27).' using errcode = '22023';
    end if;

    update public.internal_transfers
    set status = 'cancelled',
        action_by = v_actor,
        action_at = now(),
        resolution_reason = nullif(trim(coalesce(p_reason, '')), '')
    where id = v_tr.id
    returning * into v_updated;

  elsif p_action = 'reject' then
    if v_tr.status <> 'pending_confirmation' then
      raise exception 'يمكن رفض التحويل وهو قيد الانتظار فقط.' using errcode = '22023';
    end if;
    if not v_is_recipient then
      raise exception 'رفض الاستلام متاح للمستلم فقط (PM #19).' using errcode = '42501';
    end if;
    if p_reason is null or char_length(trim(p_reason)) < 3 then
      raise exception 'يرجى ذكر سبب رفض التحويل.' using errcode = '22023';
    end if;

    -- OQ-27: If physical handover was claimed, keep funds strictly RESERVED pending Admin resolution!
    update public.internal_transfers
    set status = case when v_tr.handover_claimed then 'disputed_reserved'::public.transfer_status else 'rejected'::public.transfer_status end,
        action_by = v_actor,
        action_at = now(),
        resolution_reason = trim(p_reason)
    where id = v_tr.id
    returning * into v_updated;

  elsif p_action in ('resolve_confirm', 'resolve_release') then
    if v_tr.status <> 'disputed_reserved' then
      raise exception 'هذا الإجراء مخصص للتحويلات الموقوفة للمراجعة فقط.' using errcode = '22023';
    end if;
    if not v_is_admin then
      raise exception 'حسم التحويلات الموقوفة متاح للمدير فقط (OQ-27).' using errcode = '42501';
    end if;
    if p_reason is null or char_length(trim(p_reason)) < 5 then
      raise exception 'يرجى توثيق سبب قرار المدير في حسم النزاع.' using errcode = '22023';
    end if;

    update public.internal_transfers
    set status = case when p_action = 'resolve_confirm' then 'confirmed'::public.transfer_status else 'rejected'::public.transfer_status end,
        confirmed_by = case when p_action = 'resolve_confirm' then v_actor else confirmed_by end,
        confirmed_at = case when p_action = 'resolve_confirm' then now() else confirmed_at end,
        resolved_by = v_actor,
        resolved_at = now(),
        resolution_reason = trim(p_reason)
    where id = v_tr.id
    returning * into v_updated;

  else
    raise exception 'إجراء غير معروف على التحويل.' using errcode = '22023';
  end if;

  perform public.write_audit_event(
    v_tr.campaign_id,
    v_actor,
    'transfer.' || p_action,
    'internal_transfer',
    v_tr.id,
    jsonb_build_object('status', v_tr.status, 'handover_claimed', v_tr.handover_claimed),
    jsonb_build_object('status', v_updated.status, 'handover_claimed', v_updated.handover_claimed),
    nullif(trim(coalesce(p_reason, '')), '')
  );

  return v_updated;
end;
$$;

-- 11. Admin-Only Documented Financial Reversal (T014 — PM #9, #13 / OQ-33 / BR-012)
create or replace function public.reverse_financial_entry(
  p_target_type public.financial_reversal_target,
  p_target_id uuid,
  p_reason text,
  p_idempotency_key text
)
returns uuid
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_actor uuid := auth.uid();
  v_reason text := trim(coalesce(p_reason, ''));
  v_new_id uuid;
  v_available numeric(14,2);
  v_d public.donations;
  v_e public.expenses;
  v_s public.reimbursement_settlements;
  v_t public.internal_transfers;
  v_alloc public.reimbursement_allocations;
begin
  if v_actor is null then
    raise exception 'يجب تسجيل الدخول أولاً.' using errcode = '42501';
  end if;
  if char_length(v_reason) < 5 then
    raise exception 'سبب العكس المالي مطلوب (5 أحرف على الأقل).' using errcode = '22023';
  end if;
  if p_idempotency_key is null or char_length(trim(p_idempotency_key)) < 8 then
    raise exception 'مفتاح منع التكرار غير صالح.' using errcode = '22023';
  end if;

  if p_target_type = 'donation' then
    select * into v_d from public.donations where id = p_target_id for update;
    if not found then raise exception 'التبرع غير موجود.' using errcode = 'P0002'; end if;
    if not public.is_campaign_admin(v_d.campaign_id) then
      raise exception 'عكس القيود المالية متاح للمدير فقط (PM #9, #13).' using errcode = '42501';
    end if;
    if v_d.is_reversal or exists (select 1 from public.donations r where r.reversal_of = v_d.id) then
      raise exception 'تم عكس هذا التبرع مسبقاً.' using errcode = '22023';
    end if;

    perform 1 from public.campaigns where id = v_d.campaign_id for update;
    if v_d.donation_kind = 'cash' then
      select b.available_egp into v_available
      from public.compute_custody_balance_internal(v_d.campaign_id, v_d.custodian_kind, v_d.custodian_user_id) b;
      if v_d.amount_egp > coalesce(v_available, 0) then
        raise exception 'الرصيد المتاح حالياً في هذه العهدة (% ج.م) لا يكفي لعكس التبرع دون رصيد سالب.', coalesce(v_available, 0)
          using errcode = '22023';
      end if;
    end if;

    insert into public.donations (
      campaign_id, donation_kind, donation_date, collector_user_id, recorded_by,
      custodian_kind, custodian_user_id, amount_egp,
      item_name, quantity, unit_of_measure, estimated_value_egp,
      is_anonymous, donor_name, purpose_tag, source_reference, notes,
      idempotency_key, is_reversal, reversal_of, reversal_reason
    )
    values (
      v_d.campaign_id, v_d.donation_kind, current_date, v_d.collector_user_id, v_actor,
      v_d.custodian_kind, v_d.custodian_user_id, v_d.amount_egp,
      v_d.item_name, v_d.quantity, v_d.unit_of_measure, v_d.estimated_value_egp,
      v_d.is_anonymous, v_d.donor_name, v_d.purpose_tag, v_d.source_reference, 'قيد عكسي: ' || v_reason,
      trim(p_idempotency_key), true, v_d.id, v_reason
    )
    returning id into v_new_id;

    perform public.write_audit_event(v_d.campaign_id, v_actor, 'donation.reversed', 'donation', v_d.id,
      jsonb_build_object('original_id', v_d.id, 'amount_egp', v_d.amount_egp::text),
      jsonb_build_object('reversal_id', v_new_id), v_reason);

  elsif p_target_type = 'expense' then
    select * into v_e from public.expenses where id = p_target_id for update;
    if not found then raise exception 'المصروف غير موجود.' using errcode = 'P0002'; end if;
    if not public.is_campaign_admin(v_e.campaign_id) then
      raise exception 'عكس المصروفات متاح للمدير فقط (PM #13).' using errcode = '42501';
    end if;
    if v_e.is_reversal or exists (select 1 from public.expenses r where r.reversal_of = v_e.id) then
      raise exception 'تم عكس هذا المصروف مسبقاً.' using errcode = '22023';
    end if;

    -- Prevent orphaned reimbursement settlements if personal portion was already paid
    if exists (
      select 1
      from public.reimbursement_allocations a
      join public.reimbursement_settlements s on s.id = a.settlement_id
      where a.expense_id = v_e.id and a.is_reversal = false
        and not exists (select 1 from public.reimbursement_settlements sr where sr.reversal_of = s.id)
    ) then
      raise exception 'لا يمكن عكس مصروف تم سداد تعويض شخصي له. اعكس دفعة التعويض أولاً.' using errcode = '22023';
    end if;

    insert into public.expenses (
      campaign_id, category, description, expense_date, purchaser_user_id, recorded_by,
      payment_custodian_kind, payment_custodian_user_id,
      campaign_funded_egp, personal_funded_egp, total_egp, review_status, reviewed_by, reviewed_at,
      notes, idempotency_key, is_reversal, reversal_of, reversal_reason
    )
    values (
      v_e.campaign_id, v_e.category, 'عكس: ' || v_e.description, current_date, v_e.purchaser_user_id, v_actor,
      v_e.payment_custodian_kind, v_e.payment_custodian_user_id,
      v_e.campaign_funded_egp, v_e.personal_funded_egp, v_e.total_egp, 'resolved', v_actor, now(),
      v_reason, trim(p_idempotency_key), true, v_e.id, v_reason
    )
    returning id into v_new_id;

    perform public.write_audit_event(v_e.campaign_id, v_actor, 'expense.reversed', 'expense', v_e.id,
      jsonb_build_object('original_id', v_e.id, 'total_egp', v_e.total_egp::text),
      jsonb_build_object('reversal_id', v_new_id), v_reason);

  elsif p_target_type = 'reimbursement_settlement' then
    select * into v_s from public.reimbursement_settlements where id = p_target_id for update;
    if not found then raise exception 'دفعة التعويض غير موجودة.' using errcode = 'P0002'; end if;
    if not public.is_campaign_admin(v_s.campaign_id) then
      raise exception 'عكس دفعات التعويض متاح للمدير فقط.' using errcode = '42501';
    end if;
    if v_s.is_reversal or exists (select 1 from public.reimbursement_settlements r where r.reversal_of = v_s.id) then
      raise exception 'تم عكس دفعة التعويض هذه مسبقاً.' using errcode = '22023';
    end if;

    insert into public.reimbursement_settlements (
      campaign_id, payer_custodian_kind, payer_custodian_user_id, recipient_member_id,
      total_paid_egp, settlement_date, recorded_by, notes, idempotency_key,
      is_reversal, reversal_of, reversal_reason
    )
    values (
      v_s.campaign_id, v_s.payer_custodian_kind, v_s.payer_custodian_user_id, v_s.recipient_member_id,
      v_s.total_paid_egp, current_date, v_actor, 'عكس تسوية: ' || v_reason, trim(p_idempotency_key),
      true, v_s.id, v_reason
    )
    returning id into v_new_id;

    for v_alloc in select * from public.reimbursement_allocations where settlement_id = v_s.id and is_reversal = false loop
      insert into public.reimbursement_allocations (
        settlement_id, obligation_id, expense_id, campaign_id, allocated_amount_egp, is_reversal
      )
      values (
        v_new_id, v_alloc.obligation_id, v_alloc.expense_id, v_alloc.campaign_id, v_alloc.allocated_amount_egp, true
      );
    end loop;

    perform public.write_audit_event(v_s.campaign_id, v_actor, 'reimbursement.reversed', 'reimbursement_settlement', v_s.id,
      jsonb_build_object('original_id', v_s.id, 'total_paid_egp', v_s.total_paid_egp::text),
      jsonb_build_object('reversal_id', v_new_id), v_reason);

  elsif p_target_type = 'internal_transfer' then
    select * into v_t from public.internal_transfers where id = p_target_id for update;
    if not found then raise exception 'التحويل غير موجود.' using errcode = 'P0002'; end if;
    if not public.is_campaign_admin(v_t.campaign_id) then
      raise exception 'عكس التحويلات المؤكدة متاح للمدير فقط.' using errcode = '42501';
    end if;
    if v_t.status <> 'confirmed' or v_t.is_reversal then
      raise exception 'يمكن عكس التحويلات المؤكدة فقط.' using errcode = '22023';
    end if;
    if exists (select 1 from public.internal_transfers r where r.reversal_of = v_t.id) then
      raise exception 'تم عكس هذا التحويل مسبقاً.' using errcode = '22023';
    end if;

    perform 1 from public.campaigns where id = v_t.campaign_id for update;
    select b.available_egp into v_available
    from public.compute_custody_balance_internal(v_t.campaign_id, v_t.to_custodian_kind, v_t.to_custodian_user_id) b;
    if v_t.amount_egp > coalesce(v_available, 0) then
      raise exception 'رصيد الطرف المستلم حالياً (% ج.م) لا يكفي لعكس التحويل المؤكد.', coalesce(v_available, 0)
        using errcode = '22023';
    end if;

    insert into public.internal_transfers (
      campaign_id, from_custodian_kind, from_custodian_user_id,
      to_custodian_kind, to_custodian_user_id,
      amount_egp, transfer_date, initiated_by, status,
      confirmed_by, confirmed_at, notes, idempotency_key,
      is_reversal, reversal_of, reversal_reason
    )
    values (
      v_t.campaign_id,
      v_t.to_custodian_kind, v_t.to_custodian_user_id,
      v_t.from_custodian_kind, v_t.from_custodian_user_id,
      v_t.amount_egp, current_date, v_actor, 'confirmed',
      v_actor, now(), 'عكس تحويل مؤكد: ' || v_reason, trim(p_idempotency_key),
      true, v_t.id, v_reason
    )
    returning id into v_new_id;

    perform public.write_audit_event(v_t.campaign_id, v_actor, 'transfer.reversed', 'internal_transfer', v_t.id,
      jsonb_build_object('original_id', v_t.id, 'amount_egp', v_t.amount_egp::text),
      jsonb_build_object('reversal_id', v_new_id), v_reason);
  else
    raise exception 'نوع القيد المالي غير صالح.' using errcode = '22023';
  end if;

  return v_new_id;
end;
$$;

-- 12. Campaign Lifecycle, Closure Reconciliation, Surplus Carryover & Admin-Only Reopen (T014 — PM #5 / OQ-18 / OQ-30)
create or replace function public.manage_campaign_lifecycle_inc2(
  p_campaign_id uuid,
  p_action text,
  p_reason text default null,
  p_surplus_disposition text default 'retained',
  p_target_campaign_id uuid default null,
  p_carryover_amount_egp numeric default null,
  p_purpose_restriction_tag text default null,
  p_idempotency_key text default null
)
returns public.campaigns
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_actor uuid := auth.uid();
  v_camp public.campaigns;
  v_after public.campaigns;
  v_treasury numeric(14,2);
  v_total_cash numeric(14,2);
  v_reserved numeric(14,2);
  v_out_reimb numeric(14,2);
  v_pending_exp int;
  v_disputed_exp int;
  v_member_custody numeric(14,2);
  v_carry_amt numeric(14,2);
begin
  if v_actor is null or not public.is_campaign_admin(p_campaign_id) then
    raise exception 'إدارة دورة حياة الحملة متاحة للمدير فقط (PM #5).' using errcode = '42501';
  end if;

  select * into v_camp from public.campaigns where id = p_campaign_id for update;
  if not found then
    raise exception 'الحملة غير موجودة.' using errcode = 'P0002';
  end if;

  if p_action = 'activate' then
    if v_camp.status <> 'draft' then
      raise exception 'يمكن التفعيل من حالة المسودة فقط.' using errcode = '22023';
    end if;
    update public.campaigns set status = 'active' where id = p_campaign_id returning * into v_after;

  elsif p_action = 'start_closing' then
    if v_camp.status <> 'active' then
      raise exception 'يمكن بدء المراجعة والإغلاق من حالة نشطة فقط.' using errcode = '22023';
    end if;
    update public.campaigns set status = 'closing' where id = p_campaign_id returning * into v_after;

  elsif p_action = 'close' then
    if v_camp.status not in ('active', 'closing') then
      raise exception 'يمكن الإغلاق من حالة نشطة أو قيد المراجعة فقط.' using errcode = '22023';
    end if;

    select b.available_egp into v_treasury
    from public.compute_custody_balance_internal(p_campaign_id, 'treasury', null) b;

    select
      s.campaign_total_cash_egp,
      s.total_reserved_outgoing_egp,
      s.outstanding_reimbursements_egp,
      s.pending_review_count::int,
      s.disputed_expenses_count::int
    into v_total_cash, v_reserved, v_out_reimb, v_pending_exp, v_disputed_exp
    from public.get_campaign_financial_summary(p_campaign_id) s;

    v_member_custody := (v_total_cash - coalesce(v_treasury, 0) - coalesce(v_reserved, 0))::numeric(14,2);

    -- Optional carryover of available treasury surplus to target campaign (BR-032 / OQ-30)
    if p_surplus_disposition = 'carryover' then
      if p_target_campaign_id is null or not public.is_campaign_admin(p_target_campaign_id) then
        raise exception 'يجب تحديد حملة مستقبِلة تملك صلاحية إدارتها.' using errcode = '42501';
      end if;
      if p_target_campaign_id = p_campaign_id then
        raise exception 'لا يمكن ترحيل الفائض إلى نفس الحملة.' using errcode = '22023';
      end if;
      if p_purpose_restriction_tag is null or char_length(trim(p_purpose_restriction_tag)) < 3 then
        raise exception 'يجب توثيق قيد غرض التبرع عند الترحيل.' using errcode = '22023';
      end if;
      if p_carryover_amount_egp is null
         or p_carryover_amount_egp = 'NaN'::numeric
         or p_carryover_amount_egp = 'Infinity'::numeric
         or p_carryover_amount_egp = '-Infinity'::numeric
         or p_carryover_amount_egp <= 0 then
        raise exception 'مبلغ الترحيل يجب أن يكون موجباً ومنتهياً.' using errcode = '22023';
      end if;
      v_carry_amt := round(p_carryover_amount_egp, 2);
      if v_carry_amt > coalesce(v_treasury, 0) then
        raise exception 'مبلغ الترحيل يتجاوز المتاح في الخزينة المركزية (% ج.م).', coalesce(v_treasury, 0)
          using errcode = '22023';
      end if;

      insert into public.campaign_carryovers (
        source_campaign_id, target_campaign_id,
        source_custodian_kind, source_custodian_user_id,
        target_custodian_kind, target_custodian_user_id,
        amount_egp, purpose_restriction_tag, notes, approved_by, idempotency_key
      )
      values (
        p_campaign_id, p_target_campaign_id,
        'treasury', null, 'treasury', null,
        v_carry_amt, trim(p_purpose_restriction_tag), nullif(trim(coalesce(p_reason, '')), ''), v_actor,
        coalesce(nullif(trim(coalesce(p_idempotency_key, '')), ''), gen_random_uuid()::text)
      );
    end if;

    insert into public.campaign_closure_snapshots (
      campaign_id, closed_by, total_cash_egp, treasury_available_egp,
      member_custody_total_egp, reserved_transfers_egp, outstanding_reimbursements_egp,
      pending_expenses_count, disputed_expenses_count, surplus_disposition, notes
    )
    values (
      p_campaign_id, v_actor, v_total_cash, coalesce(v_treasury, 0),
      v_member_custody, v_reserved, v_out_reimb,
      v_pending_exp, v_disputed_exp,
      case
        when v_total_cash = 0 then 'zero'
        when p_surplus_disposition = 'carryover' then 'carryover'
        else 'retained'
      end,
      nullif(trim(coalesce(p_reason, '')), '')
    );

    update public.campaigns set status = 'closed' where id = p_campaign_id returning * into v_after;

  elsif p_action = 'archive' then
    if v_camp.status not in ('draft', 'active', 'closed') then
      raise exception 'لا يمكن أرشفة الحملة من حالتها الحالية.' using errcode = '22023';
    end if;
    update public.campaigns set status = 'archived' where id = p_campaign_id returning * into v_after;

  elsif p_action = 'reopen' then
    if v_camp.status not in ('closed', 'archived') then
      raise exception 'إعادة الفتح مخصصة للحملات المغلقة أو المؤرشفة فقط.' using errcode = '22023';
    end if;
    if p_reason is null or char_length(trim(p_reason)) < 5 then
      raise exception 'إعادة فتح الحملة تتطلب سبباً موثقاً للمدير (5 أحرف على الأقل — OQ-30).' using errcode = '22023';
    end if;
    update public.campaigns
    set status = 'active',
        reopened_at = now(),
        reopened_by = v_actor,
        reopen_reason = trim(p_reason)
    where id = p_campaign_id
    returning * into v_after;

  else
    raise exception 'إجراء دورة حياة الحملة غير صالح.' using errcode = '22023';
  end if;

  perform public.write_audit_event(
    p_campaign_id,
    v_actor,
    'campaign.' || p_action,
    'campaign',
    p_campaign_id,
    jsonb_build_object('status', v_camp.status),
    jsonb_build_object('status', v_after.status, 'surplus_disposition', p_surplus_disposition),
    nullif(trim(coalesce(p_reason, '')), '')
  );

  return v_after;
end;
$$;

-- 13. Lock Down RPC Permissions (authenticated only; never public/anon)
revoke all on function public.get_campaign_team_directory(uuid) from public, anon;
revoke all on function public.get_campaign_custody_balances(uuid) from public, anon;
revoke all on function public.get_campaign_financial_summary(uuid) from public, anon;
revoke all on function public.get_reimbursement_obligations_summary(uuid) from public, anon;
revoke all on function public.record_donation(uuid, public.donation_kind, date, uuid, public.custodian_kind, uuid, text, numeric, text, numeric, text, numeric, boolean, text, text, text, text, text) from public, anon;
revoke all on function public.record_expense(uuid, text, text, date, uuid, numeric, numeric, text, public.custodian_kind, uuid, numeric, numeric, text, text, text, text) from public, anon;
revoke all on function public.review_expense(uuid, public.expense_review_status, text) from public, anon;
revoke all on function public.settle_reimbursement(uuid, public.custodian_kind, uuid, uuid, date, jsonb, text, text, text) from public, anon;
revoke all on function public.initiate_internal_transfer(uuid, public.custodian_kind, uuid, public.custodian_kind, uuid, numeric, date, text, text) from public, anon;
revoke all on function public.respond_internal_transfer(uuid, text, text) from public, anon;
revoke all on function public.reverse_financial_entry(public.financial_reversal_target, uuid, text, text) from public, anon;
revoke all on function public.manage_campaign_lifecycle_inc2(uuid, text, text, text, uuid, numeric, text, text) from public, anon;

grant execute on function public.get_campaign_team_directory(uuid) to authenticated;
grant execute on function public.get_campaign_custody_balances(uuid) to authenticated;
grant execute on function public.get_campaign_financial_summary(uuid) to authenticated;
grant execute on function public.get_reimbursement_obligations_summary(uuid) to authenticated;
grant execute on function public.record_donation(uuid, public.donation_kind, date, uuid, public.custodian_kind, uuid, text, numeric, text, numeric, text, numeric, boolean, text, text, text, text, text) to authenticated;
grant execute on function public.record_expense(uuid, text, text, date, uuid, numeric, numeric, text, public.custodian_kind, uuid, numeric, numeric, text, text, text, text) to authenticated;
grant execute on function public.review_expense(uuid, public.expense_review_status, text) to authenticated;
grant execute on function public.settle_reimbursement(uuid, public.custodian_kind, uuid, uuid, date, jsonb, text, text, text) to authenticated;
grant execute on function public.initiate_internal_transfer(uuid, public.custodian_kind, uuid, public.custodian_kind, uuid, numeric, date, text, text) to authenticated;
grant execute on function public.respond_internal_transfer(uuid, text, text) to authenticated;
grant execute on function public.reverse_financial_entry(public.financial_reversal_target, uuid, text, text) to authenticated;
grant execute on function public.manage_campaign_lifecycle_inc2(uuid, text, text, text, uuid, numeric, text, text) to authenticated;

commit;
