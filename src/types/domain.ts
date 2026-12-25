/**
 * Shared domain types for Increment 01 (MOD-01, MOD-02, XCT-02).
 * No Increment 02–05 types added prematurely.
 */

export type UserStatus = 'active' | 'deactivated';
export type CampaignRole = 'admin' | 'supervisor' | 'member';
export type CampaignStatus = 'draft' | 'active' | 'closing' | 'closed' | 'archived';
export type CustodianKind = 'treasury' | 'member';

export interface UserProfile {
  id: string;
  full_name: string;
  email: string;
  phone: string | null;
  status: UserStatus;
  is_system_admin: boolean;
  created_at: string;
  updated_at: string;
  deactivated_at: string | null;
  deactivated_by: string | null;
}

export interface Campaign {
  id: string;
  name: string;
  campaign_type: string;
  description: string | null;
  objectives: string | null;
  start_date: string;
  end_date: string | null;
  status: CampaignStatus;
  created_by: string;
  created_at: string;
  updated_at: string;
  reopened_at: string | null;
  reopened_by: string | null;
  reopen_reason: string | null;
}

export interface CampaignMembership {
  id: string;
  campaign_id: string;
  user_id: string;
  role: CampaignRole;
  is_active: boolean;
  grant_id_view: boolean;
  grant_treasury_custodian: boolean;
  grant_reimburse_payer: boolean;
  grant_bag_prep: boolean;
  grant_cross_campaign_aid_history: boolean;
  grant_pii_export: boolean;
  assigned_by: string;
  created_at: string;
  updated_at: string;
}

export interface OpeningBalance {
  id: string;
  campaign_id: string;
  custodian_kind: CustodianKind;
  custodian_user_id: string | null;
  amount_egp: string;
  no_prior_custody_verified: boolean;
  source_reference: string | null;
  notes: string | null;
  approved_by: string;
  approved_at: string;
  created_at: string;
}

export interface AuditLogEntry {
  id: string;
  campaign_id: string | null;
  actor_id: string | null;
  action: string;
  entity_type: string;
  entity_id: string | null;
  before_summary: Record<string, unknown> | null;
  after_summary: Record<string, unknown> | null;
  reason: string | null;
  created_at: string;
}

export const ROLE_LABELS_AR: Record<CampaignRole, string> = {
  admin: 'مدير',
  supervisor: 'مشرف',
  member: 'عضو فريق',
};

export const CAMPAIGN_STATUS_LABELS_AR: Record<CampaignStatus, string> = {
  draft: 'مسودة',
  active: 'نشطة',
  closing: 'قيد المراجعة والإغلاق',
  closed: 'مغلقة',
  archived: 'مؤرشفة (للقراءة فقط)',
};

export const USER_STATUS_LABELS_AR: Record<UserStatus, string> = {
  active: 'نشط',
  deactivated: 'معطل',
};

// =============================================================================
// Increment 02 — Financial Management Types (MOD-03, MOD-04, MOD-05, T008–T014)
// =============================================================================

export type DonationKind = 'cash' | 'in_kind';
export type ExpenseReviewStatus = 'pending_review' | 'reviewed' | 'disputed' | 'resolved';
export type TransferStatus =
  | 'pending_confirmation'
  | 'confirmed'
  | 'cancelled'
  | 'rejected'
  | 'disputed_reserved';
export type FinancialReversalTarget =
  | 'donation'
  | 'expense'
  | 'reimbursement_settlement'
  | 'internal_transfer';

export interface CampaignDirectoryMember {
  user_id: string;
  full_name: string;
  role: CampaignRole;
  is_active: boolean;
  grant_treasury_custodian: boolean;
  grant_reimburse_payer: boolean;
}

export interface CustodyBalanceRow {
  custodian_kind: CustodianKind;
  custodian_user_id: string | null;
  custodian_label: string;
  opening_egp: string;
  cash_donations_egp: string;
  transfers_in_egp: string;
  transfers_out_confirmed_egp: string;
  transfers_out_reserved_egp: string;
  transfers_in_pending_egp: string;
  expenses_funded_egp: string;
  reimbursements_paid_egp: string;
  carryover_in_egp: string;
  carryover_out_egp: string;
  available_egp: string;
  total_including_reserved_egp: string;
}

