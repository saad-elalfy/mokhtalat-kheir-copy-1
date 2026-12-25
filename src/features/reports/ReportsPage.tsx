import React, { useCallback, useEffect, useState } from 'react';
import { Download, FileSpreadsheet, Printer, RefreshCw, ShieldAlert } from 'lucide-react';
import { supabase } from '../../lib/supabase';
import { isMissingDbObjectError, PENDING_INC5_MIGRATION_MSG_AR } from '../../lib/supabaseErrors';
import { useBranding } from '../branding/BrandingContext';
import { useCampaigns } from '../campaigns/CampaignContext';
import { formatEgp } from '../../lib/normalize';
import {
  BAG_DISTRIBUTION_KIND_LABELS_AR,
  BAG_REQUEST_STATUS_LABELS_AR,
  CAMPAIGN_STATUS_LABELS_AR,
  EXPENSE_REVIEW_LABELS_AR,
  PAYMENT_SOURCE_MODE_LABELS_AR,
  TRANSFER_STATUS_LABELS_AR,
  type BeneficiaryPiiExportRow,
  type CampaignDirectoryMember,
  type CampaignReportsData,
} from '../../types/domain';
import { exportBeneficiariesPiiToExcel, exportReportToExcel } from '../excel/exportExcel';
import { BrandLogo } from '../../components/ui/BrandLogo';
import { Button } from '../../components/ui/Button';
import { Card, EmptyState, FeedbackBanner, LoadingState, StatusBadge } from '../../components/ui/Primitives';

type ReportTab =
  | 'summary'
  | 'donations'
  | 'expenses'
  | 'custody'
  | 'transfers'
  | 'reimbursements'
  | 'beneficiaries'
  | 'bag-requests'
  | 'team-distribution'
  | 'distribution'
  | 'historical';

const REPORT_TABS: Array<{ key: ReportTab; label: string }> = [
  { key: 'summary', label: 'الملخص المالي' },
  { key: 'donations', label: 'التبرعات' },
  { key: 'expenses', label: 'المصروفات' },
  { key: 'custody', label: 'العهد والخزينة' },
  { key: 'transfers', label: 'التحويلات الداخلية' },
  { key: 'reimbursements', label: 'رد المستحقات' },
  { key: 'beneficiaries', label: 'المستحقون' },
  { key: 'bag-requests', label: 'طلبات الشنط' },
  { key: 'team-distribution', label: 'توزيع الفريق' },
  { key: 'distribution', label: 'توزيع الحملة' },
  { key: 'historical', label: 'مقارنة الحملات' },
];

