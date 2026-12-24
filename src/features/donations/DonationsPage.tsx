import React, { useCallback, useEffect, useState } from 'react';
import { RotateCcw } from 'lucide-react';
import { supabase } from '../../lib/supabase';
import { isMissingDbObjectError, PENDING_INC2_MIGRATION_MSG_AR } from '../../lib/supabaseErrors';
import { useAuth } from '../auth/AuthContext';
import { useCampaigns } from '../campaigns/CampaignContext';
import { createIdempotencyKey } from '../../lib/money';
import { formatCairoDate, formatEgp, roundHalfUp2, todayInCairoIso } from '../../lib/normalize';
import { donationSchema } from '../../lib/validation';
import {
  IN_KIND_UNITS_AR,
  type CampaignDirectoryMember,
  type CustodianKind,
  type DonationKind,
  type DonationRecord,
} from '../../types/domain';
import { ReversalModal } from '../admin/ReversalModal';
import { Button } from '../../components/ui/Button';
import { NumericInput, Select, TextArea, TextInput } from '../../components/ui/FormFields';
import {
  Card,
  CollapsibleSection,
  EmptyState,
  FeedbackBanner,
  LoadingState,
  StatusBadge,
} from '../../components/ui/Primitives';

export function DonationsPage() {
  const { profile } = useAuth();
  const { selectedCampaign, selectedCampaignId, isCampaignAdmin } = useCampaigns();

  const [kind, setKind] = useState<DonationKind>('cash');
  const [donationDate, setDonationDate] = useState(todayInCairoIso());
  const [collectorId, setCollectorId] = useState('');
  const [custodianKind, setCustodianKind] = useState<CustodianKind>('member');
  const [custodianUserId, setCustodianUserId] = useState('');

  // Editable numeric fields ALWAYS start empty (never "0" — UX-01 / P03)
  const [amountRaw, setAmountRaw] = useState('');
  const [itemName, setItemName] = useState('');
  const [quantityRaw, setQuantityRaw] = useState('');
  const [unitOfMeasure, setUnitOfMeasure] = useState<string>('كجم');
  const [estimatedValueRaw, setEstimatedValueRaw] = useState('');

  const [isAnonymous, setIsAnonymous] = useState(false);
  const [donorName, setDonorName] = useState('');
  const [donorPhone, setDonorPhone] = useState('');
  const [purposeTag, setPurposeTag] = useState('');
  const [sourceRef, setSourceRef] = useState('');
  const [notes, setNotes] = useState('');

  const [idempotencyKey, setIdempotencyKey] = useState(() => createIdempotencyKey('don'));
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [submitting, setSubmitting] = useState(false);
  const [feedback, setFeedback] = useState<{ tone: 'success' | 'error'; message: string } | null>(null);

  const [directory, setDirectory] = useState<CampaignDirectoryMember[]>([]);
  const [donations, setDonations] = useState<DonationRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [reverseTarget, setReverseTarget] = useState<DonationRecord | null>(null);

  const loadData = useCallback(async () => {
    if (!supabase || !selectedCampaignId) {
      setLoading(false);
      return;
    }
    setLoading(true);
    try {
      const [dirRes, donRes] = await Promise.all([
        supabase.rpc('get_campaign_team_directory', { p_campaign_id: selectedCampaignId }),
        supabase
          .from('donations')
          .select('*')
          .eq('campaign_id', selectedCampaignId)
          .order('donation_date', { ascending: false })
          .order('created_at', { ascending: false })
          .limit(50),
      ]);

      if (!dirRes.error && Array.isArray(dirRes.data)) {
        setDirectory(dirRes.data as CampaignDirectoryMember[]);
      }
      if (donRes.error) {
        setDonations([]);
        if (isMissingDbObjectError(donRes.error) || isMissingDbObjectError(dirRes.error)) {
          setFeedback({ tone: 'error', message: PENDING_INC2_MIGRATION_MSG_AR });
        } else {
          setFeedback({ tone: 'error', message: 'تعذر تحميل سجل التبرعات.' });
        }
      } else {
        setDonations((donRes.data as DonationRecord[] | null) ?? []);
      }
    } catch {
      setFeedback({ tone: 'error', message: 'تعذر الاتصال بقاعدة البيانات لتحميل التبرعات.' });
    }
    setLoading(false);
  }, [selectedCampaignId]);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  useEffect(() => {
    if (profile?.id) {
      setCollectorId((prev) => prev || profile.id);
      setCustodianUserId((prev) => prev || profile.id);
    }
  }, [profile?.id]);

  const memberName = (id: string | null) =>
    directory.find((m) => m.user_id === id)?.full_name ?? 'عضو';

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!supabase || !selectedCampaignId) return;
    setFeedback(null);
    setErrors({});

    const parsed = donationSchema.safeParse({
      campaign_id: selectedCampaignId,
      donation_kind: kind,
      donation_date: donationDate,
      collector_user_id: collectorId,
      custodian_kind: custodianKind,
      custodian_user_id: custodianKind === 'member' ? custodianUserId : undefined,
      amount_raw: kind === 'cash' ? amountRaw : undefined,
      item_name: kind === 'in_kind' ? itemName : undefined,
      quantity_raw: kind === 'in_kind' ? quantityRaw : undefined,
      unit_of_measure: kind === 'in_kind' ? unitOfMeasure : undefined,
      estimated_value_raw: kind === 'in_kind' ? estimatedValueRaw : undefined,
      is_anonymous: isAnonymous,
      donor_name: donorName,
      donor_phone: donorPhone,
      purpose_tag: purposeTag,
      source_reference: sourceRef,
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

    const cashRounded = kind === 'cash' ? roundHalfUp2(parsed.data.amount_raw ?? '') : null;
    const estRounded =
      kind === 'in_kind' && parsed.data.estimated_value_raw?.trim()
        ? roundHalfUp2(parsed.data.estimated_value_raw)
        : null;

    setSubmitting(true);
    const { error: rpcError } = await supabase.rpc('record_donation', {
      p_campaign_id: selectedCampaignId,
      p_donation_kind: kind,
      p_donation_date: parsed.data.donation_date,
      p_collector_user_id: parsed.data.collector_user_id,
      p_custodian_kind: parsed.data.custodian_kind,
      p_custodian_user_id: parsed.data.custodian_kind === 'member' ? parsed.data.custodian_user_id : null,
      p_idempotency_key: idempotencyKey,
      p_amount_egp: cashRounded !== null ? Number(cashRounded) : null,
      p_item_name: kind === 'in_kind' ? parsed.data.item_name ?? null : null,
      p_quantity: kind === 'in_kind' ? Number(parsed.data.quantity_raw) : null,
      p_unit_of_measure: kind === 'in_kind' ? parsed.data.unit_of_measure ?? null : null,
      p_estimated_value_egp: estRounded !== null ? Number(estRounded) : null,
      p_is_anonymous: parsed.data.is_anonymous,
      p_donor_name: parsed.data.is_anonymous ? null : parsed.data.donor_name || null,
      p_donor_phone: parsed.data.is_anonymous ? null : parsed.data.donor_phone || null,
      p_purpose_tag: parsed.data.purpose_tag || null,
      p_source_reference: parsed.data.source_reference || null,
      p_notes: parsed.data.notes || null,
    });
    setSubmitting(false);

    if (rpcError) {
      // Keep entered values & idempotency key intact for recoverable retry
      setFeedback({ tone: 'error', message: rpcError.message || 'تعذر حفظ التبرع.' });
      return;
    }

    // Success: reset entry inputs & generate a fresh idempotency key for the next donation
    setAmountRaw('');
    setItemName('');
    setQuantityRaw('');
    setEstimatedValueRaw('');
    setDonorName('');
    setDonorPhone('');
    setPurposeTag('');
    setSourceRef('');
    setNotes('');
    setIsAnonymous(false);
    setIdempotencyKey(createIdempotencyKey('don'));
    setFeedback({
      tone: 'success',
      message:
        kind === 'cash'
          ? 'تم تسجيل التبرع النقدي وتحديث رصيد العهدة فوراً.'
          : 'تم تسجيل التبرع العيني بشكل منفصل تماماً عن الرصيد النقدي.',
    });
    await loadData();
  };

  if (!selectedCampaign) {
    return <EmptyState title="اختر حملة أولاً" description="لا توجد حملة نشطة مسندة لحسابك." />;
  }

  const isActiveCampaign = selectedCampaign.status === 'active';
  const reversedIds = new Set(donations.filter((d) => d.reversal_of).map((d) => d.reversal_of as string));

  return (
    <div className="space-y-5">
      <div className="space-y-0.5">
        <h1 className="text-xl font-bold text-text-primary">التبرعات</h1>
        <p className="text-sm text-text-secondary">
          تسجيل سريع للتبرعات النقدية والعينية لحملة «{selectedCampaign.name}»
        </p>
      </div>

      {feedback && (
        <FeedbackBanner tone={feedback.tone} message={feedback.message} onDismiss={() => setFeedback(null)} />
      )}

      {!isActiveCampaign && (
        <FeedbackBanner
          tone="warning"
          message="هذه الحملة ليست نشطة حالياً، لذا التسجيل الجديد موقوف والسجل للعرض فقط."
        />
      )}

      {isActiveCampaign && (
        <Card className="space-y-4">
          <div className="grid grid-cols-2 gap-2" role="group" aria-label="نوع التبرع">
            <button
              type="button"
              onClick={() => setKind('cash')}
              className={`min-h-[44px] rounded-xl border text-sm font-bold cursor-pointer ${
                kind === 'cash'
                  ? 'border-brand-primary bg-brand-primary-soft text-brand-primary'
                  : 'border-border-subtle bg-surface-bg text-text-secondary'
              }`}
            >
              تبرع نقدي (ج.م)
            </button>
            <button
              type="button"
              onClick={() => setKind('in_kind')}
              className={`min-h-[44px] rounded-xl border text-sm font-bold cursor-pointer ${
                kind === 'in_kind'
                  ? 'border-brand-primary bg-brand-primary-soft text-brand-primary'
                  : 'border-border-subtle bg-surface-bg text-text-secondary'
              }`}
            >
              تبرع عيني (سلع)
            </button>
          </div>

          <form onSubmit={handleSubmit} className="space-y-3.5" noValidate>
            {kind === 'cash' ? (
              <NumericInput
                id="don-amount"
                label="المبلغ (ج.م)"
                suffix="ج.م"
                required
                value={amountRaw}
                onValueChange={setAmountRaw}
                placeholder="مثال: 500"
                hint="يقبل الأرقام العربية (٠-٩) والإنجليزية."
                error={errors.amount_raw}
              />
            ) : (
              <div className="space-y-3">
                <TextInput
                  id="don-item"
                  label="وصف الصنف العيني"
                  required
                  value={itemName}
                  onChange={(e) => setItemName(e.target.value)}
                  placeholder="مثال: أرز أبيض"
                  error={errors.item_name}
                />
                <div className="grid gap-3 grid-cols-2">
                  <NumericInput
                    id="don-qty"
                    label="الكمية"
                    required
                    value={quantityRaw}
                    onValueChange={setQuantityRaw}
                    placeholder="مثال: 25"
                    error={errors.quantity_raw}
                  />
                  <Select
                    id="don-unit"
                    label="الوحدة"
                    value={unitOfMeasure}
                    onChange={(e) => setUnitOfMeasure(e.target.value)}
                    options={IN_KIND_UNITS_AR.map((u) => ({ value: u, label: u }))}
                  />
                </div>
              </div>
            )}

            <div className="grid gap-3 sm:grid-cols-2">
              <TextInput
                id="don-date"
                label="التاريخ"
                type="date"
                required
                value={donationDate}
                onChange={(e) => setDonationDate(e.target.value)}
                error={errors.donation_date}
              />
              <Select
                id="don-collector"
                label="المحصل (من استلم التبرع)"
                value={collectorId}
                onChange={(e) => setCollectorId(e.target.value)}
                error={errors.collector_user_id}
                options={
                  directory.length > 0
                    ? directory.map((m) => ({ value: m.user_id, label: m.full_name }))
                    : profile
                      ? [{ value: profile.id, label: profile.full_name }]
                      : []
                }
              />
            </div>

            <div className="grid gap-3 sm:grid-cols-2">
              <Select
                id="don-cust-kind"
                label="العهدة الفعلية المستلمة"
                value={custodianKind}
                onChange={(e) => setCustodianKind(e.target.value as CustodianKind)}
                options={[
                  { value: 'member', label: 'عهدة عضو' },
                  { value: 'treasury', label: 'الخزينة المركزية' },
                ]}
              />
              {custodianKind === 'member' && (
                <Select
                  id="don-cust-user"
                  label="العضو صاحب العهدة"
                  value={custodianUserId}
                  onChange={(e) => setCustodianUserId(e.target.value)}
                  error={errors.custodian_user_id}
                  options={
                    directory.length > 0
                      ? directory.map((m) => ({ value: m.user_id, label: m.full_name }))
                      : profile
                        ? [{ value: profile.id, label: profile.full_name }]
                        : []
                  }
                />
              )}
            </div>

            <CollapsibleSection title="تفاصيل اختيارية (المتبرع / الغرض / ملاحظات)">
              <label className="flex items-center gap-2.5 text-sm cursor-pointer">
                <input
                  type="checkbox"
                  checked={isAnonymous}
                  onChange={(e) => setIsAnonymous(e.target.checked)}
                  className="h-4 w-4 accent-brand-primary"
                />
                <span>متبرع مجهول (فاعل خير)</span>
              </label>

              {!isAnonymous && (
                <div className="grid gap-3 sm:grid-cols-2">
                  <TextInput
                    id="don-donor-name"
                    label="اسم المتبرع"
                    value={donorName}
                    onChange={(e) => setDonorName(e.target.value)}
                  />
                  <TextInput
                    id="don-donor-phone"
                    label="هاتف المتبرع"
                    inputMode="tel"
                    dir="ltr"
                    value={donorPhone}
                    onChange={(e) => setDonorPhone(e.target.value)}
                  />
                </div>
              )}

              {kind === 'in_kind' && (
                <NumericInput
                  id="don-est"
                  label="قيمة تقديرية (اختياري — لا تُضاف للنقدي)"
                  suffix="ج.م"
                  value={estimatedValueRaw}
                  onValueChange={setEstimatedValueRaw}
                  placeholder="مثال: 750"
                  error={errors.estimated_value_raw}
                />
              )}

              <TextInput
                id="don-purpose"
                label="غرض مخصص / قيد تبرع (اختياري)"
                value={purposeTag}
                onChange={(e) => setPurposeTag(e.target.value)}
                placeholder="مثال: شنط رمضان فقط"
              />
              <TextInput
                id="don-ref"
                label="مرجع الإيصال / المصدر (اختياري)"
                value={sourceRef}
                onChange={(e) => setSourceRef(e.target.value)}
              />
              <TextArea
                id="don-notes"
                label="ملاحظات"
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
              />
            </CollapsibleSection>

            <Button type="submit" loading={submitting} fullWidth>
              حفظ التبرع
            </Button>
          </form>
        </Card>
      )}

      <Card className="space-y-3">
        <h2 className="text-base font-bold text-text-primary">آخر التبرعات المسجلة</h2>
        {loading ? (
          <LoadingState label="جاري تحميل التبرعات..." />
        ) : donations.length === 0 ? (
          <EmptyState title="لا توجد تبرعات مسجلة بعد" description="ابدأ بتسجيل أول تبرع من النموذج أعلاه." />
        ) : (
          <div className="space-y-2.5">
            {donations.map((d) => {
              const isReversed = reversedIds.has(d.id);
              return (
                <div
                  key={d.id}
                  className="rounded-xl border border-border-subtle bg-surface-bg/60 p-3.5 space-y-1.5"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-2">
                      <StatusBadge
                        label={d.donation_kind === 'cash' ? 'نقدي' : 'عيني'}
                        tone={d.donation_kind === 'cash' ? 'success' : 'info'}
                      />
                      {d.is_reversal && <StatusBadge label="قيد عكسي" tone="error" />}
                      {isReversed && <StatusBadge label="تم عكسه" tone="warning" />}
                    </div>
                    <span className="tabular-nums font-bold text-text-primary">
                      {d.donation_kind === 'cash'
                        ? `${d.is_reversal ? '-' : ''}${formatEgp(d.amount_egp ?? '0')}`
                        : `${d.is_reversal ? '-' : ''}${d.quantity} ${d.unit_of_measure} ${d.item_name}`}
                    </span>
                  </div>

                  <p className="text-xs text-text-secondary">
                    {formatCairoDate(d.donation_date)} · العهدة:{' '}
                    {d.custodian_kind === 'treasury' ? 'الخزينة المركزية' : memberName(d.custodian_user_id)} ·
                    المتبرع: {d.is_anonymous ? 'فاعل خير' : d.donor_name ?? 'غير محدد'}
                  </p>
                  {d.donation_kind === 'in_kind' && d.estimated_value_egp && (
                    <p className="text-xs text-text-secondary">
                      قيمة تقديرية (غير نقدية): <span className="tabular-nums">{formatEgp(d.estimated_value_egp)}</span>
                    </p>
                  )}
                  {d.reversal_reason && (
                    <p className="text-xs text-status-error">السبب: {d.reversal_reason}</p>
                  )}

                  {isCampaignAdmin && !d.is_reversal && !isReversed && (
                    <div className="pt-1">
                      <Button variant="ghost" onClick={() => setReverseTarget(d)}>
                        <RotateCcw className="h-4 w-4" aria-hidden="true" />
                        عكس التبرع
                      </Button>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </Card>

      {reverseTarget && (
        <ReversalModal
          open
          targetType="donation"
          targetId={reverseTarget.id}
          summary={
            reverseTarget.donation_kind === 'cash'
              ? `تبرع نقدي ${formatEgp(reverseTarget.amount_egp ?? '0')}`
              : `تبرع عيني ${reverseTarget.quantity} ${reverseTarget.unit_of_measure} ${reverseTarget.item_name}`
          }
          onClose={() => setReverseTarget(null)}
          onSuccess={() => {
            setFeedback({ tone: 'success', message: 'تم تسجيل القيد العكسي بنجاح وتحديث الأرصدة.' });
            void loadData();
          }}
        />
      )}
    </div>
  );
}
