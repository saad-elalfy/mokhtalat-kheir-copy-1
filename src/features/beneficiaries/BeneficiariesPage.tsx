import React, { useCallback, useEffect, useState } from 'react';
import {
  AlertTriangle,
  ChevronDown,
  ChevronUp,
  Edit3,
  History,
  IdCard,
  Phone,
  Search,
  UserPlus,
  X,
} from 'lucide-react';
import { supabase } from '../../lib/supabase';
import { useAuth } from '../auth/AuthContext';
import { useCampaigns } from '../campaigns/CampaignContext';
import {
  canClientOfferCrossCampaignHistory,
  normalizeNationalId,
} from '../../lib/beneficiary';
import { beneficiarySchema } from '../../lib/validation';
import { formatCairoDate, normalizeDigits } from '../../lib/normalize';
import { isMissingDbObjectError, PENDING_INC3_MIGRATION_MSG_AR } from '../../lib/supabaseErrors';
import {
  CAMPAIGN_STATUS_LABELS_AR,
  DUPLICATE_REASON_LABELS_AR,
  type BeneficiaryCrossCampaignItem,
  type BeneficiaryDuplicateCandidate,
  type BeneficiarySummary,
} from '../../types/domain';
import { IdDocuments } from './IdDocuments';
import { Button } from '../../components/ui/Button';
import { TextArea, TextInput } from '../../components/ui/FormFields';
import {
  Card,
  CollapsibleSection,
  EmptyState,
  FeedbackBanner,
  LoadingState,
  StatusBadge,
} from '../../components/ui/Primitives';

interface FormState {
  editingId: string | null;
  full_name: string;
  nickname: string;
  phone: string;
  phone_owner: string;
  address: string;
  national_id_raw: string;
  referral: string;
  family_info: string;
  notes: string;
  allocation_notes: string;
}

const emptyForm: FormState = {
  editingId: null,
  full_name: '',
  nickname: '',
  phone: '',
  phone_owner: '',
  address: '',
  national_id_raw: '',
  referral: '',
  family_info: '',
  notes: '',
  allocation_notes: '',
};

function makeIdempotencyKey(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return `ben-${crypto.randomUUID()}`;
  }
  return `ben-${Date.now()}-${Math.random().toString(36).slice(2, 12)}`;
}

