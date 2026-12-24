-- =============================================================================
-- Mokhtalat Kheir (MKMS) — Increment 03 RPCs Migration (T017–T020)
-- All client operations on beneficiaries and ID metadata pass through these
-- audited, default-deny, SECURITY DEFINER RPCs with locked search_path.
-- =============================================================================

begin;

-- 1. Search Beneficiaries (ALWAYS returns masked national IDs — PM #21 / BR-025)
create or replace function public.search_beneficiaries(
  p_campaign_id uuid,
  p_query text default null,
  p_campaign_only boolean default true,
  p_limit integer default 50
)
returns table (
  id uuid,
  full_name text,
  nickname text,
  phone text,
  phone_owner text,
  address text,
  referral text,
  family_info text,
  notes text,
  national_id_masked text,
  has_national_id boolean,
  shared_phone_count integer,
  in_current_campaign boolean,
  allocation_status text,
  allocation_notes text,
  has_front_id boolean,
  has_back_id boolean,
  created_at timestamptz,
  updated_at timestamptz
)
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_q_norm text := nullif(public.normalize_arabic_match(p_query), '');
  v_q_digits text := nullif(regexp_replace(public.normalize_digits_ar(coalesce(p_query, '')), '[^0-9]', '', 'g'), '');
  v_limit integer := least(greatest(coalesce(p_limit, 50), 1), 100);
begin
  if not public.is_campaign_member(p_campaign_id) then
    raise exception 'غير مصرح لك بالوصول إلى مستحقي هذه الحملة.' using errcode = '42501';
  end if;

  -- Members may only list beneficiaries allocated to their own campaign (least privilege)
  if p_campaign_only = false and not public.can_view_cross_campaign_history(p_campaign_id) then
    p_campaign_only := true;
  end if;

  return query
  select
    b.id,
    b.full_name,
    b.nickname,
    b.phone,
    b.phone_owner,
    b.address,
    b.referral,
    b.family_info,
    b.notes,
    public.mask_national_id(b.national_id_normalized) as national_id_masked,
    (b.national_id_normalized is not null) as has_national_id,
    case
      when b.phone_norm is null then 0
      else (
        select count(*)::integer
        from public.beneficiaries b2
        where b2.phone_norm = b.phone_norm
          and b2.merged_into_id is null
      )
    end as shared_phone_count,
    (cb.id is not null) as in_current_campaign,
    cb.status::text as allocation_status,
    cb.notes as allocation_notes,
    exists (
      select 1 from public.beneficiary_id_documents d
      where d.beneficiary_id = b.id and d.side = 'front' and d.is_current = true
    ) as has_front_id,
    exists (
      select 1 from public.beneficiary_id_documents d
      where d.beneficiary_id = b.id and d.side = 'back' and d.is_current = true
    ) as has_back_id,
    b.created_at,
    b.updated_at
  from public.beneficiaries b
  left join public.campaign_beneficiaries cb
    on cb.beneficiary_id = b.id
    and cb.campaign_id = p_campaign_id
  where b.merged_into_id is null
    and (not p_campaign_only or cb.id is not null)
    and (
      v_q_norm is null
      or b.full_name_norm like '%' || v_q_norm || '%'
      or public.normalize_arabic_match(b.nickname) like '%' || v_q_norm || '%'
      or b.address_norm like '%' || v_q_norm || '%'
      or (v_q_digits is not null and b.phone_norm like '%' || v_q_digits || '%')
      or (v_q_digits is not null and char_length(v_q_digits) >= 4 and b.national_id_normalized like '%' || v_q_digits)
    )
  order by (cb.id is not null) desc, b.updated_at desc
  limit v_limit;
end;
$$;

-- 2. Duplicate Pre-Check (exact normalized ID hard block + warning candidates — BR-024)
create or replace function public.check_beneficiary_duplicates(
  p_campaign_id uuid,
  p_full_name text,
  p_phone text default null,
  p_address text default null,
  p_national_id text default null,
  p_exclude_id uuid default null
)
returns table (
  beneficiary_id uuid,
  full_name text,
  phone text,
  address text,
  national_id_masked text,
  match_reason text,
  is_hard_block boolean
)
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_name_norm text := nullif(public.normalize_arabic_match(p_full_name), '');
  v_phone_norm text := public.normalize_phone_digits(p_phone);
  v_addr_norm text := nullif(public.normalize_arabic_match(p_address), '');
  v_id_norm text := public.normalize_national_id(p_national_id);
begin
  if not public.is_campaign_member(p_campaign_id) then
    raise exception 'غير مصرح لك بالوصول إلى هذه الحملة.' using errcode = '42501';
  end if;

  return query
  select
    b.id as beneficiary_id,
    b.full_name,
    b.phone,
    b.address,
    public.mask_national_id(b.national_id_normalized) as national_id_masked,
    case
      when v_id_norm is not null and b.national_id_normalized = v_id_norm then 'exact_national_id'
      when v_name_norm is not null and v_phone_norm is not null and b.full_name_norm = v_name_norm and b.phone_norm = v_phone_norm then 'name_and_phone'
      when v_name_norm is not null and v_addr_norm is not null and b.full_name_norm = v_name_norm and b.address_norm = v_addr_norm then 'name_and_address'
      when v_phone_norm is not null and b.phone_norm = v_phone_norm then 'shared_phone'
      else 'similar_name'
    end as match_reason,
    (v_id_norm is not null and b.national_id_normalized = v_id_norm) as is_hard_block
  from public.beneficiaries b
  where b.merged_into_id is null
    and (p_exclude_id is null or b.id <> p_exclude_id)
    and (
      (v_id_norm is not null and b.national_id_normalized = v_id_norm)
      or (v_name_norm is not null and b.full_name_norm = v_name_norm)
      or (v_phone_norm is not null and b.phone_norm = v_phone_norm)
    )
  order by is_hard_block desc, b.updated_at desc
  limit 10;
end;
$$;

-- 3. Register / Update Beneficiary + Link to Campaign (atomic, idempotent — PM #20)
create or replace function public.upsert_beneficiary(
  p_campaign_id uuid,
  p_beneficiary_id uuid default null,
  p_full_name text default null,
  p_nickname text default null,
  p_phone text default null,
  p_phone_owner text default null,
  p_address text default null,
  p_referral text default null,
  p_family_info text default null,
  p_notes text default null,
  p_national_id text default null,
  p_allocation_notes text default null,
  p_idempotency_key text default null
)
returns uuid
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_actor uuid := auth.uid();
  v_name text := trim(coalesce(p_full_name, ''));
  v_id_norm text := public.normalize_national_id(p_national_id);
  v_target_id uuid;
  v_existing_id uuid;
  v_conflict_id uuid;
  v_before jsonb;
  v_campaign_status public.campaign_status;
begin
  if v_actor is null or not public.is_campaign_member(p_campaign_id) then
    raise exception 'غير مصرح لك بتسجيل أو تعديل مستحقين في هذه الحملة.' using errcode = '42501';
  end if;

  select c.status into v_campaign_status from public.campaigns c where c.id = p_campaign_id;
  if v_campaign_status in ('archived', 'closed') and not public.is_campaign_admin(p_campaign_id) then
    raise exception 'لا يمكن تعديل المستحقين في حملة مغلقة أو مؤرشفة.' using errcode = '42501';
  end if;

  -- Idempotency check
  if p_idempotency_key is not null and char_length(trim(p_idempotency_key)) >= 8 then
    select k.result_id into v_existing_id
    from public.beneficiary_idempotency_keys k
    where k.idempotency_key = trim(p_idempotency_key);
    if found then
      return v_existing_id;
    end if;
  end if;

  if char_length(v_name) < 2 then
    raise exception 'الاسم الكامل للمستحق مطلوب (حرفان على الأقل).' using errcode = '22023';
  end if;

  if v_id_norm is not null and v_id_norm !~ '^[0-9]{14}$' then
    raise exception 'الرقم القومي يجب أن يتكون من 14 رقماً (أو اتركه فارغاً).' using errcode = '22023';
  end if;

  -- Hard duplicate check on normalized national ID (BR-024)
  if v_id_norm is not null then
    select b.id into v_conflict_id
    from public.beneficiaries b
    where b.national_id_normalized = v_id_norm
      and b.merged_into_id is null
      and (p_beneficiary_id is null or b.id <> p_beneficiary_id)
    limit 1;
    if v_conflict_id is not null then
      raise exception 'الرقم القومي مسجل مسبقاً لمستحق آخر. لا يُسمح بتكرار الرقم القومي؛ يرجى مراجعة المدير للدمج إن لزم.'
        using errcode = '23505';
    end if;
  end if;

  if p_beneficiary_id is null then
    insert into public.beneficiaries (
      full_name, nickname, phone, phone_owner, address, referral,
      family_info, notes, national_id_normalized, created_by, updated_by
    )
    values (
      v_name,
      nullif(trim(p_nickname), ''),
      nullif(trim(p_phone), ''),
      nullif(trim(p_phone_owner), ''),
      nullif(trim(p_address), ''),
      nullif(trim(p_referral), ''),
      nullif(trim(p_family_info), ''),
      nullif(trim(p_notes), ''),
      v_id_norm,
      v_actor,
      v_actor
    )
    returning id into v_target_id;

    insert into public.campaign_beneficiaries (
      campaign_id, beneficiary_id, status, notes, added_by
    )
    values (
      p_campaign_id, v_target_id, 'active', nullif(trim(p_allocation_notes), ''), v_actor
    )
    on conflict (campaign_id, beneficiary_id) do nothing;

    perform public.write_audit_event(
      p_campaign_id,
      v_actor,
      'beneficiary_created',
      'beneficiary',
      v_target_id,
      null,
      jsonb_build_object(
        'full_name', v_name,
        'has_national_id', (v_id_norm is not null),
        'national_id_masked', public.mask_national_id(v_id_norm)
      ),
      null
    );
  else
    select jsonb_build_object(
      'full_name', b.full_name,
      'has_national_id', (b.national_id_normalized is not null),
      'national_id_masked', public.mask_national_id(b.national_id_normalized)
    )
    into v_before
    from public.beneficiaries b
    where b.id = p_beneficiary_id
      and b.merged_into_id is null
    for update;

    if not found then
      raise exception 'سجل المستحق غير موجود أو تم دمجه سابقاً.' using errcode = '22023';
    end if;

    -- Keep existing national ID if omitted on update unless explicitly changed by caller
    update public.beneficiaries
    set
      full_name = v_name,
      nickname = nullif(trim(p_nickname), ''),
      phone = nullif(trim(p_phone), ''),
      phone_owner = nullif(trim(p_phone_owner), ''),
      address = nullif(trim(p_address), ''),
      referral = nullif(trim(p_referral), ''),
      family_info = nullif(trim(p_family_info), ''),
      notes = nullif(trim(p_notes), ''),
      national_id_normalized = coalesce(v_id_norm, national_id_normalized),
      updated_by = v_actor
    where id = p_beneficiary_id;

    v_target_id := p_beneficiary_id;

    insert into public.campaign_beneficiaries (
      campaign_id, beneficiary_id, status, notes, added_by
    )
    values (
      p_campaign_id, v_target_id, 'active', nullif(trim(p_allocation_notes), ''), v_actor
    )
    on conflict (campaign_id, beneficiary_id)
    do update set
      notes = coalesce(nullif(trim(excluded.notes), ''), campaign_beneficiaries.notes),
      updated_at = now();

    perform public.write_audit_event(
      p_campaign_id,
      v_actor,
      'beneficiary_updated',
      'beneficiary',
      v_target_id,
      v_before,
      jsonb_build_object(
        'full_name', v_name,
        'has_national_id', (v_id_norm is not null),
        'national_id_masked', public.mask_national_id(v_id_norm)
      ),
      null
    );
  end if;

  if p_idempotency_key is not null and char_length(trim(p_idempotency_key)) >= 8 then
    insert into public.beneficiary_idempotency_keys (
      idempotency_key, actor_id, campaign_id, operation, result_id
    )
    values (trim(p_idempotency_key), v_actor, p_campaign_id, 'upsert_beneficiary', v_target_id)
    on conflict (idempotency_key) do nothing;
  end if;

  return v_target_id;
end;
$$;

-- 4. Scoped Cross-Campaign Aid History (A: Yes, S: Explicit, M: DENIED — PM #22 / OQ-33)
create or replace function public.get_beneficiary_cross_campaign_history(
  p_campaign_id uuid,
  p_beneficiary_id uuid
)
returns table (
  campaign_id uuid,
  campaign_name text,
  campaign_status text,
  start_date date,
  allocation_status text,
  allocation_notes text,
  added_at timestamptz
)
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_actor uuid := auth.uid();
begin
  if v_actor is null or not public.can_view_cross_campaign_history(p_campaign_id) then
    perform public.write_sensitive_access_event(
      p_campaign_id, p_beneficiary_id, null, v_actor,
      'cross_campaign_history_denied', 'denied', 'Missing role or explicit grant_cross_campaign_aid_history'
    );
    raise exception 'عرض سجل المستحق عبر الحملات متاح للمدير أو المشرف المصرح له صراحةً فقط.'
      using errcode = '42501';
  end if;

  perform public.write_sensitive_access_event(
    p_campaign_id, p_beneficiary_id, null, v_actor,
    'cross_campaign_history_view', 'allowed', null
  );

  return query
  select
    c.id as campaign_id,
    c.name as campaign_name,
    c.status::text as campaign_status,
    c.start_date,
    cb.status::text as allocation_status,
    cb.notes as allocation_notes,
    cb.created_at as added_at
  from public.campaign_beneficiaries cb
  join public.campaigns c on c.id = cb.campaign_id
  where cb.beneficiary_id = p_beneficiary_id
  order by c.start_date desc, cb.created_at desc;
end;
$$;

-- 5. Register Uploaded / Replaced Private National ID Document Metadata (A/S/M — PM #23)
-- Uploading NEVER grants viewing permission!
create or replace function public.register_beneficiary_id_document(
  p_campaign_id uuid,
  p_beneficiary_id uuid,
  p_side public.id_document_side,
  p_private_storage_key text,
  p_mime_type text,
  p_file_size_bytes integer,
  p_sha256_hex text default null
)
returns uuid
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_actor uuid := auth.uid();
  v_key text := trim(coalesce(p_private_storage_key, ''));
  v_prefix text := p_campaign_id::text || '/' || p_beneficiary_id::text || '/' || p_side::text || '/';
  v_prev_id uuid;
  v_new_id uuid;
begin
  if v_actor is null or not public.is_campaign_member(p_campaign_id) then
    raise exception 'غير مصرح لك برفع صور الهوية لهذه الحملة.' using errcode = '42501';
  end if;

  if not exists (
    select 1 from public.beneficiaries b
    where b.id = p_beneficiary_id and b.merged_into_id is null
  ) then
    raise exception 'المستحق غير موجود أو تم دمجه سابقاً.' using errcode = '22023';
  end if;

  if position('..' in v_key) > 0 or left(v_key, char_length(v_prefix)) <> v_prefix then
    raise exception 'مسار تخزين صورة البطاقة غير صالح.' using errcode = '22023';
  end if;

  if p_mime_type not in ('image/jpeg', 'image/png', 'image/webp') then
    raise exception 'نوع الملف غير مدعوم. المسموح: JPG, PNG, WebP.' using errcode = '22023';
  end if;

  if p_file_size_bytes <= 0 or p_file_size_bytes > 5242880 then
    raise exception 'حجم صورة البطاقة يجب أن يكون أقل من 5 ميجابايت.' using errcode = '22023';
  end if;

  -- Mark any existing current document on the same side as replaced (preserves history)
  select d.id into v_prev_id
  from public.beneficiary_id_documents d
  where d.beneficiary_id = p_beneficiary_id
    and d.side = p_side
    and d.is_current = true
  for update;

  if v_prev_id is not null then
    update public.beneficiary_id_documents
    set is_current = false
    where id = v_prev_id;
  end if;

  insert into public.beneficiary_id_documents (
    beneficiary_id, original_beneficiary_id, campaign_id, side,
    private_storage_key, mime_type, file_size_bytes, sha256_hex,
    uploaded_by, is_current, retention_tag
  )
  values (
    p_beneficiary_id, p_beneficiary_id, p_campaign_id, p_side,
    v_key, p_mime_type, p_file_size_bytes, nullif(lower(trim(p_sha256_hex)), ''),
    v_actor, true, 'deferred_oq06'
  )
  returning id into v_new_id;

  if v_prev_id is not null then
    update public.beneficiary_id_documents
    set replaced_by_id = v_new_id
    where id = v_prev_id;
  end if;

  perform public.write_sensitive_access_event(
    p_campaign_id,
    p_beneficiary_id,
    v_new_id,
    v_actor,
    case when v_prev_id is not null then 'id_replace' else 'id_upload' end,
    'allowed',
    'Side: ' || p_side::text || ' (no image bytes logged)'
  );

  perform public.write_audit_event(
    p_campaign_id,
    v_actor,
    case when v_prev_id is not null then 'beneficiary_id_replaced' else 'beneficiary_id_uploaded' end,
    'beneficiary_id_document',
    v_new_id,
    case when v_prev_id is not null then jsonb_build_object('replaced_doc_id', v_prev_id) else null end,
    jsonb_build_object('beneficiary_id', p_beneficiary_id, 'side', p_side::text, 'mime_type', p_mime_type, 'size', p_file_size_bytes),
    null
  );

  return v_new_id;
end;
$$;

-- 6. List Beneficiary ID Document Metadata (NEVER leaks storage key to unauthorized callers)
create or replace function public.list_beneficiary_id_documents(
  p_campaign_id uuid,
  p_beneficiary_id uuid
)
returns table (
  id uuid,
  side public.id_document_side,
  is_current boolean,
  mime_type text,
  file_size_bytes integer,
  uploaded_by_name text,
  replaced_by_id uuid,
  retention_tag text,
  can_view boolean,
  created_at timestamptz
)
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_can_view boolean;
begin
  if not public.is_campaign_member(p_campaign_id) then
    raise exception 'غير مصرح لك بعرض بيانات هذه الحملة.' using errcode = '42501';
  end if;

  v_can_view := public.can_view_beneficiary_id(p_campaign_id);

  return query
  select
    d.id,
    d.side,
    d.is_current,
    d.mime_type,
    d.file_size_bytes,
    coalesce(u.full_name, 'عضو') as uploaded_by_name,
    d.replaced_by_id,
    d.retention_tag,
    v_can_view as can_view,
    d.created_at
  from public.beneficiary_id_documents d
  left join public.user_profiles u on u.id = d.uploaded_by
  where d.beneficiary_id = p_beneficiary_id
  order by d.side asc, d.is_current desc, d.created_at desc;
end;
$$;

-- 7. Authorize ID View & Log Access (called by trusted Edge Function `sign-beneficiary-id`)
-- Returns private_storage_key ONLY when caller is Admin or explicitly granted Supervisor.
-- Team Members ALWAYS receive permission error + logged denial — even on own uploads!
create or replace function public.authorize_beneficiary_id_view_info(
  p_campaign_id uuid,
  p_document_id uuid
)
returns table (
  document_id uuid,
  beneficiary_id uuid,
  private_storage_key text,
  mime_type text
)
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_actor uuid := auth.uid();
  v_doc record;
begin
  select d.id, d.beneficiary_id, d.campaign_id, d.private_storage_key, d.mime_type
  into v_doc
  from public.beneficiary_id_documents d
  where d.id = p_document_id;

  if not found then
    raise exception 'مستند الهوية غير موجود.' using errcode = '22023';
  end if;

  if v_actor is null or not public.can_view_beneficiary_id(p_campaign_id) then
    perform public.write_sensitive_access_event(
      p_campaign_id, v_doc.beneficiary_id, v_doc.id, v_actor,
      'id_view_denied', 'denied', 'Missing Admin role or explicit grant_id_view permission'
    );
    raise exception 'غير مصرح لك بعرض صور البطاقات القومية. رفع الصورة لا يمنح صلاحية العرض.'
      using errcode = '42501';
  end if;

  if not public.is_system_admin()
     and v_doc.campaign_id <> p_campaign_id
     and not exists (
       select 1 from public.campaign_beneficiaries cb
       where cb.beneficiary_id = v_doc.beneficiary_id
         and cb.campaign_id = p_campaign_id
     ) then
    perform public.write_sensitive_access_event(
      p_campaign_id, v_doc.beneficiary_id, v_doc.id, v_actor,
      'id_view_denied', 'denied', 'Beneficiary not scoped to requested campaign'
    );
    raise exception 'غير مصرح لك بعرض صورة بطاقة خارج نطاق حملتك.'
      using errcode = '42501';
  end if;

  if not public.is_system_admin()
     and v_doc.campaign_id <> p_campaign_id
     and not exists (
       select 1 from public.campaign_beneficiaries cb
       where cb.beneficiary_id = v_doc.beneficiary_id
         and cb.campaign_id = p_campaign_id
     ) then
    perform public.write_sensitive_access_event(
      p_campaign_id, v_doc.beneficiary_id, v_doc.id, v_actor,
      'id_view_denied', 'denied', 'Beneficiary not scoped to requested campaign'
    );
    raise exception 'غير مصرح لك بعرض صورة بطاقة خارج نطاق حملتك.'
      using errcode = '42501';
  end if;

  perform public.write_sensitive_access_event(
    p_campaign_id, v_doc.beneficiary_id, v_doc.id, v_actor,
    'id_view_authorized', 'allowed', 'Short-lived signed URL issued (60s)'
  );

  return query
  select v_doc.id, v_doc.beneficiary_id, v_doc.private_storage_key, v_doc.mime_type;
end;
$$;

-- 8. List Duplicate Beneficiary Candidates for Admin Review (PM #26 / OQ-31)
create or replace function public.list_duplicate_beneficiary_candidates(
  p_campaign_id uuid
)
returns table (
  source_id uuid,
  source_name text,
  source_phone text,
  source_address text,
  source_national_id_masked text,
  target_id uuid,
  target_name text,
  target_phone text,
  target_address text,
  target_national_id_masked text,
  match_reason text,
  has_id_conflict boolean
)
language plpgsql
security definer
set search_path = public, pg_temp
as $$
begin
  if not (public.is_system_admin() or public.is_campaign_admin(p_campaign_id)) then
    raise exception 'مراجعة التكرار ودمج المستحقين متاح للمدير فقط.' using errcode = '42501';
  end if;

  return query
  select
    a.id as source_id,
    a.full_name as source_name,
    a.phone as source_phone,
    a.address as source_address,
    public.mask_national_id(a.national_id_normalized) as source_national_id_masked,
    b.id as target_id,
    b.full_name as target_name,
    b.phone as target_phone,
    b.address as target_address,
    public.mask_national_id(b.national_id_normalized) as target_national_id_masked,
    case
      when a.full_name_norm = b.full_name_norm and a.phone_norm is not null and a.phone_norm = b.phone_norm then 'تطابق الاسم والهاتف'
      when a.full_name_norm = b.full_name_norm and a.address_norm is not null and a.address_norm = b.address_norm then 'تطابق الاسم والعنوان'
      when a.full_name_norm = b.full_name_norm then 'تشابه الاسم الكامل'
      else 'هاتف مشترك (مسموح للعائلات)'
    end as match_reason,
    (
      a.national_id_normalized is not null
      and b.national_id_normalized is not null
      and a.national_id_normalized <> b.national_id_normalized
    ) as has_id_conflict
  from public.beneficiaries a
  join public.beneficiaries b on a.id < b.id
  where a.merged_into_id is null
    and b.merged_into_id is null
    and (
      a.full_name_norm = b.full_name_norm
      or (a.phone_norm is not null and a.phone_norm = b.phone_norm)
    )
  order by has_id_conflict desc, (a.full_name_norm = b.full_name_norm) desc, a.created_at desc
  limit 50;
end;
$$;

-- 9. Admin-Only Manual Beneficiary Merge (blocks conflicting IDs — OQ-19 / OQ-31 / PM #26)
create or replace function public.merge_beneficiaries(
  p_campaign_id uuid,
  p_source_id uuid,
  p_target_id uuid,
  p_reason text
)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_actor uuid := auth.uid();
  v_reason text := trim(coalesce(p_reason, ''));
  v_src record;
  v_tgt record;
  v_moved_allocs integer := 0;
  v_moved_docs integer := 0;
  v_first_id uuid;
  v_second_id uuid;
  v_doc record;
begin
  if v_actor is null or not (public.is_system_admin() or public.is_campaign_admin(p_campaign_id)) then
    raise exception 'دمج المستحقين المكررين متاح للمدير فقط.' using errcode = '42501';
  end if;

  if p_source_id = p_target_id then
    raise exception 'لا يمكن دمج السجل مع نفسه.' using errcode = '22023';
  end if;

  if char_length(v_reason) < 5 then
    raise exception 'سبب الدمج اليدوي مطلوب (5 أحرف على الأقل).' using errcode = '22023';
  end if;

  -- Lock in deterministic order to avoid deadlocks
  v_first_id := least(p_source_id, p_target_id);
  v_second_id := greatest(p_source_id, p_target_id);
  perform 1 from public.beneficiaries where id in (v_first_id, v_second_id) order by id for update;

  select * into v_src from public.beneficiaries where id = p_source_id;
  select * into v_tgt from public.beneficiaries where id = p_target_id;

  if v_src.id is null or v_tgt.id is null then
    raise exception 'أحد السجلين غير موجود.' using errcode = '22023';
  end if;

  if v_src.merged_into_id is not null or v_tgt.merged_into_id is not null then
    raise exception 'أحد السجلين تم دمجه مسبقاً.' using errcode = '22023';
  end if;

  -- OQ-31: Conflicting non-null national IDs MUST block merge!
  if v_src.national_id_normalized is not null
     and v_tgt.national_id_normalized is not null
     and v_src.national_id_normalized <> v_tgt.national_id_normalized then
    raise exception 'يوجد تعارض في الرقم القومي بين السجلين — الدمج محظور لحماية سلامة البيانات (OQ-31).'
      using errcode = '23514';
  end if;

  -- Move campaign participations without losing historical records
  with src_allocs as (
    select * from public.campaign_beneficiaries where beneficiary_id = p_source_id
  ),
  inserted as (
    insert into public.campaign_beneficiaries (campaign_id, beneficiary_id, status, notes, source_reference, added_by)
    select sa.campaign_id, p_target_id, sa.status, sa.notes, sa.source_reference, sa.added_by
    from src_allocs sa
    on conflict (campaign_id, beneficiary_id) do nothing
    returning 1
  )
  select count(*)::integer into v_moved_allocs from inserted;

  -- Redirect ID documents to target while preserving original_beneficiary_id & change history
  for v_doc in
    select id, side, is_current from public.beneficiary_id_documents where beneficiary_id = p_source_id
  loop
    if v_doc.is_current and exists (
      select 1 from public.beneficiary_id_documents td
      where td.beneficiary_id = p_target_id and td.side = v_doc.side and td.is_current = true
    ) then
      -- Preserve source doc as historical (non-current) without keeping duplicate active slot
      update public.beneficiary_id_documents
      set beneficiary_id = p_target_id,
          is_current = false
      where id = v_doc.id;
    else
      update public.beneficiary_id_documents
      set beneficiary_id = p_target_id
      where id = v_doc.id;
    end if;
    v_moved_docs := v_moved_docs + 1;
  end loop;

  -- Copy missing metadata (including national ID if target lacked one) onto target
  update public.beneficiaries
  set
    national_id_normalized = coalesce(v_tgt.national_id_normalized, v_src.national_id_normalized),
    phone = coalesce(v_tgt.phone, v_src.phone),
    phone_owner = coalesce(v_tgt.phone_owner, v_src.phone_owner),
    address = coalesce(v_tgt.address, v_src.address),
    nickname = coalesce(v_tgt.nickname, v_src.nickname),
    family_info = coalesce(v_tgt.family_info, v_src.family_info),
    updated_by = v_actor
  where id = p_target_id;

  -- Mark source as merged (never hard-deleted!)
  update public.beneficiaries
  set
    merged_into_id = p_target_id,
    merged_at = now(),
    merged_by = v_actor,
    updated_by = v_actor
  where id = p_source_id;

  insert into public.beneficiary_merge_history (
    campaign_id, source_beneficiary_id, target_beneficiary_id,
    reason, moved_allocations_count, moved_documents_count, merged_by
  )
  values (
    p_campaign_id, p_source_id, p_target_id,
    v_reason, v_moved_allocs, v_moved_docs, v_actor
  );

  perform public.write_sensitive_access_event(
    p_campaign_id, p_target_id, null, v_actor,
    'beneficiary_merge', 'allowed', 'Merged source ' || p_source_id::text || ' into target'
  );

  perform public.write_audit_event(
    p_campaign_id,
    v_actor,
    'beneficiary_merged',
    'beneficiary',
    p_target_id,
    jsonb_build_object('source_id', p_source_id, 'source_name', v_src.full_name),
    jsonb_build_object('target_id', p_target_id, 'target_name', v_tgt.full_name, 'moved_allocations', v_moved_allocs, 'moved_docs', v_moved_docs),
    v_reason
  );

  return jsonb_build_object(
    'target_id', p_target_id,
    'moved_allocations', v_moved_allocs,
    'moved_documents', v_moved_docs
  );
end;
$$;

-- 10. System Admin Sensitive Access Log Reader (PM #41)
create or replace function public.list_sensitive_access_logs(
  p_limit integer default 50
)
returns table (
  id uuid,
  campaign_id uuid,
  beneficiary_id uuid,
  document_id uuid,
  actor_name text,
  action text,
  outcome text,
  note text,
  created_at timestamptz
)
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_limit integer := least(greatest(coalesce(p_limit, 50), 1), 100);
begin
  if not public.is_system_admin() then
    raise exception 'سجل الوصول للمستندات الحساسة متاح لمدير النظام فقط.' using errcode = '42501';
  end if;

  return query
  select
    l.id,
    l.campaign_id,
    l.beneficiary_id,
    l.document_id,
    coalesce(u.full_name, 'غير معروف') as actor_name,
    l.action,
    l.outcome,
    l.note,
    l.created_at
  from public.sensitive_access_log l
  left join public.user_profiles u on u.id = l.actor_id
  order by l.created_at desc
  limit v_limit;
end;
$$;

-- 11. Explicit Execute Grants (authenticated ONLY, never anon/public)
revoke all on function public.search_beneficiaries(uuid, text, boolean, integer) from public, anon;
revoke all on function public.check_beneficiary_duplicates(uuid, text, text, text, text, uuid) from public, anon;
revoke all on function public.upsert_beneficiary(uuid, uuid, text, text, text, text, text, text, text, text, text, text, text) from public, anon;
revoke all on function public.get_beneficiary_cross_campaign_history(uuid, uuid) from public, anon;
revoke all on function public.register_beneficiary_id_document(uuid, uuid, public.id_document_side, text, text, integer, text) from public, anon;
revoke all on function public.list_beneficiary_id_documents(uuid, uuid) from public, anon;
revoke all on function public.authorize_beneficiary_id_view_info(uuid, uuid) from public, anon;
revoke all on function public.list_duplicate_beneficiary_candidates(uuid) from public, anon;
revoke all on function public.merge_beneficiaries(uuid, uuid, uuid, text) from public, anon;
revoke all on function public.list_sensitive_access_logs(integer) from public, anon;

grant execute on function public.search_beneficiaries(uuid, text, boolean, integer) to authenticated;
grant execute on function public.check_beneficiary_duplicates(uuid, text, text, text, text, uuid) to authenticated;
grant execute on function public.upsert_beneficiary(uuid, uuid, text, text, text, text, text, text, text, text, text, text, text) to authenticated;
grant execute on function public.get_beneficiary_cross_campaign_history(uuid, uuid) to authenticated;
grant execute on function public.register_beneficiary_id_document(uuid, uuid, public.id_document_side, text, text, integer, text) to authenticated;
grant execute on function public.list_beneficiary_id_documents(uuid, uuid) to authenticated;
grant execute on function public.authorize_beneficiary_id_view_info(uuid, uuid) to authenticated;
grant execute on function public.list_duplicate_beneficiary_candidates(uuid) to authenticated;
grant execute on function public.merge_beneficiaries(uuid, uuid, uuid, text) to authenticated;
grant execute on function public.list_sensitive_access_logs(integer) to authenticated;

commit;
