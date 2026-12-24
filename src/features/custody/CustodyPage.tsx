import React, { useCallback, useEffect, useState } from 'react';
import { ArrowLeftRight, RotateCcw } from 'lucide-react';
import { supabase } from '../../lib/supabase';
import { isMissingDbObjectError, PENDING_INC2_MIGRATION_MSG_AR } from '../../lib/supabaseErrors';
import { useAuth } from '../auth/AuthContext';
import { useCampaigns } from '../campaigns/CampaignContext';
import { createIdempotencyKey } from '../../lib/money';
import { formatCairoDate, formatEgp, roundHalfUp2, todayInCairoIso } from '../../lib/normalize';
import { transferSchema } from '../../lib/validation';
import {
  TRANSFER_STATUS_LABELS_AR,
  type CampaignDirectoryMember,
  type CustodianKind,
  type CustodyBalanceRow,
  type InternalTransferRecord,
  type TransferStatus,
} from '../../types/domain';
import { ReversalModal } from '../admin/ReversalModal';
import { Button } from '../../components/ui/Button';
import { NumericInput, Select, TextArea, TextInput } from '../../components/ui/FormFields';
import { Card, ConfirmModal, EmptyState, FeedbackBanner, LoadingState, StatusBadge } from '../../components/ui/Primitives';

const TRANSFER_TONE: Record<TransferStatus, 'warning' | 'success' | 'neutral' | 'error'> = {
  pending_confirmation: 'warning',
  confirmed: 'success',
  cancelled: 'neutral',
  rejected: 'neutral',
  disputed_reserved: 'error',
};

