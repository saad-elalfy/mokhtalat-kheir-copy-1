import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { ArrowLeftRight, Building2, Eye, RotateCcw, Wallet } from 'lucide-react';
import { supabase } from '../../lib/supabase';
import { isMissingDbObjectError, PENDING_INC2_MIGRATION_MSG_AR } from '../../lib/supabaseErrors';
import { useAuth } from '../auth/AuthContext';
import { useCampaigns } from '../campaigns/CampaignContext';
import { createIdempotencyKey } from '../../lib/money';
import { formatCairoDate, formatCairoDateTime, formatEgp, roundHalfUp2, todayInCairoIso } from '../../lib/normalize';
import { transferSchema } from '../../lib/validation';
import {
  TRANSFER_STATUS_LABELS_AR,
  formatCustodyAccountValue,
  parseCustodyAccountValue,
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

  // Part III §04: Strictly separate Admin from Treasurer!
  const hasTreasuryGrant = Boolean(selectedMembership?.grant_treasury_custodian);
  const canSeeAllCustody = isCampaignAdmin || selectedRole === 'supervisor';
  const isAdvancedTransferUser = isCampaignAdmin || hasTreasuryGrant;

  const [loading, setLoading] = useState(true);
  const [feedback, setFeedback] = useState<{ tone: 'success' | 'error'; message: string } | null>(null);
  const [custodyRows, setCustodyRows] = useState<CustodyBalanceRow[]>([]);
  const [directory, setDirectory] = useState<CampaignDirectoryMember[]>([]);
  const [transfers, setTransfers] = useState<InternalTransferRecord[]>([]);

  // Unified single-account selectors (treasury vs member:<uuid>)
  const [fromAccount, setFromAccount] = useState('');
  const [toAccount, setToAccount] = useState('');
  const [amountRaw, setAmountRaw] = useState('');
  const [transferDate, setTransferDate] = useState(todayInCairoIso());
  const [notes, setNotes] = useState('');
  const [idempotencyKey, setIdempotencyKey] = useState(() => createIdempotencyKey('tr'));
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [submitting, setSubmitting] = useState(false);

  // Expanded details & transfer action modals
  const [expandedTransferId, setExpandedTransferId] = useState<string | null>(null);
  const [actionTarget, setActionTarget] = useState<{
    tr: InternalTransferRecord;
    action: 'confirm' | 'cancel' | 'reject' | 'mark_handover' | 'resolve_confirm' | 'resolve_release';
  } | null>(null);
  const [actionReason, setActionReason] = useState('');
  const [actionBusy, setActionBusy] = useState(false);
  const [reverseTarget, setReverseTarget] = useState<InternalTransferRecord | null>(null);

  const ownAccountValue = profile?.id ? formatCustodyAccountValue('member', profile.id) : '';

  useEffect(() => {
    if (!ownAccountValue) return;
    setFromAccount((prev) => {
      if (!isAdvancedTransferUser) return ownAccountValue;
      if (prev === 'treasury' && !hasTreasuryGrant) return ownAccountValue;
      return prev || ownAccountValue;
    });
  }, [ownAccountValue, isAdvancedTransferUser, hasTreasuryGrant]);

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
          .limit(80),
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

  const memberName = (userId: string | null) =>
    directory.find((m) => m.user_id === userId)?.full_name ?? 'عضو';

  const hasActiveTreasuryCustodian = directory.some((m) => m.grant_treasury_custodian);
  const myRow = custodyRows.find(
    (r) => r.custodian_kind === 'member' && r.custodian_user_id === profile?.id
  );
  const treasuryRow = custodyRows.find((r) => r.custodian_kind === 'treasury');

  const sourceAccounts = useMemo(() => {
    const opts: Array<{ value: string; label: string }> = [];
    if (profile?.id) {
      opts.push({ value: ownAccountValue, label: `عهدتي — ${profile.full_name}` });
    }
    if (isCampaignAdmin) {
      for (const m of directory) {
        if (m.user_id === profile?.id) continue;
        opts.push({
          value: formatCustodyAccountValue('member', m.user_id),
          label: `عهدة ${m.full_name}`,
        });
      }
    }
    if (hasTreasuryGrant) {
      opts.push({ value: 'treasury', label: 'الخزينة المركزية' });
    }
    return opts;
  }, [profile, ownAccountValue, directory, isCampaignAdmin, hasTreasuryGrant]);

  const effectiveFromAccount = isAdvancedTransferUser ? fromAccount || ownAccountValue : ownAccountValue;
  const parsedFrom = parseCustodyAccountValue(effectiveFromAccount);

  const destinationAccounts = useMemo(() => {
    const opts: Array<{ value: string; label: string }> = [];
    if (profile?.id && ownAccountValue !== effectiveFromAccount) {
      opts.push({ value: ownAccountValue, label: `عهدتي — ${profile.full_name}` });
    }
    for (const m of directory) {
      if (m.user_id === profile?.id) continue;
      const val = formatCustodyAccountValue('member', m.user_id);
      if (val === effectiveFromAccount) continue;
      opts.push({ value: val, label: m.full_name });
    }
    if (effectiveFromAccount !== 'treasury') {
      opts.push({ value: 'treasury', label: 'الخزينة المركزية' });
    }
    return opts;
  }, [profile, ownAccountValue, directory, effectiveFromAccount]);

  // Clear destination if user changed source to match current destination
  useEffect(() => {
    if (toAccount && toAccount === effectiveFromAccount) {
      setToAccount('');
    }
  }, [toAccount, effectiveFromAccount]);

  const senderRow = custodyRows.find(
    (r) =>
      r.custodian_kind === parsedFrom.kind &&
      (parsedFrom.kind === 'treasury'
        ? r.custodian_user_id === null
        : r.custodian_user_id === parsedFrom.userId)
  );

  const isOnBehalfOfOther =
    parsedFrom.kind === 'member' && Boolean(parsedFrom.userId) && parsedFrom.userId !== profile?.id;

  const incomingPending = transfers.filter(
    (t) =>
      t.status === 'pending_confirmation' &&
      ((t.to_custodian_kind === 'member' && t.to_custodian_user_id === profile?.id) ||
        (t.to_custodian_kind === 'treasury' && hasTreasuryGrant))
  );

  const outgoingPending = transfers.filter(
    (t) =>
      t.status === 'pending_confirmation' &&
      ((t.from_custodian_kind === 'member' && t.from_custodian_user_id === profile?.id) ||
        (t.from_custodian_kind === 'treasury' && hasTreasuryGrant) ||
        (isCampaignAdmin && t.initiated_by === profile?.id && t.from_custodian_kind === 'member'))
  );

  const reversedIds = new Set(transfers.filter((t) => t.reversal_of).map((t) => t.reversal_of as string));

  const handleInitiateTransfer = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!supabase || !selectedCampaignId) return;
    setFeedback(null);
    setErrors({});

    if (!toAccount) {
      setErrors({ to_custodian_user_id: 'يرجى اختيار الجهة المستلمة.' });
      return;
    }

    const parsedTo = parseCustodyAccountValue(toAccount);

    const parsed = transferSchema.safeParse({
      campaign_id: selectedCampaignId,
      from_custodian_kind: parsedFrom.kind,
      from_custodian_user_id: parsedFrom.kind === 'member' ? parsedFrom.userId ?? undefined : undefined,
      to_custodian_kind: parsedTo.kind,
      to_custodian_user_id: parsedTo.kind === 'member' ? parsedTo.userId ?? undefined : undefined,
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
      setFeedback({ tone: 'error', message: rpcError.message || 'تعذر تسجيل تسليم الأموال.' });
      return;
    }

    setAmountRaw('');
    setNotes('');
    setToAccount('');
    setIdempotencyKey(createIdempotencyKey('tr'));
    setFeedback({
      tone: 'success',
      message: 'تم تسجيل تسليم الأموال وحجز المبلغ حتى يؤكد المستلم استلامه.',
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

  const renderTransferCard = (tr: InternalTransferRecord) => {
    const isReversed = reversedIds.has(tr.id);
    const isExpanded = expandedTransferId === tr.id;
    // Part III §04: Strictly enforce treasury permissions & never allow Admin to confirm another member's receipt
    const isSender =
      (tr.from_custodian_kind === 'member' &&
        (tr.from_custodian_user_id === profile?.id || (tr.initiated_by === profile?.id && isCampaignAdmin))) ||
      (tr.from_custodian_kind === 'treasury' && hasTreasuryGrant);
    const isRecipient =
      (tr.to_custodian_kind === 'member' && tr.to_custodian_user_id === profile?.id) ||
      (tr.to_custodian_kind === 'treasury' && hasTreasuryGrant);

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
              {tr.from_custodian_kind === 'member' && tr.initiated_by !== tr.from_custodian_user_id
                ? ` · سجّله: ${memberName(tr.initiated_by)}`
                : ''}
            </p>
          </div>
          <div className="text-end space-y-1">
            <p className="tabular-nums font-bold text-text-primary">{formatEgp(tr.amount_egp)}</p>
            <div className="flex flex-wrap justify-end gap-1">
              <StatusBadge label={TRANSFER_STATUS_LABELS_AR[tr.status]} tone={TRANSFER_TONE[tr.status]} />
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

        {isExpanded && (
          <div className="rounded-lg border border-border-subtle bg-surface-card p-3 text-xs text-text-secondary space-y-1">
            <p>
              <strong className="text-text-primary">المرسل الفعلي:</strong>{' '}
              {accountLabel(tr.from_custodian_kind, tr.from_custodian_user_id)}
            </p>
            <p>
              <strong className="text-text-primary">المستلم:</strong>{' '}
              {accountLabel(tr.to_custodian_kind, tr.to_custodian_user_id)}
            </p>
            <p>
              <strong className="text-text-primary">مسجّل الحركة:</strong> {memberName(tr.initiated_by)}
            </p>
            {tr.confirmed_by && (
              <p>
                <strong className="text-text-primary">مؤكّد الاستلام:</strong> {memberName(tr.confirmed_by)}
                {tr.confirmed_at ? ` · ${formatCairoDateTime(tr.confirmed_at)}` : ''}
              </p>
            )}
            {tr.notes && (
              <p>
                <strong className="text-text-primary">ملاحظات:</strong> {tr.notes}
              </p>
            )}
          </div>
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

          <Button
            variant="ghost"
            onClick={() => setExpandedTransferId(isExpanded ? null : tr.id)}
          >
            <Eye className="h-4 w-4" aria-hidden="true" />
            {isExpanded ? 'إخفاء التفاصيل' : 'عرض التفاصيل'}
          </Button>
        </div>
      </div>
    );
  };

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

      {!hasActiveTreasuryCustodian && (
        <FeedbackBanner
          tone="warning"
          message="لا يوجد مسؤول خزينة معيّن لهذه الحملة حالياً. تبقى عمليات الخزينة المركزية (التحويل الصادر، تأكيد الاستلام، الصرف) موقوفة لحين تعيين أمين خزينة من الإدارة."
        />
      )}

      {loading ? (
        <LoadingState label="جاري حساب الأرصدة والتحويلات..." />
      ) : (
        <>
          {/* Personal Member Custody Card — strictly separate from Central Treasury */}
          {myRow && (
            <Card className="space-y-3">
              <div className="flex items-center gap-2">
                <Wallet className="h-5 w-5 text-brand-primary" aria-hidden="true" />
                <h2 className="text-base font-bold text-text-primary">
                  عهدتي الشخصية — {profile?.full_name}
                </h2>
              </div>
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5 text-sm">
                <div className="rounded-xl bg-surface-bg p-3">
                  <p className="text-xs text-text-secondary">إجمالي رصيد العهدة</p>
                  <p className="tabular-nums text-lg font-bold text-text-primary">
                    {formatEgp(myRow.total_including_reserved_egp)}
                  </p>
                </div>
                <div className="rounded-xl bg-status-warning-soft p-3">
                  <p className="text-xs text-text-secondary">مبالغ محجوزة للتحويل</p>
                  <p className="tabular-nums text-lg font-bold text-status-warning">
                    {formatEgp(myRow.transfers_out_reserved_egp)}
                  </p>
                </div>
                <div className="rounded-xl bg-brand-primary-soft p-3 col-span-2 sm:col-span-1">
                  <p className="text-xs text-text-secondary">الرصيد المتاح</p>
                  <p className="tabular-nums text-lg font-bold text-brand-primary">
                    {formatEgp(myRow.available_egp)}
                  </p>
                </div>
                <div className="rounded-xl bg-surface-bg p-3">
                  <p className="text-xs text-text-secondary">تحويلات واردة بانتظار الاستلام</p>
                  <p className="tabular-nums font-bold text-text-primary">
                    {formatEgp(myRow.transfers_in_pending_egp)}
                  </p>
                </div>
                <div className="rounded-xl bg-surface-bg p-3">
                  <p className="text-xs text-text-secondary">تحويلات صادرة بانتظار التأكيد</p>
                  <p className="tabular-nums font-bold text-text-primary">
                    {outgoingPending.filter((t) => t.from_custodian_kind === 'member' && t.from_custodian_user_id === profile?.id).length} حركة
                  </p>
                </div>
              </div>
            </Card>
          )}

          {/* Separate Central Treasury Card (never merged with personal custody) */}
          {treasuryRow && (hasTreasuryGrant || canSeeAllCustody) && (
            <Card className="space-y-3 border-brand-primary/30">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <Building2 className="h-5 w-5 text-brand-primary" aria-hidden="true" />
                  <h2 className="text-base font-bold text-text-primary">الخزينة المركزية (حساب منفصل)</h2>
                </div>
                <StatusBadge
                  label={hasTreasuryGrant ? 'مسؤول الخزينة المخوّل' : 'للمراقبة فقط (بدون صلاحية صرف)'}
                  tone={hasTreasuryGrant ? 'success' : 'info'}
                />
              </div>
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5 text-sm">
                <div className="rounded-xl bg-surface-bg p-3">
                  <p className="text-xs text-text-secondary">إجمالي رصيد الخزينة</p>
                  <p className="tabular-nums text-lg font-bold text-text-primary">
                    {formatEgp(treasuryRow.total_including_reserved_egp)}
                  </p>
                </div>
                <div className="rounded-xl bg-status-warning-soft p-3">
                  <p className="text-xs text-text-secondary">محجوز صادر</p>
                  <p className="tabular-nums text-lg font-bold text-status-warning">
                    {formatEgp(treasuryRow.transfers_out_reserved_egp)}
                  </p>
                </div>
                <div className="rounded-xl bg-brand-primary-soft p-3 col-span-2 sm:col-span-1">
                  <p className="text-xs text-text-secondary">المتاح بالخزينة</p>
                  <p className="tabular-nums text-lg font-bold text-brand-primary">
                    {formatEgp(treasuryRow.available_egp)}
                  </p>
                </div>
              </div>
              <p className="text-xs text-text-secondary">
                تحويلات واردة للخزينة بانتظار تأكيد أمين الخزينة:{' '}
                <strong className="tabular-nums">{formatEgp(treasuryRow.transfers_in_pending_egp)}</strong>
              </p>
            </Card>
          )}

          {/* Member custody balances overview for Supervisors / Admins */}
          {canSeeAllCustody && custodyRows.filter((r) => r.custodian_kind === 'member').length > 0 && (
            <Card className="space-y-3">
              <h2 className="text-base font-bold text-text-primary">أرصدة عهد أعضاء الفريق</h2>
              <div className="space-y-2">
                {custodyRows
                  .filter((r) => r.custodian_kind === 'member')
                  .map((row) => (
                    <div
                      key={row.custodian_user_id ?? row.custodian_label}
                      className="rounded-xl border border-border-subtle bg-surface-bg/60 p-3 flex flex-wrap items-center justify-between gap-2 text-sm"
                    >
                      <div>
                        <p className="font-bold text-text-primary">{row.custodian_label}</p>
                        <p className="text-xs text-text-secondary">
                          إجمالي: <span className="tabular-nums">{formatEgp(row.total_including_reserved_egp)}</span> ·
                          محجوز: <span className="tabular-nums">{formatEgp(row.transfers_out_reserved_egp)}</span> ·
                          وارد معلق: <span className="tabular-nums">{formatEgp(row.transfers_in_pending_egp)}</span>
                        </p>
                      </div>
                      <div className="text-end">
                        <p className="tabular-nums font-bold text-brand-primary">{formatEgp(row.available_egp)}</p>
                        <p className="text-[11px] text-text-secondary">الرصيد المتاح</p>
                      </div>
                    </div>
                  ))}
              </div>
            </Card>
          )}

          {/* Handover / New Transfer Form */}
          {canTransferNow && (
            <Card className="space-y-4">
              <div className="space-y-0.5">
                <h2 className="text-base font-bold text-text-primary">
                  {isAdvancedTransferUser ? 'تسليم أموال / تحويل داخلي' : 'تسليم أموال'}
                </h2>
                <p className="text-xs text-text-secondary">
                  يظل المبلغ محجوزاً حتى يؤكد المستلم استلامه. لا يؤثر التحويل على إجمالي أموال الحملة أو التبرعات أو المصروفات.
                </p>
              </div>

              {isOnBehalfOfOther && (
                <FeedbackBanner
                  tone="info"
                  message={`تسجيل تحويل نيابة عن ${accountLabel(parsedFrom.kind, parsedFrom.userId)} — يُسجَّل حسابك كمنشئ للحركة ويبقى المرسل الفعلي والمستلم منفصلين.`}
                />
              )}

              <form onSubmit={handleInitiateTransfer} className="space-y-3.5" noValidate>
                {!isAdvancedTransferUser ? (
                  <div className="space-y-1">
                    <span className="block text-sm font-semibold text-text-primary">من</span>
                    <div className="flex min-h-[44px] items-center rounded-xl border border-border-subtle bg-surface-bg px-3 text-sm font-bold text-text-primary">
                      من عهدتي — {profile?.full_name}
                    </div>
                  </div>
                ) : (
                  <Select
                    id="tr-from-account"
                    label="من"
                    value={effectiveFromAccount}
                    onChange={(e) => setFromAccount(e.target.value)}
                    options={sourceAccounts}
                    error={errors.from_custodian_user_id}
                  />
                )}

                {senderRow && (
                  <p className="text-xs text-text-secondary">
                    الرصيد المتاح للتحويل:{' '}
                    <strong className="tabular-nums text-brand-primary">{formatEgp(senderRow.available_egp)}</strong>
                  </p>
                )}

                <Select
                  id="tr-to-account"
                  label={isAdvancedTransferUser ? 'إلى' : 'تسليم إلى'}
                  value={toAccount}
                  onChange={(e) => setToAccount(e.target.value)}
                  error={errors.to_custodian_user_id}
                  options={[
                    { value: '', label: '— اختر المستلم —' },
                    ...destinationAccounts,
                  ]}
                />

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
                  تسجيل تسليم الأموال
                </Button>
              </form>
            </Card>
          )}

          {/* Incoming Pending Transfers */}
          {incomingPending.length > 0 && (
            <Card className="space-y-3 border-brand-primary/30">
              <h2 className="text-base font-bold text-text-primary">
                تحويلات واردة بانتظار الاستلام ({incomingPending.length})
              </h2>
              <div className="space-y-2.5">{incomingPending.map(renderTransferCard)}</div>
            </Card>
          )}

          {/* Outgoing Pending Transfers */}
          {outgoingPending.length > 0 && (
            <Card className="space-y-3">
              <h2 className="text-base font-bold text-text-primary">
                تحويلات صادرة بانتظار التأكيد ({outgoingPending.length})
              </h2>
              <div className="space-y-2.5">{outgoingPending.map(renderTransferCard)}</div>
            </Card>
          )}

          {/* Full Transfer History */}
          <Card className="space-y-3">
            <h2 className="text-base font-bold text-text-primary">سجل التحويلات</h2>
            {transfers.length === 0 ? (
              <EmptyState title="لا توجد تحويلات مسجلة بعد" />
            ) : (
              <div className="space-y-2.5">{transfers.map(renderTransferCard)}</div>
            )}
          </Card>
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
              ? `هل استلمت فعلياً مبلغ ${formatEgp(actionTarget.tr.amount_egp)}؟ بعد التأكيد يصبح المبلغ متاحاً في الحساب المستلم ولا يمكن إلغاؤه إلا بعكس مالي من المدير.`
              : actionTarget.action === 'mark_handover'
                ? 'بعد تسجيل التسليم اليدوي لن يمكن إلغاء التحويل، وإذا رفض المستلم سيبقى المبلغ محجوزاً حتى يبت المدير.'
                : 'سيتم إلغاء التحويل وإعادة المبلغ إلى الرصيد المتاح فوراً.'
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
                message="المرسل سجّل تسليماً يدوياً، لذلك سيبقى المبلغ محجوزاً للمراجعة ولن يعود للصرف حتى يبت المدير."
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
            setFeedback({ tone: 'success', message: 'تم عكس التحويل المؤكد بنجاح بقيد عكسي.' });
            void loadData();
          }}
        />
      )}
    </div>
  );
}
