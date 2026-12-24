-- =============================================================================
-- Mokhtalat Kheir (MKMS) — Increment 03 Schema Migration (T017)
-- Domain: MOD-06 (Permanent Beneficiaries, Private National ID Metadata, Access Logs)
-- Rules:
--   - Normalized national ID unique ONLY when non-null & unmerged (BR-024).
--   - Phone numbers are NOT unique (shared family phones allowed).
--   - Private Storage bucket `beneficiary-ids` has NO public URL and NO client SELECT policy
--     so direct bypass is blocked; view requires trusted Edge Function + explicit grant_id_view
--     + mandatory sensitive_access_log entry (OQ-05, OQ-33, PM #23-#24, F-01/DEC-050).
--   - Deletion of ID documents/beneficiaries is LOCKED/DEFERRED pending OQ-06 (PM #25).
--   - Zero raw image bytes in DB tables or logs (BR-025).
--   - Zero real beneficiary/ID data in dev/staging (P06).
-- =============================================================================

begin;

-- 1. Enums
do $$ begin
  create type public.id_document_side as enum ('front', 'back');
exception when duplicate_object then null; end $$;

do $$ begin
  create type public.beneficiary_allocation_status as enum ('active', 'pending_review', 'inactive');
exception when duplicate_object then null; end $$;

-- 2. Normalization & Masking Helpers (immutable / safe search_path)

create or replace function public.normalize_digits_ar(p_input text)
returns text
language sql
immutable
set search_path = public, pg_temp
as $$
  select translate(
    coalesce(p_input, ''),
    '٠١٢٣٤٥٦٧٨٩۰۱۲۳۴۵۶۷۸۹',
    '01234567890123456789'
  );
$$;

create or replace function public.normalize_arabic_match(p_input text)
returns text
language sql
immutable
set search_path = public, pg_temp
as $$
  select lower(trim(regexp_replace(
    translate(
      public.normalize_digits_ar(coalesce(p_input, '')),
      'أإآةىـًٌٍَُِّْ',
      'اااهي'
    ),
    '\s+',
    ' ',
    'g'
  )));
$$;

create or replace function public.normalize_national_id(p_input text)
returns text
language sql
immutable
set search_path = public, pg_temp
as $$
  select nullif(
    regexp_replace(public.normalize_digits_ar(coalesce(p_input, '')), '[^0-9]', '', 'g'),
    ''
  );
$$;

create or replace function public.normalize_phone_digits(p_input text)
returns text
language sql
immutable
set search_path = public, pg_temp
as $$
  select nullif(
    regexp_replace(public.normalize_digits_ar(coalesce(p_input, '')), '[^0-9+]', '', 'g'),
    ''
  );
$$;

create or replace function public.mask_national_id(p_normalized text)
returns text
language sql
immutable
set search_path = public, pg_temp
as $$
  select case
    when p_normalized is null or char_length(p_normalized) = 0 then null
    when char_length(p_normalized) <= 4 then repeat('•', char_length(p_normalized))
    else repeat('•', greatest(char_length(p_normalized) - 4, 6)) || right(p_normalized, 4)
  end;
$$;

revoke all on function public.normalize_digits_ar(text) from public, anon;
revoke all on function public.normalize_arabic_match(text) from public, anon;
revoke all on function public.normalize_national_id(text) from public, anon;
revoke all on function public.normalize_phone_digits(text) from public, anon;
revoke all on function public.mask_national_id(text) from public, anon;
grant execute on function public.normalize_digits_ar(text) to authenticated;
grant execute on function public.normalize_arabic_match(text) to authenticated;
grant execute on function public.normalize_national_id(text) to authenticated;
grant execute on function public.normalize_phone_digits(text) to authenticated;
grant execute on function public.mask_national_id(text) to authenticated;

-- 3. Core Tables

-- Permanent cross-campaign beneficiary profile (MOD-06)
create table if not exists public.beneficiaries (
  id uuid primary key default gen_random_uuid(),
  full_name text not null check (char_length(trim(full_name)) >= 2),
  full_name_norm text not null generated always as (public.normalize_arabic_match(full_name)) stored,
  nickname text,
  phone text,
  phone_norm text generated always as (public.normalize_phone_digits(phone)) stored,
  phone_owner text,
  address text,
  address_norm text generated always as (public.normalize_arabic_match(address)) stored,
  referral text,
  family_info text,
  notes text,
  -- Optional normalized national ID — UNIQUE only when present & not merged (BR-024)
  national_id_normalized text,
  merged_into_id uuid references public.beneficiaries(id) on delete restrict,
  merged_at timestamptz,
  merged_by uuid references public.user_profiles(id) on delete restrict,
  created_by uuid not null references public.user_profiles(id) on delete restrict,
  updated_by uuid not null references public.user_profiles(id) on delete restrict,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint beneficiaries_national_id_format check (
    national_id_normalized is null
    or national_id_normalized ~ '^[0-9]{14}$'
  ),
  constraint beneficiaries_no_self_merge check (
    merged_into_id is null or merged_into_id <> id
  )
);

-- Exact duplicate national ID hard block (ignores NULL and merged source rows — BR-024 / OQ-31)
create unique index if not exists idx_beneficiaries_national_id_unique_active
  on public.beneficiaries (national_id_normalized)
  where national_id_normalized is not null and merged_into_id is null;

-- Non-unique helper indexes for duplicate warnings & shared-phone lookups
create index if not exists idx_beneficiaries_phone_norm
  on public.beneficiaries (phone_norm)
  where phone_norm is not null and merged_into_id is null;

create index if not exists idx_beneficiaries_name_norm
  on public.beneficiaries (full_name_norm)
  where merged_into_id is null;

create index if not exists idx_beneficiaries_merged_into
  on public.beneficiaries (merged_into_id)
  where merged_into_id is not null;

-- Campaign-specific beneficiary participation link (separates identity from seasonal aid)
create table if not exists public.campaign_beneficiaries (
  id uuid primary key default gen_random_uuid(),
  campaign_id uuid not null references public.campaigns(id) on delete restrict,
  beneficiary_id uuid not null references public.beneficiaries(id) on delete restrict,
  status public.beneficiary_allocation_status not null default 'active',
  notes text,
  source_reference text,
  added_by uuid not null references public.user_profiles(id) on delete restrict,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint campaign_beneficiaries_unique unique (campaign_id, beneficiary_id)
);

create index if not exists idx_campaign_beneficiaries_campaign
  on public.campaign_beneficiaries (campaign_id, status);

create index if not exists idx_campaign_beneficiaries_beneficiary
  on public.campaign_beneficiaries (beneficiary_id);

-- Private national ID document metadata ONLY (ZERO raw image bytes, ZERO public URL — BR-025)
create table if not exists public.beneficiary_id_documents (
  id uuid primary key default gen_random_uuid(),
  beneficiary_id uuid not null references public.beneficiaries(id) on delete restrict,
  original_beneficiary_id uuid not null references public.beneficiaries(id) on delete restrict,
  campaign_id uuid not null references public.campaigns(id) on delete restrict,
  side public.id_document_side not null,
  private_storage_key text not null unique check (
    char_length(trim(private_storage_key)) >= 10
    and position('..' in private_storage_key) = 0
  ),
  mime_type text not null check (mime_type in ('image/jpeg', 'image/png', 'image/webp')),
  file_size_bytes integer not null check (file_size_bytes > 0 and file_size_bytes <= 5242880),
  sha256_hex text check (sha256_hex is null or sha256_hex ~ '^[0-9a-f]{64}$'),
  uploaded_by uuid not null references public.user_profiles(id) on delete restrict,
  is_current boolean not null default true,
  replaced_by_id uuid references public.beneficiary_id_documents(id) on delete restrict,
  -- Deletion deferred pending mandatory pre-production owner approval (OQ-06)
  retention_tag text not null default 'deferred_oq06' check (retention_tag = 'deferred_oq06'),
  created_at timestamptz not null default now(),
  constraint beneficiary_id_docs_no_self_replace check (
    replaced_by_id is null or replaced_by_id <> id
  )
);

create unique index if not exists idx_beneficiary_id_docs_one_current_per_side
  on public.beneficiary_id_documents (beneficiary_id, side)
  where is_current = true;

create index if not exists idx_beneficiary_id_docs_beneficiary
  on public.beneficiary_id_documents (beneficiary_id, side, created_at desc);

create index if not exists idx_beneficiary_id_docs_campaign
  on public.beneficiary_id_documents (campaign_id, created_at desc);

-- Strictly append-only sensitive ID-document access log (PM #24, #41-#42 / BR-025)
create table if not exists public.sensitive_access_log (
  id uuid primary key default gen_random_uuid(),
  campaign_id uuid references public.campaigns(id) on delete restrict,
  beneficiary_id uuid references public.beneficiaries(id) on delete restrict,
  document_id uuid references public.beneficiary_id_documents(id) on delete restrict,
  actor_id uuid references public.user_profiles(id) on delete restrict,
  action text not null check (action in (
    'id_upload',
    'id_replace',
    'id_view_authorized',
    'id_view_denied',
    'beneficiary_merge',
    'cross_campaign_history_view',
    'cross_campaign_history_denied'
  )),
  outcome text not null check (outcome in ('allowed', 'denied')),
  note text,
  created_at timestamptz not null default now()
);

create index if not exists idx_sensitive_access_log_created
  on public.sensitive_access_log (created_at desc);

create index if not exists idx_sensitive_access_log_doc
  on public.sensitive_access_log (document_id, created_at desc);

-- Append-only Admin manual merge history (OQ-19, OQ-31, PM #26)
create table if not exists public.beneficiary_merge_history (
  id uuid primary key default gen_random_uuid(),
  campaign_id uuid references public.campaigns(id) on delete restrict,
  source_beneficiary_id uuid not null references public.beneficiaries(id) on delete restrict,
  target_beneficiary_id uuid not null references public.beneficiaries(id) on delete restrict,
  reason text not null check (char_length(trim(reason)) >= 5),
  moved_allocations_count integer not null default 0,
  moved_documents_count integer not null default 0,
  merged_by uuid not null references public.user_profiles(id) on delete restrict,
  created_at timestamptz not null default now(),
  constraint beneficiary_merge_distinct check (source_beneficiary_id <> target_beneficiary_id)
);

-- Idempotency table for Increment 03 beneficiary submissions
create table if not exists public.beneficiary_idempotency_keys (
  idempotency_key text primary key check (char_length(trim(idempotency_key)) between 8 and 128),
  actor_id uuid not null references public.user_profiles(id) on delete restrict,
  campaign_id uuid references public.campaigns(id) on delete restrict,
  operation text not null,
  result_id uuid not null,
  created_at timestamptz not null default now()
);

-- 4. Triggers (updated_at & strict immutability / OQ-06 deletion lock)

drop trigger if exists trg_beneficiaries_updated_at on public.beneficiaries;
create trigger trg_beneficiaries_updated_at
  before update on public.beneficiaries
  for each row execute function public.set_updated_at();

drop trigger if exists trg_campaign_beneficiaries_updated_at on public.campaign_beneficiaries;
create trigger trg_campaign_beneficiaries_updated_at
  before update on public.campaign_beneficiaries
  for each row execute function public.set_updated_at();

create or replace function public.prevent_inc3_delete()
returns trigger
language plpgsql
set search_path = public, pg_temp
as $$
begin
  raise exception 'Deletion is locked to preserve history and pending OQ-06 retention policy approval.'
    using errcode = '42501';
end;
$$;

create or replace function public.prevent_sensitive_log_mutation()
returns trigger
language plpgsql
set search_path = public, pg_temp
as $$
begin
  raise exception 'sensitive_access_log and beneficiary_merge_history are strictly append-only.'
    using errcode = '42501';
end;
$$;

drop trigger if exists trg_beneficiaries_no_delete on public.beneficiaries;
create trigger trg_beneficiaries_no_delete
  before delete on public.beneficiaries
  for each row execute function public.prevent_inc3_delete();

drop trigger if exists trg_beneficiary_id_docs_no_delete on public.beneficiary_id_documents;
create trigger trg_beneficiary_id_docs_no_delete
  before delete on public.beneficiary_id_documents
  for each row execute function public.prevent_inc3_delete();

drop trigger if exists trg_sensitive_access_log_immutable on public.sensitive_access_log;
create trigger trg_sensitive_access_log_immutable
  before update or delete on public.sensitive_access_log
  for each row execute function public.prevent_sensitive_log_mutation();

drop trigger if exists trg_beneficiary_merge_history_immutable on public.beneficiary_merge_history;
create trigger trg_beneficiary_merge_history_immutable
  before update or delete on public.beneficiary_merge_history
  for each row execute function public.prevent_sensitive_log_mutation();

revoke all on function public.prevent_inc3_delete() from public, anon, authenticated;
revoke all on function public.prevent_sensitive_log_mutation() from public, anon, authenticated;

-- 5. Authorization Helper Functions (separated upload vs. view — OQ-05, OQ-33, PM #22–#24)

create or replace function public.can_view_beneficiary_id(target_campaign_id uuid)
returns boolean
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  select (
    public.is_system_admin()
    or public.is_campaign_admin(target_campaign_id)
    or exists (
      select 1
      from public.campaign_memberships m
      join public.user_profiles p on p.id = m.user_id
      where m.campaign_id = target_campaign_id
        and m.user_id = auth.uid()
        and m.is_active = true
        and p.status = 'active'
        and m.role = 'supervisor'
        and m.grant_id_view = true
    )
  );
$$;

create or replace function public.can_view_cross_campaign_history(target_campaign_id uuid)
returns boolean
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  select (
    public.is_system_admin()
    or public.is_campaign_admin(target_campaign_id)
    or exists (
      select 1
      from public.campaign_memberships m
      join public.user_profiles p on p.id = m.user_id
      where m.campaign_id = target_campaign_id
        and m.user_id = auth.uid()
        and m.is_active = true
        and p.status = 'active'
        and m.role = 'supervisor'
        and m.grant_cross_campaign_aid_history = true
    )
  );
$$;

-- Storage upload path validation: <campaign_id>/<beneficiary_id>/<front|back>/<file_name>
create or replace function public.can_upload_beneficiary_id(p_object_name text)
returns boolean
language plpgsql
stable
security definer
set search_path = public, pg_temp
as $$
declare
  v_parts text[];
  v_camp_id uuid;
  v_ben_id uuid;
begin
  v_parts := string_to_array(coalesce(p_object_name, ''), '/');
  if array_length(v_parts, 1) <> 4 or position('..' in coalesce(p_object_name, '')) > 0 then
    return false;
  end if;
  if v_parts[3] not in ('front', 'back') then
    return false;
  end if;
  if v_parts[4] !~* '^[0-9a-f-]{8,64}\.(jpg|jpeg|png|webp)$' then
    return false;
  end if;
  begin
    v_camp_id := v_parts[1]::uuid;
    v_ben_id := v_parts[2]::uuid;
  exception when invalid_text_representation then
    return false;
  end;
  if not public.is_campaign_member(v_camp_id) then
    return false;
  end if;
  return exists (
    select 1
    from public.beneficiaries b
    where b.id = v_ben_id
      and b.merged_into_id is null
  );
end;
$$;

revoke all on function public.can_view_beneficiary_id(uuid) from public, anon;
revoke all on function public.can_view_cross_campaign_history(uuid) from public, anon;
revoke all on function public.can_upload_beneficiary_id(text) from public, anon;
grant execute on function public.can_view_beneficiary_id(uuid) to authenticated;
grant execute on function public.can_view_cross_campaign_history(uuid) to authenticated;
grant execute on function public.can_upload_beneficiary_id(text) to authenticated;

-- 6. Internal Sensitive Access Log Helper (NOT callable directly by clients)
create or replace function public.write_sensitive_access_event(
  p_campaign_id uuid,
  p_beneficiary_id uuid,
  p_document_id uuid,
  p_actor_id uuid,
  p_action text,
  p_outcome text,
  p_note text default null
)
returns void
language plpgsql
security definer
set search_path = public, pg_temp
as $$
begin
  insert into public.sensitive_access_log (
    campaign_id, beneficiary_id, document_id, actor_id, action, outcome, note
  )
  values (
    p_campaign_id, p_beneficiary_id, p_document_id, p_actor_id, p_action, p_outcome, p_note
  );
end;
$$;

revoke all on function public.write_sensitive_access_event(uuid, uuid, uuid, uuid, text, text, text) from public, anon, authenticated;

-- 7. Enable RLS & Lock Down Direct Access (Default Deny)

alter table public.beneficiaries enable row level security;
alter table public.campaign_beneficiaries enable row level security;
alter table public.beneficiary_id_documents enable row level security;
alter table public.sensitive_access_log enable row level security;
alter table public.beneficiary_merge_history enable row level security;
alter table public.beneficiary_idempotency_keys enable row level security;

revoke all on table public.beneficiaries from public, anon, authenticated;
revoke all on table public.campaign_beneficiaries from public, anon, authenticated;
revoke all on table public.beneficiary_id_documents from public, anon, authenticated;
revoke all on table public.sensitive_access_log from public, anon, authenticated;
revoke all on table public.beneficiary_merge_history from public, anon, authenticated;
revoke all on table public.beneficiary_idempotency_keys from public, anon, authenticated;

-- NOTE: `beneficiaries` and `beneficiary_id_documents` have NO direct SELECT grant for authenticated
-- so unmasked `national_id_normalized` and `private_storage_key` can NEVER leak via raw table reads.
-- All reads go through masked, permission-checked RPCs in 20261224000600_inc3_beneficiaries_rpcs.sql.
grant select on table public.campaign_beneficiaries to authenticated;
grant select on table public.sensitive_access_log to authenticated;
grant select on table public.beneficiary_merge_history to authenticated;

drop policy if exists campaign_beneficiaries_select_scoped on public.campaign_beneficiaries;
create policy campaign_beneficiaries_select_scoped
  on public.campaign_beneficiaries
  for select
  to authenticated
  using (public.is_campaign_member(campaign_id));

-- PM #41: Sensitive access log & merge history are STRICTLY System Admin only.
drop policy if exists sensitive_access_log_admin_only on public.sensitive_access_log;
create policy sensitive_access_log_admin_only
  on public.sensitive_access_log
  for select
  to authenticated
  using (public.is_system_admin());

drop policy if exists beneficiary_merge_history_admin_only on public.beneficiary_merge_history;
create policy beneficiary_merge_history_admin_only
  on public.beneficiary_merge_history
  for select
  to authenticated
  using (public.is_system_admin());

-- 8. Private Storage Bucket for National ID Images (T017 / T019 / F-01 / DEC-050)
-- CRITICAL: Bucket is PRIVATE and has INSERT policy ONLY for authenticated users.
-- ZERO SELECT, UPDATE, or DELETE policies exist for clients — preventing direct URL bypass
-- and enforcing server-side signed-URL issuance + explicit grant_id_view + access logging.

do $$
begin
  if exists (select 1 from information_schema.tables where table_schema = 'storage' and table_name = 'buckets') then
    insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
    values (
      'beneficiary-ids',
      'beneficiary-ids',
      false,
      5242880,
      array['image/jpeg', 'image/png', 'image/webp']
    )
    on conflict (id) do nothing;
  end if;
exception when insufficient_privilege then
  raise notice 'Skipping storage.buckets insert for beneficiary-ids due to privilege scope.';
end $$;

do $$
begin
  if exists (select 1 from information_schema.tables where table_schema = 'storage' and table_name = 'objects') then
    drop policy if exists beneficiary_ids_insert_member on storage.objects;
    create policy beneficiary_ids_insert_member
      on storage.objects
      for insert
      to authenticated
      with check (
        bucket_id = 'beneficiary-ids'
        and public.can_upload_beneficiary_id(name)
      );

    -- Explicitly ensure no client SELECT / UPDATE / DELETE policies exist on beneficiary-ids
    drop policy if exists beneficiary_ids_select_none on storage.objects;
  end if;
exception when insufficient_privilege then
  raise notice 'Skipping storage.objects policy for beneficiary-ids due to privilege scope.';
end $$;

commit;