export function ReportsPage() {
  const { branding } = useBranding();
  const { selectedCampaign, selectedCampaignId, selectedRole, isCampaignAdmin } = useCampaigns();
  const isSupervisorOrAdmin = isCampaignAdmin || selectedRole === 'supervisor';

  const [tab, setTab] = useState<ReportTab>('summary');
  const [dateFrom, setDateFrom] = useState('');
  const [dateTo, setDateTo] = useState('');
  const [memberFilter, setMemberFilter] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [members, setMembers] = useState<CampaignDirectoryMember[]>([]);

  const [data, setData] = useState<CampaignReportsData | null>(null);
  const [loading, setLoading] = useState(false);
  const [exporting, setExporting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);
  const [pendingInc5, setPendingInc5] = useState(false);

  const loadMembers = useCallback(async () => {
    if (!supabase || !selectedCampaignId || !isSupervisorOrAdmin) return;
    const { data: dir } = await supabase.rpc('get_campaign_team_directory', {
      p_campaign_id: selectedCampaignId,
    });
    if (Array.isArray(dir)) setMembers(dir as CampaignDirectoryMember[]);
  }, [selectedCampaignId, isSupervisorOrAdmin]);

  const loadReports = useCallback(async () => {
    if (!supabase || !selectedCampaignId || !isSupervisorOrAdmin) {
      setData(null);
      return;
    }
    setLoading(true);
    setError(null);
    setPendingInc5(false);
    try {
      const { data: rep, error: rpcErr } = await supabase.rpc('get_campaign_reports_data', {
        p_campaign_id: selectedCampaignId,
        p_date_from: dateFrom || null,
        p_date_to: dateTo || null,
        p_member_user_id: memberFilter || null,
        p_status: statusFilter || null,
      });
      if (rpcErr) {
        setData(null);
        if (isMissingDbObjectError(rpcErr)) setPendingInc5(true);
        else setError(rpcErr.message || 'تعذر تحميل التقارير.');
      } else {
        setData((rep as CampaignReportsData | null) ?? null);
      }
    } catch {
      setData(null);
      setError('تعذر الاتصال بخادم Supabase.');
    }
    setLoading(false);
  }, [selectedCampaignId, isSupervisorOrAdmin, dateFrom, dateTo, memberFilter, statusFilter]);

  useEffect(() => {
    void loadMembers();
  }, [loadMembers]);

  useEffect(() => {
    void loadReports();
  }, [loadReports]);

  if (!selectedCampaign) {
    return (
      <EmptyState
        title="لا توجد حملة مختارة"
        description="اختر حملة من الشريط العلوي لعرض التقارير."
      />
    );
  }

  if (!isSupervisorOrAdmin) {
    return (
      <FeedbackBanner
        tone="error"
        title="غير مصرح بعرض التقارير الشاملة"
        message="قسم التقارير والتصدير متاح للمشرفين والمدير فقط وفق مصفوفة الصلاحيات."
      />
    );
  }

  const handleExportCurrent = async () => {
    if (!data) return;
    setExporting(true);
    setError(null);
    setSuccess(null);
    try {
      await exportReportToExcel(tab, selectedCampaign.name, data, branding);
      setSuccess('تم إنشاء وتنزيل ملف Excel (RTL) بنجاح.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'تعذر تصدير التقرير.');
    }
    setExporting(false);
  };

  const handleExportPii = async () => {
    if (!supabase || !selectedCampaignId || !data?.can_export_pii) return;
    setExporting(true);
    setError(null);
    setSuccess(null);
    try {
      const { data: rows, error: rpcErr } = await supabase.rpc('get_beneficiaries_pii_export', {
        p_campaign_id: selectedCampaignId,
      });
      if (rpcErr) {
        setError(rpcErr.message || 'غير مصرح بتصدير البيانات الشخصية.');
      } else {
        await exportBeneficiariesPiiToExcel(
          selectedCampaign.name,
          (rows as BeneficiaryPiiExportRow[]) ?? [],
          branding
        );
        setSuccess('تم تصدير بيان المستحقين المصرح به (بدون صور البطاقات وبأرقام قومية مقنّعة).');
      }
    } catch {
      setError('تعذر تصدير بيانات المستحقين.');
    }
    setExporting(false);
  };

  const statusOptions: Array<{ value: string; label: string }> =
    tab === 'donations'
      ? [
          { value: 'cash', label: 'نقدي فقط' },
          { value: 'in_kind', label: 'عيني فقط' },
          { value: 'reversal', label: 'قيود عكسية فقط' },
        ]
      : tab === 'expenses'
        ? [
            { value: 'pending_review', label: 'بانتظار المراجعة' },
            { value: 'reviewed', label: 'تمت المراجعة' },
            { value: 'disputed', label: 'معترض عليه' },
            { value: 'resolved', label: 'تمت تسوية الاعتراض' },
          ]
        : tab === 'transfers'
          ? Object.entries(TRANSFER_STATUS_LABELS_AR).map(([value, label]) => ({ value, label }))
          : tab === 'reimbursements'
            ? [
                { value: 'outstanding', label: 'متبقٍ للعضو' },
                { value: 'settled', label: 'مسدد بالكامل' },
                { value: 'reviewed', label: 'تمت مراجعة المصروف' },
              ]
            : tab === 'bag-requests'
              ? Object.entries(BAG_REQUEST_STATUS_LABELS_AR).map(([value, label]) => ({ value, label }))
              : tab === 'distribution'
                ? Object.entries(BAG_DISTRIBUTION_KIND_LABELS_AR).map(([value, label]) => ({ value, label }))
                : [];

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-2 print:hidden">
        <div>
          <h1 className="text-xl font-bold text-text-primary">التقارير والتصدير</h1>
          <p className="text-sm text-text-secondary">
            11 تقريراً مشتقاً مباشرة من السجلات الموثقة لحملة <strong>{selectedCampaign.name}</strong>.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button variant="secondary" onClick={() => void loadReports()} disabled={loading}>
            <RefreshCw className="h-4 w-4" aria-hidden="true" />
            تحديث
          </Button>
          <Button variant="secondary" onClick={() => window.print()}>
            <Printer className="h-4 w-4" aria-hidden="true" />
            طباعة
          </Button>
          <Button onClick={() => void handleExportCurrent()} disabled={!data || exporting}>
            <FileSpreadsheet className="h-4 w-4" aria-hidden="true" />
            تصدير Excel
          </Button>
        </div>
      </div>

      {/* Print-only Header */}
      <div className="hidden print:flex items-center gap-3 border-b pb-3">
        <BrandLogo logoUrl={branding.logo_url} alt={branding.arabic_name} size="md" />
        <div>
          <h1 className="text-xl font-bold">
            {branding.arabic_name} — {REPORT_TABS.find((t) => t.key === tab)?.label}
          </h1>
          <p className="text-sm">
            {branding.tagline ? `${branding.tagline} · ` : ''}جروب الخير بالمختلط، المنصورة · الحملة:{' '}
            {selectedCampaign.name}
          </p>
        </div>
      </div>

      {pendingInc5 && <FeedbackBanner tone="info" message={PENDING_INC5_MIGRATION_MSG_AR} />}
      {error && <FeedbackBanner tone="error" message={error} />}
      {success && <FeedbackBanner tone="success" message={success} />}

      {/* Report Tabs */}
      <div className="flex flex-wrap gap-2 print:hidden" role="tablist" aria-label="أنواع التقارير">
        {REPORT_TABS.map((t) => (
          <button
            key={t.key}
            type="button"
            role="tab"
            aria-selected={tab === t.key}
            onClick={() => {
              setTab(t.key);
              setStatusFilter('');
            }}
            className={`min-h-[40px] rounded-xl px-3 text-xs sm:text-sm font-semibold cursor-pointer border ${
              tab === t.key
                ? 'bg-brand-primary text-white border-brand-primary'
                : 'bg-surface-card text-text-primary border-border-subtle'
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {/* Filters */}
      {tab !== 'historical' && tab !== 'summary' && (
        <Card className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 print:hidden">
          <label className="space-y-1 text-xs font-semibold text-text-secondary">
            <span>من تاريخ</span>
            <input
              type="date"
              value={dateFrom}
              onChange={(e) => setDateFrom(e.target.value)}
              className="w-full min-h-[42px] rounded-xl border border-border-subtle bg-surface-bg px-3 text-sm text-text-primary"
            />
          </label>
          <label className="space-y-1 text-xs font-semibold text-text-secondary">
            <span>إلى تاريخ</span>
            <input
              type="date"
              value={dateTo}
              onChange={(e) => setDateTo(e.target.value)}
              className="w-full min-h-[42px] rounded-xl border border-border-subtle bg-surface-bg px-3 text-sm text-text-primary"
            />
          </label>
          {tab !== 'beneficiaries' && (
            <label className="space-y-1 text-xs font-semibold text-text-secondary">
              <span>تصفية بالعضو</span>
              <select
                value={memberFilter}
                onChange={(e) => setMemberFilter(e.target.value)}
                className="w-full min-h-[42px] rounded-xl border border-border-subtle bg-surface-bg px-3 text-sm text-text-primary"
              >
                <option value="">الكل</option>
                {members.map((m) => (
                  <option key={m.user_id} value={m.user_id}>
                    {m.full_name}
                  </option>
                ))}
              </select>
            </label>
          )}
          {statusOptions.length > 0 && (
            <label className="space-y-1 text-xs font-semibold text-text-secondary">
              <span>تصفية بالحالة / النوع</span>
              <select
                value={statusFilter}
                onChange={(e) => setStatusFilter(e.target.value)}
                className="w-full min-h-[42px] rounded-xl border border-border-subtle bg-surface-bg px-3 text-sm text-text-primary"
              >
                <option value="">الكل</option>
                {statusOptions.map((opt) => (
                  <option key={opt.value} value={opt.value}>
                    {opt.label}
                  </option>
                ))}
              </select>
            </label>
          )}
        </Card>
      )}

      {loading && <LoadingState label="جاري تجهيز التقرير..." />}

      {!loading && data && (
        <>
          {tab === 'summary' && data.financial_summary && (
            <Card className="space-y-4">
              <h2 className="text-base font-bold text-text-primary">الملخص المالي والمطابقة</h2>
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 text-sm">
                <div className="rounded-xl bg-surface-bg p-3">
                  <p className="text-xs text-text-secondary">الأرصدة الافتتاحية</p>
                  <p className="tabular-nums font-bold">{formatEgp(data.financial_summary.opening_total_egp)}</p>
                </div>
                <div className="rounded-xl bg-surface-bg p-3">
                  <p className="text-xs text-text-secondary">التبرعات النقدية</p>
                  <p className="tabular-nums font-bold text-status-success">{formatEgp(data.financial_summary.cash_donations_egp)}</p>
                </div>
                <div className="rounded-xl bg-surface-bg p-3">
                  <p className="text-xs text-text-secondary">إجمالي المصروفات</p>
                  <p className="tabular-nums font-bold">{formatEgp(data.financial_summary.expenses_total_egp)}</p>
                </div>
                <div className="rounded-xl bg-surface-bg p-3">
                  <p className="text-xs text-text-secondary">مصروفات من أموال الحملة</p>
                  <p className="tabular-nums font-bold">{formatEgp(data.financial_summary.campaign_funded_expenses_egp)}</p>
                </div>
                <div className="rounded-xl bg-surface-bg p-3">
                  <p className="text-xs text-text-secondary">مصروفات من المال الخاص</p>
                  <p className="tabular-nums font-bold">{formatEgp(data.financial_summary.personal_funded_expenses_egp)}</p>
                </div>
                <div className="rounded-xl bg-surface-bg p-3">
                  <p className="text-xs text-text-secondary">مسدد من رد المستحقات</p>
                  <p className="tabular-nums font-bold">{formatEgp(data.financial_summary.reimbursements_paid_egp)}</p>
                </div>
                <div className="rounded-xl bg-status-warning-soft p-3">
                  <p className="text-xs text-text-secondary">متبقٍ للأعضاء (رد المستحقات)</p>
                  <p className="tabular-nums font-bold text-status-warning">{formatEgp(data.financial_summary.outstanding_reimbursements_egp)}</p>
                </div>
                <div className="rounded-xl bg-brand-primary-soft p-3">
                  <p className="text-xs text-text-secondary">إجمالي النقدية بالحملة</p>
                  <p className="tabular-nums font-bold text-brand-primary">{formatEgp(data.financial_summary.campaign_total_cash_egp)}</p>
                </div>
                <div className="rounded-xl bg-surface-bg p-3">
                  <p className="text-xs text-text-secondary">المتاح / المحجوز</p>
                  <p className="tabular-nums font-bold">
                    {formatEgp(data.financial_summary.total_available_cash_egp)} / {formatEgp(data.financial_summary.total_reserved_outgoing_egp)}
                  </p>
                </div>
              </div>
              <p className="text-xs text-text-secondary leading-relaxed rounded-xl bg-surface-bg p-3">
                التحويلات الداخلية صافيها صفر على إجمالي الحملة. سداد رد المستحقات لا يُحتسب كمصروف إضافي.
                التبرعات العينية ({data.financial_summary.in_kind_donations_count} صنف بقيمة تقديرية {formatEgp(data.financial_summary.in_kind_estimated_total_egp)})
                منفصلة تماماً عن النقدية.
              </p>
            </Card>
          )}

          {tab === 'donations' && (
            <Card className="space-y-3">
              <h2 className="text-base font-bold text-text-primary">تقرير التبرعات ({data.donations.length})</h2>
              <div className="overflow-x-auto">
                <table className="w-full text-sm border-collapse min-w-[680px]">
                  <thead>
                    <tr className="border-b border-border-subtle text-start text-xs text-text-secondary">
                      <th className="py-2 px-2 text-start">التاريخ</th>
                      <th className="py-2 px-2 text-start">النوع</th>
                      <th className="py-2 px-2 text-start">المبلغ / الصنف</th>
                      <th className="py-2 px-2 text-start">المتبرع</th>
                      <th className="py-2 px-2 text-start">المُحصِّل</th>
                      <th className="py-2 px-2 text-start">العهدة الأولية</th>
                      <th className="py-2 px-2 text-start">المصدر</th>
                    </tr>
                  </thead>
                  <tbody>
                    {data.donations.length === 0 ? (
                      <tr><td colSpan={7} className="py-6 text-center text-text-secondary">لا توجد تبرعات مطابقة.</td></tr>
                    ) : (
                      data.donations.map((d) => (
                        <tr key={d.id} className="border-b border-border-subtle/60">
                          <td className="py-2 px-2 whitespace-nowrap tabular-nums">{d.donation_date}</td>
                          <td className="py-2 px-2">{d.donation_kind === 'cash' ? 'نقدي' : 'عيني'}{d.is_reversal ? ' (عكسي)' : ''}</td>
                          <td className="py-2 px-2 tabular-nums font-semibold">
                            {d.donation_kind === 'cash'
                              ? formatEgp(d.amount_egp ?? '0')
                              : `${d.item_name ?? ''} (${d.quantity ?? ''} ${d.unit_of_measure ?? ''})`}
                          </td>
                          <td className="py-2 px-2">{d.donor_display}</td>
                          <td className="py-2 px-2">{d.collector_name}</td>
                          <td className="py-2 px-2">{d.custodian_name}</td>
                          <td className="py-2 px-2 text-xs text-text-secondary">{d.source_reference ?? 'إدخال مباشر'}</td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            </Card>
          )}

          {tab === 'expenses' && (
            <Card className="space-y-3">
              <h2 className="text-base font-bold text-text-primary">تقرير المصروفات ({data.expenses.length})</h2>
              <div className="overflow-x-auto">
                <table className="w-full text-sm border-collapse min-w-[740px]">
                  <thead>
                    <tr className="border-b border-border-subtle text-xs text-text-secondary">
                      <th className="py-2 px-2 text-start">التاريخ</th>
                      <th className="py-2 px-2 text-start">الوصف</th>
                      <th className="py-2 px-2 text-start">طريقة الدفع</th>
                      <th className="py-2 px-2 text-start">الإجمالي</th>
                      <th className="py-2 px-2 text-start">حملة / شخصي</th>
                      <th className="py-2 px-2 text-start">مصدر الصرف</th>
                      <th className="py-2 px-2 text-start">المراجعة</th>
                    </tr>
                  </thead>
                  <tbody>
                    {data.expenses.length === 0 ? (
                      <tr><td colSpan={7} className="py-6 text-center text-text-secondary">لا توجد مصروفات مطابقة.</td></tr>
                    ) : (
                      data.expenses.map((e) => (
                        <tr key={e.id} className="border-b border-border-subtle/60">
                          <td className="py-2 px-2 whitespace-nowrap tabular-nums">{e.expense_date}</td>
                          <td className="py-2 px-2 font-semibold">{e.description}{e.is_reversal ? ' (عكسي)' : ''}</td>
                          <td className="py-2 px-2">{PAYMENT_SOURCE_MODE_LABELS_AR[e.payment_source_mode]}</td>
                          <td className="py-2 px-2 tabular-nums font-bold">{formatEgp(e.total_egp)}</td>
                          <td className="py-2 px-2 tabular-nums text-xs">
                            {formatEgp(e.campaign_funded_egp)} / {formatEgp(e.personal_funded_egp)}
                          </td>
                          <td className="py-2 px-2">{e.payment_source_label}</td>
                          <td className="py-2 px-2">
                            <StatusBadge
                              label={EXPENSE_REVIEW_LABELS_AR[e.review_status]}
                              tone={
                                e.review_status === 'reviewed'
                                  ? 'success'
                                  : e.review_status === 'disputed'
                                    ? 'error'
                                    : 'warning'
                              }
                            />
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            </Card>
          )}

          {tab === 'custody' && (
            <Card className="space-y-3">
              <h2 className="text-base font-bold text-text-primary">تقرير العهد والخزينة ({data.custody_balances.length})</h2>
              <div className="overflow-x-auto">
                <table className="w-full text-sm border-collapse min-w-[740px]">
                  <thead>
                    <tr className="border-b border-border-subtle text-xs text-text-secondary">
                      <th className="py-2 px-2 text-start">الحساب</th>
                      <th className="py-2 px-2 text-start">افتتاحي</th>
                      <th className="py-2 px-2 text-start">تبرعات</th>
                      <th className="py-2 px-2 text-start">وارد مؤكد</th>
                      <th className="py-2 px-2 text-start">صادر مؤكد</th>
                      <th className="py-2 px-2 text-start">محجوز</th>
                      <th className="py-2 px-2 text-start">مصروفات</th>
                      <th className="py-2 px-2 text-start">المتاح</th>
                    </tr>
                  </thead>
                  <tbody>
                    {data.custody_balances.map((c) => (
                      <tr key={`${c.custodian_kind}:${c.custodian_user_id ?? 'treasury'}`} className="border-b border-border-subtle/60">
                        <td className="py-2 px-2 font-semibold">
                          {c.custodian_kind === 'treasury' ? 'الخزينة المركزية' : c.custodian_label}
                        </td>
                        <td className="py-2 px-2 tabular-nums">{formatEgp(c.opening_egp)}</td>
                        <td className="py-2 px-2 tabular-nums">{formatEgp(c.cash_donations_egp)}</td>
                        <td className="py-2 px-2 tabular-nums">{formatEgp(c.transfers_in_egp)}</td>
                        <td className="py-2 px-2 tabular-nums">{formatEgp(c.transfers_out_confirmed_egp)}</td>
                        <td className="py-2 px-2 tabular-nums text-status-warning">{formatEgp(c.transfers_out_reserved_egp)}</td>
                        <td className="py-2 px-2 tabular-nums">{formatEgp(c.expenses_funded_egp)}</td>
                        <td className="py-2 px-2 tabular-nums font-bold text-brand-primary">{formatEgp(c.available_egp)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </Card>
          )}

          {tab === 'transfers' && (
            <Card className="space-y-3">
              <h2 className="text-base font-bold text-text-primary">تقرير التحويلات الداخلية ({data.transfers.length})</h2>
              <div className="overflow-x-auto">
                <table className="w-full text-sm border-collapse min-w-[640px]">
                  <thead>
                    <tr className="border-b border-border-subtle text-xs text-text-secondary">
                      <th className="py-2 px-2 text-start">التاريخ</th>
                      <th className="py-2 px-2 text-start">من</th>
                      <th className="py-2 px-2 text-start">إلى</th>
                      <th className="py-2 px-2 text-start">المبلغ</th>
                      <th className="py-2 px-2 text-start">الحالة</th>
                      <th className="py-2 px-2 text-start">مؤكِّد الاستلام</th>
                    </tr>
                  </thead>
                  <tbody>
                    {data.transfers.length === 0 ? (
                      <tr><td colSpan={6} className="py-6 text-center text-text-secondary">لا توجد تحويلات مطابقة.</td></tr>
                    ) : (
                      data.transfers.map((t) => (
                        <tr key={t.id} className="border-b border-border-subtle/60">
                          <td className="py-2 px-2 tabular-nums whitespace-nowrap">{t.transfer_date}</td>
                          <td className="py-2 px-2">{t.from_label}</td>
                          <td className="py-2 px-2">{t.to_label}</td>
                          <td className="py-2 px-2 tabular-nums font-bold">{formatEgp(t.amount_egp)}</td>
                          <td className="py-2 px-2">
                            <StatusBadge
                              label={TRANSFER_STATUS_LABELS_AR[t.status]}
                              tone={t.status === 'confirmed' ? 'success' : t.status === 'disputed_reserved' ? 'error' : 'warning'}
                            />
                          </td>
                          <td className="py-2 px-2">{t.confirmed_by_name ?? '—'}</td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            </Card>
          )}

          {tab === 'reimbursements' && (
            <div className="space-y-4">
              <Card className="space-y-3">
                <h2 className="text-base font-bold text-text-primary">مستحقات الأعضاء (رد المستحقات) ({data.obligations.length})</h2>
                <div className="overflow-x-auto">
                  <table className="w-full text-sm border-collapse min-w-[640px]">
                    <thead>
                      <tr className="border-b border-border-subtle text-xs text-text-secondary">
                        <th className="py-2 px-2 text-start">التاريخ</th>
                        <th className="py-2 px-2 text-start">المصروف</th>
                        <th className="py-2 px-2 text-start">العضو صاحب المستحقات</th>
                        <th className="py-2 px-2 text-start">المبلغ الأصلي</th>
                        <th className="py-2 px-2 text-start">المسدد</th>
                        <th className="py-2 px-2 text-start">المتبقي</th>
                      </tr>
                    </thead>
                    <tbody>
                      {data.obligations.length === 0 ? (
                        <tr><td colSpan={6} className="py-6 text-center text-text-secondary">لا توجد التزامات رد مستحقات.</td></tr>
                      ) : (
                        data.obligations.map((o) => (
                          <tr key={o.obligation_id} className="border-b border-border-subtle/60">
                            <td className="py-2 px-2 tabular-nums whitespace-nowrap">{o.expense_date}</td>
                            <td className="py-2 px-2">{o.expense_description}</td>
                            <td className="py-2 px-2 font-semibold">{o.paying_member_name}</td>
                            <td className="py-2 px-2 tabular-nums">{formatEgp(o.original_amount_egp)}</td>
                            <td className="py-2 px-2 tabular-nums text-status-success">{formatEgp(o.settled_amount_egp)}</td>
                            <td className="py-2 px-2 tabular-nums font-bold text-status-warning">{formatEgp(o.outstanding_amount_egp)}</td>
                          </tr>
                        ))
                      )}
                    </tbody>
                  </table>
                </div>
              </Card>
            </div>
          )}

          {tab === 'beneficiaries' && (
            <Card className="space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h2 className="text-base font-bold text-text-primary">تقرير المستحقين ({data.beneficiaries.length})</h2>
                {data.can_export_pii ? (
                  <Button variant="secondary" onClick={() => void handleExportPii()} disabled={exporting}>
                    <Download className="h-4 w-4" aria-hidden="true" />
                    تصدير بيانات شخصية مصرح بها (بدون صور)
                  </Button>
                ) : (
                  <span className="text-xs text-text-secondary flex items-center gap-1">
                    <ShieldAlert className="h-4 w-4" aria-hidden="true" />
                    الأرقام القومية مقنّعة ولا تُصدَّر البيانات الشخصية دون إذن صريح
                  </span>
                )}
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-sm border-collapse min-w-[600px]">
                  <thead>
                    <tr className="border-b border-border-subtle text-xs text-text-secondary">
                      <th className="py-2 px-2 text-start">الاسم الكامل</th>
                      <th className="py-2 px-2 text-start">الرقم القومي (مقنّع)</th>
                      <th className="py-2 px-2 text-start">عدد الشنط المستلمة</th>
                      <th className="py-2 px-2 text-start">حالة التسليم</th>
                      <th className="py-2 px-2 text-start">المصدر</th>
                    </tr>
                  </thead>
                  <tbody>
                    {data.beneficiaries.length === 0 ? (
                      <tr><td colSpan={5} className="py-6 text-center text-text-secondary">لا يوجد مستحقون في هذه الحملة.</td></tr>
                    ) : (
                      data.beneficiaries.map((b) => (
                        <tr key={b.id} className="border-b border-border-subtle/60">
                          <td className="py-2 px-2 font-semibold">{b.full_name}</td>
                          <td className="py-2 px-2 tabular-nums">{b.national_id_masked ?? '—'}</td>
                          <td className="py-2 px-2 tabular-nums">{b.bags_delivered}</td>
                          <td className="py-2 px-2">
                            <StatusBadge
                              label={b.delivery_status_label}
                              tone={b.delivery_status_label === 'تم التسليم' ? 'success' : b.delivery_status_label === 'غير محدد' ? 'warning' : 'neutral'}
                            />
                          </td>
                          <td className="py-2 px-2 text-xs text-text-secondary">{b.source_reference ?? 'إدخال مباشر'}</td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            </Card>
          )}

          {tab === 'bag-requests' && (
            <Card className="space-y-3">
              <h2 className="text-base font-bold text-text-primary">تقرير طلبات الشنط ({data.bag_requests.length})</h2>
              <div className="overflow-x-auto">
                <table className="w-full text-sm border-collapse min-w-[600px]">
                  <thead>
                    <tr className="border-b border-border-subtle text-xs text-text-secondary">
                      <th className="py-2 px-2 text-start">التاريخ</th>
                      <th className="py-2 px-2 text-start">مقدم الطلب</th>
                      <th className="py-2 px-2 text-start">المطلوب</th>
                      <th className="py-2 px-2 text-start">المعتمد</th>
                      <th className="py-2 px-2 text-start">المسلَّم</th>
                      <th className="py-2 px-2 text-start">المتبقي</th>
                      <th className="py-2 px-2 text-start">الحالة</th>
                    </tr>
                  </thead>
                  <tbody>
                    {data.bag_requests.length === 0 ? (
                      <tr><td colSpan={7} className="py-6 text-center text-text-secondary">لا توجد طلبات شنط.</td></tr>
                    ) : (
                      data.bag_requests.map((r) => (
                        <tr key={r.id} className="border-b border-border-subtle/60">
                          <td className="py-2 px-2 tabular-nums whitespace-nowrap">{r.request_date}</td>
                          <td className="py-2 px-2">{r.requester_name}</td>
                          <td className="py-2 px-2 tabular-nums">{r.requested_qty}</td>
                          <td className="py-2 px-2 tabular-nums">{r.approved_qty}</td>
                          <td className="py-2 px-2 tabular-nums">{r.fulfilled_qty}</td>
                          <td className="py-2 px-2 tabular-nums">{r.remaining_to_fulfill_qty}</td>
                          <td className="py-2 px-2"><StatusBadge label={BAG_REQUEST_STATUS_LABELS_AR[r.status]} tone={r.status === 'approved' ? 'success' : 'neutral'} /></td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            </Card>
          )}

          {tab === 'team-distribution' && (
            <Card className="space-y-3">
              <h2 className="text-base font-bold text-text-primary">تقرير توزيع الفريق ({data.team_distribution.length})</h2>
              <div className="overflow-x-auto">
                <table className="w-full text-sm border-collapse min-w-[660px]">
                  <thead>
                    <tr className="border-b border-border-subtle text-xs text-text-secondary">
                      <th className="py-2 px-2 text-start">العضو</th>
                      <th className="py-2 px-2 text-start">مسلَّم</th>
                      <th className="py-2 px-2 text-start">مسجل</th>
                      <th className="py-2 px-2 text-start">عام صافي</th>
                      <th className="py-2 px-2 text-start">مرتجع</th>
                      <th className="py-2 px-2 text-start">تالف/مفقود</th>
                      <th className="py-2 px-2 text-start">متاح بعهدته</th>
                    </tr>
                  </thead>
                  <tbody>
                    {data.team_distribution.length === 0 ? (
                      <tr><td colSpan={7} className="py-6 text-center text-text-secondary">لا توجد حركات شنط للأعضاء بعد.</td></tr>
                    ) : (
                      data.team_distribution.map((m) => (
                        <tr key={m.member_user_id} className="border-b border-border-subtle/60">
                          <td className="py-2 px-2 font-semibold">{m.full_name}</td>
                          <td className="py-2 px-2 tabular-nums">{m.handed_over_qty}</td>
                          <td className="py-2 px-2 tabular-nums">{m.delivered_named_qty}</td>
                          <td className="py-2 px-2 tabular-nums">{m.delivered_unnamed_net_qty}</td>
                          <td className="py-2 px-2 tabular-nums">{m.confirmed_returned_qty}</td>
                          <td className="py-2 px-2 tabular-nums">{m.confirmed_damage_loss_qty}</td>
                          <td className="py-2 px-2 tabular-nums font-bold text-brand-primary">{m.available_custody_qty}</td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            </Card>
          )}

          {tab === 'distribution' && (
            <Card className="space-y-3">
              {data.bag_summary && (
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-sm">
                  <div className="rounded-xl bg-surface-bg p-2.5">
                    <p className="text-xs text-text-secondary">توزيع مسجل (شنطة)</p>
                    <p className="tabular-nums font-bold">{data.bag_summary.final_distributed_named_qty}</p>
                  </div>
                  <div className="rounded-xl bg-surface-bg p-2.5">
                    <p className="text-xs text-text-secondary">توزيع عام (شنطة)</p>
                    <p className="tabular-nums font-bold">{data.bag_summary.final_distributed_unnamed_qty}</p>
                  </div>
                  <div className="rounded-xl bg-brand-primary-soft p-2.5">
                    <p className="text-xs text-text-secondary">إجمالي الشنط الموزعة</p>
                    <p className="tabular-nums font-bold text-brand-primary">{data.bag_summary.final_distributed_total_qty}</p>
                  </div>
                  <div className="rounded-xl bg-surface-bg p-2.5">
                    <p className="text-xs text-text-secondary">مستحقون فريدون مسجلون</p>
                    <p className="tabular-nums font-bold">{data.bag_summary.unique_registered_beneficiaries_count}</p>
                  </div>
                </div>
              )}
              <div className="overflow-x-auto">
                <table className="w-full text-sm border-collapse min-w-[640px]">
                  <thead>
                    <tr className="border-b border-border-subtle text-xs text-text-secondary">
                      <th className="py-2 px-2 text-start">التاريخ</th>
                      <th className="py-2 px-2 text-start">النوع</th>
                      <th className="py-2 px-2 text-start">المستحق / الوصف</th>
                      <th className="py-2 px-2 text-start">الكمية</th>
                      <th className="py-2 px-2 text-start">المنفّذ</th>
                      <th className="py-2 px-2 text-start">المنطقة</th>
                    </tr>
                  </thead>
                  <tbody>
                    {data.distributions.length === 0 ? (
                      <tr><td colSpan={6} className="py-6 text-center text-text-secondary">لا توجد توزيعات مطابقة.</td></tr>
                    ) : (
                      data.distributions.map((d) => (
                        <tr key={d.id} className="border-b border-border-subtle/60">
                          <td className="py-2 px-2 tabular-nums whitespace-nowrap">{d.distribution_date}</td>
                          <td className="py-2 px-2">{BAG_DISTRIBUTION_KIND_LABELS_AR[d.distribution_kind]}</td>
                          <td className="py-2 px-2 font-semibold">{d.recipient_label}</td>
                          <td className="py-2 px-2 tabular-nums font-bold">{d.qty}</td>
                          <td className="py-2 px-2">{d.member_name}</td>
                          <td className="py-2 px-2">{d.area ?? '—'}</td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            </Card>
          )}

          {tab === 'historical' && (
            <Card className="space-y-3">
              <h2 className="text-base font-bold text-text-primary">مقارنة الحملات التاريخية ({data.historical_comparison.length})</h2>
              <div className="overflow-x-auto">
                <table className="w-full text-sm border-collapse min-w-[680px]">
                  <thead>
                    <tr className="border-b border-border-subtle text-xs text-text-secondary">
                      <th className="py-2 px-2 text-start">الحملة</th>
                      <th className="py-2 px-2 text-start">الحالة</th>
                      <th className="py-2 px-2 text-start">التبرعات النقدية</th>
                      <th className="py-2 px-2 text-start">المصروفات</th>
                      <th className="py-2 px-2 text-start">شنط مجهزة</th>
                      <th className="py-2 px-2 text-start">مسجل / عام</th>
                      <th className="py-2 px-2 text-start">مستحقون فريدون</th>
                    </tr>
                  </thead>
                  <tbody>
                    {data.historical_comparison.map((h) => (
                      <tr key={h.campaign_id} className="border-b border-border-subtle/60">
                        <td className="py-2 px-2 font-semibold">{h.name}</td>
                        <td className="py-2 px-2"><StatusBadge label={CAMPAIGN_STATUS_LABELS_AR[h.status]} tone={h.status === 'active' ? 'success' : 'neutral'} /></td>
                        <td className="py-2 px-2 tabular-nums">{formatEgp(h.cash_donations_egp)}</td>
                        <td className="py-2 px-2 tabular-nums">{formatEgp(h.expenses_total_egp)}</td>
                        <td className="py-2 px-2 tabular-nums">{h.bags_prepared}</td>
                        <td className="py-2 px-2 tabular-nums">{h.bags_named} / {h.bags_unnamed}</td>
                        <td className="py-2 px-2 tabular-nums">{h.unique_beneficiaries}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </Card>
          )}
        </>
      )}

      <p className="text-[11px] text-text-secondary text-center pt-2">
        {branding.arabic_name} — جروب الخير بالمختلط، المنصورة (مبادرة مجتمعية خيرية محلية). لا تتضمن التقارير أو ملفات التصدير أي صور لبطاقات الرقم القومي.
      </p>
    </div>
  );
}
