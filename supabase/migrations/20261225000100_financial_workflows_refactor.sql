-- =============================================================================
-- Mokhtalat Kheir (MKMS) — Financial Workflows Refactoring (Forward-Only Migration)
-- Implements Parts I, II, and III:
--   Part I:   Collector is always the initial custodian for new donations; block
--             direct-to-treasury or different-custodian donations server-side.
--   Part II:  Strict payment-source normalization (campaign / personal / mixed),
--             purchaser on-behalf-of check, Arabic terminology (رد المستحقات).
--   Part III: Explicit Admin vs. Treasurer separation (grant_treasury_custodian).
--             Admin permissions ALONE do NOT authorize treasury spending,
--             outgoing treasury transfers, treasury receipt confirmation, or
--             settling reimbursements from treasury. Supports cumulative roles
--             including Member + Treasurer and Admin + Treasurer.
-- Non-destructive: Preserves all historical rows, schemas, and applied migrations.
-- =============================================================================

begin;

-- 1. Treasury custodian access helper: ONLY explicit grant_treasury_custodian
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
    when p_kind = 'treasury' then public.has_campaign_grant(target_campaign_id, 'treasury_custodian')
    when p_kind = 'member' then (
      public.is_campaign_member(target_campaign_id)
      and p_user_id = auth.uid()
    )
    else false
  end;
$$;

-- Helper: count active human treasury custodians for a campaign
create or replace function public.has_active_treasury_custodian(target_campaign_id uuid)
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
      and m.is_active = true
      and m.grant_treasury_custodian = true
      and p.status = 'active'
  );
$$;

revoke all on function public.can_access_custodian(uuid, public.custodian_kind, uuid) from public, anon;
revoke all on function public.has_active_treasury_custodian(uuid) from public, anon;
grant execute on function public.can_access_custodian(uuid, public.custodian_kind, uuid) to authenticated;
grant execute on function public.has_active_treasury_custodian(uuid) to authenticated;

-- 2. Trigger enforcing collector = initial custodian for NEW non-reversal donations (Part I §3)
create or replace function public.enforce_donation_initial_custodian()
returns trigger
language plpgsql
set search_path = public, pg_temp
as $$
begin
  if new.is_reversal = false then
    if new.custodian_kind <> 'member' then
      raise exception 'لا يُسمح بتسجيل التبرع مباشرة في الخزينة المركزية؛ يُسجَّل في عهدة المحصل أولاً.' using errcode = '22023';
    end if;
    if new.custodian_user_id is distinct from new.collector_user_id then
      raise exception 'يجب أن يكون صاحب العهدة الابتدائية للتبرع هو نفس المحصل.' using errcode = '22023';
    end if;
  end if;
  return new;
end;
$$;

drop trigger if exists trg_donations_initial_custodian on public.donations;
create trigger trg_donations_initial_custodian
  before insert on public.donations
  for each row
  execute function public.enforce_donation_initial_custodian();

revoke all on function public.enforce_donation_initial_custodian() from public, anon, authenticated;

-- 3. Update RLS SELECT policies so explicit treasury_custodian can inspect treasury obligations & settlements
drop policy if exists reimb_obligations_select_scoped on public.reimbursement_obligations;
create policy reimb_obligations_select_scoped
  on public.reimbursement_obligations
  for select
  to authenticated
  using (
    public.is_campaign_supervisor_or_admin(campaign_id)
    or public.has_campaign_grant(campaign_id, 'reimburse_payer')
    or public.has_campaign_grant(campaign_id, 'treasury_custodian')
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
      payer_custodian_kind = 'treasury'
      and public.has_campaign_grant(campaign_id, 'treasury_custodian')
    )
    or (
      public.is_campaign_member(campaign_id)
      and (recipient_member_id = auth.uid() or payer_custodian_user_id = auth.uid() or recorded_by = auth.uid())
    )
  );