export interface CampaignFinancialSummary {
  opening_total_egp: string;
  cash_donations_egp: string;
  expenses_total_egp: string;
  campaign_funded_expenses_egp: string;
  personal_funded_expenses_egp: string;
  reimbursements_paid_egp: string;
  outstanding_reimbursements_egp: string;
  carryover_in_egp: string;
  carryover_out_egp: string;
  campaign_total_cash_egp: string;
  total_available_cash_egp: string;
  total_reserved_outgoing_egp: string;
  pending_review_count: number;
  disputed_expenses_count: number;
  pending_transfers_count: number;
  disputed_transfers_count: number;
  in_kind_donations_count: number;
  in_kind_estimated_total_egp: string;
}

export interface DonationRecord {
  id: string;
  campaign_id: string;
  donation_kind: DonationKind;
  donation_date: string;
  collector_user_id: string;
  recorded_by: string;
  custodian_kind: CustodianKind;
  custodian_user_id: string | null;
  amount_egp: string | null;
  item_name: string | null;
  quantity: string | null;
  unit_of_measure: string | null;
  estimated_value_egp: string | null;
  is_anonymous: boolean;
  donor_name: string | null;
  donor_phone: string | null;
  purpose_tag: string | null;
  source_reference: string | null;
  notes: string | null;
  is_reversal: boolean;
  reversal_of: string | null;
  reversal_reason: string | null;
  created_at: string;
}

export interface ExpenseRecord {
  id: string;
  campaign_id: string;
  category: string;
  description: string;
  expense_date: string;
  purchaser_user_id: string;
  recorded_by: string;
  payment_custodian_kind: CustodianKind | null;
  payment_custodian_user_id: string | null;
  quantity: string | null;
  unit_price: string | null;
  supplier_name: string | null;
  notes: string | null;
  receipt_storage_path: string | null;
  source_reference: string | null;
  campaign_funded_egp: string;
  personal_funded_egp: string;
  total_egp: string;
  review_status: ExpenseReviewStatus;
  reviewed_by: string | null;
  reviewed_at: string | null;
  is_reversal: boolean;
  reversal_of: string | null;
  reversal_reason: string | null;
  created_at: string;
}

export interface ExpenseReviewEvent {
  id: string;
  expense_id: string;
  campaign_id: string;
  reviewer_id: string;
  from_status: ExpenseReviewStatus;
  to_status: ExpenseReviewStatus;
  reason: string | null;
  created_at: string;
}

export interface ReimbursementObligationSummary {
  obligation_id: string;
  expense_id: string;
  expense_description: string;
  expense_date: string;
  expense_review_status: ExpenseReviewStatus;
  paying_member_id: string;
  paying_member_name: string;
  original_amount_egp: string;
  settled_amount_egp: string;
  outstanding_amount_egp: string;
  is_expense_reversed: boolean;
}

export interface ReimbursementSettlementRecord {
  id: string;
  campaign_id: string;
  payer_custodian_kind: CustodianKind;
  payer_custodian_user_id: string | null;
  recipient_member_id: string;
  total_paid_egp: string;
  settlement_date: string;
  recorded_by: string;
  source_reference: string | null;
  notes: string | null;
  is_reversal: boolean;
  reversal_of: string | null;
  reversal_reason: string | null;
  created_at: string;
}

export interface InternalTransferRecord {
  id: string;
  campaign_id: string;
  from_custodian_kind: CustodianKind;
  from_custodian_user_id: string | null;
  to_custodian_kind: CustodianKind;
  to_custodian_user_id: string | null;
  amount_egp: string;
  transfer_date: string;
  initiated_by: string;
  status: TransferStatus;
  handover_claimed: boolean;
  handover_claimed_at: string | null;
  confirmed_by: string | null;
  confirmed_at: string | null;
  action_by: string | null;
  action_at: string | null;
  resolution_reason: string | null;
  resolved_by: string | null;
  resolved_at: string | null;
  notes: string | null;
  is_reversal: boolean;
  reversal_of: string | null;
  reversal_reason: string | null;
  created_at: string;
}

