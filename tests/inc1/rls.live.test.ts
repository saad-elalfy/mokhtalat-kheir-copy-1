/**
 * Increment 01 LIVE Supabase Auth, Campaign Isolation & Negative RLS Test Harness (T007).
 *
 * Requires a NON-PRODUCTION dev Supabase project (mokhtalat-kheir-dev) with:
 *   - Migrations 20261224000100 & 20261224000200 applied
 *   - Synthetic test users seeded via supabase/seed.sql (NO real personal data!)
 *
 * Run locally with environment variables (never commit credentials to Git):
 *   VITE_SUPABASE_URL=... \
 *   VITE_SUPABASE_ANON_KEY=... \
 *   TEST_ADMIN_EMAIL=... TEST_ADMIN_PASSWORD=... \
 *   TEST_SUPERVISOR_EMAIL=... TEST_SUPERVISOR_PASSWORD=... \
 *   TEST_MEMBER_EMAIL=... TEST_MEMBER_PASSWORD=... \
 *   TEST_DEACTIVATED_EMAIL=... TEST_DEACTIVATED_PASSWORD=... \
 *   npx tsx tests/inc1/rls.live.test.ts
 */

import assert from 'node:assert/strict';
import { createClient } from '@supabase/supabase-js';

const url = process.env.VITE_SUPABASE_URL;
const anonKey = process.env.VITE_SUPABASE_ANON_KEY;
const adminEmail = process.env.TEST_ADMIN_EMAIL;
const adminPassword = process.env.TEST_ADMIN_PASSWORD;
const supEmail = process.env.TEST_SUPERVISOR_EMAIL;
const supPassword = process.env.TEST_SUPERVISOR_PASSWORD;
const memberEmail = process.env.TEST_MEMBER_EMAIL;
const memberPassword = process.env.TEST_MEMBER_PASSWORD;
const deactivatedEmail = process.env.TEST_DEACTIVATED_EMAIL;
const deactivatedPassword = process.env.TEST_DEACTIVATED_PASSWORD;

if (
  !url ||
  !anonKey ||
  !adminEmail ||
  !adminPassword ||
  !supEmail ||
  !supPassword ||
  !memberEmail ||
  !memberPassword ||
  !deactivatedEmail ||
  !deactivatedPassword
) {
  console.log(
    'BLOCKED: Live Supabase dev env vars or synthetic test credentials are not configured. Skipping live RLS/auth tests (no fake pass).'
  );
  process.exit(2);
}

function makeClient() {
  return createClient(url!, anonKey!, {
    auth: { autoRefreshToken: false, persistSession: false },
  });
}

async function run() {
  // 1. Anonymous denial (PM #1 / P10)
  const anon = makeClient();
  const anonCamps = await anon.from('campaigns').select('*');
  assert.ok(anonCamps.error || (anonCamps.data?.length ?? 0) === 0, 'Anon must not read campaigns');

  // 2. Admin sees both Campaign A & B, and audit_log (PM #7, #41)
  const admin = makeClient();
  const adminAuth = await admin.auth.signInWithPassword({ email: adminEmail!, password: adminPassword! });
  assert.equal(adminAuth.error, null, 'Synthetic admin sign-in failed');
  const adminCamps = await admin.from('campaigns').select('id, name');
  assert.equal(adminCamps.error, null);
  assert.ok((adminCamps.data?.length ?? 0) >= 2, 'Admin should see Campaign A and B');
  const adminAudit = await admin.from('audit_log').select('id').limit(5);
  assert.equal(adminAudit.error, null, 'Admin should read audit_log');

  // 3. Direct audit_log mutation blocked (PM #42)
  const auditDel = await admin.from('audit_log').delete().neq('id', '00000000-0000-0000-0000-000000000000');
  assert.ok(auditDel.error, 'Audit log delete must be denied even for Admin');

  // 4. Supervisor sees ONLY Campaign A, NOT Campaign B, NO audit_log, NO campaign creation (PM #5, #7, #41)
  const sup = makeClient();
  const supAuth = await sup.auth.signInWithPassword({ email: supEmail!, password: supPassword! });
  assert.equal(supAuth.error, null);
  const supCamps = await sup.from('campaigns').select('id, name');
  assert.equal(supCamps.data?.length, 1, 'Supervisor must only see assigned Campaign A');
  const supAudit = await sup.from('audit_log').select('id').limit(1);
  assert.equal(supAudit.data?.length ?? 0, 0, 'Supervisor must not read audit_log');
  const supCreate = await sup.rpc('create_campaign', {
    p_name: 'محاولة غير مصرحة',
    p_campaign_type: 'اختبار',
    p_start_date: '2026-04-01',
    p_status: 'draft',
  });
  assert.ok(supCreate.error, 'Supervisor must not create campaigns');

  // 5. Member sees ONLY Campaign A, cannot assign role or escalate (PM #2–#5, #41)
  const member = makeClient();
  const memAuth = await member.auth.signInWithPassword({ email: memberEmail!, password: memberPassword! });
  assert.equal(memAuth.error, null);
  const memCamps = await member.from('campaigns').select('id, name');
  assert.equal(memCamps.data?.length, 1, 'Member must only see assigned Campaign A');
  const memEsc = await member.rpc('update_member_profile', {
    p_user_id: memAuth.data.user!.id,
    p_full_name: 'تصعيد صلاحية',
    p_is_system_admin: true,
  });
  assert.ok(memEsc.error, 'Member must not self-escalate to system Admin');

  // 6. Deactivated user locked out from operational tables (FR-006)
  const deact = makeClient();
  const deactAuth = await deact.auth.signInWithPassword({
    email: deactivatedEmail!,
    password: deactivatedPassword!,
  });
  let deactUserId: string | null = null;
  if (!deactAuth.error) {
    deactUserId = deactAuth.data.user?.id ?? null;
    const deactCamps = await deact.from('campaigns').select('id');
    assert.equal(deactCamps.data?.length ?? 0, 0, 'Deactivated user must see zero campaigns');
  }

  // 7. M-01: Non-finite & negative opening balance amounts must be rejected before rounding/insert
  const campaignAId = adminCamps.data![0].id;
  for (const invalidAmount of ['NaN', 'Infinity', '-Infinity', -5]) {
    const res = await admin.rpc('record_opening_balance', {
      p_campaign_id: campaignAId,
      p_custodian_kind: 'treasury',
      p_custodian_user_id: null,
      p_amount_egp: invalidAmount,
      p_no_prior_custody_verified: false,
      p_source_reference: 'اختبار رفض قيمة غير صالحة',
    });
    assert.ok(res.error, `Expected record_opening_balance to reject ${invalidAmount}`);
  }

  // 8. M-02: Globally deactivated user cannot be assigned as an opening balance member custodian
  if (deactUserId) {
    const resDeactCustodian = await admin.rpc('record_opening_balance', {
      p_campaign_id: campaignAId,
      p_custodian_kind: 'member',
      p_custodian_user_id: deactUserId,
      p_amount_egp: 100,
      p_no_prior_custody_verified: false,
      p_source_reference: 'اختبار رفض عهدة لحساب معطل',
    });
    assert.ok(resDeactCustodian.error, 'Globally deactivated user must not hold a new opening balance');
  }

  console.log('PASS: All live Increment 01 RLS, campaign isolation, hardening, and privilege tests passed.');
}

run().catch((err) => {
  console.error('FAIL:', err);
  process.exit(1);
});