-- 4. Update upsert_campaign_membership:
--    - Allow cumulative grant_treasury_custodian on ANY active role (including 'member' for pure Treasurer!)
--    - Prevent non-system-admin self-escalation of grant_treasury_custodian
--    - Keep ID view, cross-campaign aid history, and PII export blocked on 'member'
create or replace function public.upsert_campaign_membership(
  p_campaign_id uuid,
  p_user_id uuid,
  p_role public.campaign_role,
  p_is_active boolean,
  p_grant_id_view boolean default false,
  p_grant_treasury_custodian boolean default false,
  p_grant_reimburse_payer boolean default false,
  p_grant_bag_prep boolean default false,
  p_grant_cross_campaign_aid_history boolean default false,
  p_grant_pii_export boolean default false,
  p_reason text default null
)
returns public.campaign_memberships
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_actor uuid := auth.uid();
  v_campaign public.campaigns;
  v_before public.campaign_memberships;
  v_after public.campaign_memberships;
  v_is_sys_admin boolean := public.is_system_admin();
begin
  if v_actor is null or not (public.is_campaign_admin(p_campaign_id) or v_is_sys_admin) then
    raise exception 'غير مصرح لك بتعيين أدوار وصلاحيات هذه الحملة.' using errcode = '42501';
  end if;

  if p_role is null or p_is_active is null then
    raise exception 'الدور وحالة العضوية حقول مطلوبة.' using errcode = '22023';
  end if;

  select * into v_campaign from public.campaigns where id = p_campaign_id for share;
  if not found then
    raise exception 'الحملة غير موجودة.' using errcode = 'P0002';
  end if;

  if v_campaign.status = 'archived' then
    raise exception 'الحملة المؤرشفة للقراءة فقط ولا يمكن تعديل عضوياتها أو صلاحياتها.' using errcode = '22023';
  end if;

  perform 1 from public.user_profiles where id = p_user_id for share;
  if not found then
    raise exception 'حساب العضو غير موجود.' using errcode = 'P0002';
  end if;

  -- Sensitive beneficiary/export grants remain restricted from plain 'member' role.
  -- grant_treasury_custodian IS explicitly permitted on 'member' so a dedicated Treasurer
  -- can operate the central treasury without needing Admin/Supervisor privileges.
  if p_role = 'member' and (
    coalesce(p_grant_id_view, false)
    or coalesce(p_grant_cross_campaign_aid_history, false)
    or coalesce(p_grant_pii_export, false)
  ) then
    raise exception 'صلاحيات عرض الهويات أو سجل الحملات السابقة أو التصدير غير متاحة لدور عضو الفريق.' using errcode = '22023';
  end if;

  select * into v_before
  from public.campaign_memberships
  where campaign_id = p_campaign_id and user_id = p_user_id
  for update;

  -- Prevent unauthorized self-escalation of treasury permission by non-system-admins
  if p_user_id = v_actor
     and coalesce(p_grant_treasury_custodian, false) = true
     and not coalesce(v_before.grant_treasury_custodian, false)
     and not v_is_sys_admin then
    raise exception 'لا يمكنك منح نفسك صلاحية مسؤول الخزينة ذاتياً؛ يجب أن يتم التعيين بواسطة مدير النظام أو مدير آخر مخوّل.' using errcode = '42501';
  end if;

  insert into public.campaign_memberships (
    campaign_id, user_id, role, is_active,
    grant_id_view, grant_treasury_custodian, grant_reimburse_payer,
    grant_bag_prep, grant_cross_campaign_aid_history, grant_pii_export,
    assigned_by
  )
  values (
    p_campaign_id, p_user_id, p_role, p_is_active,
    coalesce(p_grant_id_view, false),
    coalesce(p_grant_treasury_custodian, false),
    coalesce(p_grant_reimburse_payer, false),
    coalesce(p_grant_bag_prep, false),
    coalesce(p_grant_cross_campaign_aid_history, false),
    coalesce(p_grant_pii_export, false),
    v_actor
  )
  on conflict (campaign_id, user_id) do update set
    role = excluded.role,
    is_active = excluded.is_active,
    grant_id_view = excluded.grant_id_view,
    grant_treasury_custodian = excluded.grant_treasury_custodian,
    grant_reimburse_payer = excluded.grant_reimburse_payer,
    grant_bag_prep = excluded.grant_bag_prep,
    grant_cross_campaign_aid_history = excluded.grant_cross_campaign_aid_history,
    grant_pii_export = excluded.grant_pii_export,
    assigned_by = excluded.assigned_by
  returning * into v_after;

  perform public.write_audit_event(
    p_campaign_id,
    v_actor,
    case when v_before.id is null then 'membership.assigned' else 'membership.updated' end,
    'campaign_membership',
    v_after.id,
    case when v_before.id is null then null else jsonb_build_object(
      'role', v_before.role,
      'is_active', v_before.is_active,
      'grant_id_view', v_before.grant_id_view,
      'grant_treasury_custodian', v_before.grant_treasury_custodian,
      'grant_reimburse_payer', v_before.grant_reimburse_payer,
      'grant_bag_prep', v_before.grant_bag_prep,
      'grant_cross_campaign_aid_history', v_before.grant_cross_campaign_aid_history,
      'grant_pii_export', v_before.grant_pii_export
    ) end,
    jsonb_build_object(
      'role', v_after.role,
      'is_active', v_after.is_active,
      'grant_id_view', v_after.grant_id_view,
      'grant_treasury_custodian', v_after.grant_treasury_custodian,
      'grant_reimburse_payer', v_after.grant_reimburse_payer,
      'grant_bag_prep', v_after.grant_bag_prep,
      'grant_cross_campaign_aid_history', v_after.grant_cross_campaign_aid_history,
      'grant_pii_export', v_after.grant_pii_export
    ),
    nullif(trim(coalesce(p_reason, '')), '')
  );

  return v_after;
