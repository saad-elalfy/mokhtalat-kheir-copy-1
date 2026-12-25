import React, { useCallback, useEffect, useState } from 'react';
import { ShieldAlert } from 'lucide-react';
import { supabase } from '../../lib/supabase';
import { useAuth } from '../auth/AuthContext';
import { useCampaigns } from '../campaigns/CampaignContext';
import { membershipSchema } from '../../lib/validation';
import {
  ROLE_LABELS_AR,
  USER_STATUS_LABELS_AR,
  type CampaignMembership,
  type CampaignRole,
  type UserProfile,
} from '../../types/domain';
import { Button } from '../../components/ui/Button';
import { Select, TextInput } from '../../components/ui/FormFields';
import {
  Card,
  ConfirmModal,
  EmptyState,
  FeedbackBanner,
  LoadingState,
  StatusBadge,
} from '../../components/ui/Primitives';

export function TeamSection() {
  const { profile: currentProfile, isSystemAdmin } = useAuth();
  const { campaigns } = useCampaigns();

  const [profiles, setProfiles] = useState<UserProfile[]>([]);
  const [memberships, setMemberships] = useState<CampaignMembership[]>([]);
  const [loading, setLoading] = useState(true);
  const [feedback, setFeedback] = useState<{ tone: 'success' | 'error'; message: string } | null>(null);

  const [statusToggleTarget, setStatusToggleTarget] = useState<UserProfile | null>(null);
  const [toggling, setToggling] = useState(false);

  // Assignment form state
  const [selectedCampaignId, setSelectedCampaignId] = useState('');
  const [selectedUserId, setSelectedUserId] = useState('');
  const [role, setRole] = useState<CampaignRole>('member');
  const [isActiveMem, setIsActiveMem] = useState(true);
  const [grantIdView, setGrantIdView] = useState(false);
  const [grantTreasury, setGrantTreasury] = useState(false);
  const [grantReimburse, setGrantReimburse] = useState(false);
  const [grantBagPrep, setGrantBagPrep] = useState(false);
  const [grantCrossHistory, setGrantCrossHistory] = useState(false);
  const [grantPiiExport, setGrantPiiExport] = useState(false);
  const [reason, setReason] = useState('');
  const [saving, setSaving] = useState(false);

  const loadData = useCallback(async () => {
    if (!supabase || !isSystemAdmin) {
      setLoading(false);
      return;
    }
    setLoading(true);
    const [pRes, mRes] = await Promise.all([
      supabase.from('user_profiles').select('*').order('full_name'),
      supabase.from('campaign_memberships').select('*'),
    ]);
    if (pRes.error || mRes.error) {
      setFeedback({ tone: 'error', message: 'تعذر تحميل بيانات الفريق والصلاحيات.' });
    } else {
      setProfiles((pRes.data as UserProfile[] | null) ?? []);
      setMemberships((mRes.data as CampaignMembership[] | null) ?? []);
    }
    setLoading(false);
  }, [isSystemAdmin]);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  useEffect(() => {
    if (!selectedCampaignId && campaigns.length > 0) {
      setSelectedCampaignId(campaigns[0].id);
    }
  }, [campaigns, selectedCampaignId]);

  // Clear member-disallowed sensitive PII grants when switching to member.
  // grant_treasury_custodian IS allowed on any active role so a dedicated Treasurer
  // can operate the treasury without needing Admin/Supervisor permissions.
  useEffect(() => {
    if (role === 'member') {
      setGrantIdView(false);
      setGrantCrossHistory(false);
      setGrantPiiExport(false);
    }
  }, [role]);

  if (!isSystemAdmin) {
    return (
      <FeedbackBanner
        tone="error"
        title="غير مصرح بالوصول"
        message="إدارة الفريق والصلاحيات الصريحة متاحة لمدير النظام فقط (PM #2–#4)."
      />
    );
  }

  if (loading) return <LoadingState label="جاري تحميل أعضاء الفريق..." />;

  const handleConfirmToggleStatus = async () => {
    if (!supabase || !statusToggleTarget) return;
    const nextStatus = statusToggleTarget.status === 'active' ? 'deactivated' : 'active';
    setToggling(true);
    setFeedback(null);
    const { error } = await supabase.rpc('update_member_profile', {
      p_user_id: statusToggleTarget.id,
      p_full_name: statusToggleTarget.full_name,
      p_phone: statusToggleTarget.phone,
      p_status: nextStatus,
      p_is_system_admin: statusToggleTarget.is_system_admin,
      p_reason: nextStatus === 'deactivated' ? 'تعطيل الحساب عبر لوحة الإدارة' : 'تفعيل الحساب عبر لوحة الإدارة',
    });
    setToggling(false);
    setStatusToggleTarget(null);

    if (error) {
      setFeedback({ tone: 'error', message: error.message || 'تعذر تحديث حالة الحساب.' });
      return;
    }

    setFeedback({
      tone: 'success',
      message:
        nextStatus === 'deactivated'
          ? 'تم تعطيل الحساب فوراً مع الحفاظ الكامل على السجل التاريخي.'
          : 'تم تفعيل الحساب بنجاح.',
    });
    await loadData();
  };

  const handleAssignMembership = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!supabase) return;
    setFeedback(null);

    const parsed = membershipSchema.safeParse({
      campaign_id: selectedCampaignId,
      user_id: selectedUserId,
      role,
      is_active: isActiveMem,
      grant_id_view: grantIdView,
      grant_treasury_custodian: grantTreasury,
      grant_reimburse_payer: grantReimburse,
      grant_bag_prep: grantBagPrep,
      grant_cross_campaign_aid_history: grantCrossHistory,
      grant_pii_export: grantPiiExport,
      reason: reason || undefined,
    });

    if (!parsed.success) {
      setFeedback({ tone: 'error', message: parsed.error.issues[0]?.message ?? 'يرجى مراجعة بيانات الصلاحية.' });
      return;
    }

    setSaving(true);
    const { error } = await supabase.rpc('upsert_campaign_membership', {
      p_campaign_id: parsed.data.campaign_id,
      p_user_id: parsed.data.user_id,
      p_role: parsed.data.role,
      p_is_active: parsed.data.is_active,
      p_grant_id_view: parsed.data.grant_id_view,
      p_grant_treasury_custodian: parsed.data.grant_treasury_custodian,
      p_grant_reimburse_payer: parsed.data.grant_reimburse_payer,
      p_grant_bag_prep: parsed.data.grant_bag_prep,
      p_grant_cross_campaign_aid_history: parsed.data.grant_cross_campaign_aid_history,
      p_grant_pii_export: parsed.data.grant_pii_export,
      p_reason: parsed.data.reason ?? null,
    });
    setSaving(false);

    if (error) {
      setFeedback({ tone: 'error', message: error.message || 'تعذر حفظ عضوية الحملة.' });
      return;
    }

    setReason('');
    setFeedback({ tone: 'success', message: 'تم حفظ الدور والصلاحيات الصريحة وتوثيقها في سجل التدقيق.' });
    await loadData();
  };

  return (
    <div className="space-y-5">
      {feedback && (
        <FeedbackBanner
          tone={feedback.tone}
          message={feedback.message}
          onDismiss={() => setFeedback(null)}
        />
      )}

      <Card className="space-y-3">
        <div className="space-y-0.5">
          <h2 className="text-lg font-bold text-text-primary">أعضاء الفريق</h2>
          <p className="text-xs text-text-secondary">
            لإضافة حساب جديد، أنشئ/ادعُ العضو عبر لوحة Supabase Auth ثم فعّله وأسند إليه الدور
            والحملة هنا (لا يُستخدم مفتاح service_role داخل المتصفح).
          </p>
        </div>

        {profiles.length === 0 ? (
          <EmptyState title="لا توجد حسابات مسجلة بعد" />
        ) : (
          <div className="space-y-2.5">
            {profiles.map((p) => {
              const userMems = memberships.filter((m) => m.user_id === p.id && m.is_active);
              const isSelf = p.id === currentProfile?.id;
              return (
                <div
                  key={p.id}
                  className="flex flex-col gap-2.5 rounded-xl border border-border-subtle bg-surface-bg/60 p-3.5 sm:flex-row sm:items-center sm:justify-between"
                >
                  <div className="space-y-1 min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-bold text-text-primary">{p.full_name}</span>
                      <StatusBadge
                        label={USER_STATUS_LABELS_AR[p.status]}
                        tone={p.status === 'active' ? 'success' : 'error'}
                      />
                      {p.is_system_admin && <StatusBadge label="مدير النظام" tone="info" />}
                    </div>
                    <p className="text-xs text-text-secondary" dir="ltr">
                      {p.email}
                    </p>
                    <p className="text-xs text-text-secondary">
                      عضويات نشطة: {userMems.length}
                    </p>
                    {userMems.length > 0 && (
                      <div className="flex flex-wrap gap-1 pt-0.5">
                        {userMems.map((m) => {
                          const campName = campaigns.find((c) => c.id === m.campaign_id)?.name ?? 'حملة';
                          return (
                            <React.Fragment key={m.id}>
                              <StatusBadge label={`${campName}: ${ROLE_LABELS_AR[m.role]}`} tone="neutral" />
                              {m.grant_treasury_custodian && (
                                <StatusBadge label="مسؤول الخزينة" tone="success" />
                              )}
                              {m.grant_reimburse_payer && (
                                <StatusBadge label="سداد رد المستحقات" tone="info" />
                              )}
                            </React.Fragment>
                          );
                        })}
                      </div>
                    )}
                  </div>
                  <Button
                    variant={p.status === 'active' ? 'ghost' : 'secondary'}
                    disabled={isSelf}
                    onClick={() => setStatusToggleTarget(p)}
                  >
                    {p.status === 'active' ? 'تعطيل الحساب' : 'تفعيل الحساب'}
                  </Button>
                </div>
              );
            })}
          </div>
        )}
      </Card>

      {campaigns.length > 0 && profiles.length > 0 && (
        <Card className="space-y-4">
          <div className="space-y-0.5">
            <h2 className="text-lg font-bold text-text-primary">إسناد الدور والصلاحيات الصريحة</h2>
            <p className="text-xs text-text-secondary">
              الصلاحية الافتراضية لأي إذن حساس هي الرفض. صلاحية مسؤول الخزينة منفصلة تماماً عن دور المدير
              ويمكن إسنادها لأي عضو نشط أو جمعها مع دور المدير.
            </p>
          </div>

          {selectedCampaignId &&
            !memberships.some(
              (m) => m.campaign_id === selectedCampaignId && m.is_active && m.grant_treasury_custodian
            ) && (
              <FeedbackBanner
                tone="warning"
                message="تنبيه: لا يوجد حالياً مسؤول خزينة نشط لهذه الحملة. عمليات الخزينة المركزية (التحويل الصادر، تأكيد الاستلام، الصرف، رد المستحقات من الخزينة) ستبقى موقوفة لحين تعيين مسؤول الخزينة صراحةً."
              />
            )}

          <form onSubmit={handleAssignMembership} className="space-y-3.5" noValidate>
            <div className="grid gap-3 sm:grid-cols-2">
              <Select
                id="mem-campaign"
                label="الحملة"
                value={selectedCampaignId}
                onChange={(e) => setSelectedCampaignId(e.target.value)}
                options={campaigns.map((c) => ({ value: c.id, label: c.name }))}
              />
              <Select
                id="mem-user"
                label="العضو"
                value={selectedUserId}
                onChange={(e) => setSelectedUserId(e.target.value)}
                options={[
                  { value: '', label: '— اختر عضواً —' },
                  ...profiles.map((p) => ({ value: p.id, label: p.full_name })),
                ]}
              />
            </div>

            <div className="grid gap-3 sm:grid-cols-2">
              <Select
                id="mem-role"
                label="الدور داخل الحملة"
                value={role}
                onChange={(e) => setRole(e.target.value as CampaignRole)}
                options={[
                  { value: 'member', label: ROLE_LABELS_AR.member },
                  { value: 'supervisor', label: ROLE_LABELS_AR.supervisor },
                  { value: 'admin', label: ROLE_LABELS_AR.admin },
                ]}
              />
              <label className="flex items-center gap-2.5 rounded-xl border border-border-subtle bg-surface-bg px-3 min-h-[44px] text-sm cursor-pointer sm:mt-7">
                <input
                  type="checkbox"
                  checked={isActiveMem}
                  onChange={(e) => setIsActiveMem(e.target.checked)}
                  className="h-4 w-4 accent-brand-primary"
                />
                <span>العضوية نشطة في هذه الحملة</span>
              </label>
            </div>

            <div className="rounded-xl border border-border-subtle bg-surface-bg/70 p-3.5 space-y-2.5">
              <div className="flex items-center gap-2 text-sm font-bold text-text-primary">
                <ShieldAlert className="h-4 w-4 text-status-warning" aria-hidden="true" />
                <span>صلاحيات صريحة منفصلة (اختيارية — افتراضياً معطلة)</span>
              </div>

              <label className="flex items-start gap-2.5 text-sm">
                <input
                  type="checkbox"
                  disabled={role === 'member'}
                  checked={grantIdView}
                  onChange={(e) => setGrantIdView(e.target.checked)}
                  className="mt-1 h-4 w-4 accent-brand-primary"
                />
                <span className={role === 'member' ? 'text-text-secondary/60' : ''}>
                  عرض صور البطاقة القومية (منفصل تماماً عن صلاحية الرفع — PM #4, #24)
                </span>
              </label>

              <label className="flex items-start gap-2.5 text-sm">
                <input
                  type="checkbox"
                  checked={grantTreasury}
                  onChange={(e) => setGrantTreasury(e.target.checked)}
                  className="mt-1 h-4 w-4 accent-brand-primary"
                />
                <span>
                  مسؤول الخزينة المركزية (مستقلة عن دور المدير — تُجيز الصرف والتحويل وتأكيد استلام الخزينة ورد المستحقات منها)
                </span>
              </label>

              <label className="flex items-start gap-2.5 text-sm">
                <input
                  type="checkbox"
                  checked={grantReimburse}
                  onChange={(e) => setGrantReimburse(e.target.checked)}
                  className="mt-1 h-4 w-4 accent-brand-primary"
                />
                <span>سداد رد المستحقات من العهدة</span>
              </label>

              <label className="flex items-start gap-2.5 text-sm">
                <input
                  type="checkbox"
                  checked={grantBagPrep}
                  onChange={(e) => setGrantBagPrep(e.target.checked)}
                  className="mt-1 h-4 w-4 accent-brand-primary"
                />
                <span>تسجيل دفعات تجهيز الشنط (PM #29)</span>
              </label>

              <label className="flex items-start gap-2.5 text-sm">
                <input
                  type="checkbox"
                  disabled={role === 'member'}
                  checked={grantCrossHistory}
                  onChange={(e) => setGrantCrossHistory(e.target.checked)}
                  className="mt-1 h-4 w-4 accent-brand-primary"
                />
                <span className={role === 'member' ? 'text-text-secondary/60' : ''}>
                  عرض سجل المساعدات عبر الحملات للمستحقين (PM #22)
                </span>
              </label>

              <label className="flex items-start gap-2.5 text-sm">
                <input
                  type="checkbox"
                  disabled={role === 'member'}
                  checked={grantPiiExport}
                  onChange={(e) => setGrantPiiExport(e.target.checked)}
                  className="mt-1 h-4 w-4 accent-brand-primary"
                />
                <span className={role === 'member' ? 'text-text-secondary/60' : ''}>
                  تصدير بيانات شخصية للمستحقين بدون صور البطاقة (PM #40)
                </span>
              </label>
            </div>

            <TextInput
              id="mem-reason"
              label="سبب التعيين أو التعديل (اختياري)"
              value={reason}
              onChange={(e) => setReason(e.target.value)}
            />

            <Button type="submit" loading={saving} fullWidth>
              حفظ الصلاحيات
            </Button>
          </form>
        </Card>
      )}

      <ConfirmModal
        open={Boolean(statusToggleTarget)}
        danger={statusToggleTarget?.status === 'active'}
        loading={toggling}
        title={
          statusToggleTarget?.status === 'active' ? 'تأكيد تعطيل الحساب' : 'تأكيد إعادة تفعيل الحساب'
        }
        description={
          statusToggleTarget?.status === 'active'
            ? `سيفقد "${statusToggleTarget.full_name}" صلاحية الوصول فوراً مع الاحتفاظ الكامل بكل السجلات التاريخية.`
            : `سيستعيد "${statusToggleTarget?.full_name}" القدرة على الدخول للحملات المسندة إليه فقط.`
        }
        confirmLabel={statusToggleTarget?.status === 'active' ? 'نعم، تعطيل' : 'نعم، تفعيل'}
        onConfirm={() => void handleConfirmToggleStatus()}
        onClose={() => setStatusToggleTarget(null)}
      />
    </div>
  );
}
