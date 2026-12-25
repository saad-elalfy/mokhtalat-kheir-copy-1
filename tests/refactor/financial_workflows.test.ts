import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {
  donationSchema,
  expenseSchema,
  membershipSchema,
} from '../../src/lib/validation.ts';
import {
  TRANSFER_STATUS_LABELS_AR,
  formatCustodyAccountValue,
  parseCustodyAccountValue,
} from '../../src/types/domain.ts';

const CAMP_ID = '11111111-1111-4111-8111-111111111111';
const USER_A = '22222222-2222-4222-8222-222222222222';

const ROOT = process.cwd();
const REFACTOR_SQL = fs.readFileSync(
  path.join(ROOT, 'supabase/migrations/20261225000100_financial_workflows_refactor.sql'),
  'utf8'
);

describe('Financial Workflows Refactor — Part I: Donations & Initial Custody', () => {
  it('omits custodian fields from client donationSchema and accepts valid cash & in-kind donations', () => {
    const shapeKeys = Object.keys(donationSchema.shape);
    assert.equal(shapeKeys.includes('custodian_kind'), false);
    assert.equal(shapeKeys.includes('custodian_user_id'), false);

    assert.equal(
      donationSchema.safeParse({
        campaign_id: CAMP_ID,
        donation_kind: 'cash',
        donation_date: '2026-03-01',
        collector_user_id: USER_A,
        amount_raw: '٢٥٠٫٥٠',
        is_anonymous: true,
      }).success,
      true
    );

    assert.equal(
      donationSchema.safeParse({
        campaign_id: CAMP_ID,
        donation_kind: 'in_kind',
        donation_date: '2026-03-01',
        collector_user_id: USER_A,
        item_name: 'زيت طعام',
        quantity_raw: '12',
        unit_of_measure: 'زجاجة',
        is_anonymous: false,
      }).success,
      true
    );
  });

  it('enforces collector-as-initial-custodian server-side in migration & trigger', () => {
    assert.match(REFACTOR_SQL, /\nbegin;\s*\n/i);
    assert.match(REFACTOR_SQL.trimEnd(), /commit;$/i);
    assert.equal((REFACTOR_SQL.match(/\$\$/g) ?? []).length % 2, 0);
    assert.ok(REFACTOR_SQL.includes('enforce_donation_initial_custodian'));
    assert.ok(
      REFACTOR_SQL.includes(
        'revoke all on function public.enforce_donation_initial_custodian() from public, anon, authenticated;'
      )
    );
    assert.ok(REFACTOR_SQL.includes("if p_custodian_kind is null or p_custodian_kind <> 'member' then"));
    assert.ok(REFACTOR_SQL.includes('if p_custodian_user_id is not null and p_custodian_user_id <> v_collector then'));
  });
});

describe('Financial Workflows Refactor — Part II: Expenses & Terminology', () => {
  it('requires both campaign and personal portions strictly > 0 in mixed mode', () => {
    // campaign = 0 rejected
    assert.equal(
      expenseSchema.safeParse({
        campaign_id: CAMP_ID,
        category: 'مشتريات',
        description: 'شراء أرز',
        expense_date: '2026-03-01',
        purchaser_user_id: USER_A,
        funding_mode: 'mixed',
        payment_custodian_kind: 'member',
        payment_custodian_user_id: USER_A,
        total_raw: '500',
        campaign_funded_raw: '0',
        personal_funded_raw: '500',
      }).success,
      false
    );

    // personal = 0 rejected
    assert.equal(
      expenseSchema.safeParse({
        campaign_id: CAMP_ID,
        category: 'مشتريات',
        description: 'شراء أرز',
        expense_date: '2026-03-01',
        purchaser_user_id: USER_A,
        funding_mode: 'mixed',
        payment_custodian_kind: 'member',
        payment_custodian_user_id: USER_A,
        total_raw: '500',
        campaign_funded_raw: '500',
        personal_funded_raw: '0',
      }).success,
      false
    );

    // 300 + 200 = 500 accepted
    assert.equal(
      expenseSchema.safeParse({
        campaign_id: CAMP_ID,
        category: 'مشتريات',
        description: 'شراء أرز',
        expense_date: '2026-03-01',
        purchaser_user_id: USER_A,
        funding_mode: 'mixed',
        payment_custodian_kind: 'member',
        payment_custodian_user_id: USER_A,
        total_raw: '500',
        campaign_funded_raw: '300',
        personal_funded_raw: '200',
      }).success,
      true
    );

    // personal-only accepts without custody requirement
    assert.equal(
      expenseSchema.safeParse({
        campaign_id: CAMP_ID,
        category: 'مشتريات',
        description: 'مواصلات توزيع',
        expense_date: '2026-03-01',
        purchaser_user_id: USER_A,
        funding_mode: 'personal',
        total_raw: '120',
      }).success,
      true
    );
  });

  it('keeps Arabic financial terminology clean across src/', () => {
    const forbidden = [
      'تقسيم مشترك',
      'مستحق التعويض',
      'مبلغ التعويض',
      'التعويض',
      'تعويضات',
    ];
    const walk = (dir: string, out: string[] = []): string[] => {
      for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
        const full = path.join(dir, entry.name);
        if (entry.isDirectory()) walk(full, out);
        else if (/\.(ts|tsx)$/.test(entry.name)) out.push(full);
      }
      return out;
    };
    for (const file of walk(path.join(ROOT, 'src'))) {
      const content = fs.readFileSync(file, 'utf8');
      for (const term of forbidden) {
        assert.equal(
          content.includes(term),
          false,
          `Found deprecated term "${term}" in ${path.relative(ROOT, file)}`
        );
      }
    }
  });
});