end;
$$;

-- 5. Custody Balances Read RPC:
--    - Supervisor/Admin sees treasury (monitoring) + all member balances
--    - Pure Treasurer (member + grant_treasury_custodian) sees treasury + OWN member balance ONLY
--    - Plain Member sees OWN member balance ONLY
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
  v_is_treasurer boolean;
begin
  if v_actor is null or not public.is_campaign_member(p_campaign_id) then
    raise exception 'غير مصرح لك بعرض أرصدة هذه الحملة.' using errcode = '42501';
  end if;

  v_can_see_all := public.is_campaign_supervisor_or_admin(p_campaign_id);
  v_is_treasurer := public.has_campaign_grant(p_campaign_id, 'treasury_custodian');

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
  elsif v_is_treasurer then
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
    from public.user_profiles p
    cross join lateral public.compute_custody_balance_internal(p_campaign_id, 'member', p.id) b
    where p.id = v_actor;
  else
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

-- 6. Reimbursement Obligations Read RPC (include treasury_custodian + updated Arabic copy)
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
    raise exception 'غير مصرح لك بعرض مستحقات رد المستحقات لهذه الحملة.' using errcode = '42501';
  end if;

  v_can_see_all := public.is_campaign_supervisor_or_admin(p_campaign_id)
    or public.has_campaign_grant(p_campaign_id, 'reimburse_payer')
    or public.has_campaign_grant(p_campaign_id, 'treasury_custodian');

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

-- 7. Record Donation (Part I — collector = initial custodian strictly enforced server-side)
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
  v_collector uuid;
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

  v_collector := coalesce(p_collector_user_id, v_actor);

  -- Only authorized campaign admin may record a donation on behalf of another collector
  if v_collector <> v_actor and not public.is_campaign_admin(p_campaign_id) then
    raise exception 'تسجيل تبرع نيابة عن محصل آخر متاح للمدير فقط.' using errcode = '42501';
  end if;

  -- Validate collector active membership
  perform 1
  from public.user_profiles p
  join public.campaign_memberships m on m.user_id = p.id
  where p.id = v_collector and p.status = 'active' and m.campaign_id = p_campaign_id and m.is_active = true;
  if not found then
    raise exception 'المحصل المحدد غير نشط أو غير مدرج في هذه الحملة.' using errcode = '22023';
  end if;

  -- Part I §3: Reject direct-to-treasury or different-custodian manipulated requests
  if p_custodian_kind is null or p_custodian_kind <> 'member' then
    raise exception 'لا يُسمح بتسجيل التبرع مباشرة في الخزينة المركزية؛ يُسجَّل التبرع في عهدة المحصل أولاً ثم يُحوَّل للخزينة عبر التحويلات الداخلية.' using errcode = '22023';
  end if;

  if p_custodian_user_id is not null and p_custodian_user_id <> v_collector then
    raise exception 'يجب أن يكون صاحب العهدة الابتدائية للتبرع هو نفس المحصل؛ لنقل الأموال استخدم التحويلات الداخلية.' using errcode = '22023';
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
    p_campaign_id, p_donation_kind, p_donation_date, v_collector, v_actor,
    'member', v_collector, v_amount,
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
      'collector_user_id', v_row.collector_user_id,
      'custodian_kind', v_row.custodian_kind,
      'custodian_user_id', v_row.custodian_user_id,
      'recorded_by', v_actor,
      'is_anonymous', v_row.is_anonymous
    ),
    v_row.notes
  );

  return v_row;
