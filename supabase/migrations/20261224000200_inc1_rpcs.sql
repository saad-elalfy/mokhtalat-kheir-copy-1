-- =============================================================================
-- Mokhtalat Kheir (MKMS) — Increment 01 Trusted RPC Functions (T003 / T005 / T006)
-- Hardening: Pre-migration audit fixes (M-01, M-02, M-03) + concurrency/archival/admin guards
-- All mutations enforce caller identity, active status, least-privilege role/campaign scope,
-- validation checks, row locks, and append-only audit logging atomically on the server.
-- Global lock ordering (deadlock prevention): campaigns -> user_profiles -> campaign_memberships
-- =============================================================================

begin;

-- 1. Create Campaign (Active System Admin only — PM #5)
create or replace function public.create_campaign(
  p_name text,
  p_campaign_type text,
  p_description text default null,
  p_objectives text default null,
  p_start_date date default null,
  p_end_date date default null,
  p_status public.campaign_status default 'draft'
)
returns public.campaigns
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_actor uuid := auth.uid();
  v_campaign public.campaigns;
begin
  if v_actor is null or not public.is_system_admin() then
    raise exception 'غير مصرح لك بإنشاء حملات جديدة.' using errcode = '42501';
  end if;

  if p_name is null or char_length(trim(p_name)) < 2 then
    raise exception 'اسم الحملة مطلوب (حرفان على الأقل).' using errcode = '22023';
  end if;

  if p_status is null or p_status not in ('draft', 'active') then
    raise exception 'يمكن إنشاء الحملة بحالة مسودة أو نشطة فقط.' using errcode = '22023';
  end if;

  if p_start_date is null then
    raise exception 'تاريخ بداية الحملة مطلوب.' using errcode = '22023';
  end if;

  if p_end_date is not null and p_end_date < p_start_date then
    raise exception 'تاريخ نهاية الحملة لا يمكن أن يسبق تاريخ البداية.' using errcode = '22023';
  end if;

  insert into public.campaigns (
    name, campaign_type, description, objectives, start_date, end_date, status, created_by
  )
  values (
    trim(p_name),
    coalesce(nullif(trim(p_campaign_type), ''), 'حملة شنط غذائية'),
    nullif(trim(coalesce(p_description, '')), ''),
    nullif(trim(coalesce(p_objectives, '')), ''),
    p_start_date,
    p_end_date,
    p_status,
    v_actor
  )
  returning * into v_campaign;

  -- Assign creator explicitly as campaign Admin (no unrestricted global access)
  insert into public.campaign_memberships (
    campaign_id, user_id, role, is_active, assigned_by
  )
  values (
    v_campaign.id, v_actor, 'admin', true, v_actor
  );

  perform public.write_audit_event(
    v_campaign.id,
    v_actor,
    'campaign.created',
    'campaign',
    v_campaign.id,
    null,
    jsonb_build_object(
      'name', v_campaign.name,
      'campaign_type', v_campaign.campaign_type,
      'status', v_campaign.status,
      'start_date', v_campaign.start_date
    ),
    null
  );

  return v_campaign;
end;
$$;

-- 2. Update Campaign Status (Increment 1 scope: draft -> active/archived, active -> archived;
--    full financial closure/carryover/reopen deferred to Increment 2 T014!)
create or replace function public.update_campaign_status_inc1(
  p_campaign_id uuid,
  p_next_status public.campaign_status,
  p_reason text default null
)
returns public.campaigns
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_actor uuid := auth.uid();
  v_before public.campaigns;
  v_after public.campaigns;
begin
  if v_actor is null or not public.is_campaign_admin(p_campaign_id) then
    raise exception 'غير مصرح لك بتعديل حالة هذه الحملة.' using errcode = '42501';
  end if;

  -- Exclusive row lock prevents race conditions with concurrent opening balance creation & membership updates
  select * into v_before from public.campaigns where id = p_campaign_id for update;
  if not found then
    raise exception 'الحملة غير موجودة.' using errcode = 'P0002';
  end if;

  if p_next_status is null then
    raise exception 'الحالة المطلوبة غير صالحة.' using errcode = '22023';
  end if;

  if v_before.status = 'archived' then
    raise exception 'الحملة المؤرشفة للقراءة فقط. إعادة فتح الحملات متاحة ضمن المرحلة الثانية (T014).' using errcode = '22023';
  end if;

  if not (
    (v_before.status = 'draft' and p_next_status in ('active', 'archived'))
    or (v_before.status = 'active' and p_next_status = 'archived')
  ) then
    raise exception 'الانتقال إلى هذه الحالة غير متاح ضمن التأسيس الحالي (تسوية الإغلاق وإعادة الفتح في المرحلة الثانية).' using errcode = '22023';
  end if;

  update public.campaigns
  set status = p_next_status
  where id = p_campaign_id
  returning * into v_after;

  perform public.write_audit_event(
    p_campaign_id,
    v_actor,
    'campaign.status_updated',
    'campaign',
    p_campaign_id,
    jsonb_build_object('status', v_before.status),
    jsonb_build_object('status', v_after.status),
    nullif(trim(coalesce(p_reason, '')), '')
  );

  return v_after;
end;
$$;

-- 3. Record Verified Opening Balance (Active Campaign Admin only — PM #6 / OQ-09 / BR-004 / M-01 / M-02)
create or replace function public.record_opening_balance(
  p_campaign_id uuid,
  p_custodian_kind public.custodian_kind,
  p_custodian_user_id uuid,
  p_amount_egp numeric,
  p_no_prior_custody_verified boolean,
  p_source_reference text default null,
  p_notes text default null
)
returns public.opening_balances
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_actor uuid := auth.uid();
  v_campaign public.campaigns;
  v_amount numeric(14,2);
  v_row public.opening_balances;
begin
  if v_actor is null or not public.is_campaign_admin(p_campaign_id) then
    raise exception 'غير مصرح لك بتسجيل الرصيد الافتتاحي لهذه الحملة.' using errcode = '42501';
  end if;

  -- Lock campaign row exclusively to serialize against concurrent archival & duplicate opening-balance calls
  select * into v_campaign from public.campaigns where id = p_campaign_id for update;
  if not found then
    raise exception 'الحملة غير موجودة.' using errcode = 'P0002';
  end if;

  if v_campaign.status = 'archived' then
    raise exception 'لا يمكن تسجيل رصيد افتتاحي لحملة مؤرشفة.' using errcode = '22023';
  end if;

  if p_custodian_kind is null then
    raise exception 'يرجى تحديد نوع صاحب العهدة.' using errcode = '22023';
  end if;

  -- M-01: Reject null, NaN, +Infinity, -Infinity, negative, and out-of-range values BEFORE rounding or insert
  if p_amount_egp is null
     or p_amount_egp = 'NaN'::numeric
     or p_amount_egp = 'Infinity'::numeric
     or p_amount_egp = '-Infinity'::numeric
     or p_amount_egp < 0 then
    raise exception 'مبلغ الرصيد الافتتاحي يجب أن يكون رقماً مالياً منتهياً وغير سالب.' using errcode = '22023';
  end if;

  if p_amount_egp > 999999999999.99 then
    raise exception 'مبلغ الرصيد الافتتاحي يتجاوز الحد الأقصى المسموح به.' using errcode = '22023';
  end if;

  -- PostgreSQL round(numeric, 2) rounds half away from zero (= ROUND_HALF_UP for non-negative EGP — P04)
  v_amount := round(p_amount_egp, 2);

  if v_amount = 0 and coalesce(p_no_prior_custody_verified, false) = false then
    raise exception 'لا يُسمح برصيد افتتاحي صفري إلا بعد التحقق من عدم وجود عهد سابقة (OQ-09).' using errcode = '22023';
  end if;

  if v_amount > 0 and (p_source_reference is null or char_length(trim(p_source_reference)) < 3) then
    raise exception 'الرصيد الافتتاحي الموجب يتطلب مرجعاً موثقاً للمصدر.' using errcode = '22023';
  end if;

  -- M-02: Require BOTH active global user profile AND active campaign membership; lock FOR SHARE (lock order: profiles -> memberships)
  if p_custodian_kind = 'member' then
    if p_custodian_user_id is null then
      raise exception 'يرجى تحديد العضو صاحب العهدة.' using errcode = '22023';
    end if;

    perform 1
    from public.user_profiles p
    where p.id = p_custodian_user_id
      and p.status = 'active'
    for share;

    if not found then
      raise exception 'حساب العضو المحدد معطل أو غير موجود.' using errcode = '22023';
    end if;

    perform 1
    from public.campaign_memberships m
    where m.campaign_id = p_campaign_id
      and m.user_id = p_custodian_user_id
      and m.is_active = true
    for share;

    if not found then
      raise exception 'العضو المحدد غير مُدرج كعضو نشط في هذه الحملة.' using errcode = '22023';
    end if;
  end if;

  begin
    insert into public.opening_balances (
      campaign_id, custodian_kind, custodian_user_id, amount_egp,
      no_prior_custody_verified, source_reference, notes, approved_by
    )
    values (
      p_campaign_id,
      p_custodian_kind,
      case when p_custodian_kind = 'member' then p_custodian_user_id else null end,
      v_amount,
      coalesce(p_no_prior_custody_verified, false),
      nullif(trim(coalesce(p_source_reference, '')), ''),
      nullif(trim(coalesce(p_notes, '')), ''),
      v_actor
    )
    returning * into v_row;
  exception
    when unique_violation then
      raise exception 'تم تسجيل رصيد افتتاحي مسبقاً لنفس الحملة ونفس صاحب العهدة.' using errcode = '23505';
  end;

  perform public.write_audit_event(
    p_campaign_id,
    v_actor,
    'opening_balance.recorded',
    'opening_balance',
    v_row.id,
    null,
    jsonb_build_object(
      'custodian_kind', v_row.custodian_kind,
      'custodian_user_id', v_row.custodian_user_id,
      'amount_egp', v_row.amount_egp::text,
      'no_prior_custody_verified', v_row.no_prior_custody_verified,
      'source_reference', v_row.source_reference
    ),
    v_row.notes
  );

  return v_row;
end;
$$;

-- 4. Update Member Profile & Activation Status (Active System Admin only — PM #2 / FR-002 / FR-006)
create or replace function public.update_member_profile(
  p_user_id uuid,
  p_full_name text,
  p_phone text default null,
  p_status public.user_status default null,
  p_is_system_admin boolean default null,
  p_reason text default null
)
returns public.user_profiles
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_actor uuid := auth.uid();
  v_before public.user_profiles;
  v_after public.user_profiles;
  v_next_status public.user_status;
  v_next_admin boolean;
begin
  -- Serialize concurrent admin deactivation / privilege changes so the system cannot lose its last active system Admin
  perform pg_advisory_xact_lock(hashtext('mkms_system_admin_guard'));

  if v_actor is null or not public.is_system_admin() then
    raise exception 'غير مصرح لك بإدارة أعضاء الفريق.' using errcode = '42501';
  end if;

  select * into v_before from public.user_profiles where id = p_user_id for update;
  if not found then
    raise exception 'حساب العضو غير موجود.' using errcode = 'P0002';
  end if;

  if p_full_name is null or char_length(trim(p_full_name)) < 2 then
    raise exception 'اسم العضو مطلوب (حرفان على الأقل).' using errcode = '22023';
  end if;

  v_next_status := coalesce(p_status, v_before.status);
  v_next_admin := coalesce(p_is_system_admin, v_before.is_system_admin);

  if p_user_id = v_actor and v_next_status = 'deactivated' then
    raise exception 'لا يمكنك تعطيل حسابك الشخصي أثناء تسجيل الدخول.' using errcode = '22023';
  end if;

  if p_user_id = v_actor and v_next_admin = false then
    raise exception 'لا يمكنك سحب صلاحية مدير النظام من حسابك الشخصي.' using errcode = '22023';
  end if;

  if v_before.status = 'active'
     and v_before.is_system_admin = true
     and (v_next_status = 'deactivated' or v_next_admin = false) then
    if not exists (
      select 1
      from public.user_profiles p
      where p.id <> p_user_id
        and p.status = 'active'
        and p.is_system_admin = true
    ) then
      raise exception 'لا يمكن تعطيل أو سحب صلاحية آخر مدير نظام نشط.' using errcode = '22023';
    end if;
  end if;

  update public.user_profiles
  set full_name = trim(p_full_name),
      phone = nullif(trim(coalesce(p_phone, '')), ''),
      status = v_next_status,
      is_system_admin = v_next_admin,
      deactivated_at = case when v_next_status = 'deactivated' then coalesce(v_before.deactivated_at, now()) else null end,
      deactivated_by = case when v_next_status = 'deactivated' then coalesce(v_before.deactivated_by, v_actor) else null end
  where id = p_user_id
  returning * into v_after;

  perform public.write_audit_event(
    null,
    v_actor,
    'member.updated',
    'user_profile',
    p_user_id,
    jsonb_build_object('status', v_before.status, 'is_system_admin', v_before.is_system_admin, 'full_name', v_before.full_name),
    jsonb_build_object('status', v_after.status, 'is_system_admin', v_after.is_system_admin, 'full_name', v_after.full_name),
    nullif(trim(coalesce(p_reason, '')), '')
  );

  return v_after;
end;
$$;

-- 5. Assign Campaign Membership & Separated Explicit Grants (Admin only — PM #3, #4 / FR-003, FR-005)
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
begin
  if v_actor is null or not (public.is_campaign_admin(p_campaign_id) or public.is_system_admin()) then
    raise exception 'غير مصرح لك بتعيين أدوار وصلاحيات هذه الحملة.' using errcode = '42501';
  end if;

  if p_role is null or p_is_active is null then
    raise exception 'الدور وحالة العضوية حقول مطلوبة.' using errcode = '22023';
  end if;

  -- Lock campaign FOR SHARE to prevent race with archival; enforce read-only archived campaigns (T006 / L-03)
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

  -- Members may never receive sensitive ID-view / cross-campaign / PII export / treasury grants (permission-matrix.md)
  if p_role = 'member' and (
    coalesce(p_grant_id_view, false)
    or coalesce(p_grant_cross_campaign_aid_history, false)
    or coalesce(p_grant_pii_export, false)
    or coalesce(p_grant_treasury_custodian, false)
  ) then
    raise exception 'هذه الصلاحيات الصريحة غير متاحة لدور عضو الفريق وفق مصفوفة الصلاحيات (PM #4, #17, #22, #24, #40).' using errcode = '22023';
  end if;

  select * into v_before
  from public.campaign_memberships
  where campaign_id = p_campaign_id and user_id = p_user_id
  for update;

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

-- Restrict RPC execute privileges strictly to authenticated callers (never anon/public)
revoke all on function public.create_campaign(text, text, text, text, date, date, public.campaign_status) from public, anon;
revoke all on function public.update_campaign_status_inc1(uuid, public.campaign_status, text) from public, anon;
revoke all on function public.record_opening_balance(uuid, public.custodian_kind, uuid, numeric, boolean, text, text) from public, anon;
revoke all on function public.update_member_profile(uuid, text, text, public.user_status, boolean, text) from public, anon;
revoke all on function public.upsert_campaign_membership(uuid, uuid, public.campaign_role, boolean, boolean, boolean, boolean, boolean, boolean, boolean, text) from public, anon;

grant execute on function public.create_campaign(text, text, text, text, date, date, public.campaign_status) to authenticated;
grant execute on function public.update_campaign_status_inc1(uuid, public.campaign_status, text) to authenticated;
grant execute on function public.record_opening_balance(uuid, public.custodian_kind, uuid, numeric, boolean, text, text) to authenticated;
grant execute on function public.update_member_profile(uuid, text, text, public.user_status, boolean, text) to authenticated;
grant execute on function public.upsert_campaign_membership(uuid, uuid, public.campaign_role, boolean, boolean, boolean, boolean, boolean, boolean, boolean, text) to authenticated;

commit;
