import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {
  addEgp,
  compareEgp,
  multiplyQtyUnitPriceEgp,
  parseEgpToCents,
  subtractEgp,
} from '../../src/lib/money.ts';
import { donationSchema, expenseSchema, reversalSchema, transferSchema } from '../../src/lib/validation.ts';

const CAMP_ID = '11111111-1111-4111-8111-111111111111';
const USER_A = '22222222-2222-4222-8222-222222222222';
const USER_B = '33333333-3333-4333-8333-333333333333';

describe('Increment 02 — Exact Fixed-Precision EGP Math (P04 / OQ-36)', () => {
  it('avoids floating-point drift on decimal addition and subtraction', () => {
    assert.equal(addEgp('0.1', '0.2'), '0.30');
    assert.equal(subtractEgp('1000.00', '333.33'), '666.67');
    assert.equal(compareEgp('100.00', '100.005'), -1);
  });

  it('retains qty x unit_price precision prior to ROUND_HALF_UP (OQ-36)', () => {
    assert.equal(multiplyQtyUnitPriceEgp('3', '33.335'), '100.01');
    assert.equal(multiplyQtyUnitPriceEgp('2.5', '10.004'), '25.01');
    assert.equal(multiplyQtyUnitPriceEgp('١٠', '٥٠٫١٢٥'), '501.25');
    assert.equal(multiplyQtyUnitPriceEgp('0.333', '10.005'), '3.33');
  });

  it('rejects non-finite and invalid monetary inputs', () => {
    assert.equal(parseEgpToCents('NaN'), null);
    assert.equal(parseEgpToCents('Infinity'), null);
    assert.equal(parseEgpToCents('-Infinity'), null);
    assert.equal(parseEgpToCents('abc'), null);
  });
});

describe('Increment 02 — Financial Validation Schemas (MOD-03–05)', () => {
  it('separates cash and in-kind donation validation rules', () => {
    assert.equal(
      donationSchema.safeParse({
        campaign_id: CAMP_ID,
        donation_kind: 'cash',
        donation_date: '2026-03-01',
        collector_user_id: USER_A,
        custodian_kind: 'member',
        custodian_user_id: USER_A,
        amount_raw: '0',
        is_anonymous: false,
      }).success,
      false
    );

    assert.equal(
      donationSchema.safeParse({
        campaign_id: CAMP_ID,
        donation_kind: 'in_kind',
        donation_date: '2026-03-01',
        collector_user_id: USER_A,
        custodian_kind: 'treasury',
        item_name: 'أرز أبيض',
        quantity_raw: '25',
        unit_of_measure: 'كجم',
        estimated_value_raw: '750',
        is_anonymous: true,
      }).success,
      true
    );
  });

  it('enforces explicit mixed-payment split sum (OQ-24)', () => {
    // 1000 + 400 != 1500 -> rejected
    assert.equal(
      expenseSchema.safeParse({
        campaign_id: CAMP_ID,
        category: 'مشتريات غذائية',
        description: 'شراء زيت',
        expense_date: '2026-03-01',
        purchaser_user_id: USER_A,
        funding_mode: 'mixed',
        payment_custodian_kind: 'member',
        payment_custodian_user_id: USER_A,
        total_raw: '1500',
        campaign_funded_raw: '1000',
        personal_funded_raw: '400',
      }).success,
      false
    );

    // 1000 + 500 == 1500 -> accepted
    assert.equal(
      expenseSchema.safeParse({
        campaign_id: CAMP_ID,
        category: 'مشتريات غذائية',
        description: 'شراء زيت',
        expense_date: '2026-03-01',
        purchaser_user_id: USER_A,
        funding_mode: 'mixed',
        payment_custodian_kind: 'member',
        payment_custodian_user_id: USER_A,
        total_raw: '1500',
        campaign_funded_raw: '1000',
        personal_funded_raw: '500',
      }).success,
      true
    );
  });

  it('blocks self-transfer and insufficient-custody transfers', () => {
    assert.equal(
      transferSchema.safeParse({
        campaign_id: CAMP_ID,
        from_custodian_kind: 'member',
        from_custodian_user_id: USER_A,
        to_custodian_kind: 'member',
        to_custodian_user_id: USER_A,
        amount_raw: '100',
        transfer_date: '2026-03-01',
        available_egp: '500.00',
      }).success,
      false
    );

    assert.equal(
      transferSchema.safeParse({
        campaign_id: CAMP_ID,
        from_custodian_kind: 'member',
        from_custodian_user_id: USER_A,
        to_custodian_kind: 'member',
        to_custodian_user_id: USER_B,
        amount_raw: '600',
        transfer_date: '2026-03-01',
        available_egp: '500.00',
      }).success,
      false
    );
  });

  it('requires documented reason for Admin reversals', () => {
    assert.equal(reversalSchema.safeParse({ reason: 'خطأ' }).success, false);
    assert.equal(reversalSchema.safeParse({ reason: 'خطأ في الإدخال تم التحقق منه' }).success, true);
  });
});