end;
$$;

-- 8. Record Expense (Part II & Part III — strict treasury separation + on-behalf-of check)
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
  v_purchaser uuid;
  v_cust_kind public.custodian_kind := null;
  v_cust_user uuid := null;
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

  -- Lock campaign row exclusively to prevent concurrent overspending races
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

  -- Finite non-negative validation BEFORE rounding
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

  v_purchaser := coalesce(p_purchaser_user_id, v_actor);

  -- Only campaign admin may record an expense on behalf of another purchaser / reimbursement beneficiary
  if v_purchaser <> v_actor and not public.is_campaign_admin(p_campaign_id) then
    raise exception 'تسجيل مصروف نيابة عن عضو آخر متاح للمدير فقط.' using errcode = '42501';
  end if;

  -- Purchaser must be active member of campaign
  perform 1
  from public.user_profiles p
  join public.campaign_memberships m on m.user_id = p.id
  where p.id = v_purchaser and p.status = 'active' and m.campaign_id = p_campaign_id and m.is_active = true;
  if not found then
    raise exception 'العضو المحدد غير نشط أو غير مدرج في هذه الحملة.' using errcode = '22023';
  end if;

  -- Strictly validate funding custody when campaign_funded_egp > 0; clear otherwise
  if v_camp_amt > 0 then
    if p_payment_custodian_kind is null then
      raise exception 'يرجى تحديد مصدر الدفع من أموال الحملة.' using errcode = '22023';
    end if;

    v_cust_kind := p_payment_custodian_kind;

    if v_cust_kind = 'treasury' then
      -- Part III §04: Admin permissions ALONE do NOT authorize treasury spending!
      if not public.has_campaign_grant(p_campaign_id, 'treasury_custodian') then
        raise exception 'الصرف من الخزينة المركزية يتطلب صلاحية مسؤول الخزينة صراحةً (لا تكفي صلاحية المدير وحدها).' using errcode = '42501';
      end if;
      v_cust_user := null;
    elsif v_cust_kind = 'member' then
      if p_payment_custodian_user_id is null then
        raise exception 'يرجى تحديد العضو صاحب العهدة.' using errcode = '22023';
      end if;
      v_cust_user := p_payment_custodian_user_id;
      if v_cust_user <> v_actor and not public.is_campaign_admin(p_campaign_id) then
        raise exception 'لا يمكنك الصرف من عهدة عضو آخر.' using errcode = '42501';
      end if;
      perform 1
      from public.user_profiles p
      join public.campaign_memberships m on m.user_id = p.id
      where p.id = v_cust_user and p.status = 'active' and m.campaign_id = p_campaign_id and m.is_active = true;
      if not found then
        raise exception 'صاحب العهدة المحدد غير نشط أو غير مدرج في هذه الحملة.' using errcode = '22023';
      end if;
    else
      raise exception 'نوع العهدة غير صالح.' using errcode = '22023';
    end if;

    select b.available_egp into v_available
    from public.compute_custody_balance_internal(p_campaign_id, v_cust_kind, v_cust_user) b;

    if v_camp_amt > coalesce(v_available, 0) then
      raise exception 'الرصيد المتاح غير كافٍ (% ج.م متاح). يمكنك اختيار الدفع المختلط وتحديد الجزأين بوضوح.', coalesce(v_available, 0)
        using errcode = '22023';
    end if;
  else
    -- Personal-only: explicitly clear any stale custody fields
    v_cust_kind := null;
    v_cust_user := null;
  end if;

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
    p_campaign_id, trim(p_category), trim(p_description), p_expense_date, v_purchaser, v_actor,
    v_cust_kind, v_cust_user,
    v_qty, v_unit_price,
    nullif(trim(coalesce(p_supplier_name, '')), ''),
    nullif(trim(coalesce(p_notes, '')), ''),
    v_safe_receipt,
    nullif(trim(coalesce(p_source_reference, '')), ''),
    v_camp_amt, v_pers_amt, v_total, 'pending_review',
    trim(p_idempotency_key)
  )
  returning * into v_row;

  -- Create reimbursement obligation ONLY when personal portion > 0
  if v_pers_amt > 0 then
    insert into public.reimbursement_obligations (
      expense_id, campaign_id, paying_member_id, original_amount_egp
    )
    values (
      v_row.id, p_campaign_id, v_purchaser, v_pers_amt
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
      'payment_mode', case
        when v_camp_amt > 0 and v_pers_amt > 0 then 'mixed'
        when v_pers_amt > 0 then 'personal'
        else 'campaign'
      end,
      'campaign_funded_egp', v_row.campaign_funded_egp::text,
      'personal_funded_egp', v_row.personal_funded_egp::text,
      'total_egp', v_row.total_egp::text,
      'purchaser_user_id', v_row.purchaser_user_id,
      'payment_custodian_kind', v_row.payment_custodian_kind,
      'payment_custodian_user_id', v_row.payment_custodian_user_id,
      'recorded_by', v_actor,
      'review_status', v_row.review_status
    ),
    v_row.notes
  );

  return v_row;
