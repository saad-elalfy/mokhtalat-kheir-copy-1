-- =============================================================================
-- Mokhtalat Kheir (MKMS) — SYNTHETIC Dev Seed Fixture (T007)
-- ZERO real personal data, ZERO real national IDs, ZERO passwords.
-- Run ONLY on NON-PRODUCTION dev database (mokhtalat-kheir-dev) AFTER:
--   1. Migrations 20261224000100 & 20261224000200 applied.
--   2. Synthetic test accounts created in Supabase Auth Dashboard:
--        admin-test@example.invalid
--        supervisor-test@example.invalid
--        member-test@example.invalid
--        deactivated-test@example.invalid
--   3. Replace the 4 placeholder UUIDs below before running.
-- =============================================================================

do $$
declare
  v_admin uuid := '<SYNTH_ADMIN_UUID>'::uuid;
  v_supervisor uuid := '<SYNTH_SUPERVISOR_UUID>'::uuid;
  v_member uuid := '<SYNTH_MEMBER_UUID>'::uuid;
  v_deactivated uuid := '<SYNTH_DEACTIVATED_UUID>'::uuid;
  v_camp_a uuid;
  v_camp_b uuid;
begin
  -- Activate synthetic accounts (deactivated user stays deactivated!)
  update public.user_profiles set full_name = 'مدير تجريبي', status = 'active', is_system_admin = true where id = v_admin;
  update public.user_profiles set full_name = 'مشرف تجريبي', status = 'active', is_system_admin = false where id = v_supervisor;
  update public.user_profiles set full_name = 'عضو تجريبي', status = 'active', is_system_admin = false where id = v_member;
  update public.user_profiles set full_name = 'حساب معطل تجريبي', status = 'deactivated', is_system_admin = false, deactivated_at = now(), deactivated_by = v_admin where id = v_deactivated;

  -- Synthetic Campaign A (Active) — all 3 active synthetic roles assigned
  insert into public.campaigns (name, campaign_type, description, start_date, status, created_by)
  values ('حملة رمضان التجريبية (أ)', 'حملة شنط رمضان', 'بيانات تجريبية وهمية فقط لاختبار التأسيس', date '2026-02-01', 'active', v_admin)
  on conflict (lower(trim(name)), start_date) do update set status = 'active'
  returning id into v_camp_a;

  -- Synthetic Campaign B (Draft) — Admin ONLY (tests cross-campaign RLS denial for S & M!)
  insert into public.campaigns (name, campaign_type, description, start_date, status, created_by)
  values ('حملة معزولة تجريبية (ب)', 'حملة مساعدات عامة', 'مخصصة لاختبار عزل الحملات فقط', date '2026-03-01', 'draft', v_admin)
  on conflict (lower(trim(name)), start_date) do update set status = 'draft'
  returning id into v_camp_b;

  insert into public.campaign_memberships (campaign_id, user_id, role, is_active, assigned_by)
  values
    (v_camp_a, v_admin, 'admin', true, v_admin),
    (v_camp_a, v_supervisor, 'supervisor', true, v_admin),
    (v_camp_a, v_member, 'member', true, v_admin),
    (v_camp_b, v_admin, 'admin', true, v_admin)
  on conflict (campaign_id, user_id) do nothing;
end $$;
