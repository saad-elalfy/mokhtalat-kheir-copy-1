import React from 'react';
import { Settings } from 'lucide-react';
import { useAuth } from './features/auth/AuthContext';
import { useCampaigns } from './features/campaigns/CampaignContext';
import { CAMPAIGN_STATUS_LABELS_AR, ROLE_LABELS_AR } from './types/domain';
import { Button } from './components/ui/Button';
import { Card, EmptyState, FeedbackBanner, LoadingState, StatusBadge } from './components/ui/Primitives';

export function HomeInc1({ onOpenAdmin }: { onOpenAdmin: () => void }) {
  const { profile, isSystemAdmin, error: authError } = useAuth();
  const { campaigns, selectedCampaign, selectedRole, isCampaignAdmin, loading, error } = useCampaigns();

  if (loading) return <LoadingState label="جاري تحميل الحملات..." />;

  const canManage = isSystemAdmin || isCampaignAdmin;

  return (
    <div className="space-y-5">
      <div className="space-y-1">
        <h1 className="text-xl font-bold text-text-primary">
          أهلاً، {profile?.full_name}
        </h1>
        <p className="text-sm text-text-secondary">
          خير المختلط — جروب الخير بالمختلط، المنصورة
        </p>
      </div>

      {(authError || error) && (
        <FeedbackBanner tone="error" message={authError ?? error ?? ''} />
      )}

      {selectedCampaign ? (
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
          {canManage && (
            <div className="pt-1">
              <Button onClick={onOpenAdmin}>
                <Settings className="h-4 w-4" aria-hidden="true" />
                إدارة الحملة والفريق
              </Button>
            </div>
          )}
        </Card>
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
              <Button onClick={onOpenAdmin}>
                <Settings className="h-4 w-4" aria-hidden="true" />
                فتح إدارة الحملات
              </Button>
            ) : undefined
          }
        />
      )}

      <FeedbackBanner
        tone="info"
        title="نطاق هذه النسخة التأسيسية (Increment 01)"
        message="تشمل هذه المرحلة الدخول الآمن، وإدارة الحملات والفريق، والأرصدة الافتتاحية الموثقة فقط. وحدات التبرعات والمصروفات والعهد والمستحقين والشنط والتقارير ستُفعل في المراحل التالية بعد اعتمادك."
      />
    </div>
  );
}