end;
$$;

-- 9. Settle Reimbursement (Part III §04 — treasury settlement requires explicit treasury_custodian!)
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
  v_is_treasurer boolean;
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
    raise exception 'غير مصرح لك بتنفيذ عمليات رد المستحقات.' using errcode = '42501';
  end if;

  if p_idempotency_key is null or char_length(trim(p_idempotency_key)) < 8 then
    raise exception 'مفتاح منع التكرار غير صالح.' using errcode = '22023';
  end if;

  select * into v_existing from public.reimbursement_settlements where idempotency_key = trim(p_idempotency_key);
  if found then
    return v_existing;
  end if;

  v_is_admin := public.is_campaign_admin(p_campaign_id);
  v_is_treasurer := public.has_campaign_grant(p_campaign_id, 'treasury_custodian');

  if p_payer_custodian_kind = 'treasury' then
    -- Part III §04: Admin permissions ALONE do NOT authorize treasury reimbursement settlement!
    if not v_is_treasurer then
      raise exception 'رد المستحقات من الخزينة المركزية يتطلب صلاحية مسؤول الخزينة صراحةً (لا تكفي صلاحية المدير وحدها).' using errcode = '42501';
    end if;
  elsif p_payer_custodian_kind = 'member' then
    v_can_pay := v_is_admin or public.has_campaign_grant(p_campaign_id, 'reimburse_payer');
    if not v_can_pay then
      raise exception 'رد المستحقات من عهدة عضو متاح للمدير أو من لديه صلاحية سداد رد المستحقات.' using errcode = '42501';
    end if;
    if p_payer_custodian_user_id is null then
      raise exception 'يرجى تحديد العضو الدافع.' using errcode = '22023';
    end if;
    if p_payer_custodian_user_id <> v_actor and not v_is_admin then
      raise exception 'لا يمكنك رد المستحقات من عهدة عضو آخر.' using errcode = '42501';
    end if;
  else
    raise exception 'نوع العهدة الدافعة غير صالح.' using errcode = '22023';
  end if;

  select * into v_campaign from public.campaigns where id = p_campaign_id for update;
  if not found then
    raise exception 'الحملة غير موجودة.' using errcode = 'P0002';
  end if;
  if v_campaign.status not in ('active', 'closing') then
    raise exception 'لا يمكن رد المستحقات إلا في حملة نشطة أو قيد المراجعة والإغلاق.' using errcode = '22023';
  end if;

  if p_allocations is null or jsonb_typeof(p_allocations) <> 'array' or jsonb_array_length(p_allocations) = 0 then
    raise exception 'يجب تحديد مصروف واحد على الأقل للتسوية.' using errcode = '22023';
  end if;

  for v_item in select * from jsonb_array_elements(p_allocations) loop
    v_ob_id := (v_item ->> 'obligation_id')::uuid;
    v_alloc_raw := (v_item ->> 'amount_egp')::numeric;

    if v_ob_id = any(v_seen_ids) then
      raise exception 'تم تكرار نفس المصروف داخل نفس دفعة رد المستحقات.' using errcode = '22023';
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
      raise exception 'التزام رد المستحقات غير موجود في هذه الحملة.' using errcode = 'P0002';
    end if;
    if v_ob.paying_member_id <> p_recipient_member_id then
      raise exception 'جميع المصروفات المخصصة في دفعة واحدة يجب أن تخص نفس العضو صاحب المستحقات.' using errcode = '22023';
    end if;

    select * into v_exp from public.expenses where id = v_ob.expense_id for share;
    if exists (select 1 from public.expenses r where r.reversal_of = v_exp.id) then
      raise exception 'لا يمكن رد مستحقات مصروف تم عكسه.' using errcode = '22023';
    end if;
    if v_exp.review_status <> 'reviewed' then
      raise exception 'لا يُسمح برد مستحقات مصروف إلا بعد اعتماده (حالة: تمت المراجعة).' using errcode = '22023';
    end if;

    select coalesce(sum(case when a.is_reversal then -a.allocated_amount_egp else a.allocated_amount_egp end), 0)::numeric(14,2)
    into v_settled
    from public.reimbursement_allocations a
    where a.obligation_id = v_ob.id;

    v_outstanding := (v_ob.original_amount_egp - v_settled)::numeric(14,2);
    if v_alloc_amt > v_outstanding then
      raise exception 'المبلغ المخصص (%) يتجاوز المبلغ المتبقي المستحق للعضو (% ج.م).', v_alloc_amt, v_outstanding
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
    raise exception 'رصيد الدافع غير كافٍ لرد المستحقات (% ج.م متاح).', coalesce(v_available, 0)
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
      'payer_custodian_user_id', v_settlement.payer_custodian_user_id,
      'total_paid_egp', v_settlement.total_paid_egp::text,
      'allocations_count', jsonb_array_length(p_allocations)
    ),
    v_settlement.notes
  );

  return v_settlement;
