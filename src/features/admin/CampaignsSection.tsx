import React, { useCallback, useEffect, useState } from 'react';
import { supabase } from '../../lib/supabase';
import { useAuth } from '../auth/AuthContext';
import { useCampaigns } from '../campaigns/CampaignContext';
import { createCampaignSchema, openingBalanceSchema } from '../../lib/validation';
import { formatCairoDate, formatEgp, roundHalfUp2, todayInCairoIso } from '../../lib/normalize';
import {
  CAMPAIGN_STATUS_LABELS_AR,
  type Campaign,
  type OpeningBalance,
  type UserProfile,
} from '../../types/domain';
import { Button } from '../../components/ui/Button';
import { NumericInput, Select, TextArea, TextInput } from '../../components/ui/FormFields';
import {
  Card,
  CollapsibleSection,
  ConfirmModal,
  EmptyState,
  FeedbackBanner,
  LoadingState,
  StatusBadge,
} from '../../components/ui/Primitives';

export function CampaignsSection() {
  const { isSystemAdmin } = useAuth();
  const { campaigns, loading, error, refreshCampaigns } = useCampaigns();

  const [name, setName] = useState('');
  const [campaignType, setCampaignType] = useState('حملة شنط رمضان');
  const [description, setDescription] = useState('');
  const [objectives, setObjectives] = useState('');
  const [startDate, setStartDate] = useState(todayInCairoIso());
  const [endDate, setEndDate] = useState('');
  const [initialStatus, setInitialStatus] = useState<'draft' | 'active'>('draft');
  const [createErrors, setCreateErrors] = useState<Record<string, string>>({});
  const [creating, setCreating] = useState(false);

  const [statusTarget, setStatusTarget] = useState<{ campaign: Campaign; next: 'active' | 'archived' } | null>(null);
  const [statusUpdating, setStatusUpdating] = useState(false);

  // Opening balance state (OQ-09) — empty numeric input, NEVER "0"!
  const [obCampaignId, setObCampaignId] = useState('');
  const [obKind, setObKind] = useState<'treasury' | 'member'>('treasury');
  const [obUserId, setObUserId] = useState('');
  const [obAmount, setObAmount] = useState('');
  const [obNoPrior, setObNoPrior] = useState(false);
  const [obSourceRef, setObSourceRef] = useState('');
  const [obNotes, setObNotes] = useState('');
  const [obErrors, setObErrors] = useState<Record<string, string>>({});
  const [obSubmitting, setObSubmitting] = useState(false);
  const [openingBalances, setOpeningBalances] = useState<OpeningBalance[]>([]);
  const [memberOptions, setMemberOptions] = useState<UserProfile[]>([]);

  const [feedback, setFeedback] = useState<{ tone: 'success' | 'error'; message: string } | null>(null);

  useEffect(() => {
    if (!obCampaignId && campaigns.length > 0) {
      setObCampaignId(campaigns[0].id);
    }
  }, [campaigns, obCampaignId]);

  const loadOpeningBalances = useCallback(async (campId: string) => {
    if (!supabase || !campId) {
      setOpeningBalances([]);
      return;
    }
    const { data } = await supabase
      .from('opening_balances')
      .select('*')
      .eq('campaign_id', campId)
      .order('created_at', { ascending: false });
    setOpeningBalances((data as OpeningBalance[] | null) ?? []);
  }, []);

  useEffect(() => {
    void loadOpeningBalances(obCampaignId);
  }, [obCampaignId, loadOpeningBalances]);

  useEffect(() => {
    if (!supabase || !isSystemAdmin) return;
    supabase
      .from('user_profiles')
      .select('*')
      .eq('status', 'active')
      .order('full_name')
      .then(({ data }) => {
        setMemberOptions((data as UserProfile[] | null) ?? []);
      });
  }, [isSystemAdmin]);

  const handleCreateCampaign = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!supabase) return;
    setFeedback(null);
    setCreateErrors({});

    const parsed = createCampaignSchema.safeParse({
      name,
      campaign_type: campaignType,
      description,
      objectives,
      start_date: startDate,
      end_date: endDate || undefined,
      status: initialStatus,
    });

    if (!parsed.success) {
      const next: Record<string, string> = {};
      for (const issue of parsed.error.issues) {
        next[String(issue.path[0] ?? 'form')] = issue.message;
      }
      setCreateErrors(next);
      return;
    }

    setCreating(true);
    const { error: rpcError } = await supabase.rpc('create_campaign', {
      p_name: parsed.data.name,
      p_campaign_type: parsed.data.campaign_type,
      p_description: parsed.data.description ?? null,
      p_objectives: parsed.data.objectives ?? null,
      p_start_date: parsed.data.start_date,
      p_end_date: parsed.data.end_date ?? null,
      p_status: parsed.data.status,
    });
    setCreating(false);

    if (rpcError) {
      setFeedback({ tone: 'error', message: rpcError.message || 'تعذر إنشاء الحملة.' });
      return;
    }

    setName('');
    setDescription('');
    setObjectives('');
    setEndDate('');
    setFeedback({ tone: 'success', message: 'تم إنشاء الحملة بنجاح وتعيينك مديراً لها.' });
    await refreshCampaigns();
  };

  const handleConfirmStatus = async () => {
    if (!supabase || !statusTarget) return;
    setStatusUpdating(true);
    setFeedback(null);
    const { error: rpcError } = await supabase.rpc('update_campaign_status_inc1', {
      p_campaign_id: statusTarget.campaign.id,
      p_next_status: statusTarget.next,
    });
    setStatusUpdating(false);
    setStatusTarget(null);

    if (rpcError) {
      setFeedback({ tone: 'error', message: rpcError.message || 'تعذر تحديث حالة الحملة.' });
      return;
    }

    setFeedback({ tone: 'success', message: 'تم تحديث حالة الحملة وتوثيق العملية في سجل التدقيق.' });
    await refreshCampaigns();
  };

  const handleRecordOpeningBalance = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!supabase) return;
    setFeedback(null);
    setObErrors({});

    const parsed = openingBalanceSchema.safeParse({
      campaign_id: obCampaignId,
      custodian_kind: obKind,
      custodian_user_id: obKind === 'member' ? obUserId : undefined,
      amount_raw: obAmount,
      no_prior_custody_verified: obNoPrior,
      source_reference: obSourceRef,
      notes: obNotes,
    });

    if (!parsed.success) {
      const next: Record<string, string> = {};
      for (const issue of parsed.error.issues) {
        next[String(issue.path[0] ?? 'form')] = issue.message;
      }
      setObErrors(next);
      return;
    }

    const rounded = roundHalfUp2(parsed.data.amount_raw);
    if (!rounded) return;

    setObSubmitting(true);
    const { error: rpcError } = await supabase.rpc('record_opening_balance', {
      p_campaign_id: parsed.data.campaign_id,
      p_custodian_kind: parsed.data.custodian_kind,
      p_custodian_user_id: parsed.data.custodian_kind === 'member' ? parsed.data.custodian_user_id : null,
      p_amount_egp: Number(rounded),
      p_no_prior_custody_verified: parsed.data.no_prior_custody_verified,
      p_source_reference: parsed.data.source_reference || null,
      p_notes: parsed.data.notes || null,
    });
    setObSubmitting(false);

    if (rpcError) {
      setFeedback({ tone: 'error', message: rpcError.message || 'تعذر تسجيل الرصيد الافتتاحي.' });
      return;
    }

    setObAmount('');
    setObNoPrior(false);
    setObSourceRef('');
    setObNotes('');
    setFeedback({ tone: 'success', message: 'تم توثيق الرصيد الافتتاحي بنجاح (منفصل عن التبرعات).' });
    await loadOpeningBalances(parsed.data.campaign_id);
  };

  if (loading) return <LoadingState label="جاري تحميل الحملات..." />;

  return (
    <div className="space-y-5">
      {feedback && (
        <FeedbackBanner
          tone={feedback.tone}
          message={feedback.message}
          onDismiss={() => setFeedback(null)}
        />
      )}
      {error && <FeedbackBanner tone="error" message={error} />}

      {/* Assigned Campaigns List */}
      <Card className="space-y-4">
        <div className="space-y-0.5">
          <h2 className="text-lg font-bold text-text-primary">الحملات المسندة</h2>
          <p className="text-xs text-text-secondary">
            إغلاق الحملات بالتسوية المالية والترحيل وإعادة الفتح متاحة ضمن المرحلة الثانية (T014).
          </p>
        </div>

        {campaigns.length === 0 ? (
          <EmptyState
            title="لا توجد حملات بعد"
            description="أنشئ حملتك الأولى أدناه (مثل: حملة شنط رمضان)."
          />
        ) : (
          <div className="space-y-2.5">
            {campaigns.map((camp) => (
              <div
                key={camp.id}
                className="flex flex-col gap-3 rounded-xl border border-border-subtle bg-surface-bg/60 p-3.5 sm:flex-row sm:items-center sm:justify-between"
              >
                <div className="space-y-1 min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-bold text-text-primary">{camp.name}</span>
                    <StatusBadge
                      label={CAMPAIGN_STATUS_LABELS_AR[camp.status]}
                      tone={camp.status === 'active' ? 'success' : camp.status === 'archived' ? 'neutral' : 'warning'}
                    />
                  </div>
                  <p className="text-xs text-text-secondary">
                    {camp.campaign_type} · البداية: {formatCairoDate(camp.start_date)}
                    {camp.end_date ? ` · النهاية: ${formatCairoDate(camp.end_date)}` : ''}
                  </p>
                </div>

                <div className="flex flex-wrap gap-2">
                  {camp.status === 'draft' && (
                    <Button
                      variant="secondary"
                      onClick={() => setStatusTarget({ campaign: camp, next: 'active' })}
                    >
                      تفعيل
                    </Button>
                  )}
                  {(camp.status === 'draft' || camp.status === 'active') && (
                    <Button
                      variant="ghost"
                      onClick={() => setStatusTarget({ campaign: camp, next: 'archived' })}
                    >
                      أرشفة للقراءة فقط
                    </Button>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}
      </Card>

      {/* Create Campaign Form (System Admin only) */}
      {isSystemAdmin && (
        <Card className="space-y-4">
          <h2 className="text-lg font-bold text-text-primary">إنشاء حملة جديدة</h2>
          <form onSubmit={handleCreateCampaign} className="space-y-3.5" noValidate>
            <TextInput
              id="camp-name"
              label="اسم الحملة"
              required
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="مثال: حملة شنط رمضان 2027"
              error={createErrors.name}
            />
            <div className="grid gap-3 sm:grid-cols-2">
              <TextInput
                id="camp-type"
                label="نوع الحملة"
                required
                value={campaignType}
                onChange={(e) => setCampaignType(e.target.value)}
                error={createErrors.campaign_type}
              />
              <Select
                id="camp-status"
                label="الحالة الابتدائية"
                value={initialStatus}
                onChange={(e) => setInitialStatus(e.target.value as 'draft' | 'active')}
                options={[
                  { value: 'draft', label: 'مسودة' },
                  { value: 'active', label: 'نشطة' },
                ]}
              />
            </div>
            <TextInput
              id="camp-start"
              label="تاريخ البداية"
              type="date"
              required
              value={startDate}
              onChange={(e) => setStartDate(e.target.value)}
              error={createErrors.start_date}
            />

            <CollapsibleSection title="تفاصيل اختيارية (الوصف والأهداف وتاريخ النهاية)">
              <TextInput
                id="camp-end"
                label="تاريخ النهاية (اختياري)"
                type="date"
                value={endDate}
                onChange={(e) => setEndDate(e.target.value)}
                error={createErrors.end_date}
              />
              <TextArea
                id="camp-desc"
                label="وصف الحملة"
                value={description}
                onChange={(e) => setDescription(e.target.value)}
              />
              <TextArea
                id="camp-obj"
                label="الأهداف"
                value={objectives}
                onChange={(e) => setObjectives(e.target.value)}
              />
            </CollapsibleSection>

            <Button type="submit" loading={creating} fullWidth>
              حفظ الحملة الجديدة
            </Button>
          </form>
        </Card>
      )}

      {/* Verified Opening Balance (OQ-09 / BR-004) */}
      {campaigns.length > 0 && (
        <Card className="space-y-4">
          <div className="space-y-0.5">
            <h2 className="text-lg font-bold text-text-primary">الرصيد الافتتاحي الموثق (OQ-09)</h2>
            <p className="text-xs text-text-secondary">
              منفصل عن التبرعات الجديدة. يُسمح بالصفر فقط بعد تأكيد عدم وجود أي عهد سابقة.
            </p>
          </div>

          <form onSubmit={handleRecordOpeningBalance} className="space-y-3.5" noValidate>
            <div className="grid gap-3 sm:grid-cols-2">
              <Select
                id="ob-campaign"
                label="الحملة"
                value={obCampaignId}
                onChange={(e) => setObCampaignId(e.target.value)}
                options={campaigns.map((c) => ({ value: c.id, label: c.name }))}
              />
              <Select
                id="ob-kind"
                label="صاحب العهدة"
                value={obKind}
                onChange={(e) => setObKind(e.target.value as 'treasury' | 'member')}
                options={[
                  { value: 'treasury', label: 'الخزينة المركزية' },
                  { value: 'member', label: 'عهدة عضو' },
                ]}
              />
            </div>

            {obKind === 'member' && (
              <Select
                id="ob-user"
                label="اختر العضو"
                value={obUserId}
                onChange={(e) => setObUserId(e.target.value)}
                error={obErrors.custodian_user_id}
                options={[
                  { value: '', label: '— اختر عضواً —' },
                  ...memberOptions.map((u) => ({ value: u.id, label: u.full_name })),
                ]}
              />
            )}

            <NumericInput
              id="ob-amount"
              label="مبلغ الرصيد الافتتاحي (ج.م)"
              suffix="ج.م"
              required
              value={obAmount}
              onValueChange={setObAmount}
              placeholder="مثال: 1500.00"
              hint="يقبل الأرقام العربية (٠-٩) والإنجليزية. غير مهيأ بصفر تلقائياً."
              error={obErrors.amount_raw}
            />

            <label className="flex items-start gap-2.5 rounded-xl border border-border-subtle bg-surface-bg p-3 text-sm cursor-pointer">
              <input
                type="checkbox"
                checked={obNoPrior}
                onChange={(e) => setObNoPrior(e.target.checked)}
                className="mt-1 h-4 w-4 accent-brand-primary"
              />
              <span>تم التحقق من عدم وجود أي عهد مالية سابقة (مطلوب فقط إذا كان الرصيد صفراً)</span>
            </label>
            {obErrors.no_prior_custody_verified && (
              <p role="alert" className="text-xs font-medium text-status-error">
                {obErrors.no_prior_custody_verified}
              </p>
            )}

            <TextInput
              id="ob-source"
              label="مرجع المصدر الموثق (مطلوب للمبلغ الموجب)"
              value={obSourceRef}
              onChange={(e) => setObSourceRef(e.target.value)}
              placeholder="مثال: محضر جرد عهدة بداية الموسم"
              error={obErrors.source_reference}
            />

            <CollapsibleSection title="ملاحظات اختيارية">
              <TextArea
                id="ob-notes"
                label="ملاحظات"
                value={obNotes}
                onChange={(e) => setObNotes(e.target.value)}
              />
            </CollapsibleSection>

            <Button type="submit" loading={obSubmitting} fullWidth>
              توثيق الرصيد الافتتاحي
            </Button>
          </form>

          {openingBalances.length > 0 && (
            <div className="border-t border-border-subtle pt-3 space-y-2">
              <h3 className="text-sm font-bold text-text-primary">الأرصدة الموثقة لهذه الحملة</h3>
              {openingBalances.map((ob) => (
                <div
                  key={ob.id}
                  className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-surface-bg px-3 py-2 text-sm"
                >
                  <span className="font-semibold text-text-primary">
                    {ob.custodian_kind === 'treasury' ? 'الخزينة المركزية' : 'عهدة عضو'}
                  </span>
                  <span className="tabular-nums font-bold text-brand-primary">
                    {formatEgp(ob.amount_egp)}
                  </span>
                  <span className="w-full text-xs text-text-secondary">
                    {ob.source_reference ?? 'تم التحقق من عدم وجود عهد سابقة'}
                  </span>
                </div>
              ))}
            </div>
          )}
        </Card>
      )}

      <ConfirmModal
        open={Boolean(statusTarget)}
        danger={statusTarget?.next === 'archived'}
        loading={statusUpdating}
        title={
          statusTarget?.next === 'active'
            ? 'تأكيد تفعيل الحملة'
            : 'تأكيد أرشفة الحملة للقراءة فقط'
        }
        description={
          statusTarget?.next === 'active'
            ? `هل تريد تفعيل حملة "${statusTarget.campaign.name}"؟`
            : `سيتم تحويل "${statusTarget?.campaign.name}" إلى وضع الأرشفة للقراءة فقط. إعادة الفتح متاحة فقط للمدير ضمن المرحلة الثانية.`
        }
        confirmLabel={statusTarget?.next === 'active' ? 'نعم، تفعيل' : 'نعم، أرشفة'}
        onConfirm={() => void handleConfirmStatus()}
        onClose={() => setStatusTarget(null)}
      />
    </div>
  );
}
