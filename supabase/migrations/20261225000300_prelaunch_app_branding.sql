-- =============================================================================
-- Mokhtalat Kheir (MKMS) — Pre-Launch Enhancement 01: Dynamic App Branding
-- Forward-only migration: application-level branding settings, dedicated public
-- Storage bucket (separate from private beneficiary-ids / expense-receipts),
-- column-scoped public read for Login page, and System-Admin-only audited RPCs.
-- =============================================================================

begin;

-- 1. Singleton Application Branding Table (independent of campaigns)
create table if not exists public.app_branding_settings (
  id smallint primary key default 1 check (id = 1),
  arabic_name text not null default 'خير المختلط' check (char_length(trim(arabic_name)) between 2 and 80),
  english_name text not null default 'Mokhtalat Kheir' check (char_length(trim(english_name)) between 2 and 80),
  tagline text check (tagline is null or char_length(trim(tagline)) <= 120),
  logo_storage_path text check (
    logo_storage_path is null
    or logo_storage_path ~ '^logos/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\.(png|jpg|webp)$'
  ),
  logo_url text check (
    logo_url is null
    or (
      logo_url ~ '^https://[^[:space:]]+/storage/v1/object/public/app-branding/logos/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\.(png|jpg|webp)$'
    )
  ),
  logo_mime_type text check (
    logo_mime_type is null
    or logo_mime_type in ('image/png', 'image/jpeg', 'image/webp')
  ),
  logo_size_bytes integer check (
    logo_size_bytes is null
    or logo_size_bytes between 1 and 2097152
  ),
  updated_by uuid references public.user_profiles(id) on delete restrict,
  updated_at timestamptz not null default now(),
  constraint app_branding_logo_consistency check (
    (logo_storage_path is null and logo_url is null and logo_mime_type is null and logo_size_bytes is null)
    or (logo_storage_path is not null and logo_url is not null and logo_mime_type is not null and logo_size_bytes is not null)
  ),
  constraint app_branding_logo_mime_ext_match check (
    logo_storage_path is null
    or (logo_mime_type = 'image/png' and logo_storage_path like '%.png')
    or (logo_mime_type = 'image/jpeg' and logo_storage_path like '%.jpg')
    or (logo_mime_type = 'image/webp' and logo_storage_path like '%.webp')
  ),
  constraint app_branding_logo_url_matches_path check (
    logo_storage_path is null
    or logo_url like '%/storage/v1/object/public/app-branding/' || logo_storage_path
  )
);

-- Seed default singleton row without overwriting any existing customizations
insert into public.app_branding_settings (id, arabic_name, english_name, tagline)
values (1, 'خير المختلط', 'Mokhtalat Kheir', 'خيرنا في لمّتنا')
on conflict (id) do nothing;

drop trigger if exists trg_app_branding_settings_updated_at on public.app_branding_settings;
create trigger trg_app_branding_settings_updated_at
  before update on public.app_branding_settings
  for each row execute function public.set_updated_at();

-- 2. Row Level Security & Column-Scoped Public Read
-- Only explicitly approved non-sensitive fields are readable by anon/authenticated
-- (keeps anon RPC execute grants at 0 while allowing the Login page to load branding).
alter table public.app_branding_settings enable row level security;

revoke all on table public.app_branding_settings from public, anon, authenticated;

grant select (arabic_name, english_name, tagline, logo_url, updated_at)
  on table public.app_branding_settings to anon, authenticated;

drop policy if exists app_branding_public_select on public.app_branding_settings;
create policy app_branding_public_select
  on public.app_branding_settings
  for select
  to anon, authenticated
  using (id = 1);

-- 3. Dedicated Storage Bucket for Branding Assets
-- Completely separate from private beneficiary-ids and expense-receipts buckets.
-- ZERO direct client INSERT/UPDATE/DELETE policies on storage.objects for app-branding;
-- uploads and deletions run strictly through the manage-branding-logo Edge Function
-- with server-side magic-byte validation and active System Admin authorization.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'app-branding',
  'app-branding',
  true,
  2097152,
  array['image/png', 'image/jpeg', 'image/webp']::text[]
)
on conflict (id) do update
set
  public = true,
  file_size_limit = 2097152,
  allowed_mime_types = array['image/png', 'image/jpeg', 'image/webp']::text[];

-- Clean up any legacy write policies if re-run
drop policy if exists app_branding_objects_insert on storage.objects;
drop policy if exists app_branding_objects_update on storage.objects;
drop policy if exists app_branding_objects_delete on storage.objects;

-- 4. System-Admin-Only Audited RPCs (NO anon execute grants)

