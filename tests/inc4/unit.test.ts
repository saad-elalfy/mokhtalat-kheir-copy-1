import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {
  bagDisputeResolutionSchema,
  bagDistributionSchema,
  bagHandoverSchema,
  bagIssueSchema,
  bagLinkProposalSchema,
  bagPrepSchema,
  bagRequestSchema,
  bagReviewSchema,
  parsePositiveInt,
} from '../../src/lib/validation';

const UUID_1 = '11111111-1111-4111-8111-111111111111';
const UUID_2 = '22222222-2222-4222-8222-222222222222';
const UUID_3 = '33333333-3333-4333-8333-333333333333';

describe('Increment 04 — Bag Requests & Review Validation', () => {
  it('accepts Arabic digits in positive integer quantities', () => {
    assert.equal(parsePositiveInt('٢٥'), 25);
    assert.equal(parsePositiveInt('0'), null);
    assert.equal(parsePositiveInt('-3'), null);
    assert.equal(parsePositiveInt('12.5'), null);
    assert.equal(parsePositiveInt('100001'), null);
  });

  it('validates quantity-first bag requests without requiring beneficiary names', () => {
    const ok = bagRequestSchema.safeParse({
      campaign_id: UUID_1,
      requested_qty_raw: '٣٠',
      request_date: '2026-12-25',
    });
    assert.equal(ok.success, true);

    const bad = bagRequestSchema.safeParse({
      campaign_id: UUID_1,
      requested_qty_raw: '0',
      request_date: '2026-12-25',
    });
    assert.equal(bad.success, false);
  });

  it('enforces partial/full approval bounds against requested_qty', () => {
    assert.equal(
      bagReviewSchema.safeParse({
        request_id: UUID_1,
        decision: 'approve',
        requested_qty: 20,
        approved_qty_raw: '15',
      }).success,
      true
    );
    assert.equal(
      bagReviewSchema.safeParse({
        request_id: UUID_1,
        decision: 'approve',
        requested_qty: 20,
        approved_qty_raw: '21',
      }).success,
      false
    );
    assert.equal(
      bagReviewSchema.safeParse({
        request_id: UUID_1,
        decision: 'reject',
        requested_qty: 20,
      }).success,
      true
    );
  });
});

describe('Increment 04 — Prep, Handover, Distribution & Issues Validation', () => {
  it('blocks in-kind over-consumption on preparation batches (EC-019)', () => {
    assert.equal(
      bagPrepSchema.safeParse({
        campaign_id: UUID_1,
        qty_prepared_raw: '30',
        batch_date: '2026-12-25',
        in_kind_donation_id: UUID_2,
        in_kind_consumed_raw: '4.5',
        in_kind_remaining_qty: '6.0',
      }).success,
      true
    );

    assert.equal(
      bagPrepSchema.safeParse({
        campaign_id: UUID_1,
        qty_prepared_raw: '30',
        batch_date: '2026-12-25',
        in_kind_donation_id: UUID_2,
        in_kind_consumed_raw: '7',
        in_kind_remaining_qty: '6.0',
      }).success,
      false
    );
  });

  it('blocks handovers exceeding available stock or request remaining qty', () => {
    assert.equal(
      bagHandoverSchema.safeParse({
        campaign_id: UUID_1,
        member_user_id: UUID_2,
        request_id: UUID_3,
        qty_raw: '10',
        handover_date: '2026-12-25',
        available_stock_qty: 15,
        request_remaining_qty: 12,
      }).success,
      true
    );
    assert.equal(
      bagHandoverSchema.safeParse({
        campaign_id: UUID_1,
        member_user_id: UUID_2,
        request_id: UUID_3,
        qty_raw: '13',
        handover_date: '2026-12-25',
        available_stock_qty: 15,
        request_remaining_qty: 12,
      }).success,
      false
    );
  });

  it('requires beneficiary for named delivery and reason for additional delivery', () => {
    assert.equal(
      bagDistributionSchema.safeParse({
        campaign_id: UUID_1,
        distribution_kind: 'named',
        member_user_id: UUID_2,
        qty_raw: '1',
        distribution_date: '2026-12-25',
        is_additional_delivery: false,
        available_custody_qty: 5,
      }).success,
      false
    );
    assert.equal(
      bagDistributionSchema.safeParse({
        campaign_id: UUID_1,
        distribution_kind: 'named',
        member_user_id: UUID_2,
        beneficiary_id: UUID_3,
        qty_raw: '1',
        distribution_date: '2026-12-25',
        is_additional_delivery: true,
        additional_reason: '',
        available_custody_qty: 5,
      }).success,
      false
    );
    assert.equal(
      bagDistributionSchema.safeParse({
        campaign_id: UUID_1,
        distribution_kind: 'unnamed',
        member_user_id: UUID_2,
        qty_raw: '5',
        distribution_date: '2026-12-25',
        is_additional_delivery: false,
        available_custody_qty: 5,
      }).success,
      true
    );
  });

  it('caps unnamed-to-named link proposals at remaining unnamed quantity (AC-023)', () => {
    assert.equal(
      bagLinkProposalSchema.safeParse({
        campaign_id: UUID_1,
        source_unnamed_id: UUID_2,
        beneficiary_id: UUID_3,
        qty_raw: '10',
        remaining_unnamed_qty: 20,
      }).success,
      true
    );
    assert.equal(
      bagLinkProposalSchema.safeParse({
        campaign_id: UUID_1,
        source_unnamed_id: UUID_2,
        beneficiary_id: UUID_3,
        qty_raw: '21',
        remaining_unnamed_qty: 20,
      }).success,
      false
    );
  });

  it('blocks return issues from available_stock and requires documented dispute reasons', () => {
    assert.equal(
      bagIssueSchema.safeParse({
        campaign_id: UUID_1,
        issue_kind: 'return',
        source_kind: 'available_stock',
        qty_raw: '1',
        issue_date: '2026-12-25',
        reason: 'اختبار',
        max_qty: 5,
      }).success,
      false
    );
    assert.equal(
      bagDisputeResolutionSchema.safeParse({
        issue_id: UUID_1,
        outcome: 'restored_to_available',
        reason: 'لا',
      }).success,
      false
    );
    assert.equal(
      bagDisputeResolutionSchema.safeParse({
        issue_id: UUID_1,
        outcome: 'restored_to_available',
        reason: 'تم العثور على الشنطة وإعادتها للمخزن',
      }).success,
      true
    );
  });
});

