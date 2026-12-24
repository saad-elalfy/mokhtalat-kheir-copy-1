import React, { useCallback, useEffect, useState } from 'react';
import { AlertTriangle, GitMerge, ShieldCheck } from 'lucide-react';
import { supabase } from '../../lib/supabase';
import { useAuth } from '../auth/AuthContext';
import { useCampaigns } from '../campaigns/CampaignContext';
import { formatCairoDateTime } from '../../lib/normalize';
import { isMissingDbObjectError, PENDING_INC3_MIGRATION_MSG_AR } from '../../lib/supabaseErrors';
import {
  SENSITIVE_ACTION_LABELS_AR,
  type BeneficiaryMergePair,
  type SensitiveAccessLogEntry,
} from '../../types/domain';
import { Button } from '../../components/ui/Button';
import { TextArea } from '../../components/ui/FormFields';
import {
  Card,
  EmptyState,
  FeedbackBanner,
  LoadingState,
  StatusBadge,
} from '../../components/ui/Primitives';

export function BeneficiaryMerge() {
  const { isSystemAdmin } = useAuth();
  const { selectedCampaignId, isCampaignAdmin } = useCampaigns();

  const [pairs, setPairs] = useState<BeneficiaryMergePair[]>([]);
  const [logs, setLogs] = useState<SensitiveAccessLogEntry[]>([]);
  const [loading, setLoading] = useState(false);
  const [pendingInc3, setPendingInc3] = useState(false);
  const [feedback, setFeedback] = useState<{ tone: 'success' | 'error' | 'info'; message: string } | null>(
    null
  );

  const [activePair, setActivePair] = useState<{
    pair: BeneficiaryMergePair;
    direction: 'source_to_target' | 'target_to_source';
  } | null>(null);
  const [reason, setReason] = useState('');
  const [merging, setMerging] = useState(false);

  const loadData = useCallback(async () => {
    if (!supabase || !selectedCampaignId || (!isSystemAdmin && !isCampaignAdmin)) {
      setPairs([]);
      return;
    }
    setLoading(true);
    setPendingInc3(false);
    try {
      const pairRes = await supabase.rpc('list_duplicate_beneficiary_candidates', {
        p_campaign_id: selectedCampaignId,
      });
      if (pairRes.error) {
        setPairs([]);
        if (isMissingDbObjectError(pairRes.error)) {
          setPendingInc3(true);
        } else {
          setFeedback({ tone: 'error', message: pairRes.error.message });
        }
      } else {
        setPairs(Array.isArray(pairRes.data) ? (pairRes.data as BeneficiaryMergePair[]) : []);
      }

      if (isSystemAdmin) {
        const logRes = await supabase.rpc('list_sensitive_access_logs', { p_limit: 40 });
        if (!logRes.error && Array.isArray(logRes.data)) {
          setLogs(logRes.data as SensitiveAccessLogEntry[]);
        } else {
          setLogs([]);
        }
      }
    } catch {
      setPairs([]);
      setFeedback({ tone: 'error', message: 'تعذر الاتصال بالخادم.' });
    }
    setLoading(false);
  }, [selectedCampaignId, isSystemAdmin, isCampaignAdmin]);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  const handleConfirmMerge = async () => {
    if (!supabase || !selectedCampaignId || !activePair) return;
    if (reason.trim().length < 5) {
      setFeedback({ tone: 'error', message: 'يرجى إدخال سبب الدمج اليدوي (5 أحرف على الأقل).' });
      return;
    }

    const srcId =
      activePair.direction === 'source_to_target'
        ? activePair.pair.source_id
        : activePair.pair.target_id;
    const tgtId =
      activePair.direction === 'source_to_target'
        ? activePair.pair.target_id
        : activePair.pair.source_id;

    setMerging(true);
    const { error } = await supabase.rpc('merge_beneficiaries', {
      p_campaign_id: selectedCampaignId,
      p_source_id: srcId,
      p_target_id: tgtId,
      p_reason: reason.trim(),
    });
    setMerging(false);

    if (error) {
      setFeedback({ tone: 'error', message: error.message || 'تعذر تنفيذ الدمج.' });
      return;
    }

    setFeedback({
      tone: 'success',
      message: 'تم دمج السجلين يدوياً مع حفظ سجل الحملات والمستندات وتاريخ التغيير.',
    });
    setActivePair(null);
    setReason('');
    await loadData();
  };

  if (!isSystemAdmin && !isCampaignAdmin) {
    return (
      <FeedbackBanner
        tone="error"
        message="مراجعة التكرار ودمج المستحقين متاح للمدير فقط."
      />
    );
  }

  return (
    <div className="space-y-5">
      {pendingInc3 && <FeedbackBanner tone="info" message={PENDING_INC3_MIGRATION_MSG_AR} />}
      {feedback && (
        <FeedbackBanner
          tone={feedback.tone}
          message={feedback.message}
          onDismiss={() => setFeedback(null)}
        />
      )}

      <Card className="space-y-3">
        <div className="flex items-center gap-2">
          <GitMerge className="h-5 w-5 text-brand-primary" aria-hidden="true" />
          <h2 className="text-base font-bold text-text-primary">
            مراجعة تكرار المستحقين والدمج اليدوي (للمدير فقط)
          </h2>
        </div>
        <p className="text-xs text-text-secondary leading-relaxed">
          لا يتم أي دمج تلقائي أبداً. إذا اختلف الرقم القومي بين سجلين يُحظر الدمج تماماً (OQ-31).
          الهواتف المشتركة بين أفراد الأسرة مسموح بها ولا تُعد تكراراً إلزامياً.
        </p>

        {loading ? (
          <LoadingState label="جاري فحص السجلات المحتمل تكرارها..." />
        ) : pairs.length === 0 ? (
          <EmptyState
            title="لا توجد حالات تكرار مشتبه بها حالياً"
            description="تظهر هنا تلقائياً الأزواج المتشابهة في الاسم أو الهاتف للمراجعة اليدوية."
          />
        ) : (
          <div className="space-y-3">
            {pairs.map((pair) => (
              <div
                key={`${pair.source_id}-${pair.target_id}`}
                className="rounded-xl border border-border-subtle bg-surface-bg p-3.5 space-y-3"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <StatusBadge label={pair.match_reason} tone="warning" />
                  {pair.has_id_conflict && (
                    <StatusBadge label="تعارض رقم قومي — الدمج محظور" tone="error" />
                  )}
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-sm">
                  <div className="rounded-lg border border-border-subtle bg-surface-card p-3 space-y-1">
                    <p className="font-bold text-text-primary">{pair.source_name}</p>
                    <p className="text-xs text-text-secondary" dir="ltr">
                      {pair.source_phone ?? 'بدون هاتف'}
                    </p>
                    <p className="text-xs text-text-secondary tabular-nums">
                      قومي: {pair.source_national_id_masked ?? 'غير مسجل'}
                    </p>
                    {pair.source_address && (
                      <p className="text-xs text-text-secondary">{pair.source_address}</p>
                    )}
                  </div>

                  <div className="rounded-lg border border-border-subtle bg-surface-card p-3 space-y-1">
                    <p className="font-bold text-text-primary">{pair.target_name}</p>
                    <p className="text-xs text-text-secondary" dir="ltr">
                      {pair.target_phone ?? 'بدون هاتف'}
                    </p>
                    <p className="text-xs text-text-secondary tabular-nums">
                      قومي: {pair.target_national_id_masked ?? 'غير مسجل'}
                    </p>
                    {pair.target_address && (
                      <p className="text-xs text-text-secondary">{pair.target_address}</p>
                    )}
                  </div>
                </div>

                {pair.has_id_conflict ? (
                  <div className="flex items-center gap-2 text-xs text-status-error font-semibold">
                    <AlertTriangle className="h-4 w-4 shrink-0" aria-hidden="true" />
                    الدمج محظور لأن السجلين يحملان رقمين قوميين مختلفين (OQ-31).
                  </div>
                ) : (
                  <div className="flex flex-wrap gap-2">
                    <Button
                      variant="secondary"
                      onClick={() => {
                        setReason('');
                        setActivePair({ pair, direction: 'source_to_target' });
                      }}
                    >
                      دمج داخل: {pair.target_name}
                    </Button>
                    <Button
                      variant="ghost"
                      onClick={() => {
                        setReason('');
                        setActivePair({ pair, direction: 'target_to_source' });
                      }}
                    >
                      دمج داخل: {pair.source_name}
                    </Button>
                  </div>
                )}
              </div>
            ))}
          </div>
        )}
      </Card>

      {isSystemAdmin && (
        <Card className="space-y-3">
          <div className="flex items-center gap-2">
            <ShieldCheck className="h-5 w-5 text-brand-primary" aria-hidden="true" />
            <h2 className="text-base font-bold text-text-primary">
              سجل الوصول للوثائق الحساسة (للمدير النظام فقط)
            </h2>
          </div>
          <p className="text-xs text-text-secondary">
            سجل غير قابل للتعديل أو الحذف يوثّق رفع، استبدال، عرض، أو رفض الوصول لصور البطاقات دون
            تخزين أي صور أو أرقام قومية كاملة.
          </p>

          {logs.length === 0 ? (
            <EmptyState title="لا توجد أحداث وصول مسجلة حتى الآن" />
          ) : (
            <div className="space-y-2">
              {logs.map((log) => (
                <div
                  key={log.id}
                  className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-border-subtle bg-surface-bg px-3 py-2.5 text-xs"
                >
                  <div className="space-y-0.5">
                    <div className="flex items-center gap-2">
                      <span className="font-bold text-text-primary">
                        {SENSITIVE_ACTION_LABELS_AR[log.action] ?? log.action}
                      </span>
                      <StatusBadge
                        label={log.outcome === 'allowed' ? 'مسموح' : 'مرفوض'}
                        tone={log.outcome === 'allowed' ? 'success' : 'error'}
                      />
                    </div>
                    <p className="text-text-secondary">
                      {log.actor_name} · {formatCairoDateTime(log.created_at)}
                    </p>
                    {log.note && <p className="text-text-secondary">{log.note}</p>}
                  </div>
                </div>
              ))}
            </div>
          )}
        </Card>
      )}

      {activePair && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/45 p-4"
          role="dialog"
          aria-modal="true"
          aria-label="تأكيد الدمج اليدوي لسجلي المستحق"
          onClick={() => !merging && setActivePair(null)}
        >
          <div
            className="w-full max-w-md rounded-2xl border border-border-subtle bg-surface-card p-5 shadow-xl space-y-4"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="space-y-1.5">
              <h2 className="text-lg font-bold text-text-primary">تأكيد الدمج اليدوي لسجلي المستحق</h2>
              <p className="text-sm text-text-secondary leading-relaxed">
                سيتم الإبقاء على سجل{' '}
                <strong className="text-text-primary">
                  {activePair.direction === 'source_to_target'
                    ? activePair.pair.target_name
                    : activePair.pair.source_name}
                </strong>{' '}
                وتحويل مشاركات الحملات والمستندات إليه دون حذف أي سجل تاريخي.
              </p>
            </div>
            <TextArea
              id="merge-reason"
              label="سبب الدمج اليدوي الموثق"
              required
              rows={2}
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              placeholder="مثال: نفس الحالة سُجلت مرتين باسمين متشابهين وتم التحقق ميدانياً"
            />
            <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-start">
              <Button
                variant="danger"
                loading={merging}
                disabled={reason.trim().length < 5}
                onClick={() => void handleConfirmMerge()}
              >
                تنفيذ الدمج اليدوي
              </Button>
              <Button variant="secondary" disabled={merging} onClick={() => setActivePair(null)}>
                إلغاء
              </Button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
