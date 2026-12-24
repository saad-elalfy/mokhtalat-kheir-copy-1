import React, { useEffect, useState } from 'react';
import { ArrowLeftRight, HandCoins, Receipt, Settings, Users } from 'lucide-react';
import { supabase } from './lib/supabase';
import { isMissingDbObjectError, PENDING_INC2_MIGRATION_MSG_AR } from './lib/supabaseErrors';
import { useAuth } from './features/auth/AuthContext';
import { useCampaigns } from './features/campaigns/CampaignContext';
import { formatEgp } from './lib/normalize';
import {
  CAMPAIGN_STATUS_LABELS_AR,
  ROLE_LABELS_AR,
  type CampaignFinancialSummary,
  type CustodyBalanceRow,
} from './types/domain';
import type { AppRoute } from './components/layout/AppShell';
import { Button } from './components/ui/Button';
import { Card, EmptyState, FeedbackBanner, LoadingState, StatusBadge } from './components/ui/Primitives';

export function HomeInc1({ onNavigate }: { onNavigate: (route: AppRoute) => void }) {
  const { profile, isSystemAdmin, error: authError } = useAuth();
  const { campaigns, selectedCampaign, selectedCampaignId, selectedRole, isCampaignAdmin, loading, error } =
    useCampaigns();

  const [myCustody, setMyCustody] = useState<CustodyBalanceRow | null>(null);
  const [summary, setSummary] = useState<CampaignFinancialSummary | null>(null);
  const [pendingInc2, setPendingInc2] = useState(false);

  const canManage = isSystemAdmin || isCampaignAdmin;
  const isSupervisorOrAdmin = isCampaignAdmin || selectedRole === 'supervisor';

  useEffect(() => {
    if (!supabase || !selectedCampaignId || !profile?.id) {
      setMyCustody(null);
      setSummary(null);
      setPendingInc2(false);
      return;
    }

    const client = supabase;
    let cancelled = false;
    setPendingInc2(false);

    const loadHomeFinancials = async () => {
      try {
        const balRes = await client.rpc('get_campaign_custody_balances', {
          p_campaign_id: selectedCampaignId,
        });
        if (cancelled) return;
        if (balRes.error) {
          setMyCustody(null);
          if (isMissingDbObjectError(balRes.error)) setPendingInc2(true);
        } else {
          const rows = Array.isArray(balRes.data) ? (balRes.data as CustodyBalanceRow[]) : [];
          setMyCustody(
            rows.find((r) => r.custodian_kind === 'member' && r.custodian_user_id === profile.id) ??
              null
          );
        }

        if (isSupervisorOrAdmin) {
          const sumRes = await client.rpc('get_campaign_financial_summary', {
            p_campaign_id: selectedCampaignId,
          });
          if (cancelled) return;
          if (sumRes.error) {
            setSummary(null);
            if (isMissingDbObjectError(sumRes.error)) setPendingInc2(true);
          } else if (Array.isArray(sumRes.data) && sumRes.data[0]) {
            setSummary(sumRes.data[0] as CampaignFinancialSummary);
          } else {
            setSummary(null);
          }
        } else {
          setSummary(null);
        }
      } catch {
        if (cancelled) return;
        setMyCustody(null);
        setSummary(null);
      }
    };

    void loadHomeFinancials();

    return () => {
      cancelled = true;
    };
  }, [selectedCampaignId, profile?.id, isSupervisorOrAdmin]);

  if (loading) return <LoadingState label="جاري تحميل الحملات..." />;

  return (
    <div className="space-y-5">
      <div className="space-y-1">
        <h1 className="text-xl font-bold text-text-primary">أهلاً، {profile?.full_name}</h1>
        <p className="text-sm text-text-secondary">خير المختلط — جروب الخير بالمختلط، المنصورة</p>
      </div>

      {(authError || error) && <FeedbackBanner tone="error" message={authError ?? error ?? ''} />}
      {pendingInc2 && <FeedbackBanner tone="info" message={PENDING_INC2_MIGRATION_MSG_AR} />}

      {selectedCampaign ? (
        <>
          <Card className="space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-base font-bold text-text-primary">{selectedCampaign.name}</h2>
              <StatusBadge
                label={CAMPAIGN_STATUS_LABELS_AR[selectedCampaign.status]}
                tone={selectedCampaign.status === 'active' ? 'success' : 'neutral'}
              />
            </div>
            <p className="text-sm text-text-secondary">
              {selectedCampaign.campaign_type} · دورك الحالي:{' '}
              <strong className="text-text-primary">
                {selectedRole ? ROLE_LABELS_AR[selectedRole] : 'غير معيّن'}
              </strong>
            </p>
            {campaigns.length > 1 && (
              <p className="text-xs text-text-secondary">
                لديك صلاحية الوصول إلى {campaigns.length} حملات. يمكنك التبديل من الشريط العلوي.
              </p>
            )}

            {myCustody && (
              <div className="grid grid-cols-2 gap-2.5 pt-1 text-sm">
                <div className="rounded-xl bg-brand-primary-soft p-3">
                  <p className="text-xs text-text-secondary">عهدتك المتاحة</p>
                  <p className="tabular-nums font-bold text-brand-primary">
                    {formatEgp(myCustody.available_egp)}
                  </p>
                </div>
                <div className="rounded-xl bg-status-warning-soft p-3">
                  <p className="text-xs text-text-secondary">تحويلات محجوزة / معلقة</p>
                  <p className="tabular-nums font-bold text-status-warning">
                    {formatEgp(myCustody.transfers_out_reserved_egp)}
                  </p>
                </div>
              </div>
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
            </div>

            {canManage && (
              <div className="pt-1">
                <Button variant="ghost" onClick={() => onNavigate('admin')}>
                  <Settings className="h-4 w-4" aria-hidden="true" />
                  إدارة الحملة والفريق والإغلاق
                </Button>
              </div>
            )}
          </Card>

          {isSupervisorOrAdmin && summary && (
            <Card className="space-y-3">
              <h2 className="text-base font-bold text-text-primary">ملخص مالي فوري (للمشرف والمدير)</h2>
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5 text-sm">
                <div className="rounded-xl bg-surface-bg p-3">
                  <p className="text-xs text-text-secondary">إجمالي نقدية الحملة</p>
                  <p className="tabular-nums font-bold text-brand-primary">
                    {formatEgp(summary.campaign_total_cash_egp)}
                  </p>
                </div>
                <div className="rounded-xl bg-surface-bg p-3">
                  <p className="text-xs text-text-secondary">مصروفات بانتظار المراجعة</p>
                  <p className="tabular-nums font-bold text-status-warning">{summary.pending_review_count}</p>
                </div>
                <div className="rounded-xl bg-surface-bg p-3">
                  <p className="text-xs text-text-secondary">تحويلات معلقة / نزاع</p>
                  <p className="tabular-nums font-bold text-text-primary">
                    {summary.pending_transfers_count + summary.disputed_transfers_count}
                  </p>
                </div>
                <div className="rounded-xl bg-surface-bg p-3">
                  <p className="text-xs text-text-secondary">تعويضات شخصية متبقية</p>
                  <p className="tabular-nums font-bold text-text-primary">
                    {formatEgp(summary.outstanding_reimbursements_egp)}
                  </p>
                </div>
                <div className="rounded-xl bg-surface-bg p-3 col-span-2">
                  <p className="text-xs text-text-secondary">تبرعات عينية (منفصلة عن النقدية)</p>
                  <p className="tabular-nums font-bold text-text-primary">
                    {summary.in_kind_donations_count} صنف
                  </p>
                </div>
              </div>
            </Card>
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