export interface CampaignClosureSnapshot {
  id: string;
  campaign_id: string;
  closed_by: string;
  total_cash_egp: string;
  treasury_available_egp: string;
  member_custody_total_egp: string;
  reserved_transfers_egp: string;
  outstanding_reimbursements_egp: string;
  pending_expenses_count: number;
  disputed_expenses_count: number;
  surplus_disposition: 'zero' | 'retained' | 'carryover';
  notes: string | null;
  created_at: string;
}

export const EXPENSE_REVIEW_LABELS_AR: Record<ExpenseReviewStatus, string> = {
  pending_review: 'بانتظار المراجعة',
  reviewed: 'تمت المراجعة',
  disputed: 'معترض عليه',
  resolved: 'تمت تسوية الاعتراض',
};

export const TRANSFER_STATUS_LABELS_AR: Record<TransferStatus, string> = {
  pending_confirmation: 'بانتظار تأكيد الاستلام',
  confirmed: 'تم الاستلام',
  cancelled: 'ملغي',
  rejected: 'تم رفض الاستلام',
  disputed_reserved: 'موقوف للمراجعة (محجوز)',
};

export function formatCustodyAccountValue(kind: CustodianKind, userId: string | null | undefined): string {
  return kind === 'treasury' ? 'treasury' : `member:${userId ?? ''}`;
}

export function parseCustodyAccountValue(value: string): { kind: CustodianKind; userId: string | null } {
  if (value === 'treasury') return { kind: 'treasury', userId: null };
  if (value.startsWith('member:')) return { kind: 'member', userId: value.slice('member:'.length) || null };
  return { kind: 'member', userId: null };
}

export const EXPENSE_CATEGORIES_AR = [
  'مشتريات غذائية',
  'تغليف وشنط',
  'نقل ومواصلات',
  'مساعدات نقدية طارئة',
  'تشغيل وإداريات',
  'أخرى',
] as const;

export const IN_KIND_UNITS_AR = ['كجم', 'كرتونة', 'شنطة', 'قطعة', 'زجاجة', 'كيس', 'عبوة'] as const;

// =============================================================================
// Increment 03 — Beneficiaries & Private ID Documents Types (MOD-06, T017–T020)
// =============================================================================

export type IdDocumentSide = 'front' | 'back';
export type BeneficiaryAllocationStatus = 'active' | 'pending_review' | 'inactive';

export interface BeneficiarySummary {
  id: string;
  full_name: string;
  nickname: string | null;
  phone: string | null;
  phone_owner: string | null;
  address: string | null;
  referral: string | null;
  family_info: string | null;
  notes: string | null;
  national_id_masked: string | null;
  has_national_id: boolean;
  shared_phone_count: number;
  in_current_campaign: boolean;
  allocation_status: BeneficiaryAllocationStatus | null;
  allocation_notes: string | null;
  has_front_id: boolean;
  has_back_id: boolean;
  created_at: string;
  updated_at: string;
}

export interface BeneficiaryDuplicateCandidate {
  beneficiary_id: string;
  full_name: string;
  phone: string | null;
  address: string | null;
  national_id_masked: string | null;
  match_reason:
    | 'exact_national_id'
    | 'name_and_phone'
    | 'name_and_address'
    | 'shared_phone'
    | 'similar_name';
  is_hard_block: boolean;
}

export interface BeneficiaryCrossCampaignItem {
  campaign_id: string;
  campaign_name: string;
  campaign_status: CampaignStatus;
  start_date: string;
  allocation_status: BeneficiaryAllocationStatus;
  allocation_notes: string | null;
  added_at: string;
}

export interface BeneficiaryIdDocumentMeta {
  id: string;
  side: IdDocumentSide;
  is_current: boolean;
  mime_type: string;
  file_size_bytes: number;
  uploaded_by_name: string;
  replaced_by_id: string | null;
  retention_tag: string;
  can_view: boolean;
  created_at: string;
}