describe('Financial Workflows Refactor — Part III: Admin / Treasurer Separation', () => {
  it('allows pure Member + Treasurer assignment while keeping sensitive grants blocked', () => {
    const allowed = membershipSchema.safeParse({
      campaign_id: CAMP_ID,
      user_id: USER_A,
      role: 'member',
      is_active: true,
      grant_id_view: false,
      grant_treasury_custodian: true,
      grant_reimburse_payer: false,
      grant_bag_prep: false,
      grant_cross_campaign_aid_history: false,
      grant_pii_export: false,
    });
    assert.equal(allowed.success, true);

    for (const forbiddenGrant of [
      'grant_id_view',
      'grant_cross_campaign_aid_history',
      'grant_pii_export',
    ] as const) {
      const res = membershipSchema.safeParse({
        campaign_id: CAMP_ID,
        user_id: USER_A,
        role: 'member',
        is_active: true,
        grant_id_view: false,
        grant_treasury_custodian: true,
        grant_reimburse_payer: false,
        grant_bag_prep: false,
        grant_cross_campaign_aid_history: false,
        grant_pii_export: false,
        [forbiddenGrant]: true,
      });
      assert.equal(res.success, false, `Expected ${forbiddenGrant} to remain blocked on member`);
    }
  });

  it('round-trips unified custody account selector values and updated transfer labels', () => {
    assert.equal(formatCustodyAccountValue('treasury', null), 'treasury');
    assert.deepEqual(parseCustodyAccountValue('treasury'), {
      kind: 'treasury',
      userId: null,
    });

    const memberVal = formatCustodyAccountValue('member', USER_A);
    assert.equal(memberVal, `member:${USER_A}`);
    assert.deepEqual(parseCustodyAccountValue(memberVal), {
      kind: 'member',
      userId: USER_A,
    });

    assert.equal(TRANSFER_STATUS_LABELS_AR.pending_confirmation, 'بانتظار تأكيد الاستلام');
    assert.equal(TRANSFER_STATUS_LABELS_AR.confirmed, 'تم الاستلام');
    assert.equal(TRANSFER_STATUS_LABELS_AR.rejected, 'تم رفض الاستلام');
  });

  it('decouples treasury access strictly from admin role in SQL and UI screens', () => {
    // can_access_custodian must grant treasury strictly via treasury_custodian grant
    const canAccessIdx = REFACTOR_SQL.indexOf('create or replace function public.can_access_custodian');
    const canAccessBlock = REFACTOR_SQL.slice(canAccessIdx, canAccessIdx + 900);
    assert.ok(
      canAccessBlock.includes(
        "when p_kind = 'treasury' then public.has_campaign_grant(target_campaign_id, 'treasury_custodian')"
      )
    );
    assert.equal(
      canAccessBlock.includes("if p_custodian_kind = 'treasury' then\n    return public.is_campaign_admin"),
      false
    );
    assert.ok(REFACTOR_SQL.includes('has_active_treasury_custodian'));

    for (const rel of [
      'src/features/expenses/ExpenseForm.tsx',
      'src/features/expenses/Reimbursements.tsx',
      'src/features/custody/CustodyPage.tsx',
    ]) {
      const code = fs.readFileSync(path.join(ROOT, rel), 'utf8');
      assert.ok(
        code.includes('grant_treasury_custodian'),
        `${rel} must check grant_treasury_custodian explicitly`
      );
      assert.equal(
        /canPayTreasury\s*=\s*isCampaignAdmin|hasTreasuryGrant\s*=\s*isCampaignAdmin/.test(code),
        false,
        `${rel} must never equate treasury permission with isCampaignAdmin`
      );
    }
  });
});
