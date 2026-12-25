import React, { useState } from 'react';
import { useAuth } from '../auth/AuthContext';
import { useCampaigns } from '../campaigns/CampaignContext';
import { CampaignsSection } from './CampaignsSection';
import { CampaignClosure } from './CampaignClosure';
import { BeneficiaryMerge } from './BeneficiaryMerge';
import { BagDisputes } from './BagDisputes';
import { ExcelImport } from './ExcelImport';
import { TeamSection } from './TeamSection';
import { AuditLogView } from './AuditLogView';
import { AppSettingsSection } from './AppSettingsSection';
import { Button } from '../../components/ui/Button';
import { FeedbackBanner } from '../../components/ui/Primitives';

type AdminTab = 'campaigns' | 'closure' | 'beneficiaries' | 'bag-disputes' | 'imports' | 'team' | 'audit' | 'app-settings';

export function AdminPage({ onBack }: { onBack: () => void }) {
  const { isSystemAdmin } = useAuth();
  const { isCampaignAdmin } = useCampaigns();
  const [tab, setTab] = useState<AdminTab>('campaigns');

  if (!isSystemAdmin && !isCampaignAdmin) {
    return (
      <div className="space-y-4">
        <FeedbackBanner
          tone="error"
          title="غير مصرح بالدخول"
          message="صفحة إدارة الحملة والفريق متاحة للمدير فقط."
        />
        <Button variant="secondary" onClick={onBack}>
          العودة للرئيسية
        </Button>
      </div>
    );
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h1 className="text-xl font-bold text-text-primary">إدارة الحملة والفريق</h1>
          <p className="text-sm text-text-secondary">
            الحملات والأرصدة الافتتاحية، التسوية والإغلاق والترحيل، الفريق، وسجل التدقيق.
          </p>
        </div>
        <Button variant="secondary" onClick={onBack}>
          الرئيسية
        </Button>
      </div>

      <div className="flex flex-wrap gap-2" role="tablist" aria-label="أقسام الإدارة">
        <button
          type="button"
          role="tab"
          aria-selected={tab === 'campaigns'}
          onClick={() => setTab('campaigns')}
          className={`min-h-[44px] rounded-xl px-4 text-sm font-semibold cursor-pointer border ${
            tab === 'campaigns'
              ? 'bg-brand-primary text-white border-brand-primary'
              : 'bg-surface-card text-text-primary border-border-subtle'
          }`}
        >
          الحملات والأرصدة الافتتاحية
        </button>

        <button
          type="button"
          role="tab"
          aria-selected={tab === 'closure'}
          onClick={() => setTab('closure')}
          className={`min-h-[44px] rounded-xl px-4 text-sm font-semibold cursor-pointer border ${
            tab === 'closure'
              ? 'bg-brand-primary text-white border-brand-primary'
              : 'bg-surface-card text-text-primary border-border-subtle'
          }`}
        >
          الإغلاق والتسوية
        </button>

        <button
          type="button"
          role="tab"
          aria-selected={tab === 'beneficiaries'}
          onClick={() => setTab('beneficiaries')}
          className={`min-h-[44px] rounded-xl px-4 text-sm font-semibold cursor-pointer border ${
            tab === 'beneficiaries'
              ? 'bg-brand-primary text-white border-brand-primary'
              : 'bg-surface-card text-text-primary border-border-subtle'
          }`}
        >
          دمج المستحقين
        </button>

        <button
          type="button"
          role="tab"
          aria-selected={tab === 'bag-disputes'}
          onClick={() => setTab('bag-disputes')}
          className={`min-h-[44px] rounded-xl px-4 text-sm font-semibold cursor-pointer border ${
            tab === 'bag-disputes'
              ? 'bg-brand-primary text-white border-brand-primary'
              : 'bg-surface-card text-text-primary border-border-subtle'
          }`}
        >
          نزاعات الشنط
        </button>

        <button
          type="button"
          role="tab"
          aria-selected={tab === 'imports'}
          onClick={() => setTab('imports')}
          className={`min-h-[44px] rounded-xl px-4 text-sm font-semibold cursor-pointer border ${
            tab === 'imports'
              ? 'bg-brand-primary text-white border-brand-primary'
              : 'bg-surface-card text-text-primary border-border-subtle'
          }`}
        >
          استيراد Excel
        </button>

        {isSystemAdmin && (
          <>
            <button
              type="button"
              role="tab"
              aria-selected={tab === 'team'}
              onClick={() => setTab('team')}
              className={`min-h-[44px] rounded-xl px-4 text-sm font-semibold cursor-pointer border ${
                tab === 'team'
                  ? 'bg-brand-primary text-white border-brand-primary'
                  : 'bg-surface-card text-text-primary border-border-subtle'
              }`}
            >
              الفريق والصلاحيات
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={tab === 'audit'}
              onClick={() => setTab('audit')}
              className={`min-h-[44px] rounded-xl px-4 text-sm font-semibold cursor-pointer border ${
                tab === 'audit'
                  ? 'bg-brand-primary text-white border-brand-primary'
                  : 'bg-surface-card text-text-primary border-border-subtle'
              }`}
            >
              سجل التدقيق
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={tab === 'app-settings'}
              onClick={() => setTab('app-settings')}
              className={`min-h-[44px] rounded-xl px-4 text-sm font-semibold cursor-pointer border ${
                tab === 'app-settings'
                  ? 'bg-brand-primary text-white border-brand-primary'
                  : 'bg-surface-card text-text-primary border-border-subtle'
              }`}
            >
              إعدادات التطبيق
            </button>
          </>
        )}
      </div>

      {tab === 'campaigns' && <CampaignsSection />}
      {tab === 'closure' && <CampaignClosure />}
      {tab === 'beneficiaries' && <BeneficiaryMerge />}
      {tab === 'bag-disputes' && <BagDisputes />}
      {tab === 'imports' && <ExcelImport />}
      {tab === 'team' && isSystemAdmin && <TeamSection />}
      {tab === 'audit' && isSystemAdmin && <AuditLogView />}
      {tab === 'app-settings' && isSystemAdmin && <AppSettingsSection />}
    </div>
  );
}
