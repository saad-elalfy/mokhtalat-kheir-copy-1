import React, { useEffect, useState } from 'react';
import { Upload } from 'lucide-react';
import { supabase } from '../../lib/supabase';
import { useAuth } from '../auth/AuthContext';
import { useCampaigns } from '../campaigns/CampaignContext';
import { createIdempotencyKey, multiplyQtyUnitPriceEgp, parseEgpToCents } from '../../lib/money';
import { formatEgp, roundHalfUp2, todayInCairoIso } from '../../lib/normalize';
import { expenseSchema } from '../../lib/validation';
import {
  EXPENSE_CATEGORIES_AR,
  type CampaignDirectoryMember,
  type CustodianKind,
  type CustodyBalanceRow,
} from '../../types/domain';
import { uploadExpenseReceipt } from './receiptStorage';
import { Button } from '../../components/ui/Button';
import { NumericInput, Select, TextArea, TextInput } from '../../components/ui/FormFields';
import { CollapsibleSection, FeedbackBanner } from '../../components/ui/Primitives';

export function ExpenseForm({
  directory,
  custodyRows,
  onSaved,
}: {
  directory: CampaignDirectoryMember[];
  custodyRows: CustodyBalanceRow[];
  onSaved: (message: string) => void;
}) {
  const { profile } = useAuth();
  const { selectedCampaign, selectedCampaignId, isCampaignAdmin, selectedMembership } = useCampaigns();

  const canSpendTreasury = isCampaignAdmin || Boolean(selectedMembership?.grant_treasury_custodian);

  const [category, setCategory] = useState<string>(EXPENSE_CATEGORIES_AR[0]);
  const [description, setDescription] = useState('');
  const [expenseDate, setExpenseDate] = useState(todayInCairoIso());
  const [purchaserId, setPurchaserId] = useState('');
  const [fundingMode, setFundingMode] = useState<'campaign' | 'personal' | 'mixed'>('campaign');
  const [paymentKind, setPaymentKind] = useState<CustodianKind>('member');
  const [paymentUserId, setPaymentUserId] = useState('');

  // Empty numeric inputs — never initialized with "0" (UX-01 / P03)
  const [totalRaw, setTotalRaw] = useState('');
  const [campShareRaw, setCampShareRaw] = useState('');
  const [persShareRaw, setPersShareRaw] = useState('');
  const [qtyRaw, setQtyRaw] = useState('');
  const [unitPriceRaw, setUnitPriceRaw] = useState('');
  const [supplier, setSupplier] = useState('');
  const [notes, setNotes] = useState('');
  const [receiptFile, setReceiptFile] = useState<File | null>(null);

  const [idempotencyKey, setIdempotencyKey] = useState(() => createIdempotencyKey('exp'));
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [errorBanner, setErrorBanner] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (profile?.id) {
      setPurchaserId((prev) => prev || profile.id);
      setPaymentUserId((prev) => prev || profile.id);
    }
  }, [profile?.id]);

  // Helper: look up available balance for currently selected custody source
  const activeBalanceRow = custodyRows.find(
    (r) =>
      r.custodian_kind === paymentKind &&
      (paymentKind === 'treasury' ? r.custodian_user_id === null : r.custodian_user_id === paymentUserId)
  );
  const availableEgp = activeBalanceRow?.available_egp ?? null;

  // Live qty × unit_price preview with full precision before ROUND_HALF_UP (OQ-36)
  const computedTotal =
    qtyRaw.trim() !== '' && unitPriceRaw.trim() !== ''
      ? multiplyQtyUnitPriceEgp(qtyRaw, unitPriceRaw)
      : null;

  const handleApplyComputed = () => {
    if (computedTotal) setTotalRaw(computedTotal);
  };

  const handleSuggestMixedSplit = () => {
    const totalCents = parseEgpToCents(totalRaw);
    const availCents = parseEgpToCents(availableEgp);
    if (totalCents === null || availCents === null || availCents <= 0n || totalCents <= availCents) {
      setFundingMode('mixed');
      return;
    }
    const campStr = (availCents / 100n).toString() + '.' + (availCents % 100n).toString().padStart(2, '0');
    const remCents = totalCents - availCents;
    const persStr = (remCents / 100n).toString() + '.' + (remCents % 100n).toString().padStart(2, '0');
    setFundingMode('mixed');
    setCampShareRaw(campStr);
    setPersShareRaw(persStr);
    setErrorBanner(null);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!supabase || !selectedCampaignId || !profile?.id) return;
    setErrorBanner(null);
    setErrors({});

    const parsed = expenseSchema.safeParse({
      campaign_id: selectedCampaignId,
      category,
      description,
      expense_date: expenseDate,
      purchaser_user_id: purchaserId,
      funding_mode: fundingMode,
      payment_custodian_kind: fundingMode === 'personal' ? undefined : paymentKind,
      payment_custodian_user_id:
        fundingMode !== 'personal' && paymentKind === 'member' ? paymentUserId : undefined,
      total_raw: totalRaw,
      campaign_funded_raw: fundingMode === 'mixed' ? campShareRaw : undefined,
      personal_funded_raw: fundingMode === 'mixed' ? persShareRaw : undefined,
      quantity_raw: qtyRaw || undefined,
      unit_price_raw: unitPriceRaw || undefined,
      supplier_name: supplier || undefined,
      notes: notes || undefined,
    });

    if (!parsed.success) {
      const next: Record<string, string> = {};
      for (const issue of parsed.error.issues) {
        next[String(issue.path[0] ?? 'form')] = issue.message;
      }
      setErrors(next);
      return;
    }

    const totalRounded = roundHalfUp2(parsed.data.total_raw);
    if (!totalRounded) return;

    const campAmt =
      fundingMode === 'campaign'
        ? totalRounded
        : fundingMode === 'personal'
          ? '0.00'
          : roundHalfUp2(parsed.data.campaign_funded_raw ?? '0') ?? '0.00';

    const persAmt =
      fundingMode === 'personal'
        ? totalRounded
        : fundingMode === 'campaign'
          ? '0.00'
          : roundHalfUp2(parsed.data.personal_funded_raw ?? '0') ?? '0.00';

    // Client pre-check for immediate mixed-split guidance (server ALSO enforces atomically!)
    const campCents = parseEgpToCents(campAmt) ?? 0n;
    const availCents = parseEgpToCents(availableEgp);
    if (campCents > 0n && availCents !== null && campCents > availCents) {
      setErrorBanner(
        `الرصيد المتاح (${formatEgp(availableEgp ?? '0')}) غير كافٍ لتغطية مبلغ الحملة (${formatEgp(campAmt)}). لا يتم خصم الفرق تلقائياً — يمكنك تأكيد تقسيم يدوي صريح بين أموال الحملة والمال الشخصي.`
      );
      return;
    }

    setSubmitting(true);

    // Optional private receipt upload (missing receipt NEVER blocks ordinary entry — OQ-36)
    let uploadedPath: string | null = null;
    if (receiptFile) {
      const up = await uploadExpenseReceipt(selectedCampaignId, profile.id, receiptFile);
      if (up.error) {
        setSubmitting(false);
        setErrorBanner(up.error);
        return;
      }
      uploadedPath = up.path ?? null;
    }

    const { error: rpcError } = await supabase.rpc('record_expense', {
      p_campaign_id: selectedCampaignId,
      p_category: parsed.data.category,
      p_description: parsed.data.description,
      p_expense_date: parsed.data.expense_date,
      p_purchaser_user_id: parsed.data.purchaser_user_id,
      p_campaign_funded_egp: Number(campAmt),
      p_personal_funded_egp: Number(persAmt),
      p_idempotency_key: idempotencyKey,
      p_payment_custodian_kind: campCents > 0n ? parsed.data.payment_custodian_kind ?? null : null,
      p_payment_custodian_user_id:
        campCents > 0n && parsed.data.payment_custodian_kind === 'member'
          ? parsed.data.payment_custodian_user_id ?? null
          : null,
      p_quantity: qtyRaw.trim() ? Number(qtyRaw) : null,
      p_unit_price: unitPriceRaw.trim() ? Number(unitPriceRaw) : null,
      p_supplier_name: parsed.data.supplier_name || null,
      p_notes: parsed.data.notes || null,
      p_receipt_storage_path: uploadedPath,
      p_source_reference: null,
    });

    setSubmitting(false);

    if (rpcError) {
      setErrorBanner(rpcError.message || 'تعذر تسجيل المصروف.');
      return;
    }

    setDescription('');
    setTotalRaw('');
    setCampShareRaw('');
    setPersShareRaw('');
    setQtyRaw('');
    setUnitPriceRaw('');
    setSupplier('');
    setNotes('');
    setReceiptFile(null);
    setFundingMode('campaign');
    setIdempotencyKey(createIdempotencyKey('exp'));
    onSaved(
      persAmt !== '0.00'
        ? 'تم تسجيل المصروف بحالة «بانتظار المراجعة»، وإنشاء مستحق تعويض شخصي (لن يُسدد إلا بعد المراجعة).'
        : 'تم تسجيل المصروف بحالة «بانتظار المراجعة» وتحديث الرصيد المتاح فوراً.'
    );
  };

  if (!selectedCampaign || selectedCampaign.status !== 'active') {
    return (
      <FeedbackBanner
        tone="warning"
        message="تسجيل مصروفات جديدة متاح للحملات النشطة فقط."
      />
    );
  }

  const totalCents = parseEgpToCents(totalRaw);
  const availCents = parseEgpToCents(availableEgp);
  const exceedsCustody =
    fundingMode === 'campaign' &&
    totalCents !== null &&
    availCents !== null &&
    totalCents > availCents;

  return (
    <form onSubmit={handleSubmit} className="space-y-3.5" noValidate>
      {errorBanner && <FeedbackBanner tone="error" message={errorBanner} />}

      <TextInput
        id="exp-desc"
        label="وصف المصروف"
        required
        value={description}
        onChange={(e) => setDescription(e.target.value)}
        placeholder="مثال: شراء 20 كرتونة زيت"
        error={errors.description}
      />

      <div className="grid gap-3 sm:grid-cols-2">
        <Select
          id="exp-cat"
          label="الفئة"
          value={category}
          onChange={(e) => setCategory(e.target.value)}
          options={EXPENSE_CATEGORIES_AR.map((c) => ({ value: c, label: c }))}
        />
        <TextInput
          id="exp-date"
          label="تاريخ الشراء"
          type="date"
          required
          value={expenseDate}
          onChange={(e) => setExpenseDate(e.target.value)}
          error={errors.expense_date}
        />
      </div>

      <NumericInput
        id="exp-total"
        label="إجمالي المصروف (ج.م)"
        suffix="ج.م"
        required
        value={totalRaw}
        onValueChange={setTotalRaw}
        placeholder="مثال: 1500"
        error={errors.total_raw}
      />

      <div className="space-y-2">
        <p className="text-sm font-semibold text-text-primary">مصدر الدفع</p>
        <div className="grid grid-cols-3 gap-2">
          {(
            [
              { id: 'campaign', label: 'أموال الحملة' },
              { id: 'personal', label: 'مالي الخاص' },
              { id: 'mixed', label: 'تقسيم مشترك' },
            ] as const
          ).map((mode) => (
            <button
              key={mode.id}
              type="button"
              onClick={() => setFundingMode(mode.id)}
              className={`min-h-[44px] rounded-xl border text-xs sm:text-sm font-semibold cursor-pointer px-2 ${
                fundingMode === mode.id
                  ? 'border-brand-primary bg-brand-primary-soft text-brand-primary'
                  : 'border-border-subtle bg-surface-bg text-text-secondary'
              }`}
            >
              {mode.label}
            </button>
          ))}
        </div>
      </div>

      {fundingMode !== 'personal' && (
        <div className="space-y-2 rounded-xl border border-border-subtle bg-surface-bg/60 p-3">
          <div className="grid gap-3 sm:grid-cols-2">
            <Select
              id="exp-pay-kind"
              label="الدفع من"
              value={paymentKind}
              onChange={(e) => setPaymentKind(e.target.value as CustodianKind)}
              options={[
                { value: 'member', label: 'عهدة عضو' },
                ...(canSpendTreasury ? [{ value: 'treasury', label: 'الخزينة المركزية' }] : []),
              ]}
            />
            {paymentKind === 'member' && (
              <Select
                id="exp-pay-user"
                label="العضو صاحب العهدة"
                value={paymentUserId}
                onChange={(e) => setPaymentUserId(e.target.value)}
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
          {availableEgp !== null && (
            <p className="text-xs text-text-secondary">
              الرصيد المتاح حالياً في المصدر:{' '}
              <strong className="tabular-nums text-brand-primary">{formatEgp(availableEgp)}</strong>
            </p>
          )}
        </div>
      )}

      {exceedsCustody && (
        <div className="rounded-xl border border-status-warning/40 bg-status-warning-soft p-3 space-y-2 text-sm">
          <p className="font-semibold text-status-warning">
            المبلغ أكبر من الرصيد المتاح ({formatEgp(availableEgp ?? '0')}).
          </p>
          <p className="text-xs text-text-primary">
            وفق قاعدة التقسيم الصريح (OQ-24)، لا يتم تحويل الفرق لمال شخصي تلقائياً.
          </p>
          <Button type="button" variant="secondary" onClick={handleSuggestMixedSplit}>
            اقتراح تقسيم يدوي (المتاح من الحملة + الباقي شخصي)
          </Button>
        </div>
      )}

      {fundingMode === 'mixed' && (
        <div className="grid gap-3 sm:grid-cols-2 rounded-xl border border-brand-primary/30 bg-brand-primary-soft/40 p-3">
          <NumericInput
            id="exp-camp-share"
            label="حصة الحملة (ج.م)"
            suffix="ج.م"
            required
            value={campShareRaw}
            onValueChange={setCampShareRaw}
            error={errors.campaign_funded_raw}
          />
          <NumericInput
            id="exp-pers-share"
            label="الحصة الشخصية (ج.م)"
            suffix="ج.م"
            required
            value={persShareRaw}
            onValueChange={setPersShareRaw}
            error={errors.personal_funded_raw}
          />
        </div>
      )}

      <Select
        id="exp-purchaser"
        label="المشتري (يستحق التعويض إن كان الدفع شخصياً)"
        value={purchaserId}
        onChange={(e) => setPurchaserId(e.target.value)}
        options={
          directory.length > 0
            ? directory.map((m) => ({ value: m.user_id, label: m.full_name }))
            : profile
              ? [{ value: profile.id, label: profile.full_name }]
              : []
        }
      />

      <CollapsibleSection title="تفاصيل اختيارية (كمية × سعر / مورد / إيصال / ملاحظات)">
        <div className="grid gap-3 grid-cols-2">
          <NumericInput
            id="exp-qty"
            label="الكمية"
            value={qtyRaw}
            onValueChange={setQtyRaw}
            placeholder="مثال: 3"
            error={errors.quantity_raw}
          />
          <NumericInput
            id="exp-unit-price"
            label="سعر الوحدة"
            value={unitPriceRaw}
            onValueChange={setUnitPriceRaw}
            placeholder="مثال: 33.335"
            error={errors.unit_price_raw}
          />
        </div>
        {computedTotal && (
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-surface-card p-2.5 border border-border-subtle text-xs">
            <span>
              ناتج الدقة العالية (ROUND_HALF_UP):{' '}
              <strong className="tabular-nums text-brand-primary">{formatEgp(computedTotal)}</strong>
            </span>
            <Button type="button" variant="ghost" onClick={handleApplyComputed}>
              تطبيق كإجمالي
            </Button>
          </div>
        )}
        <TextInput
          id="exp-supplier"
          label="اسم المورد (اختياري)"
          value={supplier}
          onChange={(e) => setSupplier(e.target.value)}
        />
        <div className="space-y-1.5">
          <label htmlFor="exp-receipt" className="text-sm font-semibold text-text-primary flex items-center gap-1.5">
            <Upload className="h-4 w-4 text-text-secondary" aria-hidden="true" />
            صورة الإيصال أو الفاتورة (اختياري — خاص ومحمي)
          </label>
          <input
            id="exp-receipt"
            type="file"
            accept="image/jpeg,image/png,image/webp,application/pdf"
            onChange={(e) => setReceiptFile(e.target.files?.[0] ?? null)}
            className="block w-full text-sm text-text-secondary file:me-3 file:min-h-[40px] file:rounded-xl file:border-0 file:bg-brand-primary-soft file:px-3 file:font-semibold file:text-brand-primary"
          />
          <p className="text-xs text-text-secondary">
            عدم وجود إيصال لا يمنع تسجيل المصروف. يراه المدير والمشرف أو صاحب المصروف فقط.
          </p>
        </div>
        <TextArea
          id="exp-notes"
          label="ملاحظات"
          value={notes}
          onChange={(e) => setNotes(e.target.value)}
        />
      </CollapsibleSection>

      <Button type="submit" loading={submitting} fullWidth>
        حفظ المصروف
      </Button>
    </form>
  );
}