end;
$$;

-- 10. Initiate Internal Transfer (Part III §04, §07, §12, §13)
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
  v_is_admin boolean;
  v_is_treasurer boolean;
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

  v_is_admin := public.is_campaign_admin(p_campaign_id);
  v_is_treasurer := public.has_campaign_grant(p_campaign_id, 'treasury_custodian');

  -- Part III §04: Check sender authorization strictly
  if p_from_custodian_kind = 'treasury' then
    -- Admin permissions ALONE do NOT authorize outgoing treasury transfers!
    if not v_is_treasurer then
      raise exception 'التحويل من الخزينة المركزية يتطلب صلاحية مسؤول الخزينة صراحةً (لا تكفي صلاحية المدير وحدها).' using errcode = '42501';
    end if;
  elsif p_from_custodian_kind = 'member' then
    if p_from_custodian_user_id is null then
      raise exception 'يرجى تحديد العضو المرسل.' using errcode = '22023';
    end if;
    if p_from_custodian_user_id <> v_actor and not v_is_admin then
      raise exception 'يمكنك تسليم الأموال من عهدتك الشخصية فقط؛ التحويل نيابة عن عضو آخر متاح للمدير فقط.' using errcode = '42501';
    end if;
    perform 1
    from public.user_profiles p
    join public.campaign_memberships m on m.user_id = p.id
    where p.id = p_from_custodian_user_id and p.status = 'active' and m.campaign_id = p_campaign_id and m.is_active = true;
    if not found then
      raise exception 'المرسل المحدد غير نشط أو غير مدرج في هذه الحملة.' using errcode = '22023';
    end if;
  else
    raise exception 'نوع حساب المصدر غير صالح.' using errcode = '22023';
  end if;

  -- Lock campaign exclusively to prevent double-spend / concurrent race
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
  elsif p_to_custodian_kind <> 'treasury' then
    raise exception 'نوع حساب الوجهة غير صالح.' using errcode = '22023';
  end if;

  -- Prevent identical source & destination (treasury->own member IS allowed!)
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

  -- Always start as pending_confirmation; NEVER auto-confirm (even Admin+Treasurer to own custody)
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
      'campaign_id', v_row.campaign_id,
      'transfer_id', v_row.id,
      'from_custodian_kind', v_row.from_custodian_kind,
      'from_custodian_user_id', v_row.from_custodian_user_id,
      'to_custodian_kind', v_row.to_custodian_kind,
      'to_custodian_user_id', v_row.to_custodian_user_id,
      'amount_egp', v_row.amount_egp::text,
      'transfer_date', v_row.transfer_date,
      'initiated_by', v_row.initiated_by,
      'status', v_row.status
    ),
    v_row.notes
  );

  return v_row;
