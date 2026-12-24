import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {
  canClientOfferCrossCampaignHistory,
  canClientOfferIdView,
  isValidEgyptianNationalId,
  maskNationalId,
  normalizeArabicMatchText,
  normalizeNationalId,
  validateIdImageMeta,
} from '../../src/lib/beneficiary.ts';
import { beneficiaryMergeSchema, beneficiarySchema } from '../../src/lib/validation.ts';

const CAMP_ID = '11111111-1111-4111-8111-111111111111';
const BEN_A = '22222222-2222-4222-8222-222222222222';
const BEN_B = '33333333-3333-4333-8333-333333333333';

describe('Increment 03 — National ID Normalization, Masking & Validation (MOD-06)', () => {
  it('normalizes Arabic-Indic and Eastern-Arabic digits before matching', () => {
    assert.equal(normalizeNationalId('٢٩٠٠١٠١-١٢٣٤٥٦٧'), '29001011234567');
    assert.equal(normalizeNationalId('۲۹۰۰۱۰۱۱۱۲۳۴۵۶'), '29001011123456');
    assert.equal(isValidEgyptianNationalId('٢٩٠٠١٠١١٢٣٤٥٦٧'), true);
    assert.equal(isValidEgyptianNationalId('12345'), false);
    assert.equal(isValidEgyptianNationalId(''), true); // Optional
  });

  it('masks national IDs showing at most the last 4 digits', () => {
    const masked = maskNationalId('29001011234567');
    assert.ok(masked.endsWith('4567'));
    assert.ok(!masked.includes('2900101'));
    assert.equal(maskNationalId(null), 'غير مسجل');
  });

  it('normalizes Arabic text for duplicate candidate matching', () => {
    assert.equal(normalizeArabicMatchText('أحمدِ إبراهـيم  محمد'), 'احمد ابراهيم محمد');
    assert.equal(normalizeArabicMatchText('فاطمةُ عيسى'), 'فاطمه عيسي');
  });

  it('validates beneficiary form and allows optional national ID / shared phone', () => {
    const ok = beneficiarySchema.safeParse({
      campaign_id: CAMP_ID,
      full_name: 'حالة تجريبية',
      phone: '01000000001',
      national_id_raw: '',
    });
    assert.equal(ok.success, true);

    const badId = beneficiarySchema.safeParse({
      campaign_id: CAMP_ID,
      full_name: 'حالة تجريبية',
      national_id_raw: '2900101',
    });
    assert.equal(badId.success, false);
  });

  it('blocks self-merge and short reasons in merge validation schema', () => {
    assert.equal(
      beneficiaryMergeSchema.safeParse({
        source_id: BEN_A,
        target_id: BEN_A,
        reason: 'سبب كافي للتجربة',
      }).success,
      false
    );
    assert.equal(
      beneficiaryMergeSchema.safeParse({
        source_id: BEN_A,
        target_id: BEN_B,
        reason: 'تم',
      }).success,
      false
    );
    assert.equal(
      beneficiaryMergeSchema.safeParse({
        source_id: BEN_A,
        target_id: BEN_B,
        reason: 'نفس الحالة بعد التحقق الميداني',
      }).success,
      true
    );
  });
});

describe('Increment 03 — Upload vs. View Separation & File Guardrails (OQ-05 / OQ-33 / PM #22–#24)', () => {
  it('never offers ID view or cross-campaign history to team members', () => {
    assert.equal(canClientOfferIdView(false, false, 'member', true), false);
    assert.equal(canClientOfferIdView(false, false, 'supervisor', false), false);
    assert.equal(canClientOfferIdView(false, false, 'supervisor', true), true);
    assert.equal(canClientOfferIdView(false, true, 'admin', false), true);

    assert.equal(canClientOfferCrossCampaignHistory(false, false, 'member', true), false);
    assert.equal(canClientOfferCrossCampaignHistory(false, false, 'supervisor', false), false);
    assert.equal(canClientOfferCrossCampaignHistory(false, false, 'supervisor', true), true);
    assert.equal(canClientOfferCrossCampaignHistory(true, false, null, false), true);
  });

  it('rejects unsupported MIME types and oversized ID images', () => {
    assert.equal(validateIdImageMeta({ type: 'image/jpeg', size: 1024 }), null);
    assert.equal(validateIdImageMeta({ type: 'application/pdf', size: 1024 }) !== null, true);
    assert.equal(validateIdImageMeta({ type: 'image/png', size: 6 * 1024 * 1024 }) !== null, true);
    assert.equal(validateIdImageMeta({ type: 'image/webp', size: 0 }) !== null, true);
  });
});