export interface BeneficiaryMergePair {
  source_id: string;
  source_name: string;
  source_phone: string | null;
  source_address: string | null;
  source_national_id_masked: string | null;
  target_id: string;
  target_name: string;
  target_phone: string | null;
  target_address: string | null;
  target_national_id_masked: string | null;
  match_reason: string;
  has_id_conflict: boolean;
}

export interface SensitiveAccessLogEntry {
  id: string;
  campaign_id: string | null;
  beneficiary_id: string | null;
  document_id: string | null;
  actor_name: string;
  action: string;
  outcome: 'allowed' | 'denied';
  note: string | null;
  created_at: string;
}

export const ID_SIDE_LABELS_AR: Record<IdDocumentSide, string> = {
  front: 'وجه البطاقة',
  back: 'ظهر البطاقة',
};

export const DUPLICATE_REASON_LABELS_AR: Record<BeneficiaryDuplicateCandidate['match_reason'], string> = {
  exact_national_id: 'تطابق كامل في الرقم القومي (ممنوع التكرار)',
  name_and_phone: 'تشابه الاسم ورقم الهاتف',
  name_and_address: 'تشابه الاسم والعنوان',
  shared_phone: 'رقم هاتف مشترك (مسموح للعائلات)',
  similar_name: 'تشابه في الاسم الكامل',
};

export const SENSITIVE_ACTION_LABELS_AR: Record<string, string> = {
  id_upload: 'رفع صورة بطاقة',
  id_replace: 'استبدال صورة بطاقة',
  id_view_authorized: 'عرض صورة بطاقة (مصرح)',
  id_view_denied: 'محاولة عرض مرفوضة',
  beneficiary_merge: 'دمج سجلي مستحق',
  cross_campaign_history_view: 'عرض سجل عبر الحملات',
  cross_campaign_history_denied: 'رفض عرض سجل عبر الحملات',
};

// =============================================================================
// Increment 04 — Bag Requests, Preparation, Handover & Distribution (MOD-07/08)
// =============================================================================

export type BagRequestStatus =
  | 'pending'
  | 'partially_approved'
  | 'approved'
  | 'rejected'
  | 'cancelled';

export type BagDistributionKind = 'named' | 'unnamed';
export type BagLinkProposalStatus = 'pending' | 'approved' | 'rejected';
export type BagIssueKind = 'return' | 'damage' | 'loss';
export type BagIssueSource = 'member_custody' | 'available_stock';
export type BagIssueStatus = 'pending' | 'confirmed' | 'rejected' | 'disputed' | 'resolved';
export type BagIssueResolutionOutcome =
  | 'restored_to_available'
  | 'confirmed_loss_damage'
  | 'returned_to_custody';

export interface BagConservationSummary {
  total_requested_qty: number;
  total_approved_qty: number;
  total_prepared_qty: number;
  available_stock_qty: number;
  reserved_stock_issues_qty: number;
  total_member_custody_available_qty: number;
  total_member_custody_reserved_qty: number;
  final_distributed_named_qty: number;
  final_distributed_unnamed_qty: number;
  final_distributed_total_qty: number;
  unique_registered_beneficiaries_count: number;
  confirmed_damaged_lost_qty: number;
  pending_requests_count: number;
  pending_link_proposals_count: number;
  pending_issues_count: number;
  disputed_issues_count: number;
  conservation_delta: number;
}

export interface MemberBagCustodyRow {
  member_user_id: string;
  full_name: string;
  handed_over_qty: number;
  delivered_named_qty: number;
  delivered_unnamed_net_qty: number;
  delivered_total_qty: number;
  confirmed_returned_qty: number;
  confirmed_damage_loss_qty: number;
  reserved_pending_qty: number;
  reserved_disputed_qty: number;
  available_custody_qty: number;
  total_custody_including_reserved_qty: number;
}

export interface InKindDonationBalance {
  donation_id: string;
  item_name: string;
  unit_of_measure: string;
  original_qty: string;
  consumed_qty: string;
  remaining_qty: string;
  donation_date: string;
}

