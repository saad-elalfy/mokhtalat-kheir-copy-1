import React, { useEffect, useState } from 'react';
import {
  ArrowLeftRight,
  BarChart3,
  HandCoins,
  Landmark,
  Package,
  Receipt,
  Settings,
  Users,
  Wallet,
} from 'lucide-react';
import { supabase } from './lib/supabase';
import { isMissingDbObjectError, PENDING_INC5_MIGRATION_MSG_AR } from './lib/supabaseErrors';
import { useAuth } from './features/auth/AuthContext';
import { useBranding } from './features/branding/BrandingContext';
import { useCampaigns } from './features/campaigns/CampaignContext';
import { formatEgp } from './lib/normalize';
import {
  CAMPAIGN_STATUS_LABELS_AR,
  ROLE_LABELS_AR,
  type CampaignDashboardStats,
} from './types/domain';
import type { AppRoute } from './components/layout/AppShell';
import { BrandLogo } from './components/ui/BrandLogo';
import { Button } from './components/ui/Button';
import { Card, EmptyState, FeedbackBanner, LoadingState, StatusBadge } from './components/ui/Primitives';

export function HomeInc1({ onNavigate }: { onNavigate: (route: AppRoute) => void }) {
  const { profile, isSystemAdmin, error: authError } = useAuth();
  const { branding } = useBranding();
  const {
    campaigns,
    selectedCampaign,
    selectedCampaignId,
    selectedMembership,
    selectedRole,
    isCampaignAdmin,
    loading,
    error,
  } = useCampaigns();

  const [stats, setStats] = useState<CampaignDashboardStats | null>(null);
  const [statsLoading, setStatsLoading] = useState(false);
  const [pendingInc5, setPendingInc5] = useState(false);

  const canManage = isSystemAdmin || isCampaignAdmin;
  const isSupervisorOrAdmin = isCampaignAdmin || selectedRole === 'supervisor';
  const hasTreasuryGrant = Boolean(selectedMembership?.grant_treasury_custodian);

  useEffect(() => {
    if (!supabase || !selectedCampaignId || !profile?.id) {
      setStats(null);
      setPendingInc5(false);
      return;
    }

    const client = supabase;
    let cancelled = false;
    setStatsLoading(true);
    setPendingInc5(false);

    const loadDashboard = async () => {
      try {
        const { data, error: rpcErr } = await client.rpc('get_campaign_dashboard_stats', {
          p_campaign_id: selectedCampaignId,
        });
        if (cancelled) return;
        setStatsLoading(false);
        if (rpcErr) {
          setStats(null);
          if (isMissingDbObjectError(rpcErr)) setPendingInc5(true);
          return;
        }
        setStats((data as CampaignDashboardStats | null) ?? null);
      } catch {
        if (cancelled) return;
        setStatsLoading(false);
        setStats(null);
      }
    };

    void loadDashboard();

    return () => {
      cancelled = true;
    };
  }, [selectedCampaignId, profile?.id]);

  if (loading) return <LoadingState label="جاري تحميل الحملات..." />;

  const fin = stats?.financial_summary;
  const expBySource = stats?.expenses_by_source;
  const ben = stats?.beneficiary_stats;
  const bags = stats?.bag_stats;

  return (
    <div className="space-y-5">
      <div className="flex items-center gap-3">
        <BrandLogo logoUrl={branding.logo_url} alt={branding.arabic_name} size="md" />
        <div className="space-y-0.5 min-w-0">
          <h1 className="text-xl font-bold text-text-primary">أهلاً، {profile?.full_name}</h1>
          <p className="text-sm text-text-secondary truncate">
            {branding.arabic_name}
            {branding.tagline ? ` · ${branding.tagline}` : ' — جروب الخير بالمختلط، المنصورة'}
          </p>
        </div>
      </div>

      {(authError || error) && <FeedbackBanner tone="error" message={authError ?? error ?? ''} />}
      {pendingInc5 && <FeedbackBanner tone="info" message={PENDING_INC5_MIGRATION_MSG_AR} />}

      {selectedCampaign ? (
        <>
          {/* Campaign Header & Role-Based Quick Actions */}
          <Card className="space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="space-y-0.5">
                <h2 className="text-base font-bold text-text-primary">{selectedCampaign.name}</h2>
                <p className="text-xs text-text-secondary">
                  {selectedCampaign.campaign_type} · دورك:{' '}
                  <strong className="text-text-primary">
                    {selectedRole ? ROLE_LABELS_AR[selectedRole] : 'غير معيّن'}
                  </strong>
                  {hasTreasuryGrant && (
                    <span className="ms-2 font-semibold text-brand-primary">· مسؤول الخزينة</span>
                  )}
                </p>
              </div>
              <StatusBadge
                label={CAMPAIGN_STATUS_LABELS_AR[selectedCampaign.status]}
                tone={selectedCampaign.status === 'active' ? 'success' : 'neutral'}
              />
            </div>

            {campaigns.length > 1 && (
              <p className="text-xs text-text-secondary">
                لديك صلاحية الوصول إلى {campaigns.length} حملات. يمكنك التبديل من الشريط العلوي.
              </p>
            )}

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 pt-1">
              <Button onClick={() => onNavigate('donations')}>
                <HandCoins className="h-4 w-4" aria-hidden="true" />
                تسجيل تبرع
              </Button>
              <Button variant="secondary" onClick={() => onNavigate('expenses')}>
                <Receipt className="h-4 w-4" aria-hidden="true" />
                تسجيل مصروف
              </Button>
              <Button variant="secondary" onClick={() => onNavigate('custody')}>
                <ArrowLeftRight className="h-4 w-4" aria-hidden="true" />
                عهدتي والتحويلات
              </Button>
              <Button variant="secondary" onClick={() => onNavigate('beneficiaries')}>
                <Users className="h-4 w-4" aria-hidden="true" />
                المستحقون
              </Button>
              <Button variant="secondary" onClick={() => onNavigate('bag-requests')}>
                <Package className="h-4 w-4" aria-hidden="true" />
                طلبات الشنط
              </Button>
              <Button variant="secondary" onClick={() => onNavigate('distribution')}>
                <Package className="h-4 w-4" aria-hidden="true" />
                التجهيز والتوزيع
              </Button>
              {isSupervisorOrAdmin && (
                <Button variant="secondary" onClick={() => onNavigate('reports')}>
                  <BarChart3 className="h-4 w-4" aria-hidden="true" />
                  التقارير والتصدير
                </Button>
              )}
              {canManage && (
                <Button variant="ghost" onClick={() => onNavigate('admin')}>
                  <Settings className="h-4 w-4" aria-hidden="true" />
                  الإدارة والاستيراد
                </Button>
              )}
            </div>
          </Card>

          {stats?.has_active_treasurer === false && isCampaignAdmin && (
            <FeedbackBanner
              tone="warning"
              title="لم يُعيَّن مسؤول خزينة نشط بعد"
              message="وفقاً لفصل الصلاحيات، دور المدير وحده لا يمنح صلاحية الصرف أو التحويل أو تأكيد الاستلام من الخزينة المركزية. يُرجى تعيين مسؤول الخزينة من قسم الفريق والصلاحيات."
            />
          )}

          {statsLoading && <LoadingState label="جاري تحديث مؤشرات لوحة المتابعة..." />}

          {/* Separate Personal Custody & Central Treasury Cards (DEC-052 — NEVER merged!) */}
          {stats && (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {stats.my_custody && (
                <Card className="space-y-3">
                  <div className="flex items-center gap-2">
                    <Wallet className="h-5 w-5 text-brand-primary" aria-hidden="true" />
                    <h2 className="text-base font-bold text-text-primary">عهدتي الشخصية</h2>
                  </div>
                  <div className="grid grid-cols-2 gap-2.5 text-sm">
                    <div className="rounded-xl bg-brand-primary-soft p-3">
                      <p className="text-xs text-text-secondary">المتاح للصرف</p>
                      <p className="tabular-nums font-bold text-brand-primary">
                        {formatEgp(stats.my_custody.available_egp)}
                      </p>
                    </div>
                    <div className="rounded-xl bg-status-warning-soft p-3">
                      <p className="text-xs text-text-secondary">محجوز (صادر معلق)</p>
                      <p className="tabular-nums font-bold text-status-warning">
                        {formatEgp(stats.my_custody.transfers_out_reserved_egp)}
                      </p>
                    </div>
                    <div className="rounded-xl bg-surface-bg p-3">
                      <p className="text-xs text-text-secondary">وارد بانتظار تأكيدي</p>
                      <p className="tabular-nums font-bold text-text-primary">
                        {formatEgp(stats.my_custody.transfers_in_pending_egp)} ({stats.my_pending_transfers_in})
                      </p>
                    </div>
                    <div className="rounded-xl bg-surface-bg p-3">
                      <p className="text-xs text-text-secondary">إجمالي عهدتي</p>
                      <p className="tabular-nums font-bold text-text-primary">
                        {formatEgp(stats.my_custody.total_including_reserved_egp)}
                      </p>
                    </div>
                  </div>
                </Card>
              )}

              {stats.treasury && (
                <Card className="space-y-3 border-brand-secondary/40">
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <Landmark className="h-5 w-5 text-brand-secondary" aria-hidden="true" />
                      <h2 className="text-base font-bold text-text-primary">الخزينة المركزية</h2>
                    </div>
                    <StatusBadge
                      label={hasTreasuryGrant ? 'صلاحية تصرّف مفعّلة' : 'عرض فقط (ليست مسؤول خزينة)'}
                      tone={hasTreasuryGrant ? 'success' : 'warning'}
                    />
                  </div>
                  <div className="grid grid-cols-2 gap-2.5 text-sm">
                    <div className="rounded-xl bg-surface-bg p-3">
                      <p className="text-xs text-text-secondary">المتاح بالخزينة</p>
                      <p className="tabular-nums font-bold text-brand-primary">
                        {formatEgp(stats.treasury.available_egp)}
                      </p>
                    </div>
                    <div className="rounded-xl bg-status-warning-soft p-3">
                      <p className="text-xs text-text-secondary">محجوز (صادر معلق)</p>
                      <p className="tabular-nums font-bold text-status-warning">
                        {formatEgp(stats.treasury.transfers_out_reserved_egp)}
                      </p>
                    </div>
                    <div className="rounded-xl bg-surface-bg p-3">
                      <p className="text-xs text-text-secondary">وارد بانتظار تأكيد الخزينة</p>
                      <p className="tabular-nums font-bold text-text-primary">
                        {formatEgp(stats.treasury.transfers_in_pending_egp)} ({stats.treasury_pending_transfers_in})
                      </p>
                    </div>
                    <div className="rounded-xl bg-surface-bg p-3">
                      <p className="text-xs text-text-secondary">رد مستحقات معتمد بانتظار الصرف</p>
                      <p className="tabular-nums font-bold text-text-primary">
                        {formatEgp(stats.approved_unsettled_obligations_egp)}
                      </p>
                    </div>
                  </div>
                </Card>
              )}
            </div>
          )}

          {/* Campaign-Wide Financial Dashboard (Supervisor / Admin ONLY — PM #36) */}
          {isSupervisorOrAdmin && fin && expBySource && (
            <Card className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h2 className="text-base font-bold text-text-primary">المؤشرات المالية للحملة</h2>
                <Button variant="ghost" onClick={() => onNavigate('reports')}>
                  عرض التقارير الكاملة
                </Button>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 text-sm">
                <div className="rounded-xl bg-brand-primary-soft p-3">
                  <p className="text-xs text-text-secondary">إجمالي نقدية الحملة</p>
                  <p className="tabular-nums font-bold text-brand-primary">
                    {formatEgp(fin.campaign_total_cash_egp)}
                  </p>
                </div>
                <div className="rounded-xl bg-surface-bg p-3">
                  <p className="text-xs text-text-secondary">المتاح للصرف</p>
                  <p className="tabular-nums font-bold text-text-primary">
                    {formatEgp(fin.total_available_cash_egp)}
                  </p>
                </div>
                <div className="rounded-xl bg-status-warning-soft p-3">
                  <p className="text-xs text-text-secondary">محجوز بتحويلات معلقة</p>
                  <p className="tabular-nums font-bold text-status-warning">
                    {formatEgp(fin.total_reserved_outgoing_egp)}
                  </p>
                </div>
                <div className="rounded-xl bg-surface-bg p-3">
                  <p className="text-xs text-text-secondary">إجمالي عهد الأعضاء</p>
                  <p className="tabular-nums font-bold text-text-primary">
                    {formatEgp(stats?.member_custody_total_egp ?? '0')}
                  </p>
                </div>

                <div className="rounded-xl bg-surface-bg p-3">
                  <p className="text-xs text-text-secondary">التبرعات النقدية</p>
                  <p className="tabular-nums font-bold text-status-success">
                    {formatEgp(fin.cash_donations_egp)}
                  </p>
                </div>
                <div className="rounded-xl bg-surface-bg p-3">
                  <p className="text-xs text-text-secondary">التبرعات العينية (منفصلة)</p>
                  <p className="tabular-nums font-bold text-text-primary">
                    {fin.in_kind_donations_count} صنف
                  </p>
                  <p className="text-[11px] text-text-secondary tabular-nums">
                    تقديري: {formatEgp(fin.in_kind_estimated_total_egp)}
                  </p>
                </div>
                <div className="rounded-xl bg-surface-bg p-3">
                  <p className="text-xs text-text-secondary">إجمالي المصروفات</p>
                  <p className="tabular-nums font-bold text-text-primary">
                    {formatEgp(fin.expenses_total_egp)}
                  </p>
                </div>
                <div className="rounded-xl bg-surface-bg p-3">
                  <p className="text-xs text-text-secondary">المتبقي لرد المستحقات</p>
                  <p className="tabular-nums font-bold text-status-warning">
                    {formatEgp(fin.outstanding_reimbursements_egp)}
                  </p>
                </div>
              </div>

              <div className="border-t border-border-subtle pt-3 space-y-2">
                <h3 className="text-xs font-bold text-text-secondary">المصروفات حسب مصدر الدفع</h3>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 text-sm">
                  <div className="rounded-xl border border-border-subtle p-3">
                    <p className="text-xs text-text-secondary">أموال الحملة ({expBySource.campaign_only_count})</p>
                    <p className="tabular-nums font-bold text-text-primary">
                      {formatEgp(expBySource.campaign_only_egp)}
                    </p>
                  </div>
                  <div className="rounded-xl border border-border-subtle p-3">
                    <p className="text-xs text-text-secondary">مالي الخاص ({expBySource.personal_only_count})</p>
                    <p className="tabular-nums font-bold text-text-primary">
                      {formatEgp(expBySource.personal_only_egp)}
                    </p>
                  </div>
                  <div className="rounded-xl border border-border-subtle p-3">
                    <p className="text-xs text-text-secondary">دفع مختلط ({expBySource.mixed_count})</p>
                    <p className="tabular-nums font-bold text-text-primary">
                      {formatEgp(expBySource.mixed_egp)}
                    </p>
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-xs text-text-secondary pt-1">
                <span>مصروفات بانتظار المراجعة: <strong className="text-text-primary tabular-nums">{fin.pending_review_count}</strong></span>
                <span>مصروفات معترض عليها: <strong className="text-status-error tabular-nums">{fin.disputed_expenses_count}</strong></span>
                <span>تحويلات معلقة: <strong className="text-text-primary tabular-nums">{fin.pending_transfers_count}</strong></span>
                <span>تحويلات متنازع عليها: <strong className="text-status-warning tabular-nums">{fin.disputed_transfers_count}</strong></span>
              </div>
            </Card>
          )}

          {/* Beneficiary & Bag Operations Summary */}
          {stats && (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {isSupervisorOrAdmin && ben && (
                <Card className="space-y-3">
                  <div className="flex items-center gap-2">
                    <Users className="h-5 w-5 text-brand-primary" aria-hidden="true" />
                    <h2 className="text-base font-bold text-text-primary">إحصاءات المستحقين</h2>
                  </div>
                  <div className="grid grid-cols-2 gap-2.5 text-sm">
                    <div className="rounded-xl bg-surface-bg p-3">
                      <p className="text-xs text-text-secondary">المسجلون بالحملة</p>
                      <p className="tabular-nums font-bold text-text-primary">{ben.total_in_campaign}</p>
                    </div>
                    <div className="rounded-xl bg-brand-primary-soft p-3">
                      <p className="text-xs text-text-secondary">تم التسليم لهم (فريد)</p>
                      <p className="tabular-nums font-bold text-brand-primary">{ben.unique_delivered}</p>
                    </div>
                    <div className="rounded-xl bg-surface-bg p-3">
                      <p className="text-xs text-text-secondary">لديهم رقم قومي مسجل</p>
                      <p className="tabular-nums font-bold text-text-primary">{ben.with_national_id}</p>
                    </div>
                    <div className="rounded-xl bg-surface-bg p-3">
                      <p className="text-xs text-text-secondary">لديهم صور بطاقة خاصة</p>
                      <p className="tabular-nums font-bold text-text-primary">{ben.with_id_documents}</p>
                    </div>
                  </div>
                </Card>
              )}

              {bags && (
                <Card className="space-y-3">
                  <div className="flex items-center gap-2">
                    <Package className="h-5 w-5 text-brand-primary" aria-hidden="true" />
                    <h2 className="text-base font-bold text-text-primary">إحصاءات الشنط والتوزيع</h2>
                  </div>
                  <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5 text-sm">
                    <div className="rounded-xl bg-surface-bg p-3">
                      <p className="text-xs text-text-secondary">المطلوب / المعتمد</p>
                      <p className="tabular-nums font-bold text-text-primary">
                        {bags.total_requested_qty} / {bags.total_approved_qty}
                      </p>
                    </div>
                    <div className="rounded-xl bg-surface-bg p-3">
                      <p className="text-xs text-text-secondary">المجهَّز / المتاح</p>
                      <p className="tabular-nums font-bold text-text-primary">
                        {bags.total_prepared_qty} / {bags.available_stock_qty}
                      </p>
                    </div>
                    <div className="rounded-xl bg-surface-bg p-3">
                      <p className="text-xs text-text-secondary">بعهدة الأعضاء</p>
                      <p className="tabular-nums font-bold text-text-primary">
                        {bags.total_member_custody_available_qty}
                      </p>
                    </div>
                    <div className="rounded-xl bg-brand-primary-soft p-3">
                      <p className="text-xs text-text-secondary">توزيع مسجل (شنطة)</p>
                      <p className="tabular-nums font-bold text-brand-primary">
                        {bags.final_distributed_named_qty}
                      </p>
                    </div>
                    <div className="rounded-xl bg-surface-bg p-3">
                      <p className="text-xs text-text-secondary">توزيع عام (شنطة)</p>
                      <p className="tabular-nums font-bold text-text-primary">
                        {bags.final_distributed_unnamed_qty}
                      </p>
                    </div>
                    <div className="rounded-xl bg-surface-bg p-3">
                      <p className="text-xs text-text-secondary">تالف / مفقود مؤكد</p>
                      <p className="tabular-nums font-bold text-text-primary">
                        {bags.confirmed_damaged_lost_qty}
                      </p>
                    </div>
                  </div>
                  {stats.my_bag_custody && (
                    <p className="text-xs text-text-secondary pt-1">
                      عهدتي الحالية من الشنط:{' '}
                      <strong className="text-brand-primary tabular-nums">
                        {stats.my_bag_custody.available_custody_qty} شنطة متاحة
                      </strong>
                      {stats.my_bag_custody.reserved_pending_qty + stats.my_bag_custody.reserved_disputed_qty > 0 && (
                        <>
                          {' · '}
                          <span className="tabular-nums text-status-warning">
                            {stats.my_bag_custody.reserved_pending_qty + stats.my_bag_custody.reserved_disputed_qty} محجوزة
                          </span>
                        </>
                      )}
                    </p>
                  )}
                </Card>
              )}
            </div>
          )}
        </>
      ) : (
        <EmptyState
          title="لا توجد حملة مسندة لحسابك حالياً"
          description={
            isSystemAdmin
              ? 'يمكنك إنشاء أول حملة وتعيين أعضاء الفريق من قسم الإدارة.'
              : 'تواصل مع مدير المجموعة لإضافتك إلى حملة نشطة.'
          }
          action={
            isSystemAdmin ? (
              <Button onClick={() => onNavigate('admin')}>
                <Settings className="h-4 w-4" aria-hidden="true" />
                فتح إدارة الحملات
              </Button>
            ) : undefined
          }
        />
      )}
    </div>
  );
}
