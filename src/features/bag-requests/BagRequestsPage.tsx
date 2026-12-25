import React, { useCallback, useEffect, useState } from 'react';
import { Check, Package, X } from 'lucide-react';
import { supabase } from '../../lib/supabase';
import { isMissingDbObjectError, PENDING_INC4_MIGRATION_MSG_AR } from '../../lib/supabaseErrors';
import { bagRequestSchema, bagReviewSchema, parsePositiveInt } from '../../lib/validation';
import { useAuth } from '../auth/AuthContext';
import { useCampaigns } from '../campaigns/CampaignContext';
import {
  BAG_REQUEST_STATUS_LABELS_AR,
  type BagRequestRecord,
  type BagRequestStatus,
} from '../../types/domain';
import { Button } from '../../components/ui/Button';
import { NumericInput, TextArea, TextInput } from '../../components/ui/FormFields';
import {
  Card,
  CollapsibleSection,
  EmptyState,
  FeedbackBanner,
  LoadingState,
  StatusBadge,
  type Tone,
} from '../../components/ui/Primitives';

function todayIso(): string {
  return new Date().toISOString().slice(0, 10);
}

function statusTone(status: BagRequestStatus): Tone {
  if (status === 'approved') return 'success';
  if (status === 'partially_approved') return 'info';
  if (status === 'pending') return 'warning';
  if (status === 'rejected') return 'error';
  return 'neutral';
}