export interface BagRequestRecord {
  id: string;
  campaign_id: string;
  requester_user_id: string;
  requester_name: string;
  request_date: string;
  requested_qty: number;
  approved_qty: number;
  fulfilled_qty: number;
  remaining_to_fulfill_qty: number;
  status: BagRequestStatus;
  beneficiary_hints: string | null;
  notes: string | null;
  decision_notes: string | null;
  reviewed_by_name: string | null;
  reviewed_at: string | null;
  created_at: string;
}

export interface BagPrepBatchRecord {
  id: string;
  qty_prepared: number;
  batch_date: string;
  batch_ref: string | null;
  notes: string | null;
  prepared_by_name: string;
  created_at: string;
}

export interface BagHandoverRecord {
  id: string;
  request_id: string | null;
  member_user_id: string;
  member_name: string;
  handed_over_by_name: string;
  qty_handed_over: number;
  handover_date: string;
  notes: string | null;
  created_at: string;
}

export interface BagDistributionRecord {
  id: string;
  distribution_kind: BagDistributionKind;
  beneficiary_id: string | null;
  beneficiary_name: string | null;
  beneficiary_national_id_masked: string | null;
  member_user_id: string;
  member_name: string;
  qty: number;
  remaining_unnamed_qty: number;
  distribution_date: string;
  area: string | null;
  notes: string | null;
  is_additional_delivery: boolean;
  additional_reason: string | null;
  source_unnamed_id: string | null;
  created_at: string;
}

export interface BagLinkProposalRecord {
  id: string;
  source_unnamed_id: string;
  beneficiary_id: string;
  beneficiary_name: string | null;
  qty: number;
  status: BagLinkProposalStatus;
  notes: string | null;
  review_reason: string | null;
  proposed_by_name: string;
  reviewed_by_name: string | null;
  created_at: string;
}

export interface BagIssueRecord {
  id: string;
  issue_kind: BagIssueKind;
  source_kind: BagIssueSource;
  member_user_id: string | null;
  member_name: string | null;
  qty: number;
  issue_date: string;
  status: BagIssueStatus;
  resolution_outcome: BagIssueResolutionOutcome | null;
  reason: string;
  review_reason: string | null;
  resolution_reason: string | null;
  recorded_by_name: string;
  created_at: string;
}

export interface BagOperationsFeed {
  batches: BagPrepBatchRecord[];
  handovers: BagHandoverRecord[];
  distributions: BagDistributionRecord[];
  proposals: BagLinkProposalRecord[];
  issues: BagIssueRecord[];
}

export const BAG_REQUEST_STATUS_LABELS_AR: Record<BagRequestStatus, string> = {
  pending: 'بانتظار الاعتماد',
  partially_approved: 'اعتماد جزئي',
  approved: 'معتمد بالكامل',
  rejected: 'مرفوض',
  cancelled: 'ملغي',
};

export const BAG_DISTRIBUTION_KIND_LABELS_AR: Record<BagDistributionKind, string> = {
  named: 'مستحق مسجل',
  unnamed: 'توزيع عام (بدون اسم)',
};

export const BAG_LINK_PROPOSAL_STATUS_LABELS_AR: Record<BagLinkProposalStatus, string> = {
  pending: 'بانتظار الاعتماد',
  approved: 'معتمد (تم الربط)',
  rejected: 'مرفوض',
};

export const BAG_ISSUE_KIND_LABELS_AR: Record<BagIssueKind, string> = {
  return: 'مرتجع سليم',
  damage: 'تالف',
  loss: 'مفقود',
};

export const BAG_ISSUE_SOURCE_LABELS_AR: Record<BagIssueSource, string> = {
  member_custody: 'من عهدة عضو',
  available_stock: 'من المخزون المتاح',
};

export const BAG_ISSUE_STATUS_LABELS_AR: Record<BagIssueStatus, string> = {
  pending: 'محجوز بانتظار المراجعة',
  confirmed: 'مؤكد',
  rejected: 'مرفوض (أُعيد للرصيد)',
  disputed: 'محجوز للنزاع (للمدير)',
  resolved: 'تمت التسوية',
};

