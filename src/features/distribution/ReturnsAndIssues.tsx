import React, { useMemo, useState } from 'react';
import { AlertTriangle, Check, RotateCcw, X } from 'lucide-react';
import { supabase } from '../../lib/supabase';
import { bagIssueSchema, parsePositiveInt } from '../../lib/validation';
import {
  BAG_ISSUE_KIND_LABELS_AR,
  BAG_ISSUE_SOURCE_LABELS_AR,
  BAG_ISSUE_STATUS_LABELS_AR,
  BAG_RESOLUTION_OUTCOME_LABELS_AR,
  type BagIssueKind,
  type BagIssueRecord,
  type BagIssueSource,
  type BagIssueStatus,
  type MemberBagCustodyRow,
} from '../../types/domain';
import { Button } from '../../components/ui/Button';
import { NumericInput, Select, TextArea, TextInput } from '../../components/ui/FormFields';
import {
  Card,
  EmptyState,
  FeedbackBanner,
  StatusBadge,
  type Tone,
} from '../../components/ui/Primitives';

function todayIso(): string {
  return new Date().toISOString().slice(0, 10);
}

function issueStatusTone(status: BagIssueStatus): Tone {
  if (status === 'confirmed' || status === 'resolved') return 'success';
  if (status === 'pending') return 'warning';
  if (status === 'disputed' || status === 'rejected') return 'error';
  return 'neutral';
}

