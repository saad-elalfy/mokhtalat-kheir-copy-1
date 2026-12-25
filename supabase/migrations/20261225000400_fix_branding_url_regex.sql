-- =============================================================================
-- Mokhtalat Kheir (MKMS) — Forward-Only Patch: Fix URL Regex Precedence in
-- public.set_app_branding_logo (Pre-Launch Enhancement 01)
-- =============================================================================

begin;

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

revoke all on function public.set_app_branding_logo(text, text, text, integer) from public, anon;
grant execute on function public.set_app_branding_logo(text, text, text, integer) to authenticated;

notify pgrst, 'reload schema';

commit;