describe('Increment 03 — Static Security Contracts (Migrations & Edge Function)', () => {
  const schemaSql = fs.readFileSync(
    path.resolve('supabase/migrations/20261224000500_inc3_beneficiaries_schema.sql'),
    'utf8'
  );
  const rpcSql = fs.readFileSync(
    path.resolve('supabase/migrations/20261224000600_inc3_beneficiaries_rpcs.sql'),
    'utf8'
  );
  const edgeFn = fs.readFileSync(
    path.resolve('supabase/functions/sign-beneficiary-id/index.ts'),
    'utf8'
  );
  const clientStorage = fs.readFileSync(
    path.resolve('src/features/beneficiaries/idDocumentStorage.ts'),
    'utf8'
  );

  it('enforces private beneficiary-ids bucket with NO client SELECT/DELETE policy', () => {
    assert.match(schemaSql, /'beneficiary-ids',\s*'beneficiary-ids',\s*false,/);
    assert.match(schemaSql, /for insert\s+to authenticated/i);
    assert.doesNotMatch(schemaSql, /create policy\s+beneficiary_ids_select\b/i);
    assert.doesNotMatch(schemaSql, /bucket_id\s*=\s*'beneficiary-ids'[\s\S]{0,100}for delete/i);
  });

  it('keeps national_id unique when non-null & unmerged, and locks direct table SELECT', () => {
    assert.match(schemaSql, /idx_beneficiaries_national_id_unique_active/);
    assert.match(schemaSql, /where national_id_normalized is not null and merged_into_id is null/i);
    assert.match(schemaSql, /revoke all on table public\.beneficiaries from public, anon, authenticated/i);
    assert.match(schemaSql, /revoke all on table public\.beneficiary_id_documents from public, anon, authenticated/i);
    assert.match(schemaSql, /deferred_oq06/);
  });

  it('blocks conflicting national IDs in merge_beneficiaries and enforces campaign scope on ID view', () => {
    assert.match(rpcSql, /v_src\.national_id_normalized <> v_tgt\.national_id_normalized/);
    assert.match(rpcSql, /using errcode = '23514'/);
    assert.match(rpcSql, /id_view_denied/);
    assert.match(rpcSql, /id_view_authorized/);
    assert.match(rpcSql, /Beneficiary not scoped to requested campaign/);
  });

  it('routes signed URL issuance strictly through Edge Function with caller JWT check', () => {
    const codeOnly = clientStorage.replace(/\/\*[\s\S]*?\*\//g, '').replace(/\/\/.*$/gm, '');
    assert.doesNotMatch(codeOnly, /\.createSignedUrl\(/);
    assert.match(codeOnly, /functions\.invoke\('sign-beneficiary-id'/);
    assert.match(edgeFn, /authorize_beneficiary_id_view_info/);
    assert.match(edgeFn, /SIGNED_URL_TTL_SECONDS = 60/);
    assert.doesNotMatch(edgeFn, /'Access-Control-Allow-Origin': '\*'/);
  });

  it('contains zero @google/genai usage inside beneficiary modules', () => {
    const benDir = path.resolve('src/features/beneficiaries');
    for (const file of fs.readdirSync(benDir)) {
      const content = fs.readFileSync(path.join(benDir, file), 'utf8');
      assert.doesNotMatch(content, /@google\/genai/);
    }
  });
});