export const BAG_RESOLUTION_OUTCOME_LABELS_AR: Record<BagIssueResolutionOutcome, string> = {
  restored_to_available: 'إعادة إلى المخزون المتاح',
  confirmed_loss_damage: 'تثبيت كتالف أو مفقود نهائي',
  returned_to_custody: 'إعادة إلى عهدة العضو',
};

// =============================================================================
// Increment 05 — Dashboard, Reports & Staged Excel Imports (MOD-09 / MOD-10)
// =============================================================================

export type ImportDomain = 'donations' | 'expenses' | 'beneficiaries' | 'bag_requests';
export type ImportBatchStatus = 'staged' | 'confirmed' | 'cancelled';
export type ImportRowType = 'data' | 'summary' | 'invalid';
export type ImportDuplicateStatus =
  | 'none'
  | 'hard_duplicate'
  | 'overlap_duplicate'
  | 'same_file_repeat';
export type ImportRowDecision = 'pending' | 'import' | 'skip';

export interface DashboardExpensesBySource {
  campaign_only_egp: string;
  campaign_only_count: number;
  personal_only_egp: string;
  personal_only_count: number;
  mixed_egp: string;
  mixed_count: number;
}

export interface DashboardBeneficiaryStats {
  total_in_campaign: number;
  active_in_campaign: number;
  unique_delivered: number;
  with_national_id: number;
  with_id_documents: number;
}

export interface CampaignDashboardStats {
  scope: 'campaign' | 'treasurer' | 'member';
  has_active_treasurer: boolean;
  my_custody: CustodyBalanceRow | null;
  my_pending_transfers_in: number;
  my_pending_transfers_out: number;
  my_bag_custody: MemberBagCustodyRow | null;
  treasury: CustodyBalanceRow | null;
  treasury_pending_transfers_in: number;
  treasury_pending_transfers_out: number;
  approved_unsettled_obligations_egp: string;
  member_custody_total_egp: string;
  member_custody_available_egp: string;
  financial_summary: CampaignFinancialSummary | null;
  expenses_by_source: DashboardExpensesBySource | null;
  beneficiary_stats: DashboardBeneficiaryStats | null;
  bag_stats: BagConservationSummary | null;
}

export interface ReportDonationRow {
  id: string;
  donation_kind: DonationKind;
  donation_date: string;
  amount_egp: string | null;
  item_name: string | null;
  quantity: string | null;
  unit_of_measure: string | null;
  estimated_value_egp: string | null;
  is_anonymous: boolean;
  donor_display: string;
  purpose_tag: string | null;
  source_reference: string | null;
  notes: string | null;
  is_reversal: boolean;
  reversal_reason: string | null;
  collector_name: string;
  recorded_by_name: string;
  custodian_kind: CustodianKind;
  custodian_name: string;
}

export interface ReportExpenseRow {
  id: string;
  category: string;
  description: string;
  expense_date: string;
  total_egp: string;
  campaign_funded_egp: string;
  personal_funded_egp: string;
  payment_source_mode: 'campaign' | 'personal' | 'mixed';
  payment_source_label: string;
  purchaser_name: string;
  recorded_by_name: string;
  supplier_name: string | null;
  source_reference: string | null;
  notes: string | null;
  review_status: ExpenseReviewStatus;
  reviewed_by_name: string | null;
  is_reversal: boolean;
  reversal_reason: string | null;
}

export interface ReportTransferRow {
  id: string;
  transfer_date: string;
  amount_egp: string;
  status: TransferStatus;
  handover_claimed: boolean;
  from_label: string;
  to_label: string;
  initiated_by_name: string;
  confirmed_by_name: string | null;
  confirmed_at: string | null;
  resolution_reason: string | null;
  notes: string | null;
  is_reversal: boolean;
}

export interface ReportSettlementRow {
  id: string;
  settlement_date: string;
  total_paid_egp: string;
  payer_label: string;
  recipient_name: string;
  recorded_by_name: string;
  source_reference: string | null;
  notes: string | null;
  is_reversal: boolean;
  reversal_reason: string | null;
}

export interface ReportBeneficiaryRow {
  id: string;
  full_name: string;
  address: string | null;
  national_id_masked: string | null;
  allocation_status: BeneficiaryAllocationStatus;
  source_reference: string | null;
  bags_delivered: number;
  delivery_status_label: string;
}

