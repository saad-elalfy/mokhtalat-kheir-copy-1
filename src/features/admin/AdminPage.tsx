import React, { useState } from 'react';
import { useAuth } from '../auth/AuthContext';
import { useCampaigns } from '../campaigns/CampaignContext';
import { CampaignsSection } from './CampaignsSection';
import { TeamSection } from './TeamSection';
import { AuditLogView } from './AuditLogView';
import { Button } from '../../components/ui/Button';
import { FeedbackBanner } from '../../components/ui/Primitives';

type AdminTab = 'campaigns' | 'team' | 'audit';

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
            إعدادات التأسيس فقط — استيراد إكسل ودمج المستحقين وحل النزاعات في مراحل لاحقة.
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
          </>
        )}
      </div>

      {tab === 'campaigns' && <CampaignsSection />}
      {tab === 'team' && <TeamSection />}
      {tab === 'audit' && <AuditLogView />}
    </div>
  );
}