export function BeneficiariesPage() {
  const { isSystemAdmin } = useAuth();
  const { selectedCampaign, selectedCampaignId, selectedRole, selectedMembership, isCampaignAdmin } =
    useCampaigns();

  const canCrossHistory = canClientOfferCrossCampaignHistory(
    isSystemAdmin,
    isCampaignAdmin,
    selectedRole,
    selectedMembership?.grant_cross_campaign_aid_history
  );

  const [query, setQuery] = useState('');
  const [scopeAllCampaigns, setScopeAllCampaigns] = useState(false);
  const [rows, setRows] = useState<BeneficiarySummary[]>([]);
  const [loading, setLoading] = useState(false);
  const [pendingInc3, setPendingInc3] = useState(false);
  const [expandedId, setExpandedId] = useState<string | null>(null);

  const [showForm, setShowForm] = useState(false);
  const [form, setForm] = useState<FormState>(emptyForm);
  const [idempotencyKey, setIdempotencyKey] = useState<string>(() => makeIdempotencyKey());
  const [duplicates, setDuplicates] = useState<BeneficiaryDuplicateCandidate[]>([]);
  const [checkingDuplicates, setCheckingDuplicates] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [feedback, setFeedback] = useState<{ tone: 'success' | 'error' | 'info'; message: string } | null>(
    null
  );

  const [historyModal, setHistoryModal] = useState<{
    name: string;
    items: BeneficiaryCrossCampaignItem[];
    loading: boolean;
    error: string | null;
  } | null>(null);

  const loadList = useCallback(async () => {
    if (!supabase || !selectedCampaignId) {
      setRows([]);
      return;
    }
    setLoading(true);
    setPendingInc3(false);
    try {
      const { data, error } = await supabase.rpc('search_beneficiaries', {
        p_campaign_id: selectedCampaignId,
        p_query: query.trim() || null,
        p_campaign_only: !(canCrossHistory && scopeAllCampaigns),
        p_limit: 80,
      });
      if (error) {
        setRows([]);
        if (isMissingDbObjectError(error)) {
          setPendingInc3(true);
        } else {
          setFeedback({ tone: 'error', message: error.message || 'تعذر تحميل قائمة المستحقين.' });
        }
      } else {
        setRows(Array.isArray(data) ? (data as BeneficiarySummary[]) : []);
      }
    } catch {
      setRows([]);
      setFeedback({ tone: 'error', message: 'تعذر الاتصال بالخادم لتحميل المستحقين.' });
    }
    setLoading(false);
  }, [selectedCampaignId, query, canCrossHistory, scopeAllCampaigns]);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      void loadList();
    }, 200);
    return () => window.clearTimeout(timer);
  }, [loadList]);

  // Pre-check duplicates as user types name / phone / national ID
  useEffect(() => {
    if (!showForm || !supabase || !selectedCampaignId) {
      setDuplicates([]);
      return;
    }
    const client = supabase;
    const hasInput =
      form.full_name.trim().length >= 3 ||
      form.phone.trim().length >= 7 ||
      normalizeNationalId(form.national_id_raw).length === 14;
    if (!hasInput) {
      setDuplicates([]);
      return;
    }

    let cancelled = false;
    const timer = window.setTimeout(async () => {
      setCheckingDuplicates(true);
      try {
        const { data, error } = await client.rpc('check_beneficiary_duplicates', {
          p_campaign_id: selectedCampaignId,
          p_full_name: form.full_name.trim(),
          p_phone: form.phone.trim() || null,
          p_address: form.address.trim() || null,
          p_national_id: form.national_id_raw.trim() || null,
          p_exclude_id: form.editingId,
        });
        if (!cancelled) {
          if (!error && Array.isArray(data)) {
            setDuplicates(data as BeneficiaryDuplicateCandidate[]);
          } else {
            setDuplicates([]);
          }
        }
      } catch {
        if (!cancelled) setDuplicates([]);
      }
      if (!cancelled) setCheckingDuplicates(false);
    }, 350);

    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [showForm, selectedCampaignId, form.full_name, form.phone, form.address, form.national_id_raw, form.editingId]);

  const openNewForm = () => {
    setForm(emptyForm);
    setFieldErrors({});
    setDuplicates([]);
    setIdempotencyKey(makeIdempotencyKey());
    setFeedback(null);
    setShowForm(true);
  };

  const openEditForm = (row: BeneficiarySummary) => {
    setForm({
      editingId: row.id,
      full_name: row.full_name,
      nickname: row.nickname ?? '',
      phone: row.phone ?? '',
      phone_owner: row.phone_owner ?? '',
      address: row.address ?? '',
      national_id_raw: '', // Keep masked existing ID hidden; enter only to replace/add
      referral: row.referral ?? '',
      family_info: row.family_info ?? '',
      notes: row.notes ?? '',
      allocation_notes: row.allocation_notes ?? '',
    });
    setFieldErrors({});
    setDuplicates([]);
    setIdempotencyKey(makeIdempotencyKey());
    setFeedback(null);
    setShowForm(true);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!supabase || !selectedCampaignId) return;
    setFeedback(null);
    setFieldErrors({});

    const parsed = beneficiarySchema.safeParse({
      campaign_id: selectedCampaignId,
      full_name: form.full_name,
      nickname: form.nickname || undefined,
      phone: form.phone || undefined,
      phone_owner: form.phone_owner || undefined,
      address: form.address || undefined,
      national_id_raw: form.national_id_raw || undefined,
      referral: form.referral || undefined,
      family_info: form.family_info || undefined,
      notes: form.notes || undefined,
      allocation_notes: form.allocation_notes || undefined,
    });

    if (!parsed.success) {
      const nextErr: Record<string, string> = {};
      for (const issue of parsed.error.issues) {
        const key = String(issue.path[0] ?? 'form');
        if (!nextErr[key]) nextErr[key] = issue.message;
      }
      setFieldErrors(nextErr);
      return;
    }

    if (duplicates.some((d) => d.is_hard_block)) {
      setFeedback({
        tone: 'error',
        message: 'لا يمكن الحفظ لأن الرقم القومي مسجل مسبقاً لمستحق آخر. راجع المدير للدمج إن لزم.',
      });
      return;
    }

    setSubmitting(true);
    const { data, error } = await supabase.rpc('upsert_beneficiary', {
      p_campaign_id: selectedCampaignId,
      p_beneficiary_id: form.editingId,
      p_full_name: form.full_name.trim(),
      p_nickname: form.nickname.trim() || null,
      p_phone: form.phone.trim() || null,
      p_phone_owner: form.phone_owner.trim() || null,
      p_address: form.address.trim() || null,
      p_referral: form.referral.trim() || null,
      p_family_info: form.family_info.trim() || null,
      p_notes: form.notes.trim() || null,
      p_national_id: form.national_id_raw.trim() || null,
      p_allocation_notes: form.allocation_notes.trim() || null,
      p_idempotency_key: idempotencyKey,
    });
    setSubmitting(false);

    if (error) {
      if (isMissingDbObjectError(error)) {
        setPendingInc3(true);
        setFeedback({ tone: 'info', message: PENDING_INC3_MIGRATION_MSG_AR });
      } else {
        setFeedback({
          tone: 'error',
          message: error.message || 'تعذر حفظ بيانات المستحق. تم الاحتفاظ بالمدخلات.',
        });
      }
      return;
    }

    const savedId = typeof data === 'string' ? data : null;
    setFeedback({
      tone: 'success',
      message: form.editingId
        ? 'تم تحديث بيانات المستحق بنجاح.'
        : 'تم تسجيل المستحق وربطه بالحملة. يمكنك الآن رفع صور البطاقة اختيارياً.',
    });
    setShowForm(false);
    setForm(emptyForm);
    setDuplicates([]);
    setIdempotencyKey(makeIdempotencyKey());
    if (savedId) setExpandedId(savedId);
    await loadList();
  };

  const openCrossCampaignHistory = async (row: BeneficiarySummary) => {
    if (!supabase || !selectedCampaignId || !canCrossHistory) return;
    setHistoryModal({ name: row.full_name, items: [], loading: true, error: null });
    try {
      const { data, error } = await supabase.rpc('get_beneficiary_cross_campaign_history', {
        p_campaign_id: selectedCampaignId,
        p_beneficiary_id: row.id,
      });
      if (error) {
        setHistoryModal({
          name: row.full_name,
          items: [],
          loading: false,
          error: error.message || 'غير مصرح لك بعرض السجل عبر الحملات.',
        });
      } else {
        setHistoryModal({
          name: row.full_name,
          items: Array.isArray(data) ? (data as BeneficiaryCrossCampaignItem[]) : [],
          loading: false,
          error: null,
        });
      }
    } catch {
      setHistoryModal({
        name: row.full_name,
        items: [],
        loading: false,
        error: 'تعذر الاتصال بالخادم.',
      });
    }
  };

  if (!selectedCampaign) {
    return (
      <EmptyState
        title="لا توجد حملة محددة"
        description="يرجى اختيار حملة نشطة أولاً لعرض المستحقين أو تسجيلهم."
      />
    );
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h1 className="text-xl font-bold text-text-primary">المستحقون</h1>
          <p className="text-sm text-text-secondary">
            سجل دائم بأرقام قومية مخفية جزئياً، مع دعم الهواتف المشتركة وصور بطاقات خاصة اختيارية.
          </p>
        </div>
        {!showForm && (
          <Button onClick={openNewForm}>
            <UserPlus className="h-4 w-4" aria-hidden="true" />
            إضافة مستحق
          </Button>
        )}
      </div>

      {pendingInc3 && <FeedbackBanner tone="info" message={PENDING_INC3_MIGRATION_MSG_AR} />}
      {feedback && (
        <FeedbackBanner
          tone={feedback.tone}
          message={feedback.message}
          onDismiss={() => setFeedback(null)}
        />
      )}

      {/* Task-focused Add/Edit Form (UX-01: 1 primary action + collapsed optional fields) */}
      {showForm && (
        <Card>
          <form onSubmit={(e) => void handleSubmit(e)} className="space-y-4">
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-base font-bold text-text-primary">
                {form.editingId ? 'تعديل بيانات مستحق' : 'تسجيل مستحق جديد'}
              </h2>
              <button
                type="button"
                aria-label="إغلاق النموذج"
                onClick={() => setShowForm(false)}
                className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl hover:bg-surface-bg cursor-pointer"
              >
                <X className="h-5 w-5" aria-hidden="true" />
              </button>
            </div>

            <TextInput
              id="ben-full-name"
              label="الاسم الكامل"
              required
              value={form.full_name}
              onChange={(e) => setForm((p) => ({ ...p, full_name: e.target.value }))}
              placeholder="مثال: أم محمد عبد الله"
              error={fieldErrors.full_name}
            />

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <TextInput
                id="ben-phone"
                label="رقم الهاتف (اختياري — يُسمح بالمشترك)"
                dir="ltr"
                inputMode="tel"
                value={form.phone}
                onChange={(e) => setForm((p) => ({ ...p, phone: normalizeDigits(e.target.value) }))}
                placeholder="010xxxxxxxx"
                error={fieldErrors.phone}
              />
              <TextInput
                id="ben-national-id"
                label={
                  form.editingId
                    ? 'الرقم القومي (اتركه فارغاً للإبقاء على الحالي)'
                    : 'الرقم القومي (اختياري — 14 رقم)'
                }
                dir="ltr"
                inputMode="numeric"
                maxLength={20}
                value={form.national_id_raw}
                onChange={(e) =>
                  setForm((p) => ({ ...p, national_id_raw: normalizeDigits(e.target.value) }))
                }
                placeholder="يقبل الأرقام العربية أو الإنجليزية"
                error={fieldErrors.national_id_raw}
              />
            </div>

            {/* Live Duplicate Warning / Hard Block Banner */}
            {(checkingDuplicates || duplicates.length > 0) && (
              <div
                className={`rounded-xl border p-3 text-xs space-y-2 ${
                  duplicates.some((d) => d.is_hard_block)
                    ? 'bg-status-error-soft border-status-error/30'
                    : 'bg-status-warning-soft border-status-warning/30'
                }`}
              >
                <div className="flex items-center gap-2 font-bold text-text-primary">
                  <AlertTriangle
                    className={`h-4 w-4 shrink-0 ${
                      duplicates.some((d) => d.is_hard_block)
                        ? 'text-status-error'
                        : 'text-status-warning'
                    }`}
                    aria-hidden="true"
                  />
                  <span>
                    {checkingDuplicates
                      ? 'جاري فحص احتمالات التكرار...'
                      : duplicates.some((d) => d.is_hard_block)
                        ? 'تطابق تام في الرقم القومي — الحفظ متوقف لمنع التكرار'
                        : 'تنبيه: توجد سجلات مشابهة (يمكنك المتابعة إذا كان هاتفاً مشتركاً أو شخصاً مختلفاً)'}
                  </span>
                </div>
                {duplicates.map((dup) => (
                  <div
                    key={dup.beneficiary_id}
                    className="rounded-lg bg-surface-card/85 px-2.5 py-2 flex flex-wrap items-center justify-between gap-2"
                  >
                    <div>
                      <p className="font-semibold text-text-primary">{dup.full_name}</p>
                      <p className="text-text-secondary">
                        {dup.phone ? `هاتف: ${dup.phone} · ` : ''}
                        {dup.national_id_masked ? `قومي: ${dup.national_id_masked}` : 'بدون رقم قومي'}
                      </p>
                    </div>
                    <StatusBadge
                      label={DUPLICATE_REASON_LABELS_AR[dup.match_reason]}
                      tone={dup.is_hard_block ? 'error' : 'warning'}
                    />
                  </div>
                ))}
              </div>
            )}

            <CollapsibleSection title="تفاصيل اختيارية (اللقب، صاحب الهاتف، العنوان، الأسرة)">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <TextInput
                  id="ben-nickname"
                  label="اللقب / الشهرة"
                  value={form.nickname}
                  onChange={(e) => setForm((p) => ({ ...p, nickname: e.target.value }))}
                />
                <TextInput
                  id="ben-phone-owner"
                  label="صاحب رقم الهاتف"
                  value={form.phone_owner}
                  onChange={(e) => setForm((p) => ({ ...p, phone_owner: e.target.value }))}
                  placeholder="مثال: الابن / الجارة"
                />
              </div>
              <TextInput
                id="ben-address"
                label="العنوان / المنطقة"
                value={form.address}
                onChange={(e) => setForm((p) => ({ ...p, address: e.target.value }))}
              />
              <TextInput
                id="ben-referral"
                label="الجهة أو الشخص المرشّح للحالة"
                value={form.referral}
                onChange={(e) => setForm((p) => ({ ...p, referral: e.target.value }))}
              />
              <TextArea
                id="ben-family"
                label="معلومات الأسرة"
                rows={2}
                value={form.family_info}
                onChange={(e) => setForm((p) => ({ ...p, family_info: e.target.value }))}
              />
              <TextArea
                id="ben-notes"
                label="ملاحظات عامة عن الحالة"
                rows={2}
                value={form.notes}
                onChange={(e) => setForm((p) => ({ ...p, notes: e.target.value }))}
              />
              <TextInput
                id="ben-alloc-notes"
                label="ملاحظات لهذه الحملة فقط"
                value={form.allocation_notes}
                onChange={(e) => setForm((p) => ({ ...p, allocation_notes: e.target.value }))}
              />
            </CollapsibleSection>

            <div className="flex flex-col-reverse sm:flex-row gap-2">
              <Button
                type="submit"
                fullWidth
                loading={submitting}
                disabled={duplicates.some((d) => d.is_hard_block)}
              >
                {form.editingId ? 'حفظ التعديلات' : 'حفظ المستحق'}
              </Button>
              <Button
                type="button"
                variant="secondary"
                disabled={submitting}
                onClick={() => setShowForm(false)}
              >
                إلغاء
              </Button>
            </div>
          </form>
        </Card>
      )}

      {/* Search & Scope Bar */}
      <Card className="space-y-3">
        <div className="relative flex items-center">
          <Search
            className="pointer-events-none absolute start-3.5 h-5 w-5 text-text-secondary"
            aria-hidden="true"
          />
          <input
            type="search"
            aria-label="البحث عن مستحق"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="بحث بالاسم، الهاتف، العنوان أو آخر 4 أرقام من القومي..."
            className="w-full min-h-[44px] rounded-xl border border-border-subtle bg-surface-bg ps-11 pe-3.5 text-sm text-text-primary placeholder:text-text-secondary/80 focus:border-brand-primary focus:outline-none"
          />
        </div>
        {canCrossHistory && (
          <label className="inline-flex items-center gap-2 text-xs font-semibold text-text-secondary cursor-pointer">
            <input
              type="checkbox"
              checked={scopeAllCampaigns}
              onChange={(e) => setScopeAllCampaigns(e.target.checked)}
              className="h-4 w-4 accent-brand-primary"
            />
            عرض جميع المستحقين المسجلين عبر الحملات (مصرح لك)
          </label>
        )}
      </Card>

      {/* Beneficiaries List (ALWAYS masked national IDs — zero images in list!) */}
      {loading ? (
        <LoadingState label="جاري تحميل قائمة المستحقين..." />
      ) : rows.length === 0 ? (
        <EmptyState
          title="لا توجد سجلات مستحقين مطابقة"
          description={
            query.trim()
              ? 'جرب كلمة بحث أخرى أو امسح مربع البحث.'
              : 'ابدأ بإضافة أول مستحق في هذه الحملة. صور البطاقة القومية اختيارية.'
          }
          action={
            !query.trim() && !showForm ? (
              <Button onClick={openNewForm}>
                <UserPlus className="h-4 w-4" aria-hidden="true" />
                إضافة مستحق
              </Button>
            ) : undefined
          }
        />
      ) : (
        <div className="space-y-3">
          {rows.map((row) => {
            const isExpanded = expandedId === row.id;
            return (
              <Card key={row.id} className="space-y-3">
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div className="space-y-1 min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <h3 className="text-base font-bold text-text-primary">{row.full_name}</h3>
                      {row.nickname && (
                        <span className="text-xs text-text-secondary">({row.nickname})</span>
                      )}
                      {row.in_current_campaign ? (
                        <StatusBadge label="مشارك بالحملة" tone="success" />
                      ) : (
                        <StatusBadge label="حملة أخرى" tone="neutral" />
                      )}
                    </div>

                    <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-text-secondary">
                      {row.phone && (
                        <span className="inline-flex items-center gap-1 tabular-nums" dir="ltr">
                          <Phone className="h-3.5 w-3.5" aria-hidden="true" />
                          {row.phone}
                          {row.phone_owner ? ` (${row.phone_owner})` : ''}
                        </span>
                      )}
                      {row.shared_phone_count > 1 && (
                        <StatusBadge
                          label={`هاتف مشترك (${row.shared_phone_count})`}
                          tone="info"
                        />
                      )}
                      <span className="inline-flex items-center gap-1 tabular-nums">
                        <IdCard className="h-3.5 w-3.5" aria-hidden="true" />
                        {row.national_id_masked ?? 'بدون رقم قومي'}
                      </span>
                    </div>

                    {row.address && (
                      <p className="text-xs text-text-secondary">العنوان: {row.address}</p>
                    )}
                  </div>

                  <div className="flex flex-wrap items-center gap-1.5">
                    <StatusBadge
                      label={
                        row.has_front_id && row.has_back_id
                          ? 'وجه + ظهر مرفوع'
                          : row.has_front_id || row.has_back_id
                            ? 'صورة واحدة مرفوعة'
                            : 'بدون صور'
                      }
                      tone={row.has_front_id || row.has_back_id ? 'info' : 'neutral'}
                    />
                  </div>
                </div>

                <div className="flex flex-wrap gap-2 pt-1 border-t border-border-subtle">
                  <Button
                    type="button"
                    variant="secondary"
                    onClick={() => setExpandedId(isExpanded ? null : row.id)}
                  >
                    <IdCard className="h-4 w-4" aria-hidden="true" />
                    صور البطاقة (خاص)
                    {isExpanded ? (
                      <ChevronUp className="h-4 w-4" aria-hidden="true" />
                    ) : (
                      <ChevronDown className="h-4 w-4" aria-hidden="true" />
                    )}
                  </Button>

                  <Button type="button" variant="ghost" onClick={() => openEditForm(row)}>
                    <Edit3 className="h-4 w-4" aria-hidden="true" />
                    تعديل
                  </Button>

                  {canCrossHistory && (
                    <Button
                      type="button"
                      variant="ghost"
                      onClick={() => void openCrossCampaignHistory(row)}
                    >
                      <History className="h-4 w-4" aria-hidden="true" />
                      سجل الحملات
                    </Button>
                  )}
                </div>

                {isExpanded && (
                  <IdDocuments
                    campaignId={selectedCampaign.id}
                    beneficiaryId={row.id}
                    beneficiaryName={row.full_name}
                    onChanged={() => void loadList()}
                  />
                )}
              </Card>
            );
          })}
        </div>
      )}

      {/* Scoped Cross-Campaign Aid History Modal (A / Explicit S only — PM #22) */}
      {historyModal && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/45 p-4"
          role="dialog"
          aria-modal="true"
          aria-label="سجل المستحق عبر الحملات"
          onClick={() => setHistoryModal(null)}
        >
          <div
            className="w-full max-w-lg rounded-2xl border border-border-subtle bg-surface-card p-5 space-y-4 shadow-xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between gap-2">
              <div>
                <h2 className="text-base font-bold text-text-primary">
                  سجل الحملات — {historyModal.name}
                </h2>
                <p className="text-xs text-text-secondary">
                  عرض مصرح به ومسجّل في سجل الوصول الحساس.
                </p>
              </div>
              <button
                type="button"
                aria-label="إغلاق"
                onClick={() => setHistoryModal(null)}
                className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl hover:bg-surface-bg cursor-pointer"
              >
                <X className="h-5 w-5" aria-hidden="true" />
              </button>
            </div>

            {historyModal.loading ? (
              <LoadingState label="جاري تحميل السجل..." />
            ) : historyModal.error ? (
              <FeedbackBanner tone="error" message={historyModal.error} />
            ) : historyModal.items.length === 0 ? (
              <EmptyState title="لا توجد مشاركات مسجلة في حملات أخرى" />
            ) : (
              <div className="space-y-2 max-h-[55vh] overflow-y-auto">
                {historyModal.items.map((item) => (
                  <div
                    key={item.campaign_id}
                    className="rounded-xl border border-border-subtle bg-surface-bg p-3 space-y-1 text-sm"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-bold text-text-primary">{item.campaign_name}</span>
                      <StatusBadge
                        label={CAMPAIGN_STATUS_LABELS_AR[item.campaign_status]}
                        tone={item.campaign_status === 'active' ? 'success' : 'neutral'}
                      />
                    </div>
                    <p className="text-xs text-text-secondary">
                      تاريخ بداية الحملة: {formatCairoDate(item.start_date)}
                    </p>
                    {item.allocation_notes && (
                      <p className="text-xs text-text-primary">ملاحظة: {item.allocation_notes}</p>
                    )}
                  </div>
                ))}
              </div>
            )}

            <Button variant="secondary" fullWidth onClick={() => setHistoryModal(null)}>
              إغلاق
            </Button>
          </div>
        </div>
      )}
    </div>
  );
}