create or replace function public.get_app_branding_admin()
returns table (
  arabic_name text,
  english_name text,
  tagline text,
  logo_storage_path text,
  logo_url text,
  logo_mime_type text,
  logo_size_bytes integer,
  updated_by uuid,
  updated_at timestamptz
)
language plpgsql
stable
security definer
set search_path = public, pg_temp
as $$
begin
  if not public.is_system_admin() then
    raise exception 'غير مصرح لك بعرض إعدادات التطبيق. هذه الصلاحية لمدير النظام فقط.'
      using errcode = '42501';
  end if;

  return query
  select
    b.arabic_name,
    b.english_name,
    b.tagline,
    b.logo_storage_path,
    b.logo_url,
    b.logo_mime_type,
    b.logo_size_bytes,
    b.updated_by,
    b.updated_at
  from public.app_branding_settings b
  where b.id = 1;
end;
$$;

create or replace function public.update_app_branding(
  p_arabic_name text,
  p_english_name text,
  p_tagline text default null
)
returns table (
  arabic_name text,
  english_name text,
  tagline text,
  logo_url text,
  logo_mime_type text,
  logo_size_bytes integer,
  updated_at timestamptz
)
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_arabic text;
  v_english text;
  v_tagline text;
  v_before jsonb;
  v_after jsonb;
begin
  if not public.is_system_admin() then
    raise exception 'غير مصرح لك بتعديل إعدادات التطبيق. هذه الصلاحية لمدير النظام فقط.'
      using errcode = '42501';
  end if;

  v_arabic := trim(coalesce(p_arabic_name, ''));
  v_english := trim(coalesce(p_english_name, ''));
  v_tagline := nullif(trim(coalesce(p_tagline, '')), '');

  if char_length(v_arabic) < 2 or char_length(v_arabic) > 80 then
    raise exception 'اسم التطبيق بالعربية يجب أن يكون بين حرفين و80 حرفاً.'
      using errcode = '22023';
  end if;

  if char_length(v_english) < 2 or char_length(v_english) > 80 then
    raise exception 'اسم التطبيق بالإنجليزية يجب أن يكون بين حرفين و80 حرفاً.'
      using errcode = '22023';
  end if;

  if v_tagline is not null and char_length(v_tagline) > 120 then
    raise exception 'الشعار اللفظي يجب ألا يتجاوز 120 حرفاً.'
      using errcode = '22023';
  end if;

  select jsonb_build_object(
    'arabic_name', b.arabic_name,
    'english_name', b.english_name,
    'tagline', b.tagline
  )
  into v_before
  from public.app_branding_settings b
  where b.id = 1
  for update;

  update public.app_branding_settings b
  set
    arabic_name = v_arabic,
    english_name = v_english,
    tagline = v_tagline,
    updated_by = auth.uid()
  where b.id = 1;

  v_after := jsonb_build_object(
    'arabic_name', v_arabic,
    'english_name', v_english,
    'tagline', v_tagline
  );

  if v_before is distinct from v_after then
    perform public.write_audit_event(
      null,
      auth.uid(),
      'branding.updated',
      'app_branding',
      null,
      v_before,
      v_after,
      'تحديث اسم التطبيق أو الشعار اللفظي'
    );
  end if;

  return query
  select
    b.arabic_name,
    b.english_name,
    b.tagline,
    b.logo_url,
    b.logo_mime_type,
    b.logo_size_bytes,
    b.updated_at
  from public.app_branding_settings b
  where b.id = 1;
end;
$$;

create or replace function public.set_app_branding_logo(
  p_storage_path text,
  p_logo_url text,
  p_mime_type text,
  p_size_bytes integer
)
returns table (
  previous_storage_path text,
  arabic_name text,
  english_name text,
  tagline text,
  logo_url text,
  logo_mime_type text,
  logo_size_bytes integer,
  updated_at timestamptz
)
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_path text;
  v_url text;
  v_mime text;
  v_old_path text;
  v_before jsonb;
  v_after jsonb;
