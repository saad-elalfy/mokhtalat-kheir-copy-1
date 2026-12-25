import React, { useCallback, useEffect, useState } from 'react';
import { supabase } from '../../lib/supabase';
import { isMissingDbObjectError, PENDING_INC2_MIGRATION_MSG_AR } from '../../lib/supabaseErrors';
import { useCampaigns } from '../campaigns/CampaignContext';
import { createIdempotencyKey, parseEgpToCents } from '../../lib/money';
import { formatCairoDateTime, formatEgp, roundHalfUp2 } from '../../lib/normalize';
import {
  CAMPAIGN_STATUS_LABELS_AR,
  type CampaignClosureSnapshot,
  type CampaignFinancialSummary,
} from '../../types/domain';
import { Button } from '../../components/ui/Button';
import { NumericInput, Select, TextArea, TextInput } from '../../components/ui/FormFields';
import { Card, EmptyState, FeedbackBanner, LoadingState, StatusBadge } from '../../components/ui/Primitives';

export function CampaignClosure() {
  const { campaigns, selectedCampaign, selectedCampaignId, isCampaignAdmin, refreshCampaigns } = useCampaigns();
  const [summary, setSummary] = useState<CampaignFinancialSummary | null>(null);
  const [snapshots, setSnapshots] = useState<CampaignClosureSnapshot[]>([]);
  const [loading, setLoading] = useState(true);
  const [feedback, setFeedback] = useState<{ tone: 'success' | 'error'; message: string } | null>(null);

  const [disposition, setDisposition] = useState<'retained' | 'carryover'>('retained');
  const [targetCampaignId, setTargetCampaignId] = useState('');
  const [carryAmountRaw, setCarryAmountRaw] = useState('');
  const [purposeTag, setPurposeTag] = useState('');
  const [reason, setReason] = useState('');
  const [busy, setBusy] = useState(false);

  const loadData = useCallback(async () => {
    if (!supabase || !selectedCampaignId || !isCampaignAdmin) {
      setLoading(false);
      return;
    }
    setLoading(true);
    try {
      const [sumRes, snapRes] = await Promise.all([
        supabase.rpc('get_campaign_financial_summary', { p_campaign_id: selectedCampaignId }),
        supabase
          .from('campaign_closure_snapshots')
          .select('*')
          .eq('campaign_id', selectedCampaignId)
          .order('created_at', { ascending: false }),
      ]);

      if (isMissingDbObjectError(sumRes.error) || isMissingDbObjectError(snapRes.error)) {
        setFeedback({ tone: 'error', message: PENDING_INC2_MIGRATION_MSG_AR });
      }
      if (!sumRes.error && Array.isArray(sumRes.data) && sumRes.data[0]) {
        setSummary(sumRes.data[0] as CampaignFinancialSummary);
      }
      if (!snapRes.error) {
        setSnapshots((snapRes.data as CampaignClosureSnapshot[] | null) ?? []);
      }
    } catch {
      setFeedback({ tone: 'error', message: 'تعذر الاتصال بقاعدة البيانات لتحميل ملخص التسوية.' });
    }
    setLoading(false);
  }, [selectedCampaignId, isCampaignAdmin]);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  if (!selectedCampaign) {
    return <EmptyState title="اختر حملة أولاً" />;
  }
  if (!isCampaignAdmin) {
    return (
      <FeedbackBanner
        tone="error"
        message="التسوية وإغلاق الحملات وترحيل الفائض وإعادة الفتح متاحة للمدير فقط (PM #5)."
      />
    );
  }
  if (loading) return <LoadingState label="جاري تجهيز ملخص التسوية..." />;

  const otherCampaigns = campaigns.filter((c) => c.id !== selectedCampaign.id && c.status !== 'archived');

  const runAction = async (action: 'activate' | 'start_closing' | 'close' | 'archive' | 'reopen') => {
    if (!supabase) return;
    setFeedback(null);

    if (action === 'reopen' && reason.trim().length < 5) {
      setFeedback({ tone: 'error', message: 'إعادة فتح الحملة تتطلب سبباً موثقاً للمدير (5 أحرف على الأقل).' });
      return;
    }

    let carryNum: number | null = null;
    if (action === 'close' && disposition === 'carryover') {
      const rounded = roundHalfUp2(carryAmountRaw);
      if (!rounded || (parseEgpToCents(rounded) ?? 0n) <= 0n) {
        setFeedback({ tone: 'error', message: 'أدخل مبلغ ترحيل صحيح أكبر من صفر.' });
        return;
      }
      if (!targetCampaignId) {
        setFeedback({ tone: 'error', message: 'اختر الحملة المستقبِلة للترحيل.' });
        return;
      }
      if (purposeTag.trim().length < 3) {
        setFeedback({ tone: 'error', message: 'وثّق قيد غرض التبرع عند الترحيل.' });
        return;
      }
      carryNum = Number(rounded);
    }

    setBusy(true);
    const { error: rpcError } = await supabase.rpc('manage_campaign_lifecycle_inc2', {
      p_campaign_id: selectedCampaign.id,
      p_action: action,
      p_reason: reason.trim() || null,
      p_surplus_disposition: disposition,
      p_target_campaign_id: action === 'close' && disposition === 'carryover' ? targetCampaignId : null,
      p_carryover_amount_egp: carryNum,
      p_purpose_restriction_tag:
        action === 'close' && disposition === 'carryover' ? purposeTag.trim() : null,
      p_idempotency_key: createIdempotencyKey('life'),
    });
    setBusy(false);

    if (rpcError) {
      setFeedback({ tone: 'error', message: rpcError.message || 'تعذر تنفيذ إجراء دورة حياة الحملة.' });
      return;
    }

    setReason('');
    setCarryAmountRaw('');
    setPurposeTag('');
    setFeedback({ tone: 'success', message: 'تم تحديث حالة الحملة وتوثيق العملية في سجل التدقيق.' });
    await refreshCampaigns();
    await loadData();
  };

  return (
    <div className="space-y-5">
      {feedback && (
        <FeedbackBanner tone={feedback.tone} message={feedback.message} onDismiss={() => setFeedback(null)} />
      )}

      <Card className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-lg font-bold text-text-primary">إغلاق وتسوية «{selectedCampaign.name}»</h2>
            <p className="text-xs text-text-secondary">
              لا يُشترط تصفير الرصيد للإغلاق (OQ-18). الفائض المُحتفظ به يصبح غير قابل للصرف.
            </p>
          </div>
          <StatusBadge
            label={CAMPAIGN_STATUS_LABELS_AR[selectedCampaign.status]}
            tone={selectedCampaign.status === 'active' ? 'success' : 'warning'}
          />
        </div>

        {summary && (
          <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 text-sm">
            <div className="rounded-xl bg-surface-bg p-3">
              <p className="text-xs text-text-secondary">إجمالي النقدية (شامل المحجوز)</p>
              <p className="tabular-nums font-bold text-brand-primary">{formatEgp(summary.campaign_total_cash_egp)}</p>
            </div>
            <div className="rounded-xl bg-surface-bg p-3">
              <p className="text-xs text-text-secondary">المتاح للصرف</p>
              <p className="tabular-nums font-bold text-text-primary">{formatEgp(summary.total_available_cash_egp)}</p>
            </div>
            <div className="rounded-xl bg-surface-bg p-3">
              <p className="text-xs text-text-secondary">تحويلات محجوزة</p>
              <p className="tabular-nums font-bold text-status-warning">{formatEgp(summary.total_reserved_outgoing_egp)}</p>
            </div>
            <div className="rounded-xl bg-surface-bg p-3">
              <p className="text-xs text-text-secondary">مستحقات شخصية متبقية (رد المستحقات)</p>
              <p className="tabular-nums font-bold text-text-primary">{formatEgp(summary.outstanding_reimbursements_egp)}</p>
            </div>
            <div className="rounded-xl bg-surface-bg p-3">
              <p className="text-xs text-text-secondary">مصروفات بانتظار المراجعة</p>
              <p className="tabular-nums font-bold text-text-primary">{summary.pending_review_count}</p>
            </div>
            <div className="rounded-xl bg-surface-bg p-3">
              <p className="text-xs text-text-secondary">مصروفات معترض عليها</p>
              <p className="tabular-nums font-bold text-status-error">{summary.disputed_expenses_count}</p>
            </div>
          </div>
        )}

        {(selectedCampaign.status === 'active' || selectedCampaign.status === 'closing') && (
          <div className="space-y-3 rounded-xl border border-border-subtle bg-surface-bg/60 p-3.5">
            <Select
              id="close-disp"
              label="التعامل مع الفائض المالي عند الإغلاق"
              value={disposition}
              onChange={(e) => setDisposition(e.target.value as 'retained' | 'carryover')}
              options={[
                { value: 'retained', label: 'الاحتفاظ بالفائض داخل الحملة (غير قابل للصرف)' },
                { value: 'carryover', label: 'ترحيل جزء أو كل متاح الخزينة لحملة أخرى (منفصل عن التبرعات)' },
              ]}
            />

            {disposition === 'carryover' && (
              <div className="space-y-3">
                <Select
                  id="close-target"
                  label="الحملة المستقبِلة"
                  value={targetCampaignId}
                  onChange={(e) => setTargetCampaignId(e.target.value)}
                  options={[
                    { value: '', label: '— اختر حملة —' },
                    ...otherCampaigns.map((c) => ({ value: c.id, label: c.name })),
                  ]}
                />
                <div className="grid gap-3 sm:grid-cols-2">
                  <NumericInput
                    id="close-carry-amt"
                    label="مبلغ الترحيل من الخزينة (ج.م)"
                    suffix="ج.م"
                    value={carryAmountRaw}
                    onValueChange={setCarryAmountRaw}
                  />
                  <TextInput
                    id="close-purpose"
                    label="قيد غرض التبرع"
                    value={purposeTag}
                    onChange={(e) => setPurposeTag(e.target.value)}
                    placeholder="مثال: فائض شنط غذائية"
                  />
                </div>
              </div>
            )}
          </div>
        )}

        <TextArea
          id="life-reason"
          label={
            selectedCampaign.status === 'closed' || selectedCampaign.status === 'archived'
              ? 'سبب إعادة الفتح (مطلوب للمدير — OQ-30)'
              : 'ملاحظات أو سبب الإجراء (اختياري)'
          }
          value={reason}
          onChange={(e) => setReason(e.target.value)}
        />

        <div className="flex flex-wrap gap-2">
          {selectedCampaign.status === 'draft' && (
            <Button loading={busy} onClick={() => void runAction('activate')}>
              تفعيل الحملة
            </Button>
          )}
          {selectedCampaign.status === 'active' && (
            <>
              <Button variant="secondary" loading={busy} onClick={() => void runAction('start_closing')}>
                بدء المراجعة والإغلاق
              </Button>
              <Button loading={busy} onClick={() => void runAction('close')}>
                إغلاق الحملة وحفظ لقطة التسوية
              </Button>
            </>
          )}
          {selectedCampaign.status === 'closing' && (
            <Button loading={busy} onClick={() => void runAction('close')}>
              إغلاق الحملة نهائياً وحفظ اللقطة
            </Button>
          )}
          {selectedCampaign.status === 'closed' && (
            <>
              <Button variant="secondary" loading={busy} onClick={() => void runAction('archive')}>
                أرشفة للقراءة فقط
              </Button>
              <Button variant="danger" loading={busy} onClick={() => void runAction('reopen')}>
                إعادة فتح الحملة (مدير)
              </Button>
            </>
          )}
          {selectedCampaign.status === 'archived' && (
            <Button variant="danger" loading={busy} onClick={() => void runAction('reopen')}>
              إعادة فتح الحملة (مدير)
            </Button>
          )}
        </div>
      </Card>

      {snapshots.length > 0 && (
        <Card className="space-y-3">
          <h3 className="text-base font-bold text-text-primary">لقطات التسوية والإغلاق السابقة</h3>
          {snapshots.map((snap) => (
            <div
              key={snap.id}
              className="rounded-xl border border-border-subtle bg-surface-bg/60 p-3 text-xs space-y-1"
            >
              <p className="font-bold text-text-primary">{formatCairoDateTime(snap.created_at)}</p>
              <p className="text-text-secondary">
                النقدية الكلية: <strong className="tabular-nums">{formatEgp(snap.total_cash_egp)}</strong> · الخزينة:{' '}
                <strong className="tabular-nums">{formatEgp(snap.treasury_available_egp)}</strong> · محجوز:{' '}
                <strong className="tabular-nums">{formatEgp(snap.reserved_transfers_egp)}</strong> · القرار:{' '}
                <strong>
                  {snap.surplus_disposition === 'carryover'
                    ? 'ترحيل فائض'
                    : snap.surplus_disposition === 'retained'
                      ? 'احتفاظ غير قابل للصرف'
                      : 'رصيد صفري'}
                </strong>
              </p>
              {snap.notes && <p className="text-text-secondary">{snap.notes}</p>}
            </div>
          ))}
        </Card>
      )}
    </div>
  );
}