describe('Increment 02 — Static SQL, RLS & Financial Integrity Invariants', () => {
  const root = process.cwd();
  const schemaSql = fs.readFileSync(
    path.join(root, 'supabase/migrations/20261224000300_inc2_financial_schema.sql'),
    'utf8'
  );
  const rpcSql = fs.readFileSync(
    path.join(root, 'supabase/migrations/20261224000400_inc2_financial_rpcs.sql'),
    'utf8'
  );

  it('wraps both Increment 02 migrations in BEGIN/COMMIT with balanced $$ delimiters', () => {
    for (const [name, sql] of [
      ['000300_inc2_financial_schema.sql', schemaSql],
      ['000400_inc2_financial_rpcs.sql', rpcSql],
    ] as const) {
      assert.match(sql, /\nbegin;\s*\n/i, `Missing BEGIN in ${name}`);
      assert.match(sql.trimEnd(), /commit;$/i, `Missing trailing COMMIT; in ${name}`);
      assert.equal((sql.match(/\$\$/g) ?? []).length % 2, 0, `Unbalanced $$ in ${name}`);
    }
  });

  it('enables RLS and revokes direct client writes on all 9 Increment 02 tables', () => {
    for (const table of [
      'donations',
      'expenses',
      'expense_review_events',
      'reimbursement_obligations',
      'reimbursement_settlements',
      'reimbursement_allocations',
      'internal_transfers',
      'campaign_carryovers',
      'campaign_closure_snapshots',
    ]) {
      assert.ok(schemaSql.includes(`alter table public.${table} enable row level security;`));
      assert.ok(schemaSql.includes(`revoke all on table public.${table} from public, anon, authenticated;`));
    }
  });

  it('enforces self-review prohibition, Admin-only reversal, disputed transfer reservation, and private receipts', () => {
    assert.ok(rpcSql.includes('if v_exp.recorded_by = v_actor then'));
    assert.ok(rpcSql.includes("when v_tr.handover_claimed then 'disputed_reserved'"));
    assert.ok(rpcSql.includes("if v_exp.review_status <> 'reviewed' then"));
    assert.ok(schemaSql.includes("bucket_id = 'expense-receipts'"));
    assert.ok(schemaSql.includes('can_upload_expense_receipt'));
    assert.ok(schemaSql.includes('can_read_expense_receipt'));
    assert.ok(rpcSql.includes("from public.campaigns where id = p_campaign_id for update;"));
  });

  it('revokes public/anon execute and grants authenticated on every Increment 02 RPC', () => {
    for (const fn of [
      'public.get_campaign_team_directory(uuid)',
      'public.get_campaign_custody_balances(uuid)',
      'public.get_campaign_financial_summary(uuid)',
      'public.get_reimbursement_obligations_summary(uuid)',
      'public.record_donation(',
      'public.record_expense(',
      'public.review_expense(',
      'public.settle_reimbursement(',
      'public.initiate_internal_transfer(',
      'public.respond_internal_transfer(',
      'public.reverse_financial_entry(',
      'public.manage_campaign_lifecycle_inc2(',
    ]) {
      assert.ok(rpcSql.includes(`revoke all on function ${fn}`));
      assert.ok(rpcSql.includes(`grant execute on function ${fn}`));
    }
  });
});
