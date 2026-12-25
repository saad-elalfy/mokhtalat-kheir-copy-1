import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Check, Link2, Package, Search, X } from 'lucide-react';
import { supabase } from '../../lib/supabase';
import { isMissingDbObjectError, PENDING_INC4_MIGRATION_MSG_AR } from '../../lib/supabaseErrors';
import {
  bagDistributionSchema,
  bagLinkProposalSchema,
  parsePositiveInt,
} from '../../lib/validation';
import { useAuth } from '../auth/AuthContext';
import { useCampaigns } from '../campaigns/CampaignContext';
import {
  BAG_DISTRIBUTION_KIND_LABELS_AR,
  BAG_LINK_PROPOSAL_STATUS_LABELS_AR,
  type BagConservationSummary,
  type BagDistributionKind,
  type BagOperationsFeed,
  type BagRequestRecord,
  type BeneficiarySummary,
  type CampaignDirectoryMember,
  type InKindDonationBalance,
  type MemberBagCustodyRow,
} from '../../types/domain';
import { PrepAndHandover } from './PrepAndHandover';
import { ReturnsAndIssues } from './ReturnsAndIssues';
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

type DistTab = 'deliver' | 'prep' | 'issues';

function todayIso(): string {
  return new Date().toISOString().slice(0, 10);
}

const EMPTY_OPS: BagOperationsFeed = {
  batches: [],
  handovers: [],
  distributions: [],
  proposals: [],
  issues: [],
};

