import React, { useEffect, useState } from 'react';
import { supabase } from '../../lib/supabase';
import { createIdempotencyKey } from '../../lib/money';
import { reversalSchema } from '../../lib/validation';
import type { FinancialReversalTarget } from '../../types/domain';
import { Button } from '../../components/ui/Button';
import { TextArea } from '../../components/ui/FormFields';
import { FeedbackBanner } from '../../components/ui/Primitives';

const TARGET_LABELS: Record<FinancialReversalTarget, string> = {
  donation: 'التبرع',
  expense: 'المصروف',
  reimbursement_settlement: 'دفعة رد المستحقات',
  internal_transfer: 'التحويل المؤكد',
};

export function ReversalModal({
  open,
  targetType,
  targetId,
  summary,
  onClose,
  onSuccess,
}: {
  open: boolean;
  targetType: FinancialReversalTarget;
  targetId: string;
  summary: string;
  onClose: () => void;
  onSuccess: () => void;
}) {
  const [reason, setReason] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [idempotencyKey, setIdempotencyKey] = useState(() => createIdempotencyKey('rev'));

  useEffect(() => {
    if (open) {
      setReason('');
      setError(null);
      setIdempotencyKey(createIdempotencyKey('rev'));
    }
  }, [open, targetId]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !submitting) onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, submitting, onClose]);

  if (!open) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!supabase) return;
    setError(null);

    const parsed = reversalSchema.safeParse({ reason });
    if (!parsed.success) {
      setError(parsed.error.issues[0]?.message ?? 'يرجى توثيق السبب.');
      return;
    }

    setSubmitting(true);
    const { error: rpcError } = await supabase.rpc('reverse_financial_entry', {
      p_target_type: targetType,
      p_target_id: targetId,
      p_reason: parsed.data.reason,
      p_idempotency_key: idempotencyKey,
    });
    setSubmitting(false);

    if (rpcError) {
      setError(rpcError.message || 'تعذر تنفيذ العكس المالي.');
      return;
    }

    onSuccess();
    onClose();
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/45 p-4"
      role="dialog"
      aria-modal="true"
      aria-label="تأكيد عكس قيد مالي"
      onClick={() => !submitting && onClose()}
    >
      <form
        onSubmit={handleSubmit}
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-md rounded-2xl border border-border-subtle bg-surface-card p-5 shadow-lg space-y-4"
      >
        <div className="space-y-1">
          <h2 className="text-lg font-bold text-text-primary">
            عكس {TARGET_LABELS[targetType]} (للمدير فقط)
          </h2>
          <p className="text-sm text-text-secondary leading-relaxed">
            سيبقى السجل الأصلي محفوظاً بالكامل، وسيُضاف قيد عكسي موثق في سجل التدقيق:{' '}
            <strong className="text-text-primary">{summary}</strong>
          </p>
        </div>

        {error && <FeedbackBanner tone="error" message={error} />}

        <TextArea
          id="rev-reason"
          label="سبب العكس المالي"
          required
          value={reason}
          onChange={(e) => setReason(e.target.value)}
          placeholder="مثال: تم إدخال المبلغ بالخطأ وتم التحقق من السجل الورقي"
        />

        <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-start">
          <Button type="submit" variant="danger" loading={submitting}>
            تأكيد العكس المالي
          </Button>
          <Button type="button" variant="secondary" disabled={submitting} onClick={onClose}>
            إلغاء
          </Button>
        </div>
      </form>
    </div>
  );
}