begin
  if not public.is_system_admin() then
    raise exception 'غير مصرح لك بتغيير شعار التطبيق. هذه الصلاحية لمدير النظام فقط.'
      using errcode = '42501';
  end if;

  v_path := trim(coalesce(p_storage_path, ''));
  v_url := trim(coalesce(p_logo_url, ''));
  v_mime := lower(trim(coalesce(p_mime_type, '')));

  if v_mime not in ('image/png', 'image/jpeg', 'image/webp') then
    raise exception 'صيغة الشعار غير مدعومة. المسموح فقط: PNG أو JPG أو WebP (يُمنع SVG أو الملفات التنفيذية).'
      using errcode = '22023';
  end if;

  if p_size_bytes is null or p_size_bytes < 1 or p_size_bytes > 2097152 then
    raise exception 'حجم الشعار يجب أن يكون بين 1 بايت و2 ميجابايت.'
      using errcode = '22023';
  end if;

  if v_path !~ '^logos/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\.(png|jpg|webp)$' then
    raise exception 'مسار تخزين الشعار غير صالح.'
      using errcode = '22023';
  end if;

  if not (
    (v_mime = 'image/png' and v_path like '%.png')
    or (v_mime = 'image/jpeg' and v_path like '%.jpg')
    or (v_mime = 'image/webp' and v_path like '%.webp')
  ) then
    raise exception 'امتداد ملف الشعار لا يطابق نوع المحتوى.'
      using errcode = '22023';
  end if;

  if v_url !~ ('^https://[^[:space:]]+/storage/v1/object/public/app-branding/' || replace(v_path, '.', '\.') || '$') then
    raise exception 'رابط الشعار غير صالح أو خارج حاوية هوية التطبيق.'
      using errcode = '22023';
  end if;

  select
    b.logo_storage_path,
    jsonb_build_object(
      'has_logo', b.logo_storage_path is not null,
      'logo_mime_type', b.logo_mime_type,
      'logo_size_bytes', b.logo_size_bytes
    )
  into v_old_path, v_before
  from public.app_branding_settings b
  where b.id = 1
  for update;

  update public.app_branding_settings b
  set
    logo_storage_path = v_path,
    logo_url = v_url,
    logo_mime_type = v_mime,
    logo_size_bytes = p_size_bytes,
    updated_by = auth.uid()
  where b.id = 1;

  v_after := jsonb_build_object(
    'has_logo', true,
    'logo_mime_type', v_mime,
    'logo_size_bytes', p_size_bytes
  );

  perform public.write_audit_event(
    null,
    auth.uid(),
    'branding.logo_updated',
    'app_branding',
    null,
    v_before,
    v_after,
    case when v_old_path is null then 'رفع شعار التطبيق' else 'استبدال شعار التطبيق' end
  );

  return query
  select
    v_old_path,
    b.arabic_name,
    b.english_name,
    b.tagline,
    b.logo_url,
    b.logo_mime_type,
    b.logo_size_bytes,
    b.updated_at
  from public.app_branding_settings b
  where b.id = 1;
end;
$$;

create or replace function public.remove_app_branding_logo()
returns table (
  previous_storage_path text,
  arabic_name text,
  english_name text,
  tagline text,
  logo_url text,
  logo_mime_type text,
  logo_size_bytes integer,
  updated_at timestamptz
)
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_old_path text;
  v_before jsonb;
begin
  if not public.is_system_admin() then
    raise exception 'غير مصرح لك بإزالة شعار التطبيق. هذه الصلاحية لمدير النظام فقط.'
      using errcode = '42501';
  end if;

  select
    b.logo_storage_path,
    jsonb_build_object(
      'has_logo', b.logo_storage_path is not null,
      'logo_mime_type', b.logo_mime_type,
      'logo_size_bytes', b.logo_size_bytes
    )
  into v_old_path, v_before
  from public.app_branding_settings b
  where b.id = 1
  for update;

  update public.app_branding_settings b
  set
    logo_storage_path = null,
    logo_url = null,
    logo_mime_type = null,
    logo_size_bytes = null,
    updated_by = auth.uid()
  where b.id = 1;

  if v_old_path is not null then
    perform public.write_audit_event(
      null,
      auth.uid(),
      'branding.logo_removed',
      'app_branding',
      null,
      v_before,
      jsonb_build_object('has_logo', false, 'logo_mime_type', null, 'logo_size_bytes', null),
      'إزالة شعار التطبيق والعودة للشعار الافتراضي'
    );
  end if;

  return query
  select
    v_old_path,
    b.arabic_name,
    b.english_name,
    b.tagline,
    b.logo_url,
    b.logo_mime_type,
    b.logo_size_bytes,
    b.updated_at
  from public.app_branding_settings b
  where b.id = 1;
end;
$$;

revoke all on function public.get_app_branding_admin() from public, anon;
revoke all on function public.update_app_branding(text, text, text) from public, anon;
revoke all on function public.set_app_branding_logo(text, text, text, integer) from public, anon;
revoke all on function public.remove_app_branding_logo() from public, anon;

grant execute on function public.get_app_branding_admin() to authenticated;
grant execute on function public.update_app_branding(text, text, text) to authenticated;
grant execute on function public.set_app_branding_logo(text, text, text, integer) to authenticated;
grant execute on function public.remove_app_branding_logo() to authenticated;

notify pgrst, 'reload schema';

commit;
