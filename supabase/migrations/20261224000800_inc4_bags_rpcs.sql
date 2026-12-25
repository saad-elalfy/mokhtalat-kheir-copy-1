-- =============================================================================
-- Mokhtalat Kheir (MKMS) — Increment 04 RPCs Migration (T022–T026)
-- Enforces PM #27–#35, BR-014..BR-023, BR-030, BR-031, OQ-20, OQ-21, OQ-32, OQ-35.
-- Every mutation uses deterministic row locks, idempotency keys, and audit logs.
-- =============================================================================

begin;

-- Helper: can prepare bags? (A/S OR M with explicit grant_bag_prep = true — PM #29)
create or replace function public.can_prepare_bags(target_campaign_id uuid)
returns boolean
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  select (
    public.is_campaign_supervisor_or_admin(target_campaign_id)
    or exists (
      select 1
      from public.campaign_memberships m
      join public.user_profiles p on p.id = m.user_id
      where m.campaign_id = target_campaign_id
        and m.user_id = auth.uid()
        and m.is_active = true
        and p.status = 'active'
        and m.grant_bag_prep = true
    )
  );
$$;

revoke all on function public.can_prepare_bags(uuid) from public, anon;
grant execute on function public.can_prepare_bags(uuid) to authenticated;

-- 1. Bag Conservation Summary (BR-023 single source of truth)
create or replace function public.get_bag_conservation_summary(
  p_campaign_id uuid
)
returns table (
  total_requested_qty integer,
  total_approved_qty integer,
  total_prepared_qty integer,
  available_stock_qty integer,
  reserved_stock_issues_qty integer,
  total_member_custody_available_qty integer,
  total_member_custody_reserved_qty integer,
  final_distributed_named_qty integer,
  final_distributed_unnamed_qty integer,
  final_distributed_total_qty integer,
  unique_registered_beneficiaries_count integer,
  confirmed_damaged_lost_qty integer,
  pending_requests_count integer,
  pending_link_proposals_count integer,
  pending_issues_count integer,
  disputed_issues_count integer,
  conservation_delta integer
)
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_req integer;
  v_app integer;
  v_prep integer;
  v_avail integer;
  v_res_stock integer;
  v_mem_avail integer;
  v_mem_res integer;
  v_named integer;
  v_unnamed integer;
  v_unique_ben integer;
  v_dmg integer;
  v_p_req integer;
  v_p_link integer;
  v_p_iss integer;
  v_d_iss integer;
begin
  if not public.is_campaign_member(p_campaign_id) then
    raise exception 'غير مصرح لك بالوصول إلى بيانات الشنط لهذه الحملة.' using errcode = '42501';
  end if;

  select coalesce(sum(requested_qty), 0)::integer,
         coalesce(sum(approved_qty), 0)::integer,
         count(*) filter (where status = 'pending')::integer
  into v_req, v_app, v_p_req
  from public.bag_requests
  where campaign_id = p_campaign_id and status <> 'cancelled';

  select coalesce(sum(qty_prepared), 0)::integer
  into v_prep
  from public.bag_preparation_batches
  where campaign_id = p_campaign_id;

  v_avail := public.compute_campaign_available_bags_internal(p_campaign_id);

  select coalesce(sum(qty), 0)::integer
  into v_res_stock
  from public.bag_issues
  where campaign_id = p_campaign_id
    and source_kind = 'available_stock'
    and status in ('pending', 'disputed');

  select coalesce(sum(c.available_custody_qty), 0)::integer,
         coalesce(sum(c.reserved_pending_qty + c.reserved_disputed_qty), 0)::integer
  into v_mem_avail, v_mem_res
  from (
    select distinct member_user_id from (
      select member_user_id from public.bag_handovers where campaign_id = p_campaign_id
      union
      select member_user_id from public.bag_distributions where campaign_id = p_campaign_id
      union
      select member_user_id from public.bag_issues where campaign_id = p_campaign_id and member_user_id is not null
    ) m
  ) members
  cross join lateral public.compute_member_bag_custody_internal(p_campaign_id, members.member_user_id) c;

  select coalesce(sum(qty), 0)::integer,
         count(distinct beneficiary_id)::integer
  into v_named, v_unique_ben
  from public.bag_distributions
  where campaign_id = p_campaign_id and distribution_kind = 'named';

  select greatest(0,
    coalesce((select sum(qty) from public.bag_distributions where campaign_id = p_campaign_id and distribution_kind = 'unnamed'), 0)
    - coalesce((select sum(qty) from public.bag_distributions where campaign_id = p_campaign_id and source_unnamed_id is not null), 0)
  )::integer
  into v_unnamed;

  select coalesce(sum(qty), 0)::integer
  into v_dmg
  from public.bag_issues
  where campaign_id = p_campaign_id
    and (
      (issue_kind in ('damage', 'loss') and status = 'confirmed')
      or (status = 'resolved' and resolution_outcome = 'confirmed_loss_damage')
    );

  select count(*)::integer into v_p_link
  from public.bag_link_proposals
  where campaign_id = p_campaign_id and status = 'pending';

  select count(*) filter (where status = 'pending')::integer,
         count(*) filter (where status = 'disputed')::integer
  into v_p_iss, v_d_iss
  from public.bag_issues
  where campaign_id = p_campaign_id;

  return query select
    v_req, v_app, v_prep, v_avail, v_res_stock, v_mem_avail, v_mem_res,
    v_named, v_unnamed, (v_named + v_unnamed)::integer, v_unique_ben,
    v_dmg, v_p_req, v_p_link, v_p_iss, v_d_iss,
    (v_prep - (v_avail + v_res_stock + v_mem_avail + v_mem_res + v_named + v_unnamed + v_dmg))::integer;
end;
$$;

-- 2. Member Bag Custody (M sees own only; S/A see all)
create or replace function public.get_member_bag_custody(
  p_campaign_id uuid
)
returns table (
  member_user_id uuid,
  full_name text,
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
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_actor uuid := auth.uid();
  v_is_sa boolean := public.is_campaign_supervisor_or_admin(p_campaign_id);
begin
  if v_actor is null or not public.is_campaign_member(p_campaign_id) then
    raise exception 'غير مصرح لك بالوصول إلى عهدة الشنط لهذه الحملة.' using errcode = '42501';
  end if;

  return query
  select
    m.user_id,
    u.full_name,
    c.handed_over_qty,
    c.delivered_named_qty,
    c.delivered_unnamed_net_qty,
    c.delivered_total_qty,
    c.confirmed_returned_qty,
    c.confirmed_damage_loss_qty,
    c.reserved_pending_qty,
    c.reserved_disputed_qty,
    c.available_custody_qty,
    c.total_custody_including_reserved_qty
  from public.campaign_memberships m
  join public.user_profiles u on u.id = m.user_id
  cross join lateral public.compute_member_bag_custody_internal(p_campaign_id, m.user_id) c
  where m.campaign_id = p_campaign_id
    and m.is_active = true
    and (v_is_sa or m.user_id = v_actor)
  order by (m.user_id = v_actor) desc, u.full_name asc;
end;
$$;

-- 3. Remaining In-Kind Donation Balances (OQ-35 / BR-030)
create or replace function public.get_in_kind_donation_balances(
  p_campaign_id uuid
)
returns table (
  donation_id uuid,
  item_name text,
  unit_of_measure text,
  original_qty numeric(14,3),
  consumed_qty numeric(14,3),
  remaining_qty numeric(14,3),
  donation_date date
)
language plpgsql
security definer
set search_path = public, pg_temp
as $$
begin
  if not public.is_campaign_member(p_campaign_id) then
    raise exception 'غير مصرح لك بالوصول إلى التبرعات العينية لهذه الحملة.' using errcode = '42501';
  end if;

  return query
  select
    d.id as donation_id,
    d.item_name,
    d.unit_of_measure,
    d.quantity::numeric(14,3) as original_qty,
    coalesce((
      select sum(l.consumed_qty)
      from public.in_kind_consumption_links l
      where l.donation_id = d.id
    ), 0)::numeric(14,3) as consumed_qty,
    greatest(0, d.quantity - coalesce((
      select sum(l.consumed_qty)
      from public.in_kind_consumption_links l
      where l.donation_id = d.id
    ), 0))::numeric(14,3) as remaining_qty,
    d.donation_date
  from public.donations d
  where d.campaign_id = p_campaign_id
    and d.donation_kind = 'in_kind'
    and d.is_reversal = false
    and not exists (
      select 1 from public.donations r
      where r.is_reversal = true and r.reversal_of = d.id
    )
  order by d.donation_date desc, d.created_at desc;
end;
$$;

-- 4. List Bag Requests with Dynamic Fulfillment Tracking (MOD-07)
create or replace function public.list_bag_requests(
  p_campaign_id uuid
)
returns table (
  id uuid,
  campaign_id uuid,
  requester_user_id uuid,
  requester_name text,
  request_date date,
  requested_qty integer,
  approved_qty integer,
  fulfilled_qty integer,
  remaining_to_fulfill_qty integer,
  status public.bag_request_status,
  beneficiary_hints text,
  notes text,
  decision_notes text,
  reviewed_by_name text,
  reviewed_at timestamptz,
  created_at timestamptz
)
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_actor uuid := auth.uid();
  v_is_sa boolean := public.is_campaign_supervisor_or_admin(p_campaign_id);
begin
  if v_actor is null or not public.is_campaign_member(p_campaign_id) then
    raise exception 'غير مصرح لك بعرض طلبات الشنط لهذه الحملة.' using errcode = '42501';
  end if;

  return query
  select
    r.id,
    r.campaign_id,
    r.requester_user_id,
    coalesce(req_u.full_name, 'عضو') as requester_name,
    r.request_date,
    r.requested_qty,
    r.approved_qty,
    coalesce((select sum(h.qty_handed_over) from public.bag_handovers h where h.request_id = r.id), 0)::integer as fulfilled_qty,
    greatest(0, r.approved_qty - coalesce((select sum(h.qty_handed_over) from public.bag_handovers h where h.request_id = r.id), 0))::integer as remaining_to_fulfill_qty,
    r.status,
    r.beneficiary_hints,
    r.notes,
    r.decision_notes,
    rev_u.full_name as reviewed_by_name,
    r.reviewed_at,
    r.created_at
  from public.bag_requests r
  left join public.user_profiles req_u on req_u.id = r.requester_user_id
  left join public.user_profiles rev_u on rev_u.id = r.reviewed_by
  where r.campaign_id = p_campaign_id
    and (v_is_sa or r.requester_user_id = v_actor)
  order by r.created_at desc;
end;
$$;

-- 5. Create Quantity-First Bag Request (A/S/M — PM #27)
create or replace function public.create_bag_request(
  p_campaign_id uuid,
  p_requested_qty integer,
  p_request_date date default current_date,
  p_beneficiary_hints text default null,
  p_notes text default null,
  p_idempotency_key text default null
)
returns uuid
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_actor uuid := auth.uid();
  v_existing uuid;
  v_id uuid;
  v_status public.campaign_status;
begin
  if v_actor is null or not public.is_campaign_member(p_campaign_id) then
    raise exception 'غير مصرح لك بتقديم طلب شنط في هذه الحملة.' using errcode = '42501';
  end if;

  select status into v_status from public.campaigns where id = p_campaign_id;
  if v_status not in ('active', 'closing') then
    raise exception 'لا يمكن تقديم طلب شنط إلا في حملة نشطة.' using errcode = '22023';
  end if;

  if p_idempotency_key is not null and char_length(trim(p_idempotency_key)) >= 8 then
    select result_id into v_existing from public.bag_idempotency_keys where idempotency_key = trim(p_idempotency_key);
    if found then return v_existing; end if;
  end if;

  if p_requested_qty is null or p_requested_qty <= 0 or p_requested_qty > 100000 then
    raise exception 'الكمية المطلوبة يجب أن تكون رقماً موجباً صحيحاً.' using errcode = '22023';
  end if;

  insert into public.bag_requests (
    campaign_id, requester_user_id, request_date, requested_qty,
    beneficiary_hints, notes
  )
  values (
    p_campaign_id, v_actor, coalesce(p_request_date, current_date), p_requested_qty,
    nullif(trim(p_beneficiary_hints), ''), nullif(trim(p_notes), '')
  )
  returning id into v_id;

  if p_idempotency_key is not null and char_length(trim(p_idempotency_key)) >= 8 then
    insert into public.bag_idempotency_keys (idempotency_key, actor_id, campaign_id, operation, result_id)
    values (trim(p_idempotency_key), v_actor, p_campaign_id, 'create_bag_request', v_id)
    on conflict (idempotency_key) do nothing;
  end if;

  perform public.write_audit_event(
    p_campaign_id, v_actor, 'bag_request_created', 'bag_request', v_id, null,
    jsonb_build_object('requested_qty', p_requested_qty), null
  );

  return v_id;
end;
$$;

-- 6. Approve / Partially Approve / Reject Bag Request (S/A only — PM #28 / BR-014)
create or replace function public.review_bag_request(
  p_request_id uuid,
  p_decision text,
  p_approved_qty integer default 0,
  p_decision_notes text default null
)
returns uuid
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_actor uuid := auth.uid();
  v_req record;
  v_next_status public.bag_request_status;
  v_final_qty integer := 0;
begin
  select * into v_req from public.bag_requests where id = p_request_id for update;
  if v_req.id is null then
    raise exception 'طلب الشنط غير موجود.' using errcode = '22023';
  end if;

  if v_actor is null or not public.is_campaign_supervisor_or_admin(v_req.campaign_id) then
    raise exception 'اعتماد أو رفض طلبات الشنط متاح للمشرف أو المدير فقط.' using errcode = '42501';
  end if;

  if v_req.status not in ('pending', 'partially_approved') then
    raise exception 'تم البت في هذا الطلب مسبقاً.' using errcode = '22023';
  end if;

  if p_decision = 'reject' then
    v_next_status := 'rejected';
    v_final_qty := 0;
  elsif p_decision = 'approve' then
    if p_approved_qty is null or p_approved_qty <= 0 or p_approved_qty > v_req.requested_qty then
      raise exception 'الكمية المعتمدة يجب أن تكون بين 1 والكمية المطلوبة (%).', v_req.requested_qty using errcode = '22023';
    end if;
    v_final_qty := p_approved_qty;
    v_next_status := case when v_final_qty = v_req.requested_qty then 'approved' else 'partially_approved' end;
  else
    raise exception 'قرار غير صالح.' using errcode = '22023';
  end if;

  update public.bag_requests
  set status = v_next_status,
      approved_qty = v_final_qty,
      decision_notes = nullif(trim(p_decision_notes), ''),
      reviewed_by = v_actor,
      reviewed_at = now()
  where id = p_request_id;

  perform public.write_audit_event(
    v_req.campaign_id, v_actor, 'bag_request_reviewed', 'bag_request', p_request_id,
    jsonb_build_object('status', v_req.status, 'approved_qty', v_req.approved_qty),
    jsonb_build_object('status', v_next_status, 'approved_qty', v_final_qty),
    nullif(trim(p_decision_notes), '')
  );

  return p_request_id;
end;
$$;

-- 7. Record Prepared Bag Batch + Optional Partial In-Kind Links (A/S or Explicit M — PM #29 / OQ-35)
create or replace function public.record_bag_preparation_batch(
  p_campaign_id uuid,
  p_qty_prepared integer,
  p_batch_date date default current_date,
  p_batch_ref text default null,
  p_notes text default null,
  p_in_kind_links jsonb default '[]'::jsonb,
  p_idempotency_key text default null
)
returns uuid
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_actor uuid := auth.uid();
  v_existing uuid;
  v_batch_id uuid;
  v_status public.campaign_status;
  v_link jsonb;
  v_don_id uuid;
  v_qty numeric(14,3);
  v_don record;
  v_used numeric(14,3);
begin
  if v_actor is null or not public.can_prepare_bags(p_campaign_id) then
    raise exception 'تسجيل تجهيز الشنط متاح للمشرف أو المدير أو العضو المصرح له صراحةً فقط.' using errcode = '42501';
  end if;

  select status into v_status from public.campaigns where id = p_campaign_id;
  if v_status not in ('active', 'closing') then
    raise exception 'لا يمكن تسجيل تجهيز شنط إلا في حملة نشطة.' using errcode = '22023';
  end if;

  if p_idempotency_key is not null and char_length(trim(p_idempotency_key)) >= 8 then
    select result_id into v_existing from public.bag_idempotency_keys where idempotency_key = trim(p_idempotency_key);
    if found then return v_existing; end if;
  end if;

  if p_qty_prepared is null or p_qty_prepared <= 0 or p_qty_prepared > 100000 then
    raise exception 'عدد الشنط المجهزة يجب أن يكون رقماً موجباً صحيحاً.' using errcode = '22023';
  end if;

  insert into public.bag_preparation_batches (
    campaign_id, qty_prepared, batch_date, batch_ref, notes, prepared_by
  )
  values (
    p_campaign_id, p_qty_prepared, coalesce(p_batch_date, current_date),
    nullif(trim(p_batch_ref), ''), nullif(trim(p_notes), ''), v_actor
  )
  returning id into v_batch_id;

  -- Process optional partial/full in-kind consumption links atomically (OQ-35 / EC-019)
  if p_in_kind_links is not null and jsonb_typeof(p_in_kind_links) = 'array' then
    for v_link in select * from jsonb_array_elements(p_in_kind_links)
    loop
      v_don_id := (v_link ->> 'donation_id')::uuid;
      v_qty := (v_link ->> 'consumed_qty')::numeric(14,3);

      if v_qty is null or v_qty <= 0 then
        raise exception 'كمية الاستهلاك العيني يجب أن تكون موجبة.' using errcode = '22023';
      end if;

      select * into v_don
      from public.donations
      where id = v_don_id
        and campaign_id = p_campaign_id
        and donation_kind = 'in_kind'
        and is_reversal = false
      for update;

      if v_don.id is null then
        raise exception 'التبرع العيني المحدد غير موجود في هذه الحملة.' using errcode = '22023';
      end if;

      select coalesce(sum(consumed_qty), 0)::numeric(14,3)
      into v_used
      from public.in_kind_consumption_links
      where donation_id = v_don_id;

      if (v_used + v_qty) > v_don.quantity then
        raise exception 'الكمية المستهلكة تتجاوز المتاح المتبقي من التبرع العيني (المتبقي: %).', (v_don.quantity - v_used)
          using errcode = '23514';
      end if;

      insert into public.in_kind_consumption_links (
        campaign_id, preparation_batch_id, donation_id, consumed_qty, recorded_by
      )
      values (p_campaign_id, v_batch_id, v_don_id, v_qty, v_actor);
    end loop;
  end if;

  if p_idempotency_key is not null and char_length(trim(p_idempotency_key)) >= 8 then
    insert into public.bag_idempotency_keys (idempotency_key, actor_id, campaign_id, operation, result_id)
    values (trim(p_idempotency_key), v_actor, p_campaign_id, 'record_bag_preparation_batch', v_batch_id)
    on conflict (idempotency_key) do nothing;
  end if;

  perform public.write_audit_event(
    p_campaign_id, v_actor, 'bag_batch_prepared', 'bag_preparation_batch', v_batch_id, null,
    jsonb_build_object('qty_prepared', p_qty_prepared, 'batch_ref', p_batch_ref), null
  );

  return v_batch_id;
end;
$$;

-- 8. Hand Over Prepared Bags to Member Custody (S/A only — PM #30 / BR-016)
create or replace function public.handover_bags_to_member(
  p_campaign_id uuid,
  p_member_user_id uuid,
  p_qty integer,
  p_request_id uuid default null,
  p_handover_date date default current_date,
  p_notes text default null,
  p_idempotency_key text default null
)
returns uuid
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_actor uuid := auth.uid();
  v_existing uuid;
  v_available integer;
  v_req record;
  v_fulfilled integer;
  v_id uuid;
begin
  if v_actor is null or not public.is_campaign_supervisor_or_admin(p_campaign_id) then
    raise exception 'تسليم الشنط لعهدة الأعضاء متاح للمشرف أو المدير فقط.' using errcode = '42501';
  end if;

  -- Lock campaign row to serialize concurrent handovers & prevent negative stock
  perform 1 from public.campaigns where id = p_campaign_id for update;

  if p_idempotency_key is not null and char_length(trim(p_idempotency_key)) >= 8 then
    select result_id into v_existing from public.bag_idempotency_keys where idempotency_key = trim(p_idempotency_key);
    if found then return v_existing; end if;
  end if;

  if p_qty is null or p_qty <= 0 or p_qty > 100000 then
    raise exception 'كمية التسليم يجب أن تكون رقماً موجباً صحيحاً.' using errcode = '22023';
  end if;

  if not exists (
    select 1 from public.campaign_memberships m
    join public.user_profiles p on p.id = m.user_id
    where m.campaign_id = p_campaign_id and m.user_id = p_member_user_id
      and m.is_active = true and p.status = 'active'
  ) then
    raise exception 'العضو المستلم غير نشط في هذه الحملة.' using errcode = '22023';
  end if;

  if p_request_id is not null then
    select * into v_req from public.bag_requests
    where id = p_request_id and campaign_id = p_campaign_id
    for update;
    if v_req.id is null or v_req.status not in ('approved', 'partially_approved') then
      raise exception 'الطلب المرتبط غير معتمد أو غير موجود.' using errcode = '22023';
    end if;
    select coalesce(sum(qty_handed_over), 0)::integer into v_fulfilled
    from public.bag_handovers where request_id = p_request_id;
    if (v_fulfilled + p_qty) > v_req.approved_qty then
      raise exception 'الكمية تتجاوز المتبقي المعتمد في هذا الطلب (المتبقي: %).', (v_req.approved_qty - v_fulfilled)
        using errcode = '23514';
    end if;
  end if;

  v_available := public.compute_campaign_available_bags_internal(p_campaign_id);
  if p_qty > v_available then
    raise exception 'الكمية المطلوبة للتسليم (%) تتجاوز الشنط المتاحة حالياً (%).', p_qty, v_available
      using errcode = '23514';
  end if;

  insert into public.bag_handovers (
    campaign_id, request_id, member_user_id, handed_over_by, qty_handed_over, handover_date, notes
  )
  values (
    p_campaign_id, p_request_id, p_member_user_id, v_actor, p_qty,
    coalesce(p_handover_date, current_date), nullif(trim(p_notes), '')
  )
  returning id into v_id;

  if p_idempotency_key is not null and char_length(trim(p_idempotency_key)) >= 8 then
    insert into public.bag_idempotency_keys (idempotency_key, actor_id, campaign_id, operation, result_id)
    values (trim(p_idempotency_key), v_actor, p_campaign_id, 'handover_bags_to_member', v_id)
    on conflict (idempotency_key) do nothing;
  end if;

  perform public.write_audit_event(
    p_campaign_id, v_actor, 'bag_handover_recorded', 'bag_handover', v_id, null,
    jsonb_build_object('member_user_id', p_member_user_id, 'qty', p_qty, 'request_id', p_request_id), null
  );

  return v_id;
end;
$$;

-- 9. Record Final Distribution (Named or Unnamed — PM #31–#32 / BR-017..019)
create or replace function public.record_bag_distribution(
  p_campaign_id uuid,
  p_distribution_kind public.bag_distribution_kind,
  p_qty integer,
  p_member_user_id uuid default null,
  p_beneficiary_id uuid default null,
  p_distribution_date date default current_date,
  p_area text default null,
  p_notes text default null,
  p_is_additional_delivery boolean default false,
  p_additional_reason text default null,
  p_idempotency_key text default null
)
returns uuid
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_actor uuid := auth.uid();
  v_is_sa boolean := public.is_campaign_supervisor_or_admin(p_campaign_id);
  v_member uuid := coalesce(p_member_user_id, v_actor);
  v_existing uuid;
  v_custody record;
  v_id uuid;
begin
  if v_actor is null or not public.is_campaign_member(p_campaign_id) then
    raise exception 'غير مصرح لك بتسجيل توزيع الشنط في هذه الحملة.' using errcode = '42501';
  end if;

  if not v_is_sa and v_member <> v_actor then
    raise exception 'عضو الفريق يمكنه التسليم من عهدته الشخصية فقط.' using errcode = '42501';
  end if;

  -- Serialize custody checks per campaign
  perform 1 from public.campaigns where id = p_campaign_id for update;

  if p_idempotency_key is not null and char_length(trim(p_idempotency_key)) >= 8 then
    select result_id into v_existing from public.bag_idempotency_keys where idempotency_key = trim(p_idempotency_key);
    if found then return v_existing; end if;
  end if;

  if p_qty is null or p_qty <= 0 or p_qty > 100000 then
    raise exception 'كمية التسليم يجب أن تكون رقماً موجباً صحيحاً.' using errcode = '22023';
  end if;

  select * into v_custody from public.compute_member_bag_custody_internal(p_campaign_id, v_member);
  if p_qty > v_custody.available_custody_qty then
    raise exception 'الكمية (%) تتجاوز عهدة الشنط المتاحة للعضو (%).', p_qty, v_custody.available_custody_qty
      using errcode = '23514';
  end if;

  if p_distribution_kind = 'named' then
    if p_beneficiary_id is null then
      raise exception 'يرجى اختيار المستحق للتوزيع المسجل.' using errcode = '22023';
    end if;
    if not exists (
      select 1 from public.beneficiaries b
      where b.id = p_beneficiary_id and b.merged_into_id is null
    ) then
      raise exception 'المستحق غير موجود أو تم دمجه سابقاً.' using errcode = '22023';
    end if;

    -- Guard duplicate delivery unless explicitly flagged additional delivery w/ reason
    if exists (
      select 1 from public.bag_distributions d
      where d.campaign_id = p_campaign_id
        and d.distribution_kind = 'named'
        and d.beneficiary_id = p_beneficiary_id
    ) and not coalesce(p_is_additional_delivery, false) then
      raise exception 'تم تسليم شنط لهذا المستحق مسبقاً في نفس الحملة. لتسجيل تسليم إضافي فعّل خيار (تسليم إضافي) واكتب السبب.'
        using errcode = '23505';
    end if;

    if coalesce(p_is_additional_delivery, false) and char_length(trim(coalesce(p_additional_reason, ''))) < 3 then
      raise exception 'سبب التسليم الإضافي مطلوب (3 أحرف على الأقل).' using errcode = '22023';
    end if;

    -- Ensure beneficiary is linked to this campaign participation
    insert into public.campaign_beneficiaries (campaign_id, beneficiary_id, status, added_by)
    values (p_campaign_id, p_beneficiary_id, 'active', v_actor)
    on conflict (campaign_id, beneficiary_id) do nothing;
  end if;

  insert into public.bag_distributions (
    campaign_id, distribution_kind, beneficiary_id, member_user_id, recorded_by,
    qty, distribution_date, area, notes, is_additional_delivery, additional_reason
  )
  values (
    p_campaign_id, p_distribution_kind,
    case when p_distribution_kind = 'named' then p_beneficiary_id else null end,
    v_member, v_actor, p_qty, coalesce(p_distribution_date, current_date),
    nullif(trim(p_area), ''), nullif(trim(p_notes), ''),
    coalesce(p_is_additional_delivery, false),
    case when coalesce(p_is_additional_delivery, false) then nullif(trim(p_additional_reason), '') else null end
  )
  returning id into v_id;

  if p_idempotency_key is not null and char_length(trim(p_idempotency_key)) >= 8 then
    insert into public.bag_idempotency_keys (idempotency_key, actor_id, campaign_id, operation, result_id)
    values (trim(p_idempotency_key), v_actor, p_campaign_id, 'record_bag_distribution', v_id)
    on conflict (idempotency_key) do nothing;
  end if;

  perform public.write_audit_event(
    p_campaign_id, v_actor, 'bag_distribution_recorded', 'bag_distribution', v_id, null,
    jsonb_build_object('kind', p_distribution_kind::text, 'qty', p_qty, 'member_user_id', v_member, 'beneficiary_id', p_beneficiary_id, 'additional', coalesce(p_is_additional_delivery, false)),
    nullif(trim(p_additional_reason), '')
  );

  return v_id;
end;
$$;

-- 10. Propose Unnamed -> Named Link (A/S/M — PM #33 / OQ-21)
create or replace function public.propose_unnamed_to_named_link(
  p_campaign_id uuid,
  p_source_unnamed_id uuid,
  p_beneficiary_id uuid,
  p_qty integer,
  p_notes text default null
)
returns uuid
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_actor uuid := auth.uid();
  v_src record;
  v_linked integer;
  v_id uuid;
begin
  if v_actor is null or not public.is_campaign_member(p_campaign_id) then
    raise exception 'غير مصرح لك باقتراح ربط التوزيع العام.' using errcode = '42501';
  end if;

  select * into v_src from public.bag_distributions
  where id = p_source_unnamed_id
    and campaign_id = p_campaign_id
    and distribution_kind = 'unnamed'
  for update;

  if v_src.id is null then
    raise exception 'سجل التوزيع العام غير موجود في هذه الحملة.' using errcode = '22023';
  end if;

  if not exists (
    select 1 from public.beneficiaries where id = p_beneficiary_id and merged_into_id is null
  ) then
    raise exception 'المستحق غير موجود أو تم دمجه.' using errcode = '22023';
  end if;

  select coalesce(sum(qty), 0)::integer into v_linked
  from public.bag_distributions
  where source_unnamed_id = p_source_unnamed_id;

  if p_qty is null or p_qty <= 0 or (v_linked + p_qty) > v_src.qty then
    raise exception 'الكمية المقترحة تتجاوز المتبقي من التوزيع العام (المتبقي: %).', (v_src.qty - v_linked)
      using errcode = '23514';
  end if;

  insert into public.bag_link_proposals (
    campaign_id, source_unnamed_id, beneficiary_id, qty, notes, proposed_by
  )
  values (
    p_campaign_id, p_source_unnamed_id, p_beneficiary_id, p_qty,
    nullif(trim(p_notes), ''), v_actor
  )
  returning id into v_id;

  perform public.write_audit_event(
    p_campaign_id, v_actor, 'bag_link_proposed', 'bag_link_proposal', v_id, null,
    jsonb_build_object('source_unnamed_id', p_source_unnamed_id, 'beneficiary_id', p_beneficiary_id, 'qty', p_qty),
    null
  );

  return v_id;
end;
$$;

-- 11. Approve / Reject Unnamed -> Named Link Proposal (S/A only — PM #33 / AC-023)
-- Reclassifies qty L from unnamed -> named so TOTAL distributed NEVER increases!
create or replace function public.review_unnamed_to_named_link(
  p_proposal_id uuid,
  p_decision text,
  p_reason text default null
)
returns uuid
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_actor uuid := auth.uid();
  v_prop record;
  v_src record;
  v_linked integer;
  v_new_dist_id uuid;
begin
  select * into v_prop from public.bag_link_proposals where id = p_proposal_id for update;
  if v_prop.id is null then
    raise exception 'مقترح الربط غير موجود.' using errcode = '22023';
  end if;

  if v_actor is null or not public.is_campaign_supervisor_or_admin(v_prop.campaign_id) then
    raise exception 'اعتماد ربط التوزيع العام بالأسماء متاح للمشرف أو المدير فقط.' using errcode = '42501';
  end if;

  if v_prop.status <> 'pending' then
    raise exception 'تم البت في هذا المقترح مسبقاً.' using errcode = '22023';
  end if;

  if p_decision = 'reject' then
    update public.bag_link_proposals
    set status = 'rejected', reviewed_by = v_actor, reviewed_at = now(),
        review_reason = nullif(trim(p_reason), '')
    where id = p_proposal_id;

    perform public.write_audit_event(
      v_prop.campaign_id, v_actor, 'bag_link_rejected', 'bag_link_proposal', p_proposal_id,
      jsonb_build_object('status', 'pending'), jsonb_build_object('status', 'rejected'), p_reason
    );
    return p_proposal_id;
  elsif p_decision <> 'approve' then
    raise exception 'قرار غير صالح.' using errcode = '22023';
  end if;

  select * into v_src from public.bag_distributions
  where id = v_prop.source_unnamed_id for update;

  select coalesce(sum(qty), 0)::integer into v_linked
  from public.bag_distributions
  where source_unnamed_id = v_prop.source_unnamed_id;

  if (v_linked + v_prop.qty) > v_src.qty then
    raise exception 'الكمية تتجاوز المتبقي من التوزيع العام (المتبقي: %).', (v_src.qty - v_linked)
      using errcode = '23514';
  end if;

  insert into public.campaign_beneficiaries (campaign_id, beneficiary_id, status, added_by)
  values (v_prop.campaign_id, v_prop.beneficiary_id, 'active', v_actor)
  on conflict (campaign_id, beneficiary_id) do nothing;

  insert into public.bag_distributions (
    campaign_id, distribution_kind, beneficiary_id, member_user_id, recorded_by,
    qty, distribution_date, area, notes, source_unnamed_id
  )
  values (
    v_prop.campaign_id, 'named', v_prop.beneficiary_id, v_src.member_user_id, v_actor,
    v_prop.qty, v_src.distribution_date, v_src.area,
    coalesce(v_prop.notes, 'ربط توزيع عام سابق'), v_src.id
  )
  returning id into v_new_dist_id;

  update public.bag_link_proposals
  set status = 'approved',
      reviewed_by = v_actor,
      reviewed_at = now(),
      review_reason = nullif(trim(p_reason), ''),
      resulting_distribution_id = v_new_dist_id
  where id = p_proposal_id;

  perform public.write_audit_event(
    v_prop.campaign_id, v_actor, 'bag_link_approved', 'bag_link_proposal', p_proposal_id,
    jsonb_build_object('status', 'pending'),
    jsonb_build_object('status', 'approved', 'resulting_distribution_id', v_new_dist_id, 'qty', v_prop.qty),
    p_reason
  );

  return v_new_dist_id;
end;
$$;

-- 12. Record Bag Return / Damage / Loss (pending/reserved — OQ-20 / OQ-32 / PM #34-#35)
create or replace function public.record_bag_issue(
  p_campaign_id uuid,
  p_issue_kind public.bag_issue_kind,
  p_source_kind public.bag_issue_source,
  p_qty integer,
  p_reason text,
  p_member_user_id uuid default null,
  p_issue_date date default current_date,
  p_idempotency_key text default null
)
returns uuid
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_actor uuid := auth.uid();
  v_is_sa boolean := public.is_campaign_supervisor_or_admin(p_campaign_id);
  v_member uuid;
  v_existing uuid;
  v_custody record;
  v_available integer;
  v_id uuid;
begin
  if v_actor is null or not public.is_campaign_member(p_campaign_id) then
    raise exception 'غير مصرح لك بتسجيل مرتجع أو تالف أو مفقود في هذه الحملة.' using errcode = '42501';
  end if;

  if p_source_kind = 'available_stock' then
    if not v_is_sa then
      raise exception 'تسجيل تالف أو مفقود من المخزون العام متاح للمشرف أو المدير فقط.' using errcode = '42501';
    end if;
    if p_issue_kind = 'return' then
      raise exception 'لا يمكن تسجيل مرتجع من المخزون المتاح نفسه.' using errcode = '22023';
    end if;
    v_member := null;
  else
    v_member := coalesce(p_member_user_id, v_actor);
    if not v_is_sa and v_member <> v_actor then
      raise exception 'عضو الفريق يسجل الحركة على عهدته الشخصية فقط.' using errcode = '42501';
    end if;
  end if;

  if char_length(trim(coalesce(p_reason, ''))) < 3 then
    raise exception 'يرجى توضيح السبب (3 أحرف على الأقل).' using errcode = '22023';
  end if;

  perform 1 from public.campaigns where id = p_campaign_id for update;

  if p_idempotency_key is not null and char_length(trim(p_idempotency_key)) >= 8 then
    select result_id into v_existing from public.bag_idempotency_keys where idempotency_key = trim(p_idempotency_key);
    if found then return v_existing; end if;
  end if;

  if p_qty is null or p_qty <= 0 or p_qty > 100000 then
    raise exception 'الكمية يجب أن تكون رقماً موجباً صحيحاً.' using errcode = '22023';
  end if;

  if p_source_kind = 'available_stock' then
    v_available := public.compute_campaign_available_bags_internal(p_campaign_id);
    if p_qty > v_available then
      raise exception 'الكمية (%) تتجاوز المخزون المتاح (%).', p_qty, v_available using errcode = '23514';
    end if;
  else
    select * into v_custody from public.compute_member_bag_custody_internal(p_campaign_id, v_member);
    if p_qty > v_custody.available_custody_qty then
      raise exception 'الكمية (%) تتجاوز عهدة الشنط المتاحة (%).', p_qty, v_custody.available_custody_qty using errcode = '23514';
    end if;
  end if;

  insert into public.bag_issues (
    campaign_id, issue_kind, source_kind, member_user_id, qty, issue_date, status, reason, recorded_by
  )
  values (
    p_campaign_id, p_issue_kind, p_source_kind, v_member, p_qty,
    coalesce(p_issue_date, current_date), 'pending', trim(p_reason), v_actor
  )
  returning id into v_id;

  if p_idempotency_key is not null and char_length(trim(p_idempotency_key)) >= 8 then
    insert into public.bag_idempotency_keys (idempotency_key, actor_id, campaign_id, operation, result_id)
    values (trim(p_idempotency_key), v_actor, p_campaign_id, 'record_bag_issue', v_id)
    on conflict (idempotency_key) do nothing;
  end if;

  perform public.write_audit_event(
    p_campaign_id, v_actor, 'bag_issue_recorded', 'bag_issue', v_id, null,
    jsonb_build_object('kind', p_issue_kind::text, 'source', p_source_kind::text, 'qty', p_qty, 'member_user_id', v_member),
    trim(p_reason)
  );

  return v_id;
end;
$$;

-- 13. Confirm / Reject / Dispute Bag Issue (S/A only — PM #34–#35 / OQ-20 / OQ-32)
create or replace function public.review_bag_issue(
  p_issue_id uuid,
  p_decision text,
  p_reason text default null
)
returns uuid
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_actor uuid := auth.uid();
  v_iss record;
  v_next public.bag_issue_status;
begin
  select * into v_iss from public.bag_issues where id = p_issue_id for update;
  if v_iss.id is null then
    raise exception 'السجل غير موجود.' using errcode = '22023';
  end if;

  if v_actor is null or not public.is_campaign_supervisor_or_admin(v_iss.campaign_id) then
    raise exception 'تأكيد المرتجع أو مراجعة التالف والمفقود متاح للمشرف أو المدير فقط.' using errcode = '42501';
  end if;

  if v_iss.status <> 'pending' then
    raise exception 'هذا السجل تمت مراجعته مسبقاً.' using errcode = '22023';
  end if;

  if p_decision = 'confirm' then
    v_next := 'confirmed';
  elsif p_decision = 'reject' then
    v_next := 'rejected';
  elsif p_decision = 'dispute' then
    if char_length(trim(coalesce(p_reason, ''))) < 3 then
      raise exception 'سبب الاعتراض مطلوب لحجز الكمية للمراجعة.' using errcode = '22023';
    end if;
    v_next := 'disputed';
  else
    raise exception 'قرار غير صالح.' using errcode = '22023';
  end if;

  update public.bag_issues
  set status = v_next,
      reviewed_by = v_actor,
      reviewed_at = now(),
      review_reason = nullif(trim(p_reason), '')
  where id = p_issue_id;

  perform public.write_audit_event(
    v_iss.campaign_id, v_actor, 'bag_issue_reviewed', 'bag_issue', p_issue_id,
    jsonb_build_object('status', v_iss.status),
    jsonb_build_object('status', v_next, 'qty', v_iss.qty),
    nullif(trim(p_reason), '')
  );

  return p_issue_id;
end;
$$;

-- 14. Admin-Only Resolution for Disputed Reserved Bags (OQ-32 / PM #35)
create or replace function public.resolve_disputed_bag_issue(
  p_issue_id uuid,
  p_outcome public.bag_issue_resolution_outcome,
  p_reason text
)
returns uuid
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_actor uuid := auth.uid();
  v_iss record;
begin
  select * into v_iss from public.bag_issues where id = p_issue_id for update;
  if v_iss.id is null then
    raise exception 'السجل غير موجود.' using errcode = '22023';
  end if;

  if v_actor is null or not (public.is_system_admin() or public.is_campaign_admin(v_iss.campaign_id)) then
    raise exception 'تسوية الشنط المتنازع عليها متاحة للمدير فقط.' using errcode = '42501';
  end if;

  if v_iss.status <> 'disputed' then
    raise exception 'هذا السجل ليس في حالة نزاع محجوز.' using errcode = '22023';
  end if;

  if char_length(trim(coalesce(p_reason, ''))) < 5 then
    raise exception 'سبب التسوية الموثق مطلوب (5 أحرف على الأقل).' using errcode = '22023';
  end if;

  if v_iss.source_kind = 'available_stock' and p_outcome = 'returned_to_custody' then
    raise exception 'نتيجة غير مناسبة لمصدر المخزون المتاح.' using errcode = '22023';
  end if;

  update public.bag_issues
  set status = 'resolved',
      resolution_outcome = p_outcome,
      resolved_by = v_actor,
      resolved_at = now(),
      resolution_reason = trim(p_reason)
  where id = p_issue_id;

  perform public.write_audit_event(
    v_iss.campaign_id, v_actor, 'bag_dispute_resolved', 'bag_issue', p_issue_id,
    jsonb_build_object('status', 'disputed'),
    jsonb_build_object('status', 'resolved', 'outcome', p_outcome::text, 'qty', v_iss.qty),
    trim(p_reason)
  );

  return p_issue_id;
end;
$$;

-- 15. Scoped Bag Operations Feed (batches, handovers, distributions, proposals, issues)
create or replace function public.list_bag_operations(
  p_campaign_id uuid
)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_actor uuid := auth.uid();
  v_is_sa boolean := public.is_campaign_supervisor_or_admin(p_campaign_id);
begin
  if v_actor is null or not public.is_campaign_member(p_campaign_id) then
    raise exception 'غير مصرح لك بعرض عمليات الشنط لهذه الحملة.' using errcode = '42501';
  end if;

  return jsonb_build_object(
    'batches', coalesce((
      select jsonb_agg(row_to_json(t) order by t.created_at desc)
      from (
        select b.id, b.qty_prepared, b.batch_date, b.batch_ref, b.notes,
               coalesce(u.full_name, 'عضو') as prepared_by_name, b.created_at
        from public.bag_preparation_batches b
        left join public.user_profiles u on u.id = b.prepared_by
        where b.campaign_id = p_campaign_id
        order by b.created_at desc limit 40
      ) t
    ), '[]'::jsonb),

    'handovers', coalesce((
      select jsonb_agg(row_to_json(t) order by t.created_at desc)
      from (
        select h.id, h.request_id, h.member_user_id,
               coalesce(mu.full_name, 'عضو') as member_name,
               coalesce(hu.full_name, 'مشرف') as handed_over_by_name,
               h.qty_handed_over, h.handover_date, h.notes, h.created_at
        from public.bag_handovers h
        left join public.user_profiles mu on mu.id = h.member_user_id
        left join public.user_profiles hu on hu.id = h.handed_over_by
        where h.campaign_id = p_campaign_id
          and (v_is_sa or h.member_user_id = v_actor)
        order by h.created_at desc limit 50
      ) t
    ), '[]'::jsonb),

    'distributions', coalesce((
      select jsonb_agg(row_to_json(t) order by t.created_at desc)
      from (
        select d.id, d.distribution_kind, d.beneficiary_id,
               ben.full_name as beneficiary_name,
               public.mask_national_id(ben.national_id_normalized) as beneficiary_national_id_masked,
               d.member_user_id,
               coalesce(mu.full_name, 'عضو') as member_name,
               d.qty,
               case
                 when d.distribution_kind = 'unnamed' then greatest(0, d.qty - coalesce((
                   select sum(l.qty) from public.bag_distributions l where l.source_unnamed_id = d.id
                 ), 0))::integer
                 else 0
               end as remaining_unnamed_qty,
               d.distribution_date, d.area, d.notes,
               d.is_additional_delivery, d.additional_reason,
               d.source_unnamed_id, d.created_at
        from public.bag_distributions d
        left join public.beneficiaries ben on ben.id = d.beneficiary_id
        left join public.user_profiles mu on mu.id = d.member_user_id
        where d.campaign_id = p_campaign_id
          and (v_is_sa or d.member_user_id = v_actor)
        order by d.created_at desc limit 80
      ) t
    ), '[]'::jsonb),

    'proposals', coalesce((
      select jsonb_agg(row_to_json(t) order by t.created_at desc)
      from (
        select p.id, p.source_unnamed_id, p.beneficiary_id,
               ben.full_name as beneficiary_name,
               p.qty, p.status, p.notes, p.review_reason,
               coalesce(pu.full_name, 'عضو') as proposed_by_name,
               ru.full_name as reviewed_by_name,
               p.created_at
        from public.bag_link_proposals p
        left join public.beneficiaries ben on ben.id = p.beneficiary_id
        left join public.user_profiles pu on pu.id = p.proposed_by
        left join public.user_profiles ru on ru.id = p.reviewed_by
        where p.campaign_id = p_campaign_id
          and (v_is_sa or p.proposed_by = v_actor)
        order by p.created_at desc limit 50
      ) t
    ), '[]'::jsonb),

    'issues', coalesce((
      select jsonb_agg(row_to_json(t) order by t.created_at desc)
      from (
        select i.id, i.issue_kind, i.source_kind, i.member_user_id,
               mu.full_name as member_name,
               i.qty, i.issue_date, i.status, i.resolution_outcome,
               i.reason, i.review_reason, i.resolution_reason,
               coalesce(rec.full_name, 'عضو') as recorded_by_name,
               i.created_at
        from public.bag_issues i
        left join public.user_profiles mu on mu.id = i.member_user_id
        left join public.user_profiles rec on rec.id = i.recorded_by
        where i.campaign_id = p_campaign_id
          and (v_is_sa or i.member_user_id = v_actor or i.recorded_by = v_actor)
        order by i.created_at desc limit 60
      ) t
    ), '[]'::jsonb)
  );
end;
$$;

-- 16. Explicit Execute Grants (authenticated ONLY, never anon/public)
revoke all on function public.get_bag_conservation_summary(uuid) from public, anon;
revoke all on function public.get_member_bag_custody(uuid) from public, anon;
revoke all on function public.get_in_kind_donation_balances(uuid) from public, anon;
revoke all on function public.list_bag_requests(uuid) from public, anon;
revoke all on function public.create_bag_request(uuid, integer, date, text, text, text) from public, anon;
revoke all on function public.review_bag_request(uuid, text, integer, text) from public, anon;
revoke all on function public.record_bag_preparation_batch(uuid, integer, date, text, text, jsonb, text) from public, anon;
revoke all on function public.handover_bags_to_member(uuid, uuid, integer, uuid, date, text, text) from public, anon;
revoke all on function public.record_bag_distribution(uuid, public.bag_distribution_kind, integer, uuid, uuid, date, text, text, boolean, text, text) from public, anon;
revoke all on function public.propose_unnamed_to_named_link(uuid, uuid, uuid, integer, text) from public, anon;
revoke all on function public.review_unnamed_to_named_link(uuid, text, text) from public, anon;
revoke all on function public.record_bag_issue(uuid, public.bag_issue_kind, public.bag_issue_source, integer, text, uuid, date, text) from public, anon;
revoke all on function public.review_bag_issue(uuid, text, text) from public, anon;
revoke all on function public.resolve_disputed_bag_issue(uuid, public.bag_issue_resolution_outcome, text) from public, anon;
revoke all on function public.list_bag_operations(uuid) from public, anon;

grant execute on function public.get_bag_conservation_summary(uuid) to authenticated;
grant execute on function public.get_member_bag_custody(uuid) to authenticated;
grant execute on function public.get_in_kind_donation_balances(uuid) to authenticated;
grant execute on function public.list_bag_requests(uuid) to authenticated;
grant execute on function public.create_bag_request(uuid, integer, date, text, text, text) to authenticated;
grant execute on function public.review_bag_request(uuid, text, integer, text) to authenticated;
grant execute on function public.record_bag_preparation_batch(uuid, integer, date, text, text, jsonb, text) to authenticated;
grant execute on function public.handover_bags_to_member(uuid, uuid, integer, uuid, date, text, text) to authenticated;
grant execute on function public.record_bag_distribution(uuid, public.bag_distribution_kind, integer, uuid, uuid, date, text, text, boolean, text, text) to authenticated;
grant execute on function public.propose_unnamed_to_named_link(uuid, uuid, uuid, integer, text) to authenticated;
grant execute on function public.review_unnamed_to_named_link(uuid, text, text) to authenticated;
grant execute on function public.record_bag_issue(uuid, public.bag_issue_kind, public.bag_issue_source, integer, text, uuid, date, text) to authenticated;
grant execute on function public.review_bag_issue(uuid, text, text) to authenticated;
grant execute on function public.resolve_disputed_bag_issue(uuid, public.bag_issue_resolution_outcome, text) to authenticated;
grant execute on function public.list_bag_operations(uuid) to authenticated;

commit;