export function CustodyPage() {
  const { profile } = useAuth();
  const { selectedCampaign, selectedCampaignId, selectedRole, isCampaignAdmin, selectedMembership } = useCampaigns();

  const canSeeAllCustody = isCampaignAdmin || selectedRole === 'supervisor';
  const canSendTreasury = isCampaignAdmin || Boolean(selectedMembership?.grant_treasury_custodian);

  const [loading, setLoading] = useState(true);
  const [feedback, setFeedback] = useState<{ tone: 'success' | 'error'; message: string } | null>(null);
  const [custodyRows, setCustodyRows] = useState<CustodyBalanceRow[]>([]);
  const [directory, setDirectory] = useState<CampaignDirectoryMember[]>([]);
  const [transfers, setTransfers] = useState<InternalTransferRecord[]>([]);

  // New transfer form state (empty numeric input — UX-01)
  const [fromKind, setFromKind] = useState<CustodianKind>('member');
  const [fromUserId, setFromUserId] = useState('');
  const [toKind, setToKind] = useState<CustodianKind>('treasury');
  const [toUserId, setToUserId] = useState('');
  const [amountRaw, setAmountRaw] = useState('');
  const [transferDate, setTransferDate] = useState(todayInCairoIso());
  const [notes, setNotes] = useState('');
  const [idempotencyKey, setIdempotencyKey] = useState(() => createIdempotencyKey('tr'));
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [submitting, setSubmitting] = useState(false);

  // Transfer response modal
  const [actionTarget, setActionTarget] = useState<{
    tr: InternalTransferRecord;
    action: 'confirm' | 'cancel' | 'reject' | 'mark_handover' | 'resolve_confirm' | 'resolve_release';
  } | null>(null);
  const [actionReason, setActionReason] = useState('');
  const [actionBusy, setActionBusy] = useState(false);
  const [reverseTarget, setReverseTarget] = useState<InternalTransferRecord | null>(null);

  useEffect(() => {
    if (profile?.id) {
      setFromUserId((prev) => prev || profile.id);
    }
  }, [profile?.id]);

  const loadData = useCallback(async () => {
    if (!supabase || !selectedCampaignId) {
      setLoading(false);
      return;
    }
    setLoading(true);
    try {
      const [balRes, dirRes, trRes] = await Promise.all([
        supabase.rpc('get_campaign_custody_balances', { p_campaign_id: selectedCampaignId }),
        supabase.rpc('get_campaign_team_directory', { p_campaign_id: selectedCampaignId }),
        supabase
          .from('internal_transfers')
          .select('*')
          .eq('campaign_id', selectedCampaignId)
          .order('created_at', { ascending: false })
          .limit(60),
      ]);

      if (
        isMissingDbObjectError(balRes.error) ||
        isMissingDbObjectError(dirRes.error) ||
        isMissingDbObjectError(trRes.error)
      ) {
        setFeedback({ tone: 'error', message: PENDING_INC2_MIGRATION_MSG_AR });
      }

      if (!balRes.error && Array.isArray(balRes.data)) setCustodyRows(balRes.data as CustodyBalanceRow[]);
      if (!dirRes.error && Array.isArray(dirRes.data)) setDirectory(dirRes.data as CampaignDirectoryMember[]);
      if (!trRes.error) setTransfers((trRes.data as InternalTransferRecord[] | null) ?? []);
    } catch {
      setFeedback({ tone: 'error', message: 'تعذر الاتصال بقاعدة البيانات لتحميل العهدة والتحويلات.' });
    }
    setLoading(false);
  }, [selectedCampaignId]);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  const accountLabel = (kind: CustodianKind, userId: string | null) => {
    if (kind === 'treasury') return 'الخزينة المركزية';
    return directory.find((m) => m.user_id === userId)?.full_name ?? 'عضو';
  };

  const myRow = custodyRows.find(
    (r) => r.custodian_kind === 'member' && r.custodian_user_id === profile?.id
  );
  const senderRow = custodyRows.find(
    (r) =>
      r.custodian_kind === fromKind &&
      (fromKind === 'treasury' ? r.custodian_user_id === null : r.custodian_user_id === fromUserId)
  );

  const reversedIds = new Set(transfers.filter((t) => t.reversal_of).map((t) => t.reversal_of as string));

  const handleInitiateTransfer = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!supabase || !selectedCampaignId) return;
    setFeedback(null);
    setErrors({});

    const parsed = transferSchema.safeParse({
      campaign_id: selectedCampaignId,
      from_custodian_kind: fromKind,
      from_custodian_user_id: fromKind === 'member' ? fromUserId : undefined,
      to_custodian_kind: toKind,
      to_custodian_user_id: toKind === 'member' ? toUserId : undefined,
      amount_raw: amountRaw,
      transfer_date: transferDate,
      available_egp: senderRow?.available_egp,
      notes,
    });

    if (!parsed.success) {
      const next: Record<string, string> = {};
      for (const issue of parsed.error.issues) {
        next[String(issue.path[0] ?? 'form')] = issue.message;
      }
      setErrors(next);
      return;
    }

    const rounded = roundHalfUp2(parsed.data.amount_raw);
    if (!rounded) return;

    setSubmitting(true);
    const { error: rpcError } = await supabase.rpc('initiate_internal_transfer', {
      p_campaign_id: selectedCampaignId,
      p_from_custodian_kind: parsed.data.from_custodian_kind,
      p_from_custodian_user_id:
        parsed.data.from_custodian_kind === 'member' ? parsed.data.from_custodian_user_id : null,
      p_to_custodian_kind: parsed.data.to_custodian_kind,
      p_to_custodian_user_id:
        parsed.data.to_custodian_kind === 'member' ? parsed.data.to_custodian_user_id : null,
      p_amount_egp: Number(rounded),
      p_transfer_date: parsed.data.transfer_date,
      p_idempotency_key: idempotencyKey,
      p_notes: parsed.data.notes || null,
    });
    setSubmitting(false);

    if (rpcError) {
      setFeedback({ tone: 'error', message: rpcError.message || 'تعذر بدء التحويل.' });
      return;
    }

    setAmountRaw('');
    setNotes('');
    setIdempotencyKey(createIdempotencyKey('tr'));
    setFeedback({
      tone: 'success',
      message: 'تم إنشاء التحويل وحجز المبلغ من رصيد المرسل بانتظار تأكيد المستلم (لا ينتهي تلقائياً).',
    });
    await loadData();
  };

  const handleConfirmAction = async () => {
    if (!supabase || !actionTarget) return;
    setActionBusy(true);
    setFeedback(null);
    const { error: rpcError } = await supabase.rpc('respond_internal_transfer', {
      p_transfer_id: actionTarget.tr.id,
      p_action: actionTarget.action,
      p_reason: actionReason.trim() || null,
    });
    setActionBusy(false);

    if (rpcError) {
      setFeedback({ tone: 'error', message: rpcError.message || 'تعذر تنفيذ الإجراء.' });
      setActionTarget(null);
      setActionReason('');
      return;
    }

    setActionTarget(null);
    setActionReason('');
    setFeedback({ tone: 'success', message: 'تم تحديث حالة التحويل وتوثيقه في سجل التدقيق.' });
    await loadData();
  };

  if (!selectedCampaign) {
    return <EmptyState title="اختر حملة أولاً" description="لا توجد حملة مسندة لحسابك." />;
  }

  const canTransferNow = selectedCampaign.status === 'active' || selectedCampaign.status === 'closing';
  const requiresReason =
    actionTarget?.action === 'reject' ||
    actionTarget?.action === 'resolve_confirm' ||
    actionTarget?.action === 'resolve_release';

  return (
    <div className="space-y-5">
      <div className="space-y-0.5">
        <h1 className="text-xl font-bold text-text-primary">عهدتي والتحويلات</h1>
        <p className="text-sm text-text-secondary">
          الأرصدة المحسوبة تلقائياً من الحركات الفعلية لحملة «{selectedCampaign.name}»
        </p>
      </div>

      {feedback && (
        <FeedbackBanner tone={feedback.tone} message={feedback.message} onDismiss={() => setFeedback(null)} />
      )}

      {loading ? (
        <LoadingState label="جاري حساب الأرصدة والتحويلات..." />
      ) : (
        <>
          {/* My Custody Summary */}
          {myRow && (
            <Card className="space-y-2">
              <h2 className="text-base font-bold text-text-primary">ملخص عهدتك الشخصية</h2>
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 text-sm">
                <div className="rounded-xl bg-brand-primary-soft p-3">
                  <p className="text-xs text-text-secondary">المتاح للصرف</p>
                  <p className="tabular-nums text-lg font-bold text-brand-primary">
                    {formatEgp(myRow.available_egp)}
                  </p>
                </div>
                <div className="rounded-xl bg-status-warning-soft p-3">
                  <p className="text-xs text-text-secondary">محجوز (صادر معلق/نزاع)</p>
                  <p className="tabular-nums text-lg font-bold text-status-warning">
                    {formatEgp(myRow.transfers_out_reserved_egp)}
                  </p>
                </div>
                <div className="rounded-xl bg-surface-bg p-3 col-span-2 sm:col-span-1">
                  <p className="text-xs text-text-secondary">وارد بانتظار تأكيدك</p>
                  <p className="tabular-nums text-lg font-bold text-text-primary">
                    {formatEgp(myRow.transfers_in_pending_egp)}
                  </p>
                </div>
              </div>
            </Card>
          )}

          {/* Supervisors / Admins see Central Treasury & All Members (PM #15) */}
          {canSeeAllCustody && custodyRows.length > 0 && (
            <Card className="space-y-3">
              <h2 className="text-base font-bold text-text-primary">الخزينة المركزية وأرصدة الفريق</h2>
              <div className="space-y-2">
                {custodyRows.map((row) => (
                  <div
                    key={`${row.custodian_kind}-${row.custodian_user_id ?? 'treasury'}`}
                    className="rounded-xl border border-border-subtle bg-surface-bg/60 p-3 flex flex-wrap items-center justify-between gap-2 text-sm"
                  >
                    <div>
                      <p className="font-bold text-text-primary">{row.custodian_label}</p>
                      <p className="text-xs text-text-secondary">
                        محجوز صادر: <span className="tabular-nums">{formatEgp(row.transfers_out_reserved_egp)}</span> ·
                        وارد معلق: <span className="tabular-nums">{formatEgp(row.transfers_in_pending_egp)}</span>
                      </p>
                    </div>
                    <div className="text-end">
                      <p className="tabular-nums font-bold text-brand-primary">{formatEgp(row.available_egp)}</p>
                      <p className="text-[11px] text-text-secondary">متاح</p>
                    </div>
                  </div>
                ))}
              </div>
            </Card>
          )}

          {/* Transfers List */}
          <Card className="space-y-3">
            <h2 className="text-base font-bold text-text-primary">التحويلات الداخلية</h2>
            {transfers.length === 0 ? (
              <EmptyState title="لا توجد تحويلات داخلية بعد" />
            ) : (
              <div className="space-y-2.5">
                {transfers.map((tr) => {
                  const isReversed = reversedIds.has(tr.id);
                  const isSender =
                    tr.initiated_by === profile?.id ||
                    (tr.from_custodian_kind === 'member' && tr.from_custodian_user_id === profile?.id) ||
                    (tr.from_custodian_kind === 'treasury' && canSendTreasury);
                  const isRecipient =
                    (tr.to_custodian_kind === 'member' && tr.to_custodian_user_id === profile?.id) ||
                    (tr.to_custodian_kind === 'treasury' && canSendTreasury);

                  return (
                    <div
                      key={tr.id}
                      className="rounded-xl border border-border-subtle bg-surface-bg/60 p-3.5 space-y-2"
                    >
                      <div className="flex flex-wrap items-start justify-between gap-2">
                        <div className="space-y-0.5">
                          <p className="font-bold text-text-primary flex items-center gap-1.5">
                            <ArrowLeftRight className="h-4 w-4 text-text-secondary" aria-hidden="true" />
                            من {accountLabel(tr.from_custodian_kind, tr.from_custodian_user_id)} إلى{' '}
                            {accountLabel(tr.to_custodian_kind, tr.to_custodian_user_id)}
                          </p>
                          <p className="text-xs text-text-secondary">
                            {formatCairoDate(tr.transfer_date)}
                            {tr.handover_claimed ? ' · تم إثبات التسليم اليدوي' : ''}
                          </p>
                        </div>
                        <div className="text-end space-y-1">
                          <p className="tabular-nums font-bold text-text-primary">{formatEgp(tr.amount_egp)}</p>
                          <div className="flex flex-wrap justify-end gap-1">
                            <StatusBadge
                              label={TRANSFER_STATUS_LABELS_AR[tr.status]}
                              tone={TRANSFER_TONE[tr.status]}
                            />
                            {tr.is_reversal && <StatusBadge label="قيد عكسي" tone="error" />}
                            {isReversed && <StatusBadge label="تم عكسه" tone="warning" />}
                          </div>
                        </div>
                      </div>

                      {tr.resolution_reason && (
                        <p className="text-xs text-text-secondary">السبب / الملاحظة: {tr.resolution_reason}</p>
                      )}
                      {tr.reversal_reason && (
                        <p className="text-xs text-status-error">سبب العكس: {tr.reversal_reason}</p>
                      )}

                      <div className="flex flex-wrap gap-2 pt-1">
                        {tr.status === 'pending_confirmation' && isRecipient && (
                          <>
                            <Button
                              onClick={() => {
                                setActionTarget({ tr, action: 'confirm' });
                                setActionReason('');
                              }}
                            >
                              تأكيد الاستلام
                            </Button>
                            <Button
                              variant="ghost"
                              onClick={() => {
                                setActionTarget({ tr, action: 'reject' });
                                setActionReason('');
                              }}
                            >
                              رفض الاستلام
                            </Button>
                          </>
                        )}

                        {tr.status === 'pending_confirmation' && isSender && !tr.handover_claimed && (
                          <>
                            <Button
                              variant="secondary"
                              onClick={() => {
                                setActionTarget({ tr, action: 'mark_handover' });
                                setActionReason('');
                              }}
                            >
                              تأكيد التسليم اليدوي
                            </Button>
                            <Button
                              variant="ghost"
                              onClick={() => {
                                setActionTarget({ tr, action: 'cancel' });
                                setActionReason('');
                              }}
                            >
                              إلغاء التحويل
                            </Button>
                          </>
                        )}

                        {tr.status === 'disputed_reserved' && isCampaignAdmin && (
                          <>
                            <Button
                              variant="secondary"
                              onClick={() => {
                                setActionTarget({ tr, action: 'resolve_confirm' });
                                setActionReason('');
                              }}
                            >
                              حسم: تأكيد الوصول للمستلم
                            </Button>
                            <Button
                              variant="danger"
                              onClick={() => {
                                setActionTarget({ tr, action: 'resolve_release' });
                                setActionReason('');
                              }}
                            >
                              حسم: إرجاع المبلغ للمرسل
                            </Button>
                          </>
                        )}

                        {isCampaignAdmin && tr.status === 'confirmed' && !tr.is_reversal && !isReversed && (
                          <Button variant="ghost" onClick={() => setReverseTarget(tr)}>
                            <RotateCcw className="h-4 w-4" aria-hidden="true" />
                            عكس التحويل
                          </Button>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </Card>

          {/* Initiate New Transfer */}
          {canTransferNow && (
            <Card className="space-y-4">
              <div className="space-y-0.5">
                <h2 className="text-base font-bold text-text-primary">تحويل داخلي جديد</h2>
                <p className="text-xs text-text-secondary">
                  لا يؤثر التحويل على إجمالي أموال الحملة أو التبرعات أو المصروفات، ويبقى محجوزاً حتى يؤكده المستلم.
                </p>
              </div>

              <form onSubmit={handleInitiateTransfer} className="space-y-3.5" noValidate>
                <div className="grid gap-3 sm:grid-cols-2">
                  <Select
                    id="tr-from-kind"
                    label="من"
                    value={fromKind}
                    onChange={(e) => setFromKind(e.target.value as CustodianKind)}
                    options={[
                      { value: 'member', label: 'عهدة عضو' },
                      ...(canSendTreasury ? [{ value: 'treasury', label: 'الخزينة المركزية' }] : []),
                    ]}
                  />
                  {fromKind === 'member' && (
                    <Select
                      id="tr-from-user"
                      label="المرسل"
                      value={fromUserId}
                      onChange={(e) => setFromUserId(e.target.value)}
                      error={errors.from_custodian_user_id}
                      options={
                        isCampaignAdmin && directory.length > 0
                          ? directory.map((m) => ({ value: m.user_id, label: m.full_name }))
                          : profile
                            ? [{ value: profile.id, label: profile.full_name }]
                            : []
                      }
                    />
                  )}
                </div>

                {senderRow && (
                  <p className="text-xs text-text-secondary">
                    المتاح للتحويل:{' '}
                    <strong className="tabular-nums text-brand-primary">{formatEgp(senderRow.available_egp)}</strong>
                  </p>
                )}

                <div className="grid gap-3 sm:grid-cols-2">
                  <Select
                    id="tr-to-kind"
                    label="إلى"
                    value={toKind}
                    onChange={(e) => setToKind(e.target.value as CustodianKind)}
                    options={[
                      { value: 'treasury', label: 'الخزينة المركزية' },
                      { value: 'member', label: 'عهدة عضو' },
                    ]}
                  />
                  {toKind === 'member' && (
                    <Select
                      id="tr-to-user"
                      label="المستلم"
                      value={toUserId}
                      onChange={(e) => setToUserId(e.target.value)}
                      error={errors.to_custodian_user_id}
                      options={[
                        { value: '', label: '— اختر العضو المستلم —' },
                        ...directory.map((m) => ({ value: m.user_id, label: m.full_name })),
                      ]}
                    />
                  )}
                </div>

                <div className="grid gap-3 sm:grid-cols-2">
                  <NumericInput
                    id="tr-amount"
                    label="مبلغ التحويل (ج.م)"
                    suffix="ج.م"
                    required
                    value={amountRaw}
                    onValueChange={setAmountRaw}
                    placeholder="مثال: 300"
                    error={errors.amount_raw}
                  />
                  <TextInput
                    id="tr-date"
                    label="التاريخ"
                    type="date"
                    required
                    value={transferDate}
                    onChange={(e) => setTransferDate(e.target.value)}
                  />
                </div>

                <TextArea
                  id="tr-notes"
                  label="ملاحظات (اختياري)"
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                />

                <Button type="submit" loading={submitting} fullWidth>
                  تحويل جديد
                </Button>
              </form>
            </Card>
          )}
        </>
      )}

      {actionTarget && !requiresReason && (
        <ConfirmModal
          open
          loading={actionBusy}
          title={
            actionTarget.action === 'confirm'
              ? 'تأكيد استلام التحويل'
              : actionTarget.action === 'mark_handover'
                ? 'إثبات التسليم اليدوي'
                : 'إلغاء التحويل'
          }
          description={
            actionTarget.action === 'confirm'
              ? `هل استلمت فعلياً مبلغ ${formatEgp(actionTarget.tr.amount_egp)}؟ بعد التأكيد يصبح المبلغ متاحاً في عهدتك ولا يمكن إلغاؤه إلا بعكس مالي من المدير.`
              : actionTarget.action === 'mark_handover'
                ? 'بعد تسجيل التسليم اليدوي لن يمكن إلغاء التحويل، وإذا رفض المستلم سيبقى المبلغ محجوزاً حتى يبت المدير.'
                : 'سيتم إلغاء التحويل وإعادة المبلغ إلى رصيدك المتاح فوراً.'
          }
          confirmLabel="تأكيد"
          danger={actionTarget.action === 'cancel'}
          onConfirm={() => void handleConfirmAction()}
          onClose={() => setActionTarget(null)}
        />
      )}

      {actionTarget && requiresReason && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/45 p-4"
          role="dialog"
          aria-modal="true"
          onClick={() => !actionBusy && setActionTarget(null)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-md rounded-2xl border border-border-subtle bg-surface-card p-5 shadow-lg space-y-4"
          >
            <h3 className="text-lg font-bold text-text-primary">
              {actionTarget.action === 'reject'
                ? 'رفض استلام التحويل'
                : actionTarget.action === 'resolve_confirm'
                  ? 'حسم النزاع: تأكيد الوصول'
                  : 'حسم النزاع: إرجاع للمرسل'}
            </h3>
            {actionTarget.action === 'reject' && actionTarget.tr.handover_claimed && (
              <FeedbackBanner
                tone="warning"
                message="المرسل سجّل تسليماً يدوياً، لذلك سيبقى المبلغ محجوزاً للمراجعة ولن يعود للصرف حتى يبت المدير (OQ-27)."
              />
            )}
            <TextArea
              id="tr-action-reason"
              label="السبب الموثق"
              required
              value={actionReason}
              onChange={(e) => setActionReason(e.target.value)}
            />
            <div className="flex flex-col-reverse gap-2 sm:flex-row">
              <Button loading={actionBusy} onClick={() => void handleConfirmAction()}>
                تأكيد
              </Button>
              <Button variant="secondary" disabled={actionBusy} onClick={() => setActionTarget(null)}>
                إلغاء
              </Button>
            </div>
          </div>
        </div>
      )}

      {reverseTarget && (
        <ReversalModal
          open
          targetType="internal_transfer"
          targetId={reverseTarget.id}
          summary={`تحويل مؤكد ${formatEgp(reverseTarget.amount_egp)}`}
          onClose={() => setReverseTarget(null)}
          onSuccess={() => {
            setFeedback({ tone: 'success', message: 'تم عكس التحويل المؤكد بنجاح بقيد تعويضي.' });
            void loadData();
          }}
        />
      )}
    </div>
  );
}