export interface ReportDistributionRow {
  id: string;
  distribution_kind: BagDistributionKind;
  distribution_date: string;
  qty: number;
  remaining_unnamed_qty: number;
  recipient_label: string;
  national_id_masked: string | null;
  member_name: string;
  area: string | null;
  is_additional_delivery: boolean;
  additional_reason: string | null;
  source_unnamed_id: string | null;
  notes: string | null;
}

export interface ReportHistoricalCampaignRow {
  campaign_id: string;
  name: string;
  campaign_type: string;
  status: CampaignStatus;
  start_date: string;
  end_date: string | null;
  cash_donations_egp: string;
  expenses_total_egp: string;
  bags_prepared: number;
  bags_named: number;
  bags_unnamed: number;
  unique_beneficiaries: number;
}

export interface CampaignReportsData {
  can_export_pii: boolean;
  financial_summary: CampaignFinancialSummary | null;
  custody_balances: CustodyBalanceRow[];
  donations: ReportDonationRow[];
  expenses: ReportExpenseRow[];
  transfers: ReportTransferRow[];
  obligations: ReimbursementObligationSummary[];
  settlements: ReportSettlementRow[];
  beneficiaries: ReportBeneficiaryRow[];
  bag_requests: BagRequestRecord[];
  distributions: ReportDistributionRow[];
  team_distribution: MemberBagCustodyRow[];
  bag_summary: BagConservationSummary | null;
  historical_comparison: ReportHistoricalCampaignRow[];
}

export interface BeneficiaryPiiExportRow {
  full_name: string;
  nickname: string | null;
  phone: string | null;
  phone_owner: string | null;
  address: string | null;
  referral: string | null;
  family_info: string | null;
  national_id_masked: string | null;
  allocation_status: string;
  bags_delivered: number;
  delivery_status_label: string;
  notes: string | null;
}

export interface ImportBatchRecord {
  id: string;
  domain: ImportDomain;
  file_name: string;
  file_hash: string;
  sheet_name: string | null;
  status: ImportBatchStatus;
  total_rows: number;
  valid_rows: number;
  summary_rows: number;
  invalid_rows: number;
  duplicate_rows: number;
  overlap_rows: number;
  repeat_rows: number;
  committed_rows: number;
  reconciliation_expected_egp: string | null;
  reconciliation_computed_egp: string | null;
  opening_balance_overlap_warning: boolean;
  imported_by_name: string;
  confirmed_by_name: string | null;
  confirmed_at: string | null;
  created_at: string;
}

export interface ImportStagedRowRecord {
  id: string;
  row_number: number;
  row_type: ImportRowType;
  duplicate_status: ImportDuplicateStatus;
  normalized_payload: Record<string, unknown>;
  raw_payload: Record<string, unknown>;
  validation_errors: string[];
  reviewer_decision: ImportRowDecision;
  committed_entity_id: string | null;
}

export const IMPORT_DOMAIN_LABELS_AR: Record<ImportDomain, string> = {
  donations: 'التبرعات (نقدي وعيني)',
  expenses: 'المصروفات والمشتريات',
  beneficiaries: 'المستحقون',
  bag_requests: 'طلبات الشنط',
};

export const IMPORT_BATCH_STATUS_LABELS_AR: Record<ImportBatchStatus, string> = {
  staged: 'قيد المراجعة (لم يُعتمد)',
  confirmed: 'معتمد ومُرحَّل',
  cancelled: 'ملغي',
};

export const IMPORT_DUP_STATUS_LABELS_AR: Record<ImportDuplicateStatus, string> = {
  none: 'جديد',
  hard_duplicate: 'تكرار قومي ممنوع',
  overlap_duplicate: 'تداخل محتمل مع سجل قائم',
  same_file_repeat: 'تكرار محتمل بنفس الملف',
};

export const PAYMENT_SOURCE_MODE_LABELS_AR: Record<'campaign' | 'personal' | 'mixed', string> = {
  campaign: 'أموال الحملة',
  personal: 'مالي الخاص',
  mixed: 'دفع مختلط',
};
