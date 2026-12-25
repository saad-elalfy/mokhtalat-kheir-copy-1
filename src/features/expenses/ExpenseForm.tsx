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
  formatCustodyAccountValue,
  parseCustodyAccountValue,
  type CampaignDirectoryMember,
  type CustodyBalanceRow,
} from '../../types/domain';
import { uploadExpenseReceipt } from './receiptStorage';
import { Button } from '../../components/ui/Button';
import { NumericInput, Select, TextArea, TextInput } from '../../components/ui/FormFields';
import { CollapsibleSection, FeedbackBanner } from '../../components/ui/Primitives';

function centsToEgpString(cents: bigint): string {
  const abs = cents < 0n ? -cents : cents;
  const whole = abs / 100n;
  const frac = (abs % 100n).toString().padStart(2, '0');
  return `${cents < 0n ? '-' : ''}${whole}.${frac}`;
}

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

  // Part III §04: Admin permissions ALONE do NOT authorize treasury spending!
  const hasTreasuryGrant = Boolean(selectedMembership?.grant_treasury_custodian);
  const hasActiveTreasuryCustodian = directory.some((m) => m.grant_treasury_custodian);

  const [category, setCategory] = useState<string>(EXPENSE_CATEGORIES_AR[0]);
  const [description, setDescription] = useState('');
  const [expenseDate, setExpenseDate] = useState(todayInCairoIso());
  const [purchaserId, setPurchaserId] = useState('');
  const [fundingMode, setFundingMode] = useState<'campaign' | 'personal' | 'mixed'>('campaign');
  const [paymentAccount, setPaymentAccount] = useState('');

  // Empty numeric inputs — never initialized with "0"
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
      setPurchaserId((prev) => (isCampaignAdmin && prev ? prev : profile.id));
      setPaymentAccount((prev) => prev || formatCustodyAccountValue('member', profile.id));
    }
  }, [profile?.id, isCampaignAdmin]);

  // Clear stale treasury selection if grant is revoked
  useEffect(() => {
    if (paymentAccount === 'treasury' && !hasTreasuryGrant && profile?.id) {
      setPaymentAccount(formatCustodyAccountValue('member', profile.id));
    }
  }, [paymentAccount, hasTreasuryGrant, profile?.id]);

  // Build unified custody selector options strictly by permissions
  const custodyAccountOptions = React.useMemo(() => {
    const opts: Array<{ value: string; label: string }> = [];
    if (profile?.id) {
      opts.push({
        value: formatCustodyAccountValue('member', profile.id),
        label: `عهدتي — ${profile.full_name}`,
      });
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
  }, [profile, directory, isCampaignAdmin, hasTreasuryGrant]);

  const parsedAccount = parseCustodyAccountValue(paymentAccount);
  const activeBalanceRow = custodyRows.find(
    (r) =>
      r.custodian_kind === parsedAccount.kind &&
      (parsedAccount.kind === 'treasury'
        ? r.custodian_user_id === null
        : r.custodian_user_id === parsedAccount.userId)
  );
  const availableEgp = activeBalanceRow?.available_egp ?? null;

  // Dynamic mode switch: clear/normalize hidden fields so stale values never affect submission
  const handleSwitchFundingMode = (nextMode: 'campaign' | 'personal' | 'mixed') => {
    setFundingMode(nextMode);
    setErrors({});
    setErrorBanner(null);

    if (nextMode === 'campaign') {
      setCampShareRaw('');
      setPersShareRaw('');
      if (profile?.id && !paymentAccount) {
        setPaymentAccount(formatCustodyAccountValue('member', profile.id));
      }
      if (!isCampaignAdmin && profile?.id) {
        setPurchaserId(profile.id);
      }
    } else if (nextMode === 'personal') {
      setCampShareRaw('');
      setPersShareRaw('');
      if (profile?.id && !isCampaignAdmin) {
        setPurchaserId(profile.id);
      }
    } else if (nextMode === 'mixed') {
      if (profile?.id && !paymentAccount) {
        setPaymentAccount(formatCustodyAccountValue('member', profile.id));
      }
      if (profile?.id && !isCampaignAdmin) {
        setPurchaserId(profile.id);
      }
    }
  };

  // Auto-calculate remaining portion in mixed payment mode
  const handleCampShareChange = (val: string) => {
    setCampShareRaw(val);
    const totalCents = parseEgpToCents(totalRaw);
    const campCents = parseEgpToCents(val);
    if (totalCents !== null && totalCents > 0n && campCents !== null && campCents > 0n && campCents < totalCents) {
      setPersShareRaw(centsToEgpString(totalCents - campCents));
    }
  };

  const handlePersShareChange = (val: string) => {
    setPersShareRaw(val);
    const totalCents = parseEgpToCents(totalRaw);
    const persCents = parseEgpToCents(val);
    if (totalCents !== null && totalCents > 0n && persCents !== null && persCents > 0n && persCents < totalCents) {
      setCampShareRaw(centsToEgpString(totalCents - persCents));
    }
  };

  // Live qty × unit_price preview with full precision before ROUND_HALF_UP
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
      handleSwitchFundingMode('mixed');
      return;
    }
    setFundingMode('mixed');
    setCampShareRaw(centsToEgpString(availCents));
    setPersShareRaw(centsToEgpString(totalCents - availCents));
    setErrorBanner(null);
    setErrors({});
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!supabase || !selectedCampaignId || !profile?.id) return;
    setErrorBanner(null);
    setErrors({});

    const effectivePurchaserId = isCampaignAdmin ? purchaserId : profile.id;
    const effectiveAccount = parseCustodyAccountValue(paymentAccount);

    const parsed = expenseSchema.safeParse({
      campaign_id: selectedCampaignId,
      category,
      description,
      expense_date: expenseDate,
      purchaser_user_id: effectivePurchaserId,
      funding_mode: fundingMode,
      payment_custodian_kind: fundingMode === 'personal' ? undefined : effectiveAccount.kind,
      payment_custodian_user_id:
        fundingMode !== 'personal' && effectiveAccount.kind === 'member'
          ? effectiveAccount.userId ?? undefined
          : undefined,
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

    // Client pre-check for immediate mixed-split guidance (server ALSO enforces atomically)
    const campCents = parseEgpToCents(campAmt) ?? 0n;
    const availCents = parseEgpToCents(availableEgp);
    if (campCents > 0n && availCents !== null && campCents > availCents) {
      setErrorBanner(
        `الرصيد المتاح (${formatEgp(availableEgp ?? '0')}) غير كافٍ لتغطية مبلغ الحملة (${formatEgp(campAmt)}). لا يتم خصم الفرق تلقائياً — يمكنك اختيار «دفع مختلط» وتحديد الجزأين بوضوح.`
      );
      return;
    }

    setSubmitting(true);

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
    if (profile?.id) {
      setPurchaserId(profile.id);
      setPaymentAccount(formatCustodyAccountValue('member', profile.id));
    }
    setIdempotencyKey(createIdempotencyKey('exp'));
    onSaved(
      persAmt !== '0.00'
        ? 'تم تسجيل المصروف بحالة «بانتظار المراجعة»، وإنشاء مستحق رد مستحقات للعضو (يُسدد بعد المراجعة).'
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

      {!hasActiveTreasuryCustodian && isCampaignAdmin && (
        <FeedbackBanner
          tone="info"
          message="لا يوجد مسؤول خزينة معيّن لهذه الحملة حالياً. للصرف من الخزينة المركزية يجب تعيين أمين خزينة من قسم الإدارة."
        />
      )}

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
        <div className="grid grid-cols-3 gap-2" role="group" aria-label="مصدر الدفع">
          {(
            [
              { id: 'campaign', label: 'أموال الحملة' },
              { id: 'personal', label: 'مالي الخاص' },
              { id: 'mixed', label: 'دفع مختلط' },
            ] as const
          ).map((mode) => (
            <button
              key={mode.id}
              type="button"
              onClick={() => handleSwitchFundingMode(mode.id)}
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

      {/* Campaign-only: funding custody selector only (hide reimbursement beneficiary) */}
      {fundingMode === 'campaign' && (
        <div className="space-y-2 rounded-xl border border-border-subtle bg-surface-bg/60 p-3">
          <Select
            id="exp-pay-account"
            label="العهدة المستخدمة"
            value={paymentAccount}
            onChange={(e) => setPaymentAccount(e.target.value)}
            options={custodyAccountOptions}
            error={errors.payment_custodian_kind || errors.payment_custodian_user_id}
          />
          {availableEgp !== null && (
            <p className="text-xs text-text-secondary">
              الرصيد المتاح حالياً في المصدر:{' '}
              <strong className="tabular-nums text-brand-primary">{formatEgp(availableEgp)}</strong>
            </p>
          )}
          <p className="text-[11px] text-text-secondary">
            المشتري الافتراضي: <strong className="text-text-primary">{profile?.full_name}</strong> ·
            رد المستحقات الشخصي: <strong>٠.٠٠ ج.م</strong>
          </p>
        </div>
      )}

      {/* Personal-only: hide custody selector; show العضو صاحب المستحقات only if authorized admin */}
      {fundingMode === 'personal' && (
        <div className="space-y-2.5 rounded-xl border border-border-subtle bg-surface-bg/60 p-3">
          {isCampaignAdmin ? (
            <Select
              id="exp-purchaser"
              label="العضو صاحب المستحقات"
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
          ) : (
            <div className="space-y-1">
              <span className="block text-sm font-semibold text-text-primary">
                العضو صاحب المستحقات
              </span>
              <div className="flex min-h-[44px] items-center rounded-xl border border-border-subtle bg-surface-card px-3 text-sm font-medium text-text-primary">
                {profile?.full_name ?? 'عضو'}
              </div>
            </div>
          )}
          <p className="text-xs text-text-secondary">
            لا يُخصم هذا المصروف من أي عهدة أو من الخزينة. يُسجَّل كامل المبلغ كالتزام لرد المستحقات للعضو بعد مراجعة المصروف.
          </p>
        </div>
      )}

      {/* Mixed payment: both portions strictly positive + custody + beneficiary */}
      {fundingMode === 'mixed' && (
        <div className="space-y-3 rounded-xl border border-brand-primary/30 bg-brand-primary-soft/40 p-3">
          <div className="grid gap-3 sm:grid-cols-2">
            <NumericInput
              id="exp-camp-share"
              label="المبلغ المدفوع من أموال الحملة"
              suffix="ج.م"
              required
              value={campShareRaw}
              onValueChange={handleCampShareChange}
              placeholder="مثال: 300"
              error={errors.campaign_funded_raw}
            />
            <NumericInput
              id="exp-pers-share"
              label="المبلغ المدفوع من المال الشخصي"
              suffix="ج.م"
              required
              value={persShareRaw}
              onValueChange={handlePersShareChange}
              placeholder="مثال: 200"
              error={errors.personal_funded_raw}
            />
          </div>

          <Select
            id="exp-mixed-account"
            label="العهدة المستخدمة"
            value={paymentAccount}
            onChange={(e) => setPaymentAccount(e.target.value)}
            options={custodyAccountOptions}
            error={errors.payment_custodian_kind || errors.payment_custodian_user_id}
          />
          {availableEgp !== null && (
            <p className="text-xs text-text-secondary">
              الرصيد المتاح حالياً في المصدر:{' '}
              <strong className="tabular-nums text-brand-primary">{formatEgp(availableEgp)}</strong>
            </p>
          )}

          {isCampaignAdmin ? (
            <Select
              id="exp-mixed-purchaser"
              label="العضو صاحب المستحقات"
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
          ) : (
            <div className="text-xs text-text-secondary">
              العضو صاحب المستحقات:{' '}
              <strong className="text-text-primary">{profile?.full_name}</strong>
            </div>
          )}

          <p className="text-[11px] text-text-secondary">
            يجب أن يكون كلا الجزأين أكبر من صفر، ومجموعهما يساوي إجمالي المصروف تماماً. سداد رد المستحقات لاحقاً لا يُحسب كمصروف جديد.
          </p>
        </div>
      )}

      {/* Optional on-behalf-of purchaser selector for Campaign-only admins */}
      {fundingMode === 'campaign' && isCampaignAdmin && (
        <CollapsibleSection title="تسجيل الشراء نيابة عن عضو آخر (اختياري للمدير)">
          <Select
            id="exp-campaign-purchaser"
            label="المشتري الفعلي"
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
        </CollapsibleSection>
      )}

      {exceedsCustody && (
        <div className="rounded-xl border border-status-warning/40 bg-status-warning-soft p-3 space-y-2 text-sm">
          <p className="font-semibold text-status-warning">
            المبلغ أكبر من الرصيد المتاح ({formatEgp(availableEgp ?? '0')}).
          </p>
          <p className="text-xs text-text-primary">
            لا يتم تحويل الفرق لمال شخصي تلقائياً. يمكنك اختيار الدفع المختلط وتأكيد الجزأين يدوياً.
          </p>
          <Button type="button" variant="secondary" onClick={handleSuggestMixedSplit}>
            اقتراح دفع مختلط (المتاح من الحملة + الباقي شخصي)
          </Button>
        </div>
      )}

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