end;
$$;

-- 11. Respond to Internal Transfer (Part III §04, §07, §08, §13)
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
  v_is_treasurer boolean;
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
  v_is_treasurer := public.has_campaign_grant(v_tr.campaign_id, 'treasury_custodian');

  -- Part III §04: Treasury sender/recipient requires explicit grant_treasury_custodian ONLY!
  -- Admin permissions alone do NOT authorize treasury receipt confirmation or acting as treasury sender.
  v_is_sender := (
    (v_tr.from_custodian_kind = 'member' and (v_tr.from_custodian_user_id = v_actor or (v_tr.initiated_by = v_actor and v_is_admin)))
    or (v_tr.from_custodian_kind = 'treasury' and v_is_treasurer)
  );
  v_is_recipient := (
    (v_tr.to_custodian_kind = 'member' and v_tr.to_custodian_user_id = v_actor)
    or (v_tr.to_custodian_kind = 'treasury' and v_is_treasurer)
  );

  if p_action = 'confirm' then
    if v_tr.status <> 'pending_confirmation' then
      raise exception 'تم البت في هذا التحويل مسبقاً (لا يمكن تأكيده مرتين).' using errcode = '22023';
    end if;
    if not v_is_recipient then
      if v_tr.to_custodian_kind = 'treasury' then
        raise exception 'تأكيد استلام الخزينة المركزية يتطلب صلاحية مسؤول الخزينة صراحةً.' using errcode = '42501';
      else
        raise exception 'تأكيد الاستلام متاح للعضو المستلم فقط (لا يمكن للمدير التأكيد نيابة عن عضو آخر).' using errcode = '42501';
      end if;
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
      raise exception 'تسجيل التسليم اليدوي متاح للمرسل أو مسؤول الخزينة المخوّل فقط.' using errcode = '42501';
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
      raise exception 'إلغاء التحويل متاح للمرسل المخوّل فقط.' using errcode = '42501';
    end if;
    if v_tr.handover_claimed then
      raise exception 'لا يمكن إلغاء التحويل بعد إثبات التسليم اليدوي؛ يبقى المبلغ محجوزاً حتى قرار المدير.' using errcode = '22023';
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
      if v_tr.to_custodian_kind = 'treasury' then
        raise exception 'رفض استلام الخزينة المركزية يتطلب صلاحية مسؤول الخزينة صراحةً.' using errcode = '42501';
      else
        raise exception 'رفض الاستلام متاح للعضو المستلم فقط.' using errcode = '42501';
      end if;
    end if;
    if p_reason is null or char_length(trim(p_reason)) < 3 then
      raise exception 'يرجى ذكر سبب رفض التحويل.' using errcode = '22023';
    end if;

    -- Keep funds reserved if physical handover was claimed pending Admin resolution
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
      raise exception 'حسم التحويلات الموقوفة متاح للمدير فقط.' using errcode = '42501';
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
    jsonb_build_object(
      'status', v_tr.status,
      'handover_claimed', v_tr.handover_claimed
    ),
    jsonb_build_object(
      'campaign_id', v_updated.campaign_id,
      'transfer_id', v_updated.id,
      'from_custodian_kind', v_updated.from_custodian_kind,
      'from_custodian_user_id', v_updated.from_custodian_user_id,
      'to_custodian_kind', v_updated.to_custodian_kind,
      'to_custodian_user_id', v_updated.to_custodian_user_id,
      'amount_egp', v_updated.amount_egp::text,
      'transfer_date', v_updated.transfer_date,
      'initiated_by', v_updated.initiated_by,
      'confirmed_by', v_updated.confirmed_by,
      'confirmed_at', v_updated.confirmed_at,
      'status', v_updated.status,
      'handover_claimed', v_updated.handover_claimed,
      'resolution_reason', v_updated.resolution_reason
    ),
    nullif(trim(coalesce(p_reason, '')), '')
  );

  return v_updated;
end;
$$;

