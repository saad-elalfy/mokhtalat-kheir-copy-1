import React, { useCallback, useEffect, useState } from 'react';
import { ShieldAlert } from 'lucide-react';
import { supabase } from '../../lib/supabase';
import { isMissingDbObjectError, PENDING_INC4_MIGRATION_MSG_AR } from '../../lib/supabaseErrors';
import { bagDisputeResolutionSchema } from '../../lib/validation';
import { useCampaigns } from '../campaigns/CampaignContext';
import {
  BAG_ISSUE_KIND_LABELS_AR,
  BAG_ISSUE_SOURCE_LABELS_AR,
  BAG_RESOLUTION_OUTCOME_LABELS_AR,
  type BagIssueRecord,
  type BagIssueResolutionOutcome,
  type BagOperationsFeed,
} from '../../types/domain';
import { Button } from '../../components/ui/Button';
import { Select, TextArea } from '../../components/ui/FormFields';
import {
  Card,
  EmptyState,
  FeedbackBanner,
  LoadingState,
  StatusBadge,
} from '../../components/ui/Primitives';

export function BagDisputes() {
  const { selectedCampaignId } = useCampaigns();
  const [disputes, setDisputes] = useState<BagIssueRecord[]>([]);
  const [loading, setLoading] = useState(false);
  const [pendingInc4, setPendingInc4] = useState(false);
  const [feedback, setFeedback] = useState<{ tone: 'success' | 'error'; message: string } | null>(null);

  const [selectedOutcomes, setSelectedOutcomes] = useState<Record<string, BagIssueResolutionOutcome>>({});
  const [reasons, setReasons] = useState<Record<string, string>>({});
  const [savingId, setSavingId] = useState<string | null>(null);

  const loadDisputes = useCallback(async () => {
    if (!supabase || !selectedCampaignId) {
      setDisputes([]);
      return;
    }
    setLoading(true);
    setPendingInc4(false);
    try {
      const { data, error } = await supabase.rpc('list_bag_operations', {
        p_campaign_id: selectedCampaignId,
      });
      if (error) {
        setDisputes([]);
        if (isMissingDbObjectError(error)) {
          setPendingInc4(true);
        } else {
          setFeedback({ tone: 'error', message: error.message || 'تعذر تحميل نزاعات الشنط.' });
        }
      } else {
        const feed = data as Partial<BagOperationsFeed> | null;
        const allIssues = Array.isArray(feed?.issues) ? feed.issues : [];
        setDisputes(allIssues.filter((i) => i.status === 'disputed'));
      }
    } catch {
      setDisputes([]);
      setFeedback({ tone: 'error', message: 'تعذر الاتصال بخادم Supabase.' });
    }
    setLoading(false);
  }, [selectedCampaignId]);

  useEffect(() => {
    void loadDisputes();
  }, [loadDisputes]);

  const handleResolve = async (iss: BagIssueRecord) => {
    if (!supabase) return;
    setFeedback(null);

    const outcome = selectedOutcomes[iss.id] ?? 'restored_to_available';
    const reason = reasons[iss.id] ?? '';

    const parsed = bagDisputeResolutionSchema.safeParse({
      issue_id: iss.id,
      outcome,
      reason,
    });
    if (!parsed.success) {
      setFeedback({ tone: 'error', message: parsed.error.issues[0]?.message ?? 'تحقق من السبب.' });
      return;
    }

    setSavingId(iss.id);
    try {
      const { error } = await supabase.rpc('resolve_disputed_bag_issue', {
        p_issue_id: iss.id,
        p_outcome: outcome,
        p_reason: reason.trim(),
      });
      if (error) {
        setFeedback({ tone: 'error', message: error.message || 'تعذر تسوية النزاع.' });
      } else {
        setFeedback({ tone: 'success', message: 'تم حسم النزاع وتوثيق القرار وتحديث أرصدة الشنط.' });
        await loadDisputes();
      }
    } catch {
      setFeedback({ tone: 'error', message: 'حدث خطأ أثناء تسوية النزاع.' });
    }
    setSavingId(null);
  };

  if (!selectedCampaignId) {
    return (
      <EmptyState
        title="لا توجد حملة محددة"
        description="اختر حملة من الشريط العلوي لعرض نزاعات الشنط المحجوزة."
      />
    );
  }

  return (
    <div className="space-y-4">
      <div className="space-y-1">
        <h2 className="text-base font-bold text-text-primary flex items-center gap-2">
          <ShieldAlert className="h-5 w-5 text-status-error" aria-hidden="true" />
          تسوية نزاعات الشنط المحجوزة (للمدير فقط)
        </h2>
        <p className="text-xs text-text-secondary">
          الكميات المتنازع عليها تبقى محجوزة حتى يبت المدير بقرار نهائي موثق في سجل التدقيق.
        </p>
      </div>

      {pendingInc4 && <FeedbackBanner tone="info" message={PENDING_INC4_MIGRATION_MSG_AR} />}
      {feedback && (
        <FeedbackBanner
          tone={feedback.tone}
          message={feedback.message}
          onDismiss={() => setFeedback(null)}
        />
      )}

      {loading ? (
        <LoadingState label="جاري تحميل النزاعات..." />
      ) : disputes.length === 0 ? (
        <EmptyState
          title="لا توجد نزاعات شنط معلقة"
          description="كل المرتجعات والتالف والمفقود تمت مراجعتها أو تسويتها."
        />
      ) : (
        disputes.map((iss) => {
          const outcomeOptions =
            iss.source_kind === 'available_stock'
              ? [
                  {
                    value: 'restored_to_available',
                    label: BAG_RESOLUTION_OUTCOME_LABELS_AR.restored_to_available,
                  },
                  {
                    value: 'confirmed_loss_damage',
                    label: BAG_RESOLUTION_OUTCOME_LABELS_AR.confirmed_loss_damage,
                  },
                ]
              : [
                  {
                    value: 'restored_to_available',
                    label: BAG_RESOLUTION_OUTCOME_LABELS_AR.restored_to_available,
                  },
                  {
                    value: 'confirmed_loss_damage',
                    label: BAG_RESOLUTION_OUTCOME_LABELS_AR.confirmed_loss_damage,
                  },
                  {
                    value: 'returned_to_custody',
                    label: BAG_RESOLUTION_OUTCOME_LABELS_AR.returned_to_custody,
                  },
                ];

          return (
            <Card key={iss.id} className="space-y-3">
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div>
                  <p className="text-sm font-bold text-text-primary">
                    {BAG_ISSUE_KIND_LABELS_AR[iss.issue_kind]} —{' '}
                    <span className="tabular-nums text-status-error">{iss.qty} شنطة محجوزة</span>
                  </p>
                  <p className="text-xs text-text-secondary tabular-nums">
                    {BAG_ISSUE_SOURCE_LABELS_AR[iss.source_kind]}
                    {iss.member_name ? ` (${iss.member_name})` : ''} · {iss.issue_date}
                  </p>
                </div>
                <StatusBadge label="نزاع محجوز" tone="error" />
              </div>

              <div className="rounded-xl bg-surface-bg p-3 text-xs space-y-1">
                <p>
                  <strong className="text-text-primary">السبب المسجل:</strong> {iss.reason}
                </p>
                {iss.review_reason && (
                  <p>
                    <strong className="text-text-primary">سبب الاعتراض:</strong> {iss.review_reason}
                  </p>
                )}
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <Select
                  id={`disp-out-${iss.id}`}
                  label="القرار النهائي"
                  value={selectedOutcomes[iss.id] ?? 'restored_to_available'}
                  onChange={(e) =>
                    setSelectedOutcomes((prev) => ({
                      ...prev,
                      [iss.id]: e.target.value as BagIssueResolutionOutcome,
                    }))
                  }
                  options={outcomeOptions}
                />
                <TextArea
                  id={`disp-rsn-${iss.id}`}
                  label="سبب التسوية الموثق"
                  required
                  rows={2}
                  value={reasons[iss.id] ?? ''}
                  onChange={(e) =>
                    setReasons((prev) => ({ ...prev, [iss.id]: e.target.value }))
                  }
                  placeholder="اشرح نتيجة الفحص أو التسوية (5 أحرف على الأقل)"
                />
              </div>

              <Button
                loading={savingId === iss.id}
                onClick={() => void handleResolve(iss)}
              >
                اعتماد التسوية النهائية
              </Button>
            </Card>
          );
        })
      )}
    </div>
  );
}