export function BagRequestsPage() {
  const { isSystemAdmin } = useAuth();
  const { selectedCampaign, selectedCampaignId, selectedRole, isCampaignAdmin } = useCampaigns();
  const isSupervisorOrAdmin = isSystemAdmin || isCampaignAdmin || selectedRole === 'supervisor';
  const canCreate = selectedCampaign?.status === 'active' || selectedCampaign?.status === 'closing';

  const [requests, setRequests] = useState<BagRequestRecord[]>([]);
  const [loading, setLoading] = useState(false);
  const [pendingInc4, setPendingInc4] = useState(false);
  const [feedback, setFeedback] = useState<{ tone: 'success' | 'error' | 'warning'; message: string } | null>(null);

  // Create form (quantity-first, optional beneficiary hints collapsed — OQ-10)
  const [requestedQtyRaw, setRequestedQtyRaw] = useState('');
  const [requestDate, setRequestDate] = useState(todayIso());
  const [beneficiaryHints, setBeneficiaryHints] = useState('');
  const [notes, setNotes] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});

  // Review state (S/A)
  const [reviewingId, setReviewingId] = useState<string | null>(null);
  const [reviewQtyRaw, setReviewQtyRaw] = useState('');
  const [reviewNotes, setReviewNotes] = useState('');
  const [reviewSaving, setReviewSaving] = useState(false);

  const loadRequests = useCallback(async () => {
    if (!supabase || !selectedCampaignId) {
      setRequests([]);
      return;
    }
    setLoading(true);
    setPendingInc4(false);
    try {
      const { data, error } = await supabase.rpc('list_bag_requests', {
        p_campaign_id: selectedCampaignId,
      });
      if (error) {
        setRequests([]);
        if (isMissingDbObjectError(error)) {
          setPendingInc4(true);
        } else {
          setFeedback({ tone: 'error', message: error.message || 'تعذر تحميل طلبات الشنط.' });
        }
      } else {
        setRequests(Array.isArray(data) ? (data as BagRequestRecord[]) : []);
      }
    } catch {
      setRequests([]);
      setFeedback({ tone: 'error', message: 'تعذر الاتصال بخادم Supabase لتحميل الطلبات.' });
    }
    setLoading(false);
  }, [selectedCampaignId]);

  useEffect(() => {
    void loadRequests();
  }, [loadRequests]);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!supabase || !selectedCampaignId) return;
    setFeedback(null);
    setFieldErrors({});

    const parsed = bagRequestSchema.safeParse({
      campaign_id: selectedCampaignId,
      requested_qty_raw: requestedQtyRaw,
      request_date: requestDate,
      beneficiary_hints: beneficiaryHints || undefined,
      notes: notes || undefined,
    });
    if (!parsed.success) {
      const errs: Record<string, string> = {};
      for (const issue of parsed.error.issues) {
        const key = String(issue.path[0] ?? 'form');
        if (!errs[key]) errs[key] = issue.message;
      }
      setFieldErrors(errs);
      return;
    }

    const qty = parsePositiveInt(requestedQtyRaw);
    if (qty === null) return;

    setSubmitting(true);
    try {
      const { error } = await supabase.rpc('create_bag_request', {
        p_campaign_id: selectedCampaignId,
        p_requested_qty: qty,
        p_request_date: requestDate,
        p_beneficiary_hints: beneficiaryHints.trim() || null,
        p_notes: notes.trim() || null,
        p_idempotency_key: crypto.randomUUID(),
      });
      if (error) {
        if (isMissingDbObjectError(error)) {
          setPendingInc4(true);
        } else {
          setFeedback({ tone: 'error', message: error.message || 'تعذر تسجيل طلب الشنط.' });
        }
      } else {
        setRequestedQtyRaw('');
        setBeneficiaryHints('');
        setNotes('');
        setFeedback({ tone: 'success', message: 'تم إرسال طلب الشنط بنجاح وبانتظار مراجعة المشرف.' });
        await loadRequests();
      }
    } catch {
      setFeedback({ tone: 'error', message: 'حدث خطأ أثناء إرسال الطلب.' });
    }
    setSubmitting(false);
  };

  const openReview = (req: BagRequestRecord) => {
    setReviewingId(req.id);
    setReviewQtyRaw(String(req.approved_qty > 0 ? req.approved_qty : req.requested_qty));
    setReviewNotes(req.decision_notes ?? '');
    setFeedback(null);
  };

  const handleReview = async (req: BagRequestRecord, decision: 'approve' | 'reject') => {
    if (!supabase) return;
    setFeedback(null);

    const parsed = bagReviewSchema.safeParse({
      request_id: req.id,
      decision,
      requested_qty: req.requested_qty,
      approved_qty_raw: decision === 'approve' ? reviewQtyRaw : undefined,
      decision_notes: reviewNotes || undefined,
    });
    if (!parsed.success) {
      setFeedback({
        tone: 'error',
        message: parsed.error.issues[0]?.message ?? 'يرجى مراجعة البيانات المدخلة.',
      });
      return;
    }

    const approvedQty = decision === 'approve' ? (parsePositiveInt(reviewQtyRaw) ?? 0) : 0;
    setReviewSaving(true);
    try {
      const { error } = await supabase.rpc('review_bag_request', {
        p_request_id: req.id,
        p_decision: decision,
        p_approved_qty: approvedQty,
        p_decision_notes: reviewNotes.trim() || null,
      });
      if (error) {
        setFeedback({ tone: 'error', message: error.message || 'تعذر حفظ القرار.' });
      } else {
        setReviewingId(null);
        setReviewQtyRaw('');
        setReviewNotes('');
        setFeedback({
          tone: 'success',
          message:
            decision === 'reject'
              ? 'تم رفض الطلب وتوثيق السبب.'
              : approvedQty === req.requested_qty
                ? 'تم اعتماد كامل الكمية المطلوبة.'
                : `تم اعتماد كمية جزئية (${approvedQty} من ${req.requested_qty} شنطة).`,
        });
        await loadRequests();
      }
    } catch {
      setFeedback({ tone: 'error', message: 'حدث خطأ أثناء حفظ قرار المراجعة.' });
    }
    setReviewSaving(false);
  };

  if (!selectedCampaignId) {
    return (
      <EmptyState
        title="لا توجد حملة محددة"
        description="اختر حملة نشطة من الشريط العلوي لتسجيل ومراجعة طلبات الشنط."
      />
    );
  }

  return (
    <div className="space-y-5">
      <div className="space-y-1">
        <h1 className="text-xl font-bold text-text-primary flex items-center gap-2">
          <Package className="h-5 w-5 text-brand-primary" aria-hidden="true" />
          طلبات الشنط
        </h1>
        <p className="text-sm text-text-secondary">
          اطلب الكمية المطلوبة أولاً مع إمكانية إضافة ملاحظات اختيارية عن الحالات، ويتابع المشرف الاعتماد الكامل أو الجزئي.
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

      {!pendingInc4 && (
        <Card className="space-y-4">
          <h2 className="text-base font-bold text-text-primary">طلب شنط جديد</h2>
          {!canCreate ? (
            <FeedbackBanner
              tone="warning"
              message="تسجيل طلبات الشنط متاح فقط عندما تكون الحملة في حالة نشطة أو قيد الإغلاق."
            />
          ) : (
            <form onSubmit={(e) => void handleCreate(e)} className="space-y-3">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <NumericInput
                  id="bag-req-qty"
                  label="الكمية المطلوبة (عدد الشنط)"
                  required
                  value={requestedQtyRaw}
                  onValueChange={setRequestedQtyRaw}
                  placeholder="مثال: 20"
                  suffix="شنطة"
                  error={fieldErrors.requested_qty_raw}
                  hint="يقبل الأرقام العربية (٠-٩) والإنجليزية"
                />
                <TextInput
                  id="bag-req-date"
                  label="تاريخ الطلب"
                  type="date"
                  required
                  value={requestDate}
                  onChange={(e) => setRequestDate(e.target.value)}
                  error={fieldErrors.request_date}
                />
              </div>

              <CollapsibleSection title="تفاصيل اختيارية (ملاحظات أو تلميحات عن المستحقين)">
                <TextArea
                  id="bag-req-hints"
                  label="تلميحات اختيارية عن الحالات (غير إلزامية)"
                  rows={2}
                  value={beneficiaryHints}
                  onChange={(e) => setBeneficiaryHints(e.target.value)}
                  placeholder="مثال: 5 أسر في شارع الجلاء..."
                />
                <TextArea
                  id="bag-req-notes"
                  label="ملاحظات إضافية"
                  rows={2}
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  placeholder="موعد الاستلام المفضل أو أي تفاصيل"
                />
              </CollapsibleSection>

              <Button type="submit" loading={submitting} fullWidth className="sm:w-auto">
                إرسال طلب الشنط
              </Button>
            </form>
          )}
        </Card>
      )}

      <div className="space-y-3">
        <h2 className="text-base font-bold text-text-primary">
          {isSupervisorOrAdmin ? 'جميع طلبات الحملة' : 'طلباتي في هذه الحملة'}
        </h2>

        {loading ? (
          <LoadingState label="جاري تحميل طلبات الشنط..." />
        ) : requests.length === 0 ? (
          <EmptyState
            title="لا توجد طلبات شنط مسجلة"
            description="ستظهر هنا الطلبات المرسلة مع الكمية المطلوبة والمعتمدة والمسلّمة."
          />
        ) : (
          <div className="space-y-3">
            {requests.map((req) => {
              const canReview =
                isSupervisorOrAdmin && (req.status === 'pending' || req.status === 'partially_approved');
              const isReviewOpen = reviewingId === req.id;

              return (
                <Card key={req.id} className="space-y-3">
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div className="space-y-0.5">
                      <p className="text-sm font-bold text-text-primary">{req.requester_name}</p>
                      <p className="text-xs text-text-secondary tabular-nums">{req.request_date}</p>
                    </div>
                    <StatusBadge
                      label={BAG_REQUEST_STATUS_LABELS_AR[req.status]}
                      tone={statusTone(req.status)}
                    />
                  </div>

                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-center text-xs">
                    <div className="rounded-xl bg-surface-bg p-2.5">
                      <p className="text-text-secondary">مطلوب</p>
                      <p className="mt-0.5 text-sm font-bold tabular-nums text-text-primary">
                        {req.requested_qty}
                      </p>
                    </div>
                    <div className="rounded-xl bg-brand-primary-soft p-2.5">
                      <p className="text-text-secondary">معتمد</p>
                      <p className="mt-0.5 text-sm font-bold tabular-nums text-brand-primary">
                        {req.approved_qty}
                      </p>
                    </div>
                    <div className="rounded-xl bg-status-success-soft p-2.5">
                      <p className="text-text-secondary">تم تسليمه</p>
                      <p className="mt-0.5 text-sm font-bold tabular-nums text-status-success">
                        {req.fulfilled_qty}
                      </p>
                    </div>
                    <div className="rounded-xl bg-status-warning-soft p-2.5">
                      <p className="text-text-secondary">متبقٍ للتسليم</p>
                      <p className="mt-0.5 text-sm font-bold tabular-nums text-status-warning">
                        {req.remaining_to_fulfill_qty}
                      </p>
                    </div>
                  </div>

                  {(req.beneficiary_hints || req.notes || req.decision_notes) && (
                    <div className="space-y-1 text-xs text-text-secondary bg-surface-bg rounded-xl p-3">
                      {req.beneficiary_hints && (
                        <p>
                          <strong className="text-text-primary">تلميحات:</strong> {req.beneficiary_hints}
                        </p>
                      )}
                      {req.notes && (
                        <p>
                          <strong className="text-text-primary">ملاحظات:</strong> {req.notes}
                        </p>
                      )}
                      {req.decision_notes && (
                        <p>
                          <strong className="text-text-primary">قرار المراجعة:</strong> {req.decision_notes}
                          {req.reviewed_by_name ? ` (${req.reviewed_by_name})` : ''}
                        </p>
                      )}
                    </div>
                  )}

                  {canReview && !isReviewOpen && (
                    <div>
                      <Button variant="secondary" onClick={() => openReview(req)}>
                        مراجعة / اعتماد الكمية
                      </Button>
                    </div>
                  )}

                  {canReview && isReviewOpen && (
                    <div className="rounded-xl border border-border-subtle bg-surface-bg p-3.5 space-y-3">
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                        <NumericInput
                          id={`rev-qty-${req.id}`}
                          label={`الكمية المعتمدة (حتى ${req.requested_qty})`}
                          value={reviewQtyRaw}
                          onValueChange={setReviewQtyRaw}
                          placeholder={String(req.requested_qty)}
                          suffix="شنطة"
                        />
                        <TextInput
                          id={`rev-notes-${req.id}`}
                          label="ملاحظات القرار (اختياري)"
                          value={reviewNotes}
                          onChange={(e) => setReviewNotes(e.target.value)}
                          placeholder="سبب الاعتماد الجزئي أو الرفض"
                        />
                      </div>
                      <div className="flex flex-wrap gap-2">
                        <Button
                          loading={reviewSaving}
                          onClick={() => void handleReview(req, 'approve')}
                        >
                          <Check className="h-4 w-4" aria-hidden="true" />
                          اعتماد الكمية
                        </Button>
                        <Button
                          variant="danger"
                          loading={reviewSaving}
                          onClick={() => void handleReview(req, 'reject')}
                        >
                          <X className="h-4 w-4" aria-hidden="true" />
                          رفض الطلب
                        </Button>
                        <Button
                          variant="ghost"
                          disabled={reviewSaving}
                          onClick={() => setReviewingId(null)}
                        >
                          إلغاء
                        </Button>
                      </div>
                    </div>
                  )}
                </Card>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