export function ReturnsAndIssues({
  campaignId,
  actorId,
  isSupervisorOrAdmin,
  availableStockQty,
  custodyRows,
  issues,
  onRefresh,
}: {
  campaignId: string;
  actorId: string;
  isSupervisorOrAdmin: boolean;
  availableStockQty: number;
  custodyRows: MemberBagCustodyRow[];
  issues: BagIssueRecord[];
  onRefresh: () => Promise<void>;
}) {
  const [feedback, setFeedback] = useState<{ tone: 'success' | 'error'; message: string } | null>(null);

  const [sourceKind, setSourceKind] = useState<BagIssueSource>('member_custody');
  const [issueKind, setIssueKind] = useState<BagIssueKind>('return');
  const [memberUserId, setMemberUserId] = useState(actorId);
  const [qtyRaw, setQtyRaw] = useState('');
  const [issueDate, setIssueDate] = useState(todayIso());
  const [reason, setReason] = useState('');
  const [submitting, setSubmitting] = useState(false);

  // Review state (S/A)
  const [reviewingId, setReviewingId] = useState<string | null>(null);
  const [reviewReason, setReviewReason] = useState('');
  const [reviewSaving, setReviewSaving] = useState(false);

  const effectiveMemberId = isSupervisorOrAdmin ? memberUserId : actorId;

  const maxAvailable = useMemo(() => {
    if (sourceKind === 'available_stock') return availableStockQty;
    const row = custodyRows.find((r) => r.member_user_id === effectiveMemberId);
    return row?.available_custody_qty ?? 0;
  }, [sourceKind, availableStockQty, custodyRows, effectiveMemberId]);

  const handleSourceChange = (next: BagIssueSource) => {
    setSourceKind(next);
    if (next === 'available_stock' && issueKind === 'return') {
      setIssueKind('damage');
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!supabase) return;
    setFeedback(null);

    const parsed = bagIssueSchema.safeParse({
      campaign_id: campaignId,
      issue_kind: issueKind,
      source_kind: sourceKind,
      member_user_id: sourceKind === 'member_custody' ? effectiveMemberId : undefined,
      qty_raw: qtyRaw,
      issue_date: issueDate,
      reason,
      max_qty: maxAvailable,
    });
    if (!parsed.success) {
      setFeedback({ tone: 'error', message: parsed.error.issues[0]?.message ?? 'يرجى مراجعة البيانات.' });
      return;
    }

    const qty = parsePositiveInt(qtyRaw);
    if (qty === null) return;

    setSubmitting(true);
    try {
      const { error } = await supabase.rpc('record_bag_issue', {
        p_campaign_id: campaignId,
        p_issue_kind: issueKind,
        p_source_kind: sourceKind,
        p_qty: qty,
        p_reason: reason.trim(),
        p_member_user_id: sourceKind === 'member_custody' ? effectiveMemberId : null,
        p_issue_date: issueDate,
        p_idempotency_key: crypto.randomUUID(),
      });
      if (error) {
        setFeedback({ tone: 'error', message: error.message || 'تعذر تسجيل الحركة.' });
      } else {
        setQtyRaw('');
        setReason('');
        setFeedback({
          tone: 'success',
          message: 'تم تسجيل الحركة وحجز الكمية فوراً بانتظار مراجعة المشرف.',
        });
        await onRefresh();
      }
    } catch {
      setFeedback({ tone: 'error', message: 'حدث خطأ أثناء تسجيل الحركة.' });
    }
    setSubmitting(false);
  };

  const handleReview = async (issueId: string, decision: 'confirm' | 'reject' | 'dispute') => {
    if (!supabase) return;
    setFeedback(null);
    if (decision === 'dispute' && reviewReason.trim().length < 3) {
      setFeedback({ tone: 'error', message: 'سبب الاعتراض مطلوب (3 أحرف على الأقل) لحجز الكمية للنزاع.' });
      return;
    }
    setReviewSaving(true);
    try {
      const { error } = await supabase.rpc('review_bag_issue', {
        p_issue_id: issueId,
        p_decision: decision,
        p_reason: reviewReason.trim() || null,
      });
      if (error) {
        setFeedback({ tone: 'error', message: error.message || 'تعذر تنفيذ القرار.' });
      } else {
        setReviewingId(null);
        setReviewReason('');
        setFeedback({
          tone: 'success',
          message:
            decision === 'confirm'
              ? 'تم تأكيد الحركة وتحديث الرصيد النهائي.'
              : decision === 'reject'
                ? 'تم رفض الحركة وإعادة الكمية إلى الرصيد المتاح.'
                : 'تم تحويل الحركة إلى حالة نزاع محجوز ليحسمها المدير من صفحة الإدارة.',
        });
        await onRefresh();
      }
    } catch {
      setFeedback({ tone: 'error', message: 'حدث خطأ أثناء المراجعة.' });
    }
    setReviewSaving(false);
  };

  return (
    <div className="space-y-4">
      {feedback && (
        <FeedbackBanner
          tone={feedback.tone}
          message={feedback.message}
          onDismiss={() => setFeedback(null)}
        />
      )}

      <Card className="space-y-4">
        <h2 className="text-base font-bold text-text-primary flex items-center gap-2">
          <RotateCcw className="h-5 w-5 text-brand-primary" aria-hidden="true" />
          تسجيل مرتجع أو تالف أو مفقود
        </h2>
        <p className="text-xs text-text-secondary">
          تُحجز الكمية تلقائياً فور تسجيلها حتى يؤكدها المشرف أو يحسمها المدير عند الاعتراض، فلا يُعاد توزيعها بالخطأ.
        </p>

        <form onSubmit={(e) => void handleSubmit(e)} className="space-y-3">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            {isSupervisorOrAdmin && (
              <Select
                id="iss-source"
                label="مصدر الشنط"
                value={sourceKind}
                onChange={(e) => handleSourceChange(e.target.value as BagIssueSource)}
                options={[
                  { value: 'member_custody', label: 'من عهدة عضو فريق' },
                  { value: 'available_stock', label: 'من المخزون المتاح العام' },
                ]}
              />
            )}

            <Select
              id="iss-kind"
              label="نوع الحركة"
              value={issueKind}
              onChange={(e) => setIssueKind(e.target.value as BagIssueKind)}
              options={
                sourceKind === 'available_stock'
                  ? [
                      { value: 'damage', label: 'تالف' },
                      { value: 'loss', label: 'مفقود' },
                    ]
                  : [
                      { value: 'return', label: 'مرتجع سليم للمخزن' },
                      { value: 'damage', label: 'تالف' },
                      { value: 'loss', label: 'مفقود' },
                    ]
              }
            />

            {sourceKind === 'member_custody' && isSupervisorOrAdmin && (
              <Select
                id="iss-member"
                label="العضو صاحب العهدة"
                value={memberUserId}
                onChange={(e) => setMemberUserId(e.target.value)}
                options={custodyRows.map((c) => ({
                  value: c.member_user_id,
                  label: `${c.full_name} (متاح: ${c.available_custody_qty})`,
                }))}
              />
            )}

            <NumericInput
              id="iss-qty"
              label="الكمية"
              required
              value={qtyRaw}
              onValueChange={setQtyRaw}
              placeholder="مثال: 1"
              suffix="شنطة"
              hint={`المتاح حالياً من هذا المصدر: ${maxAvailable} شنطة`}
            />

            <TextInput
              id="iss-date"
              label="تاريخ الحركة"
              type="date"
              required
              value={issueDate}
              onChange={(e) => setIssueDate(e.target.value)}
            />
          </div>

          <TextArea
            id="iss-reason"
            label="السبب الموثق"
            required
            rows={2}
            value={reason}
            onChange={(e) => setReason(e.target.value)}
            placeholder="وضح سبب الإرجاع أو التلف أو الفقد"
          />

          <Button type="submit" loading={submitting} disabled={maxAvailable === 0}>
            تسجيل وحجز الكمية للمراجعة
          </Button>
        </form>
      </Card>

      <div className="space-y-3">
        <h3 className="text-base font-bold text-text-primary">سجل المرتجعات والتالف والمفقود</h3>
        {issues.length === 0 ? (
          <EmptyState title="لا توجد حركات مرتجع أو تالف أو مفقود" />
        ) : (
          issues.map((iss) => {
            const canReview = isSupervisorOrAdmin && iss.status === 'pending';
            const isOpen = reviewingId === iss.id;

            return (
              <Card key={iss.id} className="space-y-2.5">
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div>
                    <p className="text-sm font-bold text-text-primary">
                      {BAG_ISSUE_KIND_LABELS_AR[iss.issue_kind]} —{' '}
                      <span className="tabular-nums text-brand-primary">{iss.qty} شنطة</span>
                    </p>
                    <p className="text-xs text-text-secondary tabular-nums">
                      {BAG_ISSUE_SOURCE_LABELS_AR[iss.source_kind]}
                      {iss.member_name ? ` (${iss.member_name})` : ''} · {iss.issue_date}
                    </p>
                  </div>
                  <StatusBadge
                    label={BAG_ISSUE_STATUS_LABELS_AR[iss.status]}
                    tone={issueStatusTone(iss.status)}
                  />
                </div>

                <p className="text-xs text-text-primary bg-surface-bg rounded-xl p-2.5">{iss.reason}</p>

                {iss.review_reason && (
                  <p className="text-xs text-text-secondary">
                    <strong className="text-text-primary">ملاحظة المراجعة:</strong> {iss.review_reason}
                  </p>
                )}
                {iss.resolution_outcome && (
                  <p className="text-xs text-status-success font-medium">
                    قرار المدير: {BAG_RESOLUTION_OUTCOME_LABELS_AR[iss.resolution_outcome]}
                    {iss.resolution_reason ? ` — ${iss.resolution_reason}` : ''}
                  </p>
                )}

                {canReview && !isOpen && (
                  <Button variant="secondary" onClick={() => setReviewingId(iss.id)}>
                    مراجعة المشرف / المدير
                  </Button>
                )}

                {canReview && isOpen && (
                  <div className="rounded-xl border border-border-subtle bg-surface-bg p-3 space-y-3">
                    <TextInput
                      id={`iss-rev-${iss.id}`}
                      label="سبب أو ملاحظة القرار (إلزامي للاعتراض)"
                      value={reviewReason}
                      onChange={(e) => setReviewReason(e.target.value)}
                      placeholder="اكتب ملاحظة التأكيد أو سبب النزاع"
                    />
                    <div className="flex flex-wrap gap-2">
                      <Button
                        loading={reviewSaving}
                        onClick={() => void handleReview(iss.id, 'confirm')}
                      >
                        <Check className="h-4 w-4" aria-hidden="true" />
                        تأكيد
                      </Button>
                      <Button
                        variant="secondary"
                        loading={reviewSaving}
                        onClick={() => void handleReview(iss.id, 'reject')}
                      >
                        <X className="h-4 w-4" aria-hidden="true" />
                        رفض وإعادة للرصيد
                      </Button>
                      <Button
                        variant="danger"
                        loading={reviewSaving}
                        onClick={() => void handleReview(iss.id, 'dispute')}
                      >
                        <AlertTriangle className="h-4 w-4" aria-hidden="true" />
                        تعليق كنزاع للمدير
                      </Button>
                      <Button
                        variant="ghost"
                        disabled={reviewSaving}
                        onClick={() => {
                          setReviewingId(null);
                          setReviewReason('');
                        }}
                      >
                        إلغاء
                      </Button>
                    </div>
                  </div>
                )}
              </Card>
            );
          })
        )}
      </div>
    </div>
  );
}
