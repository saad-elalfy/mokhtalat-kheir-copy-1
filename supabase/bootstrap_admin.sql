-- =============================================================================
-- ONE-TIME TRUSTED INITIAL ADMIN BOOTSTRAP (Owner Run in Dev Supabase SQL Editor)
-- Instructions:
-- 1. Create the owner's account in Supabase Dashboard -> Authentication -> Users -> Invite/Add user.
-- 2. Copy that user's UUID (NEVER hardcode email/password in repo or client code!).
-- 3. Replace <INITIAL_ADMIN_USER_UUID> below and run ONCE on mokhtalat-kheir-dev.
-- 4. This script permanently locks admin_bootstrap_state (id = 1) so it cannot be re-claimed.
-- =============================================================================

do $$
declare
  v_admin_id uuid := '<INITIAL_ADMIN_USER_UUID>'::uuid;
begin
  if exists (select 1 from public.admin_bootstrap_state where id = 1) then
    raise exception 'Initial admin bootstrap has already been completed and locked.';
  end if;

  if not exists (select 1 from auth.users where id = v_admin_id) then
    raise exception 'Auth user % not found. Create the user in Supabase Auth first.', v_admin_id;
  end if;

  insert into public.user_profiles (id, full_name, email, status, is_system_admin)
  select u.id,
         coalesce(nullif(trim(u.raw_user_meta_data ->> 'full_name'), ''), 'مدير النظام'),
         coalesce(u.email, ''),
         'active',
         true
  from auth.users u
  where u.id = v_admin_id
  on conflict (id) do update set
    status = 'active',
    is_system_admin = true,
    deactivated_at = null,
    deactivated_by = null;

  insert into public.admin_bootstrap_state (id, admin_user_id)
  values (1, v_admin_id);

  insert into public.audit_log (actor_id, action, entity_type, entity_id, after_summary, reason)
  values (
    v_admin_id,
    'system.admin_bootstrapped',
    'user_profile',
    v_admin_id,
    jsonb_build_object('status', 'active', 'is_system_admin', true),
    'One-time owner bootstrap executed via Supabase SQL Editor'
  );
end $$;