describe('Increment 04 — Bag Conservation Law (BR-023) & SQL Invariants', () => {
  it('reclassifies unnamed -> named without double-counting total distributed (AC-023)', () => {
    const prepared = 30;
    const handover = 25;
    const unnamedGross = 20;
    const linkedToNamed = 10;
    const directNamed = 2;
    const confirmedReturn = 1;
    const confirmedDamage = 2;

    const namedTotal = directNamed + linkedToNamed; // 12
    const unnamedNet = unnamedGross - linkedToNamed; // 10
    const memberCustody = handover - (namedTotal + unnamedNet) - confirmedReturn; // 2
    const availableStock = prepared - handover + confirmedReturn - confirmedDamage; // 4

    const accounted = availableStock + memberCustody + namedTotal + unnamedNet + confirmedDamage;
    assert.equal(namedTotal, 12);
    assert.equal(unnamedNet, 10);
    assert.equal(namedTotal + unnamedNet, 22);
    assert.equal(accounted, prepared);
  });

  it('keeps RLS enabled, direct client access revoked, and zero anon execute grants in Inc 04 SQL', () => {
    const schemaSql = fs.readFileSync('supabase/migrations/20261224000700_inc4_bags_schema.sql', 'utf8');
    const rpcsSql = fs.readFileSync('supabase/migrations/20261224000800_inc4_bags_rpcs.sql', 'utf8');

    const tables = [
      'bag_requests',
      'bag_preparation_batches',
      'in_kind_consumption_links',
      'bag_handovers',
      'bag_distributions',
      'bag_link_proposals',
      'bag_issues',
      'bag_idempotency_keys',
    ];
    for (const tbl of tables) {
      assert.match(schemaSql, new RegExp(`alter table public\\.${tbl} enable row level security`, 'i'));
      assert.match(schemaSql, new RegExp(`revoke all on table public\\.${tbl} from public, anon, authenticated`, 'i'));
    }

    assert.match(schemaSql, /prevent_bag_ledger_mutation/);
    assert.match(schemaSql, /resolution_outcome = 'restored_to_available'/);
    assert.doesNotMatch(rpcsSql, /grant execute.*to anon/i);
    assert.match(rpcsSql, /is_system_admin\(\) or public\.is_campaign_admin/);
  });
});
