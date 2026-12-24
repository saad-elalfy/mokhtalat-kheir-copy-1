import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {
  formatCairoDateTime,
  formatEgp,
  normalizeDigits,
  roundHalfUp2,
  sanitizeDecimalInput,
} from '../../src/lib/normalize.ts';
import { validateClientEnv } from '../../src/lib/env.ts';
import {
  createCampaignSchema,
  membershipSchema,
  openingBalanceSchema,
} from '../../src/lib/validation.ts';

function fakeJwt(role: string): string {
  const header = Buffer.from(JSON.stringify({ alg: 'HS256', typ: 'JWT' })).toString('base64url');
  const payload = Buffer.from(JSON.stringify({ role, iss: 'supabase' })).toString('base64url');
  return `${header}.${payload}.signatureplaceholder`;
}

describe('Increment 01 — Normalization & Money Formatting (XCT-03 / P03 / P04)', () => {
  it('normalizes Arabic-Indic and Eastern-Arabic digits to Western digits', () => {
    assert.equal(normalizeDigits('٠١٢٣٤٥٦٧٨٩'), '0123456789');
    assert.equal(normalizeDigits('۰۱۲۳۴۵۶۷۸۹'), '0123456789');
    assert.equal(normalizeDigits('١٬٥٠٠٫٧٥'), '1500.75');
  });

  it('preserves empty string on editable numeric inputs (never initializes with 0)', () => {
    assert.equal(sanitizeDecimalInput(''), '');
    assert.equal(sanitizeDecimalInput('   '), '');
    assert.equal(sanitizeDecimalInput('١٢٣٫٤٥'), '123.45');
    assert.equal(sanitizeDecimalInput('12.3.4'), '12.34');
  });

  it('applies exact ROUND_HALF_UP to 2 decimals without floating-point drift', () => {
    assert.equal(roundHalfUp2('10.005'), '10.01');
    assert.equal(roundHalfUp2('10.004'), '10.00');
    assert.equal(roundHalfUp2('١٠٠٫٢٣٥'), '100.24');
    assert.equal(roundHalfUp2('0'), '0.00');
    assert.equal(roundHalfUp2('-0.001'), '0.00');
    assert.equal(formatEgp('7500'), '7,500.00 ج.م');
    assert.equal(formatEgp('10.005'), '10.01 ج.م');
  });

  it('formats UTC timestamps safely in Africa/Cairo timezone', () => {
    const formatted = formatCairoDateTime('2026-02-15T10:30:00Z');
    assert.ok(formatted.includes('2026') && formatted !== '—');
    assert.equal(formatCairoDateTime(null), '—');
  });
});

describe('Increment 01 — Environment Guardrails (T001 / P10)', () => {
  it('fails closed when Supabase variables are unset', () => {
    const res = validateClientEnv({});
    assert.equal(res.configured, false);
    assert.equal(res.supabaseUrl, null);
    assert.equal(res.supabaseAnonKey, null);
    assert.ok(res.issues.length > 0);
  });

  it('rejects service_role JWTs and sb_secret_ keys in VITE_ variables', () => {
    const resJwt = validateClientEnv({
      VITE_SUPABASE_URL: 'https://example-dev.supabase.co',
      VITE_SUPABASE_ANON_KEY: fakeJwt('service_role'),
    });
    assert.equal(resJwt.configured, false);
    assert.ok(resJwt.issues.some((m) => m.includes('service_role')));

    const resSecret = validateClientEnv({
      VITE_SUPABASE_URL: 'https://example-dev.supabase.co',
      VITE_SUPABASE_ANON_KEY: 'sb_secret_placeholder_1234567890',
    });
    assert.equal(resSecret.configured, false);
    assert.ok(resSecret.issues.some((m) => m.includes('sb_secret_')));
  });

  it('accepts valid HTTPS URL and anon key', () => {
    const res = validateClientEnv({
      VITE_SUPABASE_URL: 'https://example-dev.supabase.co/',
      VITE_SUPABASE_ANON_KEY: fakeJwt('anon'),
    });
    assert.equal(res.configured, true);
    assert.equal(res.supabaseUrl, 'https://example-dev.supabase.co');
  });
});

