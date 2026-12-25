import React, { useMemo, useState } from 'react';
import { ArrowDownLeft, PackagePlus } from 'lucide-react';
import { supabase } from '../../lib/supabase';
import { bagHandoverSchema, bagPrepSchema, parsePositiveInt } from '../../lib/validation';
import { normalizeDigits } from '../../lib/normalize';
import type {
  BagHandoverRecord,
  BagPrepBatchRecord,
  BagRequestRecord,
  CampaignDirectoryMember,
  InKindDonationBalance,
} from '../../types/domain';
import { Button } from '../../components/ui/Button';
import { NumericInput, Select, TextArea, TextInput } from '../../components/ui/FormFields';
import {
  Card,
  CollapsibleSection,
  EmptyState,
  FeedbackBanner,
} from '../../components/ui/Primitives';

function todayIso(): string {
  return new Date().toISOString().slice(0, 10);
}

export function PrepAndHandover({
  campaignId,
  canPrepare,
  isSupervisorOrAdmin,
  availableStockQty,
  members,
  requests,
  inKindBalances,
  batches,
  handovers,
  onRefresh,
}: {
  campaignId: string;
  canPrepare: boolean;
  isSupervisorOrAdmin: boolean;
  availableStockQty: number;
  members: CampaignDirectoryMember[];
  requests: BagRequestRecord[];
  inKindBalances: InKindDonationBalance[];
  batches: BagPrepBatchRecord[];
  handovers: BagHandoverRecord[];
  onRefresh: () => Promise<void>;
}) {
  const [feedback, setFeedback] = useState<{ tone: 'success' | 'error'; message: string } | null>(null);

  // Prep batch state
  const [qtyPreparedRaw, setQtyPreparedRaw] = useState('');
  const [batchDate, setBatchDate] = useState(todayIso());
  const [batchRef, setBatchRef] = useState('');
  const [prepNotes, setPrepNotes] = useState('');
  const [inKindDonationId, setInKindDonationId] = useState('');
  const [inKindConsumedRaw, setInKindConsumedRaw] = useState('');
  const [prepSaving, setPrepSaving] = useState(false);

  // Handover state (S/A only)
  const [hoMemberId, setHoMemberId] = useState('');
  const [hoRequestId, setHoRequestId] = useState('');
  const [hoQtyRaw, setHoQtyRaw] = useState('');
  const [hoDate, setHoDate] = useState(todayIso());
  const [hoNotes, setHoNotes] = useState('');
  const [hoSaving, setHoSaving] = useState(false);

  const selectedInKind = useMemo(
    () => inKindBalances.find((item) => item.donation_id === inKindDonationId) ?? null,
    [inKindBalances, inKindDonationId]
  );

  const availableInKind = useMemo(
    () => inKindBalances.filter((item) => Number(item.remaining_qty) > 0),
    [inKindBalances]
  );

  const openApprovedRequests = useMemo(
    () =>
      requests.filter(
        (r) =>
          (r.status === 'approved' || r.status === 'partially_approved') &&
          r.remaining_to_fulfill_qty > 0
      ),
    [requests]
  );

  const selectedRequest = useMemo(
    () => openApprovedRequests.find((r) => r.id === hoRequestId) ?? null,
    [openApprovedRequests, hoRequestId]
  );

  const handleSelectRequest = (reqId: string) => {
    setHoRequestId(reqId);
    const req = openApprovedRequests.find((r) => r.id === reqId);
    if (req) {
      setHoMemberId(req.requester_user_id);
      if (!hoQtyRaw) {
        setHoQtyRaw(String(Math.min(req.remaining_to_fulfill_qty, Math.max(1, availableStockQty))));
      }
    }
  };

  const handlePrepare = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!supabase) return;
    setFeedback(null);

    const parsed = bagPrepSchema.safeParse({
      campaign_id: campaignId,
      qty_prepared_raw: qtyPreparedRaw,
      batch_date: batchDate,
      batch_ref: batchRef || undefined,
      notes: prepNotes || undefined,
      in_kind_donation_id: inKindDonationId || undefined,
      in_kind_consumed_raw: inKindConsumedRaw || undefined,
      in_kind_remaining_qty: selectedInKind?.remaining_qty,
    });
    if (!parsed.success) {
      setFeedback({ tone: 'error', message: parsed.error.issues[0]?.message ?? 'تحقق من البيانات.' });
      return;
    }

    const qty = parsePositiveInt(qtyPreparedRaw);
    if (qty === null) return;

    const links =
      inKindDonationId && inKindConsumedRaw.trim()
        ? [
            {
              donation_id: inKindDonationId,
              consumed_qty: Number(normalizeDigits(inKindConsumedRaw.trim())),
            },
          ]
        : [];

    setPrepSaving(true);
    try {
      const { error } = await supabase.rpc('record_bag_preparation_batch', {
        p_campaign_id: campaignId,
        p_qty_prepared: qty,
        p_batch_date: batchDate,
        p_batch_ref: batchRef.trim() || null,
        p_notes: prepNotes.trim() || null,
        p_in_kind_links: links,
        p_idempotency_key: crypto.randomUUID(),
      });
      if (error) {
        setFeedback({ tone: 'error', message: error.message || 'تعذر تسجيل دفعة التجهيز.' });
      } else {
        setQtyPreparedRaw('');
        setBatchRef('');
        setPrepNotes('');
        setInKindDonationId('');
        setInKindConsumedRaw('');
        setFeedback({ tone: 'success', message: `تم تسجيل تجهيز ${qty} شنطة وإضافتها للمخزون المتاح.` });
        await onRefresh();
      }
    } catch {
      setFeedback({ tone: 'error', message: 'حدث خطأ أثناء تسجيل التجهيز.' });
    }
    setPrepSaving(false);
  };

  const handleHandover = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!supabase) return;
    setFeedback(null);

    const parsed = bagHandoverSchema.safeParse({
      campaign_id: campaignId,
      member_user_id: hoMemberId,
      qty_raw: hoQtyRaw,
      request_id: hoRequestId || undefined,
      handover_date: hoDate,
      available_stock_qty: availableStockQty,
      request_remaining_qty: selectedRequest?.remaining_to_fulfill_qty,
      notes: hoNotes || undefined,
    });
    if (!parsed.success) {
      setFeedback({ tone: 'error', message: parsed.error.issues[0]?.message ?? 'تحقق من البيانات.' });
      return;
    }

    const qty = parsePositiveInt(hoQtyRaw);
    if (qty === null) return;

    setHoSaving(true);
    try {
      const { error } = await supabase.rpc('handover_bags_to_member', {
        p_campaign_id: campaignId,
        p_member_user_id: hoMemberId,
        p_qty: qty,
        p_request_id: hoRequestId || null,
        p_handover_date: hoDate,
        p_notes: hoNotes.trim() || null,
        p_idempotency_key: crypto.randomUUID(),
      });
      if (error) {
        setFeedback({ tone: 'error', message: error.message || 'تعذر تسجيل تسليم العهدة.' });
      } else {
        setHoQtyRaw('');
        setHoRequestId('');
        setHoNotes('');
        setFeedback({
          tone: 'success',
          message: `تم تسليم ${qty} شنطة لعهدة العضو (لا تُحتسب كتوزيع نهائي قبل التسليم للمستحقين).`,
        });
        await onRefresh();
      }
    } catch {
      setFeedback({ tone: 'error', message: 'حدث خطأ أثناء تسجيل التسليم للعضو.' });
    }
    setHoSaving(false);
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

      {canPrepare && (
        <Card className="space-y-4">
          <h2 className="text-base font-bold text-text-primary flex items-center gap-2">
            <PackagePlus className="h-5 w-5 text-brand-primary" aria-hidden="true" />
            تسجيل دفعة تجهيز شنط
          </h2>
          <form onSubmit={(e) => void handlePrepare(e)} className="space-y-3">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <NumericInput
                id="prep-qty"
                label="عدد الشنط المجهزة"
                required
                value={qtyPreparedRaw}
                onValueChange={setQtyPreparedRaw}
                placeholder="مثال: 50"
                suffix="شنطة"
              />
              <TextInput
                id="prep-date"
                label="تاريخ التجهيز"
                type="date"
                required
                value={batchDate}
                onChange={(e) => setBatchDate(e.target.value)}
              />
            </div>

            <CollapsibleSection title="ربط اختياري باستهلاك تبرع عيني أو مرجع دفعة">
              <TextInput
                id="prep-ref"
                label="مرجع الدفعة (اختياري)"
                value={batchRef}
                onChange={(e) => setBatchRef(e.target.value)}
                placeholder="مثال: دفعة رمضان 1"
              />
              {availableInKind.length > 0 ? (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <Select
                    id="prep-inkind"
                    label="صنف عيني مستهلك (اختياري)"
                    value={inKindDonationId}
                    onChange={(e) => setInKindDonationId(e.target.value)}
                    options={[
                      { value: '', label: 'بدون ربط عيني' },
                      ...availableInKind.map((item) => ({
                        value: item.donation_id,
                        label: `${item.item_name} — متبقٍ ${item.remaining_qty} ${item.unit_of_measure}`,
                      })),
                    ]}
                  />
                  {inKindDonationId && (
                    <NumericInput
                      id="prep-inkind-qty"
                      label="الكمية المستهلكة من الصنف"
                      value={inKindConsumedRaw}
                      onValueChange={setInKindConsumedRaw}
                      placeholder={selectedInKind?.remaining_qty ?? 'مثال: 5'}
                      suffix={selectedInKind?.unit_of_measure}
                      hint={
                        selectedInKind
                          ? `المتبقي المتاح: ${selectedInKind.remaining_qty} ${selectedInKind.unit_of_measure}`
                          : undefined
                      }
                    />
                  )}
                </div>
              ) : (
                <p className="text-xs text-text-secondary">
                  لا توجد تبرعات عينية برصيد متبقٍ حالياً لربطها بهذه الدفعة.
                </p>
              )}
              <TextArea
                id="prep-notes"
                label="ملاحظات التجهيز"
                rows={2}
                value={prepNotes}
                onChange={(e) => setPrepNotes(e.target.value)}
              />
            </CollapsibleSection>

            <Button type="submit" loading={prepSaving}>
              حفظ دفعة التجهيز
            </Button>
          </form>
        </Card>
      )}

      {isSupervisorOrAdmin && (
        <Card className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-base font-bold text-text-primary flex items-center gap-2">
              <ArrowDownLeft className="h-5 w-5 text-brand-primary" aria-hidden="true" />
              تسليم شنط لعهدة عضو فريق
            </h2>
            <span className="text-xs font-semibold text-text-secondary tabular-nums">
              المتاح للتسليم الآن: <strong className="text-brand-primary">{availableStockQty}</strong> شنطة
            </span>
          </div>
          <p className="text-xs text-text-secondary">
            انتقال الشنط إلى عهدة العضو لا يُحتسب توزيعاً نهائياً حتى يسجّل العضو التسليم الفعلي للمستحقين.
          </p>

          <form onSubmit={(e) => void handleHandover(e)} className="space-y-3">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <Select
                id="ho-request"
                label="ربط بطلب معتمد (اختياري)"
                value={hoRequestId}
                onChange={(e) => handleSelectRequest(e.target.value)}
                options={[
                  { value: '', label: 'تسليم مباشر بدون طلب' },
                  ...openApprovedRequests.map((r) => ({
                    value: r.id,
                    label: `${r.requester_name} — متبقٍ ${r.remaining_to_fulfill_qty} من ${r.approved_qty}`,
                  })),
                ]}
              />
              <Select
                id="ho-member"
                label="العضو المستلم"
                required
                value={hoMemberId}
                onChange={(e) => setHoMemberId(e.target.value)}
                options={[
                  { value: '', label: 'اختر العضو' },
                  ...members
                    .filter((m) => m.is_active)
                    .map((m) => ({ value: m.user_id, label: m.full_name })),
                ]}
              />
              <NumericInput
                id="ho-qty"
                label="عدد الشنط المسلّمة للعضو"
                required
                value={hoQtyRaw}
                onValueChange={setHoQtyRaw}
                placeholder="مثال: 10"
                suffix="شنطة"
              />
              <TextInput
                id="ho-date"
                label="تاريخ التسليم"
                type="date"
                required
                value={hoDate}
                onChange={(e) => setHoDate(e.target.value)}
              />
            </div>

            <TextInput
              id="ho-notes"
              label="ملاحظات (اختياري)"
              value={hoNotes}
              onChange={(e) => setHoNotes(e.target.value)}
              placeholder="مثال: للتوزيع يوم الجمعة"
            />

            <Button type="submit" loading={hoSaving} disabled={availableStockQty === 0}>
              تسجيل التسليم لعهدة العضو
            </Button>
          </form>
        </Card>
      )}

      {!canPrepare && !isSupervisorOrAdmin && (
        <FeedbackBanner
          tone="info"
          message="التجهيز وتسليم العهد متاحان للمشرف أو المدير (أو العضو المصرح له بالتجهيز). يمكنك متابعة العهدة المستلمة أدناه."
        />
      )}

      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <Card className="space-y-3">
          <h3 className="text-sm font-bold text-text-primary">آخر دفعات التجهيز</h3>
          {batches.length === 0 ? (
            <EmptyState title="لا توجد دفعات تجهيز بعد" />
          ) : (
            <div className="divide-y divide-border-subtle">
              {batches.slice(0, 12).map((b) => (
                <div key={b.id} className="py-2.5 flex items-center justify-between gap-2 text-sm">
                  <div className="min-w-0">
                    <p className="font-semibold text-text-primary truncate">
                      {b.batch_ref || 'دفعة تجهيز'}
                    </p>
                    <p className="text-xs text-text-secondary tabular-nums">
                      {b.batch_date} · {b.prepared_by_name}
                    </p>
                  </div>
                  <span className="font-bold tabular-nums text-brand-primary whitespace-nowrap">
                    +{b.qty_prepared} شنطة
                  </span>
                </div>
              ))}
            </div>
          )}
        </Card>

        <Card className="space-y-3">
          <h3 className="text-sm font-bold text-text-primary">آخر تسليمات العهدة</h3>
          {handovers.length === 0 ? (
            <EmptyState title="لا توجد تسليمات عهدة بعد" />
          ) : (
            <div className="divide-y divide-border-subtle">
              {handovers.slice(0, 12).map((h) => (
                <div key={h.id} className="py-2.5 flex items-center justify-between gap-2 text-sm">
                  <div className="min-w-0">
                    <p className="font-semibold text-text-primary truncate">{h.member_name}</p>
                    <p className="text-xs text-text-secondary tabular-nums">
                      {h.handover_date} · سلّمها {h.handed_over_by_name}
                    </p>
                  </div>
                  <span className="font-bold tabular-nums text-text-primary whitespace-nowrap">
                    {h.qty_handed_over} شنطة
                  </span>
                </div>
              ))}
            </div>
          )}
        </Card>
      </div>
    </div>
  );
}