export function DistributionPage() {
  const { profile, isSystemAdmin } = useAuth();
  const { selectedCampaignId, selectedMembership, selectedRole, isCampaignAdmin } = useCampaigns();
  const isSupervisorOrAdmin = isSystemAdmin || isCampaignAdmin || selectedRole === 'supervisor';
  const canPrepare = isSupervisorOrAdmin || Boolean(selectedMembership?.grant_bag_prep);

  const [tab, setTab] = useState<DistTab>('deliver');
  const [loading, setLoading] = useState(false);
  const [pendingInc4, setPendingInc4] = useState(false);
  const [feedback, setFeedback] = useState<{ tone: 'success' | 'error' | 'warning'; message: string } | null>(null);

  const [summary, setSummary] = useState<BagConservationSummary | null>(null);
  const [custodyRows, setCustodyRows] = useState<MemberBagCustodyRow[]>([]);
  const [members, setMembers] = useState<CampaignDirectoryMember[]>([]);
  const [requests, setRequests] = useState<BagRequestRecord[]>([]);
  const [inKindBalances, setInKindBalances] = useState<InKindDonationBalance[]>([]);
  const [ops, setOps] = useState<BagOperationsFeed>(EMPTY_OPS);

  // Beneficiary selector (masked national IDs only)
  const [benQuery, setBenQuery] = useState('');
  const [benResults, setBenResults] = useState<BeneficiarySummary[]>([]);
  const [benSearching, setBenSearching] = useState(false);

  // Distribution form
  const [distKind, setDistKind] = useState<BagDistributionKind>('named');
  const [distMemberId, setDistMemberId] = useState('');
  const [selectedBeneficiaryId, setSelectedBeneficiaryId] = useState('');
  const [distQtyRaw, setDistQtyRaw] = useState('');
  const [distDate, setDistDate] = useState(todayIso());
  const [area, setArea] = useState('');
  const [distNotes, setDistNotes] = useState('');
  const [isAdditional, setIsAdditional] = useState(false);
  const [additionalReason, setAdditionalReason] = useState('');
  const [distSaving, setDistSaving] = useState(false);

  // Unnamed -> Named link proposal state
  const [propSourceId, setPropSourceId] = useState('');
  const [propBenId, setPropBenId] = useState('');
  const [propQtyRaw, setPropQtyRaw] = useState('');
  const [propNotes, setPropNotes] = useState('');
  const [propSaving, setPropSaving] = useState(false);
  const [reviewingPropId, setReviewingPropId] = useState<string | null>(null);

  const actorId = profile?.id ?? '';

  useEffect(() => {
    if (actorId && !distMemberId) setDistMemberId(actorId);
  }, [actorId, distMemberId]);

  const loadAll = useCallback(async () => {
    if (!supabase || !selectedCampaignId) {
      setSummary(null);
      setCustodyRows([]);
      setOps(EMPTY_OPS);
      return;
    }
    setLoading(true);
    setPendingInc4(false);
    try {
      const [sumRes, cusRes, opsRes, reqRes, dirRes, inkRes] = await Promise.all([
        supabase.rpc('get_bag_conservation_summary', { p_campaign_id: selectedCampaignId }),
        supabase.rpc('get_member_bag_custody', { p_campaign_id: selectedCampaignId }),
        supabase.rpc('list_bag_operations', { p_campaign_id: selectedCampaignId }),
        supabase.rpc('list_bag_requests', { p_campaign_id: selectedCampaignId }),
        supabase.rpc('get_campaign_team_directory', { p_campaign_id: selectedCampaignId }),
        supabase.rpc('get_in_kind_donation_balances', { p_campaign_id: selectedCampaignId }),
      ]);

      const firstErr = sumRes.error || cusRes.error || opsRes.error;
      if (firstErr) {
        if (isMissingDbObjectError(firstErr)) {
          setPendingInc4(true);
        } else {
          setFeedback({ tone: 'error', message: firstErr.message || 'تعذر تحميل بيانات التوزيع.' });
        }
      } else {
        setSummary(Array.isArray(sumRes.data) && sumRes.data[0] ? (sumRes.data[0] as BagConservationSummary) : null);
        setCustodyRows(Array.isArray(cusRes.data) ? (cusRes.data as MemberBagCustodyRow[]) : []);
        const rawOps = opsRes.data as Partial<BagOperationsFeed> | null;
        setOps({
          batches: Array.isArray(rawOps?.batches) ? rawOps.batches : [],
          handovers: Array.isArray(rawOps?.handovers) ? rawOps.handovers : [],
          distributions: Array.isArray(rawOps?.distributions) ? rawOps.distributions : [],
          proposals: Array.isArray(rawOps?.proposals) ? rawOps.proposals : [],
          issues: Array.isArray(rawOps?.issues) ? rawOps.issues : [],
        });
        setRequests(Array.isArray(reqRes.data) ? (reqRes.data as BagRequestRecord[]) : []);
        setMembers(Array.isArray(dirRes.data) ? (dirRes.data as CampaignDirectoryMember[]) : []);
        setInKindBalances(Array.isArray(inkRes.data) ? (inkRes.data as InKindDonationBalance[]) : []);
      }
    } catch {
      setFeedback({ tone: 'error', message: 'تعذر الاتصال بخادم Supabase لتحميل بيانات الشنط.' });
    }
    setLoading(false);
  }, [selectedCampaignId]);

  const searchBeneficiaries = useCallback(
    async (q: string) => {
      if (!supabase || !selectedCampaignId) return;
      setBenSearching(true);
      try {
        const { data, error } = await supabase.rpc('search_beneficiaries', {
          p_campaign_id: selectedCampaignId,
          p_query: q.trim() || null,
          p_campaign_only: false,
          p_limit: 50,
        });
        if (!error && Array.isArray(data)) {
          setBenResults(data as BeneficiarySummary[]);
        }
      } catch {
        // silent fallback
      }
      setBenSearching(false);
    },
    [selectedCampaignId]
  );

  useEffect(() => {
    void loadAll();
    void searchBeneficiaries('');
  }, [loadAll, searchBeneficiaries]);

  const effectiveMemberId = isSupervisorOrAdmin ? (distMemberId || actorId) : actorId;
  const currentCustody = useMemo(
    () => custodyRows.find((r) => r.member_user_id === effectiveMemberId) ?? null,
    [custodyRows, effectiveMemberId]
  );

  const unnamedWithRemaining = useMemo(
    () =>
      ops.distributions.filter(
        (d) => d.distribution_kind === 'unnamed' && d.remaining_unnamed_qty > 0
      ),
    [ops.distributions]
  );

  const selectedUnnamed = useMemo(
    () => unnamedWithRemaining.find((d) => d.id === propSourceId) ?? null,
    [unnamedWithRemaining, propSourceId]
  );

  const handleRecordDistribution = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!supabase || !selectedCampaignId) return;
    setFeedback(null);

    const parsed = bagDistributionSchema.safeParse({
      campaign_id: selectedCampaignId,
      distribution_kind: distKind,
      member_user_id: effectiveMemberId,
      beneficiary_id: distKind === 'named' ? selectedBeneficiaryId : undefined,
      qty_raw: distQtyRaw,
      distribution_date: distDate,
      area: area || undefined,
      notes: distNotes || undefined,
      is_additional_delivery: distKind === 'named' ? isAdditional : false,
      additional_reason: distKind === 'named' && isAdditional ? additionalReason : undefined,
      available_custody_qty: currentCustody?.available_custody_qty ?? 0,
    });
    if (!parsed.success) {
      setFeedback({ tone: 'error', message: parsed.error.issues[0]?.message ?? 'يرجى مراجعة البيانات.' });
      return;
    }

    const qty = parsePositiveInt(distQtyRaw);
    if (qty === null) return;

    setDistSaving(true);
    try {
      const { error } = await supabase.rpc('record_bag_distribution', {
        p_campaign_id: selectedCampaignId,
        p_distribution_kind: distKind,
        p_qty: qty,
        p_member_user_id: effectiveMemberId,
        p_beneficiary_id: distKind === 'named' ? selectedBeneficiaryId : null,
        p_distribution_date: distDate,
        p_area: area.trim() || null,
        p_notes: distNotes.trim() || null,
        p_is_additional_delivery: distKind === 'named' ? isAdditional : false,
        p_additional_reason: distKind === 'named' && isAdditional ? additionalReason.trim() : null,
        p_idempotency_key: crypto.randomUUID(),
      });
      if (error) {
        setFeedback({
          tone: error.code === '23505' ? 'warning' : 'error',
          message: error.message || 'تعذر تسجيل التسليم.',
        });
      } else {
        setDistQtyRaw('');
        setSelectedBeneficiaryId('');
        setArea('');
        setDistNotes('');
        setIsAdditional(false);
        setAdditionalReason('');
        setFeedback({
          tone: 'success',
          message:
            distKind === 'named'
              ? `تم تسجيل تسليم ${qty} شنطة للمستحق المسجل.`
              : `تم تسجيل توزيع عام (${qty} شنطة بدون اسم). يمكنك ربطه بأسماء لاحقاً دون مضاعفة العدد.`,
        });
        await loadAll();
      }
    } catch {
      setFeedback({ tone: 'error', message: 'حدث خطأ أثناء تسجيل التوزيع.' });
    }
    setDistSaving(false);
  };

  const handleProposeLink = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!supabase || !selectedCampaignId) return;
    setFeedback(null);

    const parsed = bagLinkProposalSchema.safeParse({
      campaign_id: selectedCampaignId,
      source_unnamed_id: propSourceId,
      beneficiary_id: propBenId,
      qty_raw: propQtyRaw,
      remaining_unnamed_qty: selectedUnnamed?.remaining_unnamed_qty,
      notes: propNotes || undefined,
    });
    if (!parsed.success) {
      setFeedback({ tone: 'error', message: parsed.error.issues[0]?.message ?? 'يرجى مراجعة بيانات الربط.' });
      return;
    }

    const qty = parsePositiveInt(propQtyRaw);
    if (qty === null) return;

    setPropSaving(true);
    try {
      const { error } = await supabase.rpc('propose_unnamed_to_named_link', {
        p_campaign_id: selectedCampaignId,
        p_source_unnamed_id: propSourceId,
        p_beneficiary_id: propBenId,
        p_qty: qty,
        p_notes: propNotes.trim() || null,
      });
      if (error) {
        setFeedback({ tone: 'error', message: error.message || 'تعذر إرسال مقترح الربط.' });
      } else {
        setPropQtyRaw('');
        setPropBenId('');
        setPropNotes('');
        setFeedback({ tone: 'success', message: 'تم إرسال مقترح ربط التوزيع العام بالاسم بانتظار اعتماد المشرف.' });
        await loadAll();
      }
    } catch {
      setFeedback({ tone: 'error', message: 'حدث خطأ أثناء إرسال مقترح الربط.' });
    }
    setPropSaving(false);
  };

  const handleReviewProposal = async (proposalId: string, decision: 'approve' | 'reject') => {
    if (!supabase) return;
    setReviewingPropId(proposalId);
    setFeedback(null);
    try {
      const { error } = await supabase.rpc('review_unnamed_to_named_link', {
        p_proposal_id: proposalId,
        p_decision: decision,
        p_reason: decision === 'approve' ? 'معتمد' : 'مرفوض',
      });
      if (error) {
        setFeedback({ tone: 'error', message: error.message || 'تعذر البت في مقترح الربط.' });
      } else {
        setFeedback({
          tone: 'success',
          message:
            decision === 'approve'
              ? 'تم تحويل الكمية من توزيع عام إلى مستحق مسجل دون زيادة إجمالي الشنط الموزعة.'
              : 'تم رفض مقترح الربط.',
        });
        await loadAll();
      }
    } catch {
      setFeedback({ tone: 'error', message: 'حدث خطأ أثناء مراجعة المقترح.' });
    }
    setReviewingPropId(null);
  };

  if (!selectedCampaignId) {
    return (
      <EmptyState
        title="لا توجد حملة محددة"
        description="اختر حملة من الشريط العلوي لمتابعة تجهيز وتوزيع الشنط."
      />
    );
  }

  return (
    <div className="space-y-5">
      <div className="space-y-1">
        <h1 className="text-xl font-bold text-text-primary flex items-center gap-2">
          <Package className="h-5 w-5 text-brand-primary" aria-hidden="true" />
          التجهيز والتوزيع
        </h1>
        <p className="text-sm text-text-secondary">
          حركة الشنط من التجهيز إلى عهدة الأعضاء ثم التوزيع المسجل أو العام مع معادلة الحفظ التلقائية (الشنط ≠ عدد المستحقين الفريدين).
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

      {summary && (
        <Card className="space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-sm font-bold text-text-primary">ملخص حركة الشنط (معادلة الحفظ)</h2>
            <StatusBadge
              label={
                summary.conservation_delta === 0
                  ? 'الأرصدة متطابقة (فرق: 0)'
                  : `تنبيه فرق: ${summary.conservation_delta}`
              }
              tone={summary.conservation_delta === 0 ? 'success' : 'error'}
            />
          </div>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-center text-xs">
            <div className="rounded-xl bg-surface-bg p-2.5">
              <p className="text-text-secondary">إجمالي مجهّز</p>
              <p className="mt-0.5 text-sm font-bold tabular-nums text-text-primary">
                {summary.total_prepared_qty}
              </p>
            </div>
            <div className="rounded-xl bg-brand-primary-soft p-2.5">
              <p className="text-text-secondary">متاح بالمخزن</p>
              <p className="mt-0.5 text-sm font-bold tabular-nums text-brand-primary">
                {summary.available_stock_qty}
              </p>
            </div>
            <div className="rounded-xl bg-surface-bg p-2.5">
              <p className="text-text-secondary">عهدة الأعضاء (متاح)</p>
              <p className="mt-0.5 text-sm font-bold tabular-nums text-text-primary">
                {summary.total_member_custody_available_qty}
              </p>
            </div>
            <div className="rounded-xl bg-status-success-soft p-2.5">
              <p className="text-text-secondary">توزيع نهائي</p>
              <p className="mt-0.5 text-sm font-bold tabular-nums text-status-success">
                {summary.final_distributed_total_qty}
              </p>
            </div>
          </div>
          <div className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-text-secondary tabular-nums">
            <span>مسجل: <strong className="text-text-primary">{summary.final_distributed_named_qty}</strong></span>
            <span>عام (بدون اسم): <strong className="text-text-primary">{summary.final_distributed_unnamed_qty}</strong></span>
            <span>مستحقون فريدون: <strong className="text-text-primary">{summary.unique_registered_beneficiaries_count}</strong></span>
            <span>محجوز (معلق/نزاع): <strong className="text-status-warning">{summary.reserved_stock_issues_qty + summary.total_member_custody_reserved_qty}</strong></span>
            <span>تالف/مفقود مؤكد: <strong className="text-status-error">{summary.confirmed_damaged_lost_qty}</strong></span>
          </div>
        </Card>
      )}

      <div className="flex flex-wrap gap-2" role="tablist" aria-label="أقسام الشنط والتوزيع">
        {[
          { id: 'deliver' as const, label: 'التسليم للمستحقين' },
          { id: 'prep' as const, label: 'التجهيز وتسليم العهدة' },
          {
            id: 'issues' as const,
            label:
              summary && summary.pending_issues_count + summary.disputed_issues_count > 0
                ? `المرتجع والتالف (${summary.pending_issues_count + summary.disputed_issues_count})`
                : 'المرتجع والتالف',
          },
        ].map((item) => (
          <button
            key={item.id}
            type="button"
            role="tab"
            aria-selected={tab === item.id}
            onClick={() => setTab(item.id)}
            className={`min-h-[44px] rounded-xl px-4 text-sm font-semibold cursor-pointer border ${
              tab === item.id
                ? 'bg-brand-primary text-white border-brand-primary'
                : 'bg-surface-card text-text-primary border-border-subtle'
            }`}
          >
            {item.label}
          </button>
        ))}
      </div>

      {loading && !summary && <LoadingState label="جاري تحميل بيانات الشنط..." />}

      {!pendingInc4 && tab === 'deliver' && (
        <div className="space-y-4">
          <Card className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-base font-bold text-text-primary">تسجيل تسليم نهائي</h2>
              <span className="text-xs font-semibold text-text-secondary tabular-nums">
                العهدة المتاحة: <strong className="text-brand-primary">{currentCustody?.available_custody_qty ?? 0}</strong> شنطة
              </span>
            </div>

            <form onSubmit={(e) => void handleRecordDistribution(e)} className="space-y-3">
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => setDistKind('named')}
                  className={`min-h-[44px] rounded-xl border text-sm font-semibold cursor-pointer ${
                    distKind === 'named'
                      ? 'bg-brand-primary-soft border-brand-primary text-brand-primary'
                      : 'bg-surface-card border-border-subtle text-text-primary'
                  }`}
                >
                  مستحق مسجل
                </button>
                <button
                  type="button"
                  onClick={() => setDistKind('unnamed')}
                  className={`min-h-[44px] rounded-xl border text-sm font-semibold cursor-pointer ${
                    distKind === 'unnamed'
                      ? 'bg-brand-primary-soft border-brand-primary text-brand-primary'
                      : 'bg-surface-card border-border-subtle text-text-primary'
                  }`}
                >
                  توزيع عام (بدون اسم)
                </button>
              </div>

              {isSupervisorOrAdmin && custodyRows.length > 0 && (
                <Select
                  id="dist-member"
                  label="من عهدة العضو"
                  value={effectiveMemberId}
                  onChange={(e) => setDistMemberId(e.target.value)}
                  options={custodyRows.map((c) => ({
                    value: c.member_user_id,
                    label: `${c.full_name} (متاح: ${c.available_custody_qty})`,
                  }))}
                />
              )}

              {distKind === 'named' && (
                <div className="space-y-2">
                  <div className="flex gap-2 items-end">
                    <div className="flex-1">
                      <TextInput
                        id="dist-ben-search"
                        label="البحث عن مستحق مسجل"
                        value={benQuery}
                        onChange={(e) => setBenQuery(e.target.value)}
                        placeholder="الاسم أو الهاتف أو آخر 4 أرقام"
                      />
                    </div>
                    <Button
                      variant="secondary"
                      loading={benSearching}
                      onClick={() => void searchBeneficiaries(benQuery)}
                    >
                      <Search className="h-4 w-4" aria-hidden="true" />
                      بحث
                    </Button>
                  </div>

                  <Select
                    id="dist-ben"
                    label="اختيار المستحق"
                    required
                    value={selectedBeneficiaryId}
                    onChange={(e) => setSelectedBeneficiaryId(e.target.value)}
                    options={[
                      { value: '', label: 'اختر المستحق من النتائج' },
                      ...benResults.map((b) => ({
                        value: b.id,
                        label: `${b.full_name}${b.national_id_masked ? ` (${b.national_id_masked})` : ''}`,
                      })),
                    ]}
                  />
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <NumericInput
                  id="dist-qty"
                  label="عدد الشنط المسلّمة"
                  required
                  value={distQtyRaw}
                  onValueChange={setDistQtyRaw}
                  placeholder="مثال: 1"
                  suffix="شنطة"
                />
                <TextInput
                  id="dist-date"
                  label="تاريخ التسليم"
                  type="date"
                  required
                  value={distDate}
                  onChange={(e) => setDistDate(e.target.value)}
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <TextInput
                  id="dist-area"
                  label="المنطقة (اختياري)"
                  value={area}
                  onChange={(e) => setArea(e.target.value)}
                  placeholder="مثال: شارع المختلط"
                />
                <TextInput
                  id="dist-notes"
                  label="ملاحظات (اختياري)"
                  value={distNotes}
                  onChange={(e) => setDistNotes(e.target.value)}
                />
              </div>

              {distKind === 'named' && (
                <div className="rounded-xl border border-border-subtle bg-surface-bg p-3 space-y-2.5">
                  <label className="flex items-center gap-2.5 text-sm font-semibold text-text-primary cursor-pointer">
                    <input
                      type="checkbox"
                      checked={isAdditional}
                      onChange={(e) => setIsAdditional(e.target.checked)}
                      className="h-5 w-5 accent-brand-primary"
                    />
                    تسليم إضافي (إذا استلم المستحق سابقاً في نفس الحملة)
                  </label>
                  {isAdditional && (
                    <TextInput
                      id="dist-add-reason"
                      label="سبب التسليم الإضافي"
                      required
                      value={additionalReason}
                      onChange={(e) => setAdditionalReason(e.target.value)}
                      placeholder="مثال: حالة إنسانية طارئة / أسرة كبيرة"
                    />
                  )}
                </div>
              )}

              <Button
                type="submit"
                loading={distSaving}
                disabled={(currentCustody?.available_custody_qty ?? 0) === 0}
              >
                تسجيل التسليم النهائي
              </Button>
            </form>
          </Card>

          {unnamedWithRemaining.length > 0 && (
            <CollapsibleSection title="ربط توزيع عام سابق بمستحق مسجل (دون مضاعفة العدد)">
              <form onSubmit={(e) => void handleProposeLink(e)} className="space-y-3">
                <p className="text-xs text-text-secondary">
                  عند اعتماد المشرف، تُنقل الكمية من «التوزيع العام» إلى «المسجل» ويبقى إجمالي الشنط الموزعة ثابتاً تماماً.
                </p>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <Select
                    id="prop-src"
                    label="سجل التوزيع العام"
                    value={propSourceId}
                    onChange={(e) => setPropSourceId(e.target.value)}
                    options={[
                      { value: '', label: 'اختر السجل' },
                      ...unnamedWithRemaining.map((u) => ({
                        value: u.id,
                        label: `${u.distribution_date} — ${u.area || 'عام'} (متبقٍ ${u.remaining_unnamed_qty})`,
                      })),
                    ]}
                  />
                  <Select
                    id="prop-ben"
                    label="المستحق"
                    value={propBenId}
                    onChange={(e) => setPropBenId(e.target.value)}
                    options={[
                      { value: '', label: 'اختر المستحق' },
                      ...benResults.map((b) => ({
                        value: b.id,
                        label: b.full_name,
                      })),
                    ]}
                  />
                  <NumericInput
                    id="prop-qty"
                    label="الكمية المراد ربطها"
                    value={propQtyRaw}
                    onValueChange={setPropQtyRaw}
                    placeholder="مثال: 2"
                    suffix="شنطة"
                  />
                  <TextInput
                    id="prop-notes"
                    label="ملاحظات (اختياري)"
                    value={propNotes}
                    onChange={(e) => setPropNotes(e.target.value)}
                  />
                </div>
                <Button type="submit" variant="secondary" loading={propSaving}>
                  <Link2 className="h-4 w-4" aria-hidden="true" />
                  إرسال مقترح الربط
                </Button>
              </form>
            </CollapsibleSection>
          )}

          {ops.proposals.length > 0 && (
            <Card className="space-y-3">
              <h3 className="text-sm font-bold text-text-primary">مقترحات ربط التوزيع العام بالأسماء</h3>
              <div className="space-y-2.5">
                {ops.proposals.map((p) => (
                  <div
                    key={p.id}
                    className="rounded-xl border border-border-subtle p-3 flex flex-wrap items-center justify-between gap-2 text-xs"
                  >
                    <div className="space-y-0.5">
                      <p className="font-bold text-text-primary text-sm">
                        {p.beneficiary_name || 'مستحق'} — <span className="tabular-nums">{p.qty} شنطة</span>
                      </p>
                      <p className="text-text-secondary">اقترحه: {p.proposed_by_name}</p>
                    </div>
                    <div className="flex items-center gap-2">
                      <StatusBadge
                        label={BAG_LINK_PROPOSAL_STATUS_LABELS_AR[p.status]}
                        tone={
                          p.status === 'approved'
                            ? 'success'
                            : p.status === 'rejected'
                              ? 'error'
                              : 'warning'
                        }
                      />
                      {isSupervisorOrAdmin && p.status === 'pending' && (
                        <>
                          <Button
                            variant="secondary"
                            loading={reviewingPropId === p.id}
                            onClick={() => void handleReviewProposal(p.id, 'approve')}
                          >
                            <Check className="h-4 w-4" aria-hidden="true" />
                            اعتماد
                          </Button>
                          <Button
                            variant="ghost"
                            disabled={reviewingPropId === p.id}
                            onClick={() => void handleReviewProposal(p.id, 'reject')}
                          >
                            <X className="h-4 w-4" aria-hidden="true" />
                            رفض
                          </Button>
                        </>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            </Card>
          )}

          <Card className="space-y-3">
            <h3 className="text-sm font-bold text-text-primary">آخر عمليات التسليم النهائي</h3>
            {ops.distributions.length === 0 ? (
              <EmptyState title="لا توجد عمليات توزيع مسجلة بعد" />
            ) : (
              <div className="divide-y divide-border-subtle">
                {ops.distributions.slice(0, 25).map((d) => (
                  <div key={d.id} className="py-2.5 flex flex-wrap items-center justify-between gap-2 text-sm">
                    <div className="min-w-0 space-y-0.5">
                      <p className="font-semibold text-text-primary truncate">
                        {d.distribution_kind === 'named'
                          ? `${d.beneficiary_name ?? 'مستحق'}${d.source_unnamed_id ? ' (مربوط من توزيع عام)' : ''}`
                          : BAG_DISTRIBUTION_KIND_LABELS_AR.unnamed}
                      </p>
                      <p className="text-xs text-text-secondary tabular-nums">
                        {d.distribution_date} · {d.member_name}
                        {d.area ? ` · ${d.area}` : ''}
                        {d.is_additional_delivery ? ' · تسليم إضافي' : ''}
                      </p>
                    </div>
                    <div className="text-end">
                      <p className="font-bold tabular-nums text-status-success">{d.qty} شنطة</p>
                      {d.distribution_kind === 'unnamed' && (
                        <p className="text-[11px] text-text-secondary tabular-nums">
                          متبقٍ للربط: {d.remaining_unnamed_qty}
                        </p>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </Card>
        </div>
      )}

      {!pendingInc4 && tab === 'prep' && (
        <PrepAndHandover
          campaignId={selectedCampaignId}
          canPrepare={canPrepare}
          isSupervisorOrAdmin={isSupervisorOrAdmin}
          availableStockQty={summary?.available_stock_qty ?? 0}
          members={members}
          requests={requests}
          inKindBalances={inKindBalances}
          batches={ops.batches}
          handovers={ops.handovers}
          onRefresh={loadAll}
        />
      )}

      {!pendingInc4 && tab === 'issues' && (
        <ReturnsAndIssues
          campaignId={selectedCampaignId}
          actorId={actorId}
          isSupervisorOrAdmin={isSupervisorOrAdmin}
          availableStockQty={summary?.available_stock_qty ?? 0}
          custodyRows={custodyRows}
          issues={ops.issues}
          onRefresh={loadAll}
        />
      )}
    </div>
  );
}