describe('Increment 01 — Zod Validation Invariants (OQ-09 / PM #4 / FR-007)', () => {
  const validCampaignId = '11111111-1111-4111-8111-111111111111';
  const validUserId = '22222222-2222-4222-8222-222222222222';

  it('rejects campaign end_date earlier than start_date', () => {
    const res = createCampaignSchema.safeParse({
      name: 'حملة تجريبية',
      campaign_type: 'حملة شنط رمضان',
      start_date: '2026-03-10',
      end_date: '2026-03-01',
      status: 'draft',
    });
    assert.equal(res.success, false);
  });

  it('enforces OQ-09 opening balance rules (zero only if verified no prior custody; >0 requires source)', () => {
    assert.equal(
      openingBalanceSchema.safeParse({
        campaign_id: validCampaignId,
        custodian_kind: 'treasury',
        amount_raw: '0',
        no_prior_custody_verified: false,
      }).success,
      false
    );

    assert.equal(
      openingBalanceSchema.safeParse({
        campaign_id: validCampaignId,
        custodian_kind: 'treasury',
        amount_raw: '0',
        no_prior_custody_verified: true,
      }).success,
      true
    );

    assert.equal(
      openingBalanceSchema.safeParse({
        campaign_id: validCampaignId,
        custodian_kind: 'treasury',
        amount_raw: '500',
        no_prior_custody_verified: false,
        source_reference: '',
      }).success,
      false
    );

    assert.equal(
      openingBalanceSchema.safeParse({
        campaign_id: validCampaignId,
        custodian_kind: 'treasury',
        amount_raw: '٥٠٠٫٥٠',
        no_prior_custody_verified: false,
        source_reference: 'محضر جرد تجريبي',
      }).success,
      true
    );
  });

  it('rejects NaN, Infinity, -Infinity, and negative monetary inputs in openingBalanceSchema (M-01)', () => {
    assert.equal(roundHalfUp2('NaN'), null);
    assert.equal(roundHalfUp2('Infinity'), null);
    assert.equal(roundHalfUp2('-Infinity'), null);

    for (const badAmount of ['NaN', 'Infinity', '-Infinity', '-10', 'abc']) {
      assert.equal(
        openingBalanceSchema.safeParse({
          campaign_id: validCampaignId,
          custodian_kind: 'treasury',
          amount_raw: badAmount,
          no_prior_custody_verified: false,
          source_reference: 'محضر جرد تجريبي',
        }).success,
        false,
        `Expected openingBalanceSchema to reject ${badAmount}`
      );
    }
  });

  it('blocks sensitive explicit grants on member role (permission-matrix.md)', () => {
    const res = membershipSchema.safeParse({
      campaign_id: validCampaignId,
      user_id: validUserId,
      role: 'member',
      is_active: true,
      grant_id_view: true,
      grant_treasury_custodian: false,
      grant_reimburse_payer: false,
      grant_bag_prep: false,
      grant_cross_campaign_aid_history: false,
      grant_pii_export: false,
    });
    assert.equal(res.success, false);
  });
});

