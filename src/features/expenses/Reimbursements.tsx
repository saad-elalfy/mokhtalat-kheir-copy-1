import React, { useMemo, useState } from 'react';
import { RotateCcw } from 'lucide-react';
import { supabase } from '../../lib/supabase';
import { useAuth } from '../auth/AuthContext';
import { useCampaigns } from '../campaigns/CampaignContext';
import { addEgp, createIdempotencyKey, parseEgpToCents } from '../../lib/money';
import { formatCairoDate, formatEgp, roundHalfUp2, todayInCairoIso } from '../../lib/normalize';
import {
  EXPENSE_REVIEW_LABELS_AR,
  type CampaignDirectoryMember,
  type CustodianKind,
  type CustodyBalanceRow,
  type ReimbursementObligationSummary,
  type ReimbursementSettlementRecord,
} from '../../types/domain';
import { ReversalModal } from '../admin/ReversalModal';
import { Button } from '../../components/ui/Button';
import { NumericInput, Select, TextInput } from '../../components/ui/FormFields';
import { EmptyState, FeedbackBanner, StatusBadge } from '../../components/ui/Primitives';

export function Reimbursements({
  obligations,
  settlements,
  custodyRows,
  directory,
  onChanged,
}: {
  obligations: ReimbursementObligationSummary[];
  settlements: ReimbursementSettlementRecord[];
  custodyRows: CustodyBalanceRow[];
  directory: CampaignDirectoryMember[];
  onChanged: (msg: string) => void;
}) {
  const { profile } = useAuth();
  const { selectedCampaignId, isCampaignAdmin, selectedMembership } = useCampaigns();

  // Part III §04: Admin permissions ALONE do NOT authorize settling reimbursements from treasury!
  const canPayTreasury = Boolean(selectedMembership?.grant_treasury_custodian);
  const canPayMember = isCampaignAdmin || Boolean(selectedMembership?.grant_reimburse_payer);
  const canSettle = canPayTreasury || canPayMember;
  const hasActiveTreasuryCustodian = directory.some((m) => m.grant_treasury_custodian);

  const [payerKind, setPayerKind] = useState<CustodianKind>(canPayTreasury ? 'treasury' : 'member');
  const [payerUserId, setPayerUserId] = useState(profile?.id ?? '');
  const [settlementDate, setSettlementDate] = useState(todayInCairoIso());
  const [notes, setNotes] = useState('');
  const [allocMap, setAllocMap] = useState<Record<string, string>>({});
  const [selectedMemberId, setSelectedMemberId] = useState<string>('');
  const [idempotencyKey, setIdempotencyKey] = useState(() => createIdempotencyKey('reimb'));
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [reverseTarget, setReverseTarget] = useState<ReimbursementSettlementRecord | null>(null);

  React.useEffect(() => {
    if (payerKind === 'treasury' && !canPayTreasury) {
      setPayerKind('member');
    } else if (payerKind === 'member' && !canPayMember && canPayTreasury) {
      setPayerKind('treasury');
    }
  }, [payerKind, canPayTreasury, canPayMember]);

  React.useEffect(() => {
    if (profile?.id && (!isCampaignAdmin || !payerUserId)) {
      setPayerUserId(profile.id);
    }
  }, [profile?.id, isCampaignAdmin, payerUserId]);

  const activeObligations = useMemo(
    () =>
      obligations.filter(
        (o) => !o.is_expense_reversed && (parseEgpToCents(o.outstanding_amount_egp) ?? 0n) > 0n
      ),
    [obligations]
  );

  const memberIdsWithOpen = useMemo(() => {
    const map = new Map<string, string>();
    for (const o of activeObligations) {
      map.set(o.paying_member_id, o.paying_member_name);
    }
    return Array.from(map.entries());
  }, [activeObligations]);

  const effectiveRecipientId = selectedMemberId || memberIdsWithOpen[0]?.[0] || '';
  const recipientObligations = activeObligations.filter((o) => o.paying_member_id === effectiveRecipientId);

  const totalSelected = useMemo(() => {
    let sum = '0.00';
    for (const ob of recipientObligations) {
      const raw = allocMap[ob.obligation_id];
      if (!raw || raw.trim() === '') continue;
      const cents = parseEgpToCents(raw);
      if (cents !== null && cents > 0n) {
        sum = addEgp(sum, raw) ?? sum;
      }
    }
    return sum;
  }, [recipientObligations, allocMap]);

  const payerRow = custodyRows.find(
    (r) =>
      r.custodian_kind === payerKind &&
      (payerKind === 'treasury' ? r.custodian_user_id === null : r.custodian_user_id === payerUserId)
  );

  const reversedSettlementIds = new Set(
    settlements.filter((s) => s.reversal_of).map((s) => s.reversal_of as string)
  );

  const memberName = (id: string | null) =>
    directory.find((m) => m.user_id === id)?.full_name ?? 'عضو';

  const handleSettle = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!supabase || !selectedCampaignId || !effectiveRecipientId) return;
    setError(null);

    const allocations = recipientObligations
      .map((ob) => {
        const raw = allocMap[ob.obligation_id]?.trim() ?? '';
        if (!raw) return null;
        const rounded = roundHalfUp2(raw);
        if (!rounded || (parseEgpToCents(rounded) ?? 0n) <= 0n) return null;
        return { obligation_id: ob.obligation_id, amount_egp: Number(rounded) };
      })
      .filter((x): x is { obligation_id: string; amount_egp: number } => x !== null);

    if (allocations.length === 0) {
      setError('أدخل مبلغاً واحداً على الأقل لأحد المصروفات المعتمدة (تمت المراجعة).');
      return;
    }

    setSubmitting(true);
    const { error: rpcError } = await supabase.rpc('settle_reimbursement', {
      p_campaign_id: selectedCampaignId,
      p_payer_custodian_kind: payerKind,
      p_payer_custodian_user_id: payerKind === 'member' ? payerUserId : null,
      p_recipient_member_id: effectiveRecipientId,
      p_settlement_date: settlementDate,
      p_allocations: allocations,
      p_idempotency_key: idempotencyKey,
      p_source_reference: null,
      p_notes: notes.trim() || null,
    });
    setSubmitting(false);

    if (rpcError) {
      setError(rpcError.message || 'تعذر تنفيذ دفعة رد المستحقات.');
      return;
    }

    setAllocMap({});
    setNotes('');
    setIdempotencyKey(createIdempotencyKey('reimb'));
    onChanged('تم رد المستحقات وتخصيصها للمصروفات المحددة دون إنشاء مصروف مكرر.');
  };

  return (
    <div className="space-y-5">
      {error && <FeedbackBanner tone="error" message={error} onDismiss={() => setError(null)} />}

      {!hasActiveTreasuryCustodian && isCampaignAdmin && (
        <FeedbackBanner
          tone="info"
          message="لا يوجد مسؤول خزينة مخوّل لهذه الحملة حالياً. لرد المستحقات من الخزينة المركزية يجب تعيين مسؤول خزينة من قسم الإدارة."
        />
      )}

      {activeObligations.length === 0 ? (
        <EmptyState
          title="لا توجد مستحقات شخصية مفتوحة حالياً"
          description="تظهر هنا المبالغ المستحقة للأعضاء عند تسجيل مصروف مموّل من المال الشخصي أو دفع مختلط."
        />
      ) : (
        <form onSubmit={handleSettle} className="space-y-4">
          {memberIdsWithOpen.length > 1 && (
            <Select
              id="reimb-recipient"
              label="العضو صاحب المستحقات"
              value={effectiveRecipientId}
              onChange={(e) => {
                setSelectedMemberId(e.target.value);
                setAllocMap({});
              }}
              options={memberIdsWithOpen.map(([id, name]) => ({ value: id, label: name }))}
            />
          )}

          <div className="space-y-2.5">
            {recipientObligations.map((ob) => {
              const isReviewed = ob.expense_review_status === 'reviewed';
              return (
                <div
                  key={ob.obligation_id}
                  className="rounded-xl border border-border-subtle bg-surface-bg/60 p-3.5 space-y-2"
                >
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div>
                      <p className="font-bold text-text-primary">{ob.expense_description}</p>
                      <p className="text-xs text-text-secondary">
                        {ob.paying_member_name} · {formatCairoDate(ob.expense_date)}
                      </p>
                    </div>
                    <StatusBadge
                      label={EXPENSE_REVIEW_LABELS_AR[ob.expense_review_status]}
                      tone={isReviewed ? 'success' : 'warning'}
                    />
                  </div>
                  <p className="text-xs text-text-secondary">
                    الأصل: <strong className="tabular-nums">{formatEgp(ob.original_amount_egp)}</strong> · المسدد:{' '}
                    <strong className="tabular-nums">{formatEgp(ob.settled_amount_egp)}</strong> · المتبقي:{' '}
                    <strong className="tabular-nums text-brand-primary">{formatEgp(ob.outstanding_amount_egp)}</strong>
                  </p>
                  {canSettle && isReviewed && (
                    <div className="flex flex-wrap items-end gap-2">
                      <div className="flex-1 min-w-[160px]">
                        <NumericInput
                          id={`alloc-${ob.obligation_id}`}
                          label="المبلغ المستحق للعضو (المراد سداده)"
                          suffix="ج.م"
                          value={allocMap[ob.obligation_id] ?? ''}
                          onValueChange={(v) =>
                            setAllocMap((prev) => ({ ...prev, [ob.obligation_id]: v }))
                          }
                          placeholder={`حتى ${ob.outstanding_amount_egp}`}
                        />
                      </div>
                      <Button
                        type="button"
                        variant="ghost"
                        onClick={() =>
                          setAllocMap((prev) => ({
                            ...prev,
                            [ob.obligation_id]: ob.outstanding_amount_egp,
                          }))
                        }
                      >
                        كامل المتبقي
                      </Button>
                    </div>
                  )}
                  {!isReviewed && (
                    <p className="text-[11px] text-status-warning">
                      لا يمكن رد المستحقات قبل اعتماد مراجعة المصروف.
                    </p>
                  )}
                </div>
              );
            })}
          </div>

          {canSettle && (
            <div className="space-y-3 rounded-xl border border-border-subtle bg-surface-card p-3.5">
              <div className="grid gap-3 sm:grid-cols-2">
                <Select
                  id="reimb-payer-kind"
                  label="مصدر السداد"
                  value={payerKind}
                  onChange={(e) => setPayerKind(e.target.value as CustodianKind)}
                  options={[
                    ...(canPayTreasury ? [{ value: 'treasury', label: 'الخزينة المركزية' }] : []),
                    ...(canPayMember ? [{ value: 'member', label: 'عهدة عضو' }] : []),
                  ]}
                />
                {payerKind === 'member' && (
                  <Select
                    id="reimb-payer-user"
                    label="العضو الدافع"
                    value={payerUserId}
                    onChange={(e) => setPayerUserId(e.target.value)}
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
              {payerRow && (
                <p className="text-xs text-text-secondary">
                  المتاح في مصدر السداد:{' '}
                  <strong className="tabular-nums text-brand-primary">{formatEgp(payerRow.available_egp)}</strong>
                </p>
              )}
              <div className="grid gap-3 sm:grid-cols-2">
                <TextInput
                  id="reimb-date"
                  label="تاريخ السداد"
                  type="date"
                  required
                  value={settlementDate}
                  onChange={(e) => setSettlementDate(e.target.value)}
                />
                <TextInput
                  id="reimb-notes"
                  label="ملاحظات (اختياري)"
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                />
              </div>
              <div className="flex items-center justify-between text-sm font-bold pt-1">
                <span>إجمالي الدفعة الحالية:</span>
                <span className="tabular-nums text-brand-primary">{formatEgp(totalSelected)}</span>
              </div>
              <Button type="submit" loading={submitting} fullWidth>
                تنفيذ رد المستحقات
              </Button>
            </div>
          )}
        </form>
      )}

      {settlements.length > 0 && (
        <div className="border-t border-border-subtle pt-4 space-y-2.5">
          <h3 className="text-sm font-bold text-text-primary">سجل دفعات رد المستحقات</h3>
          {settlements.map((s) => {
            const isReversed = reversedSettlementIds.has(s.id);
            return (
              <div
                key={s.id}
                className="rounded-xl border border-border-subtle bg-surface-bg/60 p-3 flex flex-wrap items-center justify-between gap-2 text-sm"
              >
                <div className="space-y-0.5">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="font-semibold text-text-primary">
                      إلى: {memberName(s.recipient_member_id)}
                    </span>
                    {s.is_reversal && <StatusBadge label="قيد عكسي" tone="error" />}
                    {isReversed && <StatusBadge label="تم عكسه" tone="warning" />}
                  </div>
                  <p className="text-xs text-text-secondary">
                    {formatCairoDate(s.settlement_date)} · من:{' '}
                    {s.payer_custodian_kind === 'treasury' ? 'الخزينة المركزية' : memberName(s.payer_custodian_user_id)}
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  <span className="tabular-nums font-bold text-text-primary">
                    {s.is_reversal ? '-' : ''}
                    {formatEgp(s.total_paid_egp)}
                  </span>
                  {isCampaignAdmin && !s.is_reversal && !isReversed && (
                    <Button variant="ghost" onClick={() => setReverseTarget(s)}>
                      <RotateCcw className="h-4 w-4" aria-hidden="true" />
                      عكس
                    </Button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {reverseTarget && (
        <ReversalModal
          open
          targetType="reimbursement_settlement"
          targetId={reverseTarget.id}
          summary={`دفعة رد مستحقات ${formatEgp(reverseTarget.total_paid_egp)}`}
          onClose={() => setReverseTarget(null)}
          onSuccess={() => onChanged('تم عكس دفعة رد المستحقات بنجاح وإعادة المبلغ للمستحق والعهدة.')}
        />
      )}
    </div>
  );
}
