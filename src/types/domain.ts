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