-- 12. Update Arabic terminology in reverse_financial_entry (رد المستحقات)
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
      raise exception 'عكس القيود المالية متاح للمدير فقط.' using errcode = '42501';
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
      raise exception 'عكس المصروفات متاح للمدير فقط.' using errcode = '42501';
    end if;
    if v_e.is_reversal or exists (select 1 from public.expenses r where r.reversal_of = v_e.id) then
      raise exception 'تم عكس هذا المصروف مسبقاً.' using errcode = '22023';
    end if;

    if exists (
      select 1
      from public.reimbursement_allocations a
      join public.reimbursement_settlements s on s.id = a.settlement_id
      where a.expense_id = v_e.id and a.is_reversal = false
        and not exists (select 1 from public.reimbursement_settlements sr where sr.reversal_of = s.id)
    ) then
      raise exception 'لا يمكن عكس مصروف تم رد مستحقاته. اعكس دفعة رد المستحقات أولاً.' using errcode = '22023';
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
    if not found then raise exception 'دفعة رد المستحقات غير موجودة.' using errcode = 'P0002'; end if;
    if not public.is_campaign_admin(v_s.campaign_id) then
      raise exception 'عكس دفعات رد المستحقات متاح للمدير فقط.' using errcode = '42501';
    end if;
    if v_s.is_reversal or exists (select 1 from public.reimbursement_settlements r where r.reversal_of = v_s.id) then
      raise exception 'تم عكس دفعة رد المستحقات هذه مسبقاً.' using errcode = '22023';
    end if;

    insert into public.reimbursement_settlements (
      campaign_id, payer_custodian_kind, payer_custodian_user_id, recipient_member_id,
      total_paid_egp, settlement_date, recorded_by, notes, idempotency_key,
      is_reversal, reversal_of, reversal_reason
    )
    values (
      v_s.campaign_id, v_s.payer_custodian_kind, v_s.payer_custodian_user_id, v_s.recipient_member_id,
      v_s.total_paid_egp, current_date, v_actor, 'عكس رد مستحقات: ' || v_reason, trim(p_idempotency_key),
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

-- 13. Explicitly preserve authenticated-only EXECUTE grants (never public/anon)
revoke all on function public.upsert_campaign_membership(uuid, uuid, public.campaign_role, boolean, boolean, boolean, boolean, boolean, boolean, boolean, text) from public, anon;
revoke all on function public.get_campaign_custody_balances(uuid) from public, anon;
revoke all on function public.get_reimbursement_obligations_summary(uuid) from public, anon;
revoke all on function public.record_donation(uuid, public.donation_kind, date, uuid, public.custodian_kind, uuid, text, numeric, text, numeric, text, numeric, boolean, text, text, text, text, text) from public, anon;
revoke all on function public.record_expense(uuid, text, text, date, uuid, numeric, numeric, text, public.custodian_kind, uuid, numeric, numeric, text, text, text, text) from public, anon;
revoke all on function public.settle_reimbursement(uuid, public.custodian_kind, uuid, uuid, date, jsonb, text, text, text) from public, anon;
revoke all on function public.initiate_internal_transfer(uuid, public.custodian_kind, uuid, public.custodian_kind, uuid, numeric, date, text, text) from public, anon;
revoke all on function public.respond_internal_transfer(uuid, text, text) from public, anon;
revoke all on function public.reverse_financial_entry(public.financial_reversal_target, uuid, text, text) from public, anon;

grant execute on function public.upsert_campaign_membership(uuid, uuid, public.campaign_role, boolean, boolean, boolean, boolean, boolean, boolean, boolean, text) to authenticated;
grant execute on function public.get_campaign_custody_balances(uuid) to authenticated;
grant execute on function public.get_reimbursement_obligations_summary(uuid) to authenticated;
grant execute on function public.record_donation(uuid, public.donation_kind, date, uuid, public.custodian_kind, uuid, text, numeric, text, numeric, text, numeric, boolean, text, text, text, text, text) to authenticated;
grant execute on function public.record_expense(uuid, text, text, date, uuid, numeric, numeric, text, public.custodian_kind, uuid, numeric, numeric, text, text, text, text) to authenticated;
grant execute on function public.settle_reimbursement(uuid, public.custodian_kind, uuid, uuid, date, jsonb, text, text, text) to authenticated;
grant execute on function public.initiate_internal_transfer(uuid, public.custodian_kind, uuid, public.custodian_kind, uuid, numeric, date, text, text) to authenticated;
grant execute on function public.respond_internal_transfer(uuid, text, text) to authenticated;
grant execute on function public.reverse_financial_entry(public.financial_reversal_target, uuid, text, text) to authenticated;

commit;