describe('Increment 01 — Static Security & SQL Invariant Checks (P06 / P08 / P10 / OQ-11)', () => {
  const root = process.cwd();
  const mig1 = fs.readFileSync(
    path.join(root, 'supabase/migrations/20261224000100_inc1_foundation.sql'),
    'utf8'
  );
  const mig2 = fs.readFileSync(
    path.join(root, 'supabase/migrations/20261224000200_inc1_rpcs.sql'),
    'utf8'
  );

  it('wraps each migration in explicit BEGIN/COMMIT transaction boundaries (M-03)', () => {
    for (const [name, sql] of [
      ['000100_inc1_foundation.sql', mig1],
      ['000200_inc1_rpcs.sql', mig2],
    ] as const) {
      assert.match(sql, /\nbegin;\s*\n/i, `Missing BEGIN in ${name}`);
      assert.match(sql.trimEnd(), /commit;$/i, `Missing trailing COMMIT; in ${name}`);
      const dollarCount = (sql.match(/\$\$/g) ?? []).length;
      assert.equal(dollarCount % 2, 0, `Unbalanced $$ delimiter in ${name}`);
    }
  });

  it('enables RLS on every Increment 01 table and revokes direct client writes', () => {
    for (const table of [
      'user_profiles',
      'admin_bootstrap_state',
      'campaigns',
      'campaign_memberships',
      'opening_balances',
      'audit_log',
    ]) {
      assert.ok(
        mig1.includes(`alter table public.${table} enable row level security;`),
        `Missing RLS enable for ${table}`
      );
      assert.ok(
        mig1.includes(`revoke all on table public.${table} from public, anon, authenticated;`),
        `Missing direct write revoke for ${table}`
      );
    }
  });

  it('rejects NaN and non-finite amounts at both DB constraint and RPC levels (M-01)', () => {
    assert.ok(mig1.includes("amount_egp <> 'NaN'::numeric"));
    assert.ok(mig1.includes("amount_egp < 'Infinity'::numeric"));
    assert.ok(mig1.includes("amount_egp > '-Infinity'::numeric"));
    assert.ok(mig2.includes("p_amount_egp = 'NaN'::numeric"));
    assert.ok(mig2.includes("p_amount_egp = 'Infinity'::numeric"));
    assert.ok(mig2.includes("p_amount_egp = '-Infinity'::numeric"));
    assert.ok(mig2.includes('p_amount_egp > 999999999999.99'));
    // Pre-rounding validation must appear BEFORE round(p_amount_egp, 2)
    assert.ok(
      mig2.indexOf("p_amount_egp = 'NaN'::numeric") < mig2.indexOf('round(p_amount_egp, 2)'),
      'Non-finite check must execute before round()'
    );
  });

  it('enforces opening-balance uniqueness including NULL treasury custodian & archival lock', () => {
    assert.ok(mig1.includes('idx_opening_balances_unique_treasury'));
    assert.ok(mig1.includes("where custodian_kind = 'treasury' and custodian_user_id is null;"));
    assert.ok(mig1.includes('idx_opening_balances_unique_member'));
    assert.ok(mig1.includes("where custodian_kind = 'member' and custodian_user_id is not null;"));
    assert.ok(mig2.includes('select * into v_campaign from public.campaigns where id = p_campaign_id for update;'));
    assert.ok(mig2.includes('when unique_violation then'));
  });

  it('requires active global profile and active campaign membership for member custodian (M-02)', () => {
    assert.ok(mig2.includes("where p.id = p_custodian_user_id\n      and p.status = 'active'\n    for share;"));
    assert.ok(mig2.includes("where m.campaign_id = p_campaign_id\n      and m.user_id = p_custodian_user_id\n      and m.is_active = true\n    for share;"));
  });

  it('hardens admin deactivation race, archived campaign memberships, and trigger revokes (L-01 / L-03)', () => {
    assert.ok(mig2.includes("pg_advisory_xact_lock(hashtext('mkms_system_admin_guard'))"));
    assert.ok(mig2.includes("select * into v_campaign from public.campaigns where id = p_campaign_id for share;"));
    assert.ok(mig2.includes("if v_campaign.status = 'archived' then"));
    for (const fn of [
      'set_updated_at()',
      'prevent_audit_log_mutation()',
      'prevent_opening_balance_mutation()',
      'handle_new_auth_user()',
    ]) {
      assert.ok(
        mig1.includes(`revoke all on function public.${fn} from public, anon, authenticated;`),
        `Missing trigger execute revoke for ${fn}`
      );
    }
  });

  it('keeps audit_log strictly append-only (PM #42) and locks every RPC to authenticated callers', () => {
    assert.ok(mig1.includes('trg_audit_log_immutable'));
    assert.ok(mig1.includes('prevent_audit_log_mutation'));
    assert.ok(mig1.includes('set search_path = public, pg_temp'));
    for (const rpcSig of [
      'public.create_campaign(text, text, text, text, date, date, public.campaign_status)',
      'public.update_campaign_status_inc1(uuid, public.campaign_status, text)',
      'public.record_opening_balance(uuid, public.custodian_kind, uuid, numeric, boolean, text, text)',
      'public.update_member_profile(uuid, text, text, public.user_status, boolean, text)',
      'public.upsert_campaign_membership(uuid, uuid, public.campaign_role, boolean, boolean, boolean, boolean, boolean, boolean, boolean, text)',
    ]) {
      assert.ok(mig2.includes(`revoke all on function ${rpcSig} from public, anon;`));
      assert.ok(mig2.includes(`grant execute on function ${rpcSig} to authenticated;`));
    }
  });

  it('contains zero @google/genai usage and zero service_role literals inside src/', () => {
    const srcFiles: string[] = [];
    const walk = (dir: string) => {
      for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
        const full = path.join(dir, entry.name);
        if (entry.isDirectory()) walk(full);
        else if (/\.(ts|tsx|css)$/.test(entry.name)) srcFiles.push(full);
      }
    };
    walk(path.join(root, 'src'));

    for (const file of srcFiles) {
      const content = fs.readFileSync(file, 'utf8');
      assert.ok(!content.includes('@google/genai'), `Forbidden @google/genai import in ${file}`);
      assert.ok(!/dangerouslySetInnerHTML/.test(content), `Unsafe HTML sink in ${file}`);
      assert.ok(!/sb_secret_[A-Za-z0-9_-]{8,}/.test(content), `Hardcoded secret key in ${file}`);
      assert.ok(!/eyJ[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}/.test(content), `Hardcoded JWT token in ${file}`);
      assert.ok(!/جمعية خيرية مسجلة|registered charity/i.test(content), `Forbidden legal claim in ${file}`);
    }
  });
});
