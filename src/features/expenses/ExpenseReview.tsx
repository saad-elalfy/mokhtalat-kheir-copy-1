import React, { useState } from 'react';
import { Eye, RotateCcw } from 'lucide-react';
import { supabase } from '../../lib/supabase';
import { useAuth } from '../auth/AuthContext';
import { useCampaigns } from '../campaigns/CampaignContext';
import { formatCairoDate, formatEgp } from '../../lib/normalize';
import {
  EXPENSE_REVIEW_LABELS_AR,
  type CampaignDirectoryMember,
  type ExpenseRecord,
  type ExpenseReviewStatus,
} from '../../types/domain';
import { createReceiptSignedUrl } from './receiptStorage';
import { ReversalModal } from '../admin/ReversalModal';
import { Button } from '../../components/ui/Button';
import { TextArea } from '../../components/ui/FormFields';
import { EmptyState, FeedbackBanner, StatusBadge } from '../../components/ui/Primitives';

const STATUS_TONE: Record<ExpenseReviewStatus, 'warning' | 'success' | 'error' | 'info'> = {
  pending_review: 'warning',
  reviewed: 'success',
  disputed: 'error',
  resolved: 'info',
};

export function ExpenseReview({
  expenses,
  directory,
  onChanged,
}: {
  expenses: ExpenseRecord[];
  directory: CampaignDirectoryMember[];
  onChanged: (msg: string) => void;
}) {
  const { profile } = useAuth();
  const { selectedRole, isCampaignAdmin } = useCampaigns();
  const canReview = isCampaignAdmin || selectedRole === 'supervisor';

  const [filter, setFilter] = useState<'all' | ExpenseReviewStatus>('all');
  const [actionTarget, setActionTarget] = useState<{ exp: ExpenseRecord; next: ExpenseReviewStatus } | null>(null);
  const [reason, setReason] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [receiptUrl, setReceiptUrl] = useState<{ expId: string; url: string } | null>(null);
  const [reverseTarget, setReverseTarget] = useState<ExpenseRecord | null>(null);

  const memberName = (id: string | null) =>
    directory.find((m) => m.user_id === id)?.full_name ?? 'عضو';

  const reversedIds = new Set(expenses.filter((e) => e.reversal_of).map((e) => e.reversal_of as string));
  const filtered = filter === 'all' ? expenses : expenses.filter((e) => e.review_status === filter);

  const handleOpenReceipt = async (exp: ExpenseRecord) => {
    if (!exp.receipt_storage_path) return;
    setError(null);
    const res = await createReceiptSignedUrl(exp.receipt_storage_path);
    if (res.error || !res.url) {
      setError(res.error ?? 'تعذر فتح الإيصال.');
      return;
    }
    setReceiptUrl({ expId: exp.id, url: res.url });
  };

  const handleConfirmReview = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!supabase || !actionTarget) return;
    setError(null);

    if (actionTarget.next === 'disputed' && reason.trim().length < 3) {
      setError('تسجيل الاعتراض يتطلب سبباً واضحاً.');
      return;
    }
    if (actionTarget.next === 'resolved' && reason.trim().length < 5) {
      setError('حل الاعتراض يتطلب توثيق سبب وقرار المعالجة (5 أحرف على الأقل).');
      return;
    }

    setSubmitting(true);
    const { error: rpcError } = await supabase.rpc('review_expense', {
      p_expense_id: actionTarget.exp.id,
      p_next_status: actionTarget.next,
      p_reason: reason.trim() || null,
    });
    setSubmitting(false);

    if (rpcError) {
      setError(rpcError.message || 'تعذر تحديث حالة المراجعة.');
      return;
    }

    setActionTarget(null);
    setReason('');
    onChanged('تم تحديث حالة مراجعة المصروف وتوثيقها في سجل التدقيق.');
  };

  return (
    <div className="space-y-3.5">
      {error && <FeedbackBanner tone="error" message={error} onDismiss={() => setError(null)} />}

      <div className="flex flex-wrap gap-1.5" role="group" aria-label="تصفية المصروفات">
        {(
          [
            { id: 'all', label: 'الكل' },
            { id: 'pending_review', label: 'بانتظار المراجعة' },
            { id: 'reviewed', label: 'تمت المراجعة' },
            { id: 'disputed', label: 'معترض عليه' },
            { id: 'resolved', label: 'تمت التسوية' },
          ] as const
        ).map((item) => (
          <button
            key={item.id}
            type="button"
            onClick={() => setFilter(item.id)}
            className={`min-h-[38px] rounded-xl border px-3 text-xs font-semibold cursor-pointer ${
              filter === item.id
                ? 'border-brand-primary bg-brand-primary text-white'
                : 'border-border-subtle bg-surface-bg text-text-secondary'
            }`}
          >
            {item.label}
          </button>
        ))}
      </div>

      {filtered.length === 0 ? (
        <EmptyState title="لا توجد مصروفات مطابقة للتصفية" />
      ) : (
        <div className="space-y-2.5">
          {filtered.map((exp) => {
            const isSelfRecorded = exp.recorded_by === profile?.id;
            const isReversed = reversedIds.has(exp.id);
            const canSeeReceipt =
              Boolean(exp.receipt_storage_path) && (canReview || isSelfRecorded || exp.purchaser_user_id === profile?.id);

            return (
              <div
                key={exp.id}
                className="rounded-xl border border-border-subtle bg-surface-bg/60 p-3.5 space-y-2"
              >
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div className="space-y-1 min-w-0">
                    <p className="font-bold text-text-primary">{exp.description}</p>
                    <p className="text-xs text-text-secondary">
                      {exp.category} · {formatCairoDate(exp.expense_date)} · المشتري: {memberName(exp.purchaser_user_id)}
                    </p>
                  </div>
                  <div className="text-end space-y-1">
                    <p className="tabular-nums font-bold text-text-primary">
                      {exp.is_reversal ? '-' : ''}
                      {formatEgp(exp.total_egp)}
                    </p>
                    <div className="flex flex-wrap justify-end gap-1">
                      <StatusBadge
                        label={EXPENSE_REVIEW_LABELS_AR[exp.review_status]}
                        tone={STATUS_TONE[exp.review_status]}
                      />
                      {exp.is_reversal && <StatusBadge label="قيد عكسي" tone="error" />}
                      {isReversed && <StatusBadge label="تم عكسه" tone="warning" />}
                    </div>
                  </div>
                </div>

                <p className="text-xs text-text-secondary">
                  أموال الحملة: <strong className="tabular-nums">{formatEgp(exp.campaign_funded_egp)}</strong> · المال
                  الشخصي: <strong className="tabular-nums">{formatEgp(exp.personal_funded_egp)}</strong>
                  {Number(exp.personal_funded_egp) > 0
                    ? ` · العضو صاحب المستحقات: ${memberName(exp.purchaser_user_id)}`
                    : ''}
                  {exp.supplier_name ? ` · المورد: ${exp.supplier_name}` : ''}
                </p>

                {exp.reversal_reason && (
                  <p className="text-xs text-status-error">سبب العكس: {exp.reversal_reason}</p>
                )}

                {receiptUrl?.expId === exp.id && (
                  <div className="rounded-xl border border-border-subtle bg-surface-card p-2 text-xs flex items-center justify-between gap-2">
                    <span>رابط الإيصال المؤقت جاهز (صالح لمدة دقيقتين).</span>
                    <a
                      href={receiptUrl.url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="font-bold text-brand-primary underline"
                    >
                      فتح الإيصال
                    </a>
                  </div>
                )}

                <div className="flex flex-wrap gap-2 pt-1">
                  {canSeeReceipt && (
                    <Button variant="ghost" onClick={() => void handleOpenReceipt(exp)}>
                      <Eye className="h-4 w-4" aria-hidden="true" />
                      عرض الإيصال
                    </Button>
                  )}

                  {canReview && !exp.is_reversal && !isReversed && exp.review_status === 'pending_review' && (
                    <>
                      <Button
                        variant="secondary"
                        disabled={isSelfRecorded}
                        title={isSelfRecorded ? 'ممنوع المراجعة الذاتية (BR-027)' : undefined}
                        onClick={() => {
                          setActionTarget({ exp, next: 'reviewed' });
                          setReason('');
                          setError(null);
                        }}
                      >
                        اعتماد المراجعة
                      </Button>
                      <Button
                        variant="ghost"
                        disabled={isSelfRecorded}
                        onClick={() => {
                          setActionTarget({ exp, next: 'disputed' });
                          setReason('');
                          setError(null);
                        }}
                      >
                        اعتراض
                      </Button>
                    </>
                  )}

                  {canReview && !exp.is_reversal && !isReversed && exp.review_status === 'reviewed' && (
                    <Button
                      variant="ghost"
                      disabled={isSelfRecorded}
                      onClick={() => {
                        setActionTarget({ exp, next: 'disputed' });
                        setReason('');
                        setError(null);
                      }}
                    >
                      اعتراض
                    </Button>
                  )}

                  {isCampaignAdmin && !exp.is_reversal && !isReversed && exp.review_status === 'disputed' && (
                    <Button
                      variant="secondary"
                      disabled={isSelfRecorded}
                      onClick={() => {
                        setActionTarget({ exp, next: 'resolved' });
                        setReason('');
                        setError(null);
                      }}
                    >
                      تسوية الاعتراض (مدير)
                    </Button>
                  )}

                  {isCampaignAdmin && !exp.is_reversal && !isReversed && (
                    <Button variant="ghost" onClick={() => setReverseTarget(exp)}>
                      <RotateCcw className="h-4 w-4" aria-hidden="true" />
                      عكس المصروف
                    </Button>
                  )}
                </div>

                {canReview && isSelfRecorded && exp.review_status === 'pending_review' && !exp.is_reversal && (
                  <p className="text-[11px] text-text-secondary">
                    لا يمكنك مراجعة مصروف سجلته بنفسك (يجب أن يراجعه مشرف أو مدير آخر — BR-027).
                  </p>
                )}
              </div>
            );
          })}
        </div>
      )}

      {actionTarget && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/45 p-4"
          role="dialog"
          aria-modal="true"
          onClick={() => !submitting && setActionTarget(null)}
        >
          <form
            onSubmit={handleConfirmReview}
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-md rounded-2xl border border-border-subtle bg-surface-card p-5 shadow-lg space-y-4"
          >
            <h3 className="text-lg font-bold text-text-primary">
              {actionTarget.next === 'reviewed'
                ? 'اعتماد مراجعة المصروف'
                : actionTarget.next === 'disputed'
                  ? 'تسجيل اعتراض على المصروف'
                  : 'تسوية الاعتراض (قرار المدير)'}
            </h3>
            <p className="text-sm text-text-secondary">
              {actionTarget.exp.description} —{' '}
              <strong className="tabular-nums text-text-primary">{formatEgp(actionTarget.exp.total_egp)}</strong>
            </p>
            {actionTarget.next === 'disputed' && (
              <p className="text-xs text-status-warning">
                ملاحظة: تسجيل الاعتراض يحافظ على المصروف وأثره النقدي كما هو ولا يحذفه (BR-011).
              </p>
            )}
            <TextArea
              id="rev-note"
              label={actionTarget.next === 'reviewed' ? 'ملاحظات المراجعة (اختياري)' : 'السبب / قرار المعالجة'}
              required={actionTarget.next !== 'reviewed'}
              value={reason}
              onChange={(e) => setReason(e.target.value)}
            />
            {error && <FeedbackBanner tone="error" message={error} />}
            <div className="flex flex-col-reverse gap-2 sm:flex-row">
              <Button type="submit" loading={submitting}>
                تأكيد
              </Button>
              <Button type="button" variant="secondary" disabled={submitting} onClick={() => setActionTarget(null)}>
                إلغاء
              </Button>
            </div>
          </form>
        </div>
      )}

      {reverseTarget && (
        <ReversalModal
          open
          targetType="expense"
          targetId={reverseTarget.id}
          summary={`${reverseTarget.description} (${formatEgp(reverseTarget.total_egp)})`}
          onClose={() => setReverseTarget(null)}
          onSuccess={() => onChanged('تم عكس المصروف بنجاح بقيد عكسي موثق.')}
        />
      )}
    </div>
  );
}
