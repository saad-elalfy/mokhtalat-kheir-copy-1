/**
 * Safe RTL `.xlsx` export & downloadable Arabic templates utility (T030).
 * Uses `write-excel-file` (v4.1.23, MIT, updated Dec 2026 — avoids legacy xlsx@0.18.5 CVEs).
 * Every untrusted text cell passes through `neutralizeExcelCell`.
 */
import writeXlsxFile from 'write-excel-file/browser';
import {
  BAG_DISTRIBUTION_KIND_LABELS_AR,
  BAG_REQUEST_STATUS_LABELS_AR,
  EXPENSE_REVIEW_LABELS_AR,
  PAYMENT_SOURCE_MODE_LABELS_AR,
  TRANSFER_STATUS_LABELS_AR,
  type BeneficiaryPiiExportRow,
  type CampaignReportsData,
  type ImportDomain,
} from '../../types/domain';
import { buildBrandingExportPrefix, DEFAULT_APP_BRANDING } from '../../lib/branding';
import { neutralizeExcelCell } from './sanitize';

export interface ExportBranding {
  arabic_name?: string;
  english_name?: string;
  tagline?: string | null;
}

type ExcelCell =
  | { value: string; type?: StringConstructor; fontWeight?: 'bold'; backgroundColor?: string }
  | { value: number; type: NumberConstructor; format?: string }
  | null;

type ExcelSheetRow = ExcelCell[];

function headerRow(labels: string[]): ExcelSheetRow {
  return labels.map((label) => ({
    value: neutralizeExcelCell(label),
    type: String,
    fontWeight: 'bold',
    backgroundColor: '#E6F4F0',
  }));
}

function textCell(val: string | null | undefined): ExcelCell {
  return { value: neutralizeExcelCell(val), type: String };
}

function numCell(val: string | number | null | undefined, isMoney = true): ExcelCell {
  if (val === null || val === undefined || val === '') return null;
  const n = Number(val);
  if (!Number.isFinite(n)) return textCell(String(val));
  return { value: n, type: Number, format: isMoney ? '#,##0.00' : '#,##0.###' };
}

async function downloadSheet(fileName: string, sheetName: string, rows: ExcelSheetRow[]): Promise<void> {
  const safeName = fileName.replace(/[^\u0600-\u06FFa-zA-Z0-9._-]/g, '_');
  await writeXlsxFile(rows as never, {
    fileName: safeName.endsWith('.xlsx') ? safeName : `${safeName}.xlsx`,
    sheet: sheetName.slice(0, 30),
    rightToLeft: true,
    stickyRowsCount: 1,
    columns: (rows[0] ?? []).map(() => ({ width: 22 })),
  } as never);
}

export async function exportReportToExcel(
  reportKey: string,
  campaignName: string,
  data: CampaignReportsData,
  branding?: ExportBranding
): Promise<void> {
  const brandPrefix = buildBrandingExportPrefix(branding?.arabic_name);
  const brandArabic = (branding?.arabic_name ?? '').trim() || DEFAULT_APP_BRANDING.arabic_name;
  const brandEnglish = (branding?.english_name ?? '').trim() || DEFAULT_APP_BRANDING.english_name;
  const prefix = `${brandPrefix}_${campaignName}`;

  if (reportKey === 'summary' && data.financial_summary) {
    const s = data.financial_summary;
    const rows: ExcelSheetRow[] = [
      headerRow(['البند', 'القيمة (ج.م / عدد)', 'ملاحظات']),
      [textCell('اسم التطبيق'), textCell(`${brandArabic} (${brandEnglish})`), textCell(branding?.tagline ?? '')],
      [textCell('الأرصدة الافتتاحية الموثقة'), numCell(s.opening_total_egp), textCell('ليست تبرعات جديدة')],
      [textCell('إجمالي التبرعات النقدية'), numCell(s.cash_donations_egp), textCell('تُضاف أولاً لعهدة المُحصِّل')],
      [textCell('إجمالي المصروفات (الكل)'), numCell(s.expenses_total_egp), textCell('يشمل الممول من الحملة والمالي الخاص')],
      [textCell('مصروفات ممولة من أموال الحملة'), numCell(s.campaign_funded_expenses_egp), textCell('تخصم من النقدية')],
      [textCell('مصروفات ممولة من المال الخاص'), numCell(s.personal_funded_expenses_egp), textCell('تُنشئ التزام رد المستحقات')],
      [textCell('المبالغ المسددة من رد المستحقات'), numCell(s.reimbursements_paid_egp), textCell('لا تُحسب كمصروف إضافي')],
      [textCell('المبالغ المستحقة المتبقية للأعضاء'), numCell(s.outstanding_reimbursements_egp), textCell('رد المستحقات')],
      [textCell('ترحيل وارد من حملات سابقة'), numCell(s.carryover_in_egp), textCell('منفصل عن التبرعات')],
      [textCell('ترحيل صادر لحملات أخرى'), numCell(s.carryover_out_egp), textCell('منفصل عن المصروفات')],
      [textCell('إجمالي نقدية الحملة (شامل المحجوز)'), numCell(s.campaign_total_cash_egp), textCell('التحويلات الداخلية = صفر صافي')],
      [textCell('النقدية المتاحة للصرف'), numCell(s.total_available_cash_egp), textCell('')],
      [textCell('النقدية المحجوزة بتحويلات معلقة'), numCell(s.total_reserved_outgoing_egp), textCell('')],
      [textCell('عدد التبرعات العينية'), numCell(s.in_kind_donations_count, false), textCell('منفصلة عن النقدية')],
      [textCell('القيمة التقديرية للعيني'), numCell(s.in_kind_estimated_total_egp), textCell('استرشادية فقط وليست نقدية')],
    ];
    await downloadSheet(`${prefix}_الملخص_المالي.xlsx`, 'الملخص المالي', rows);
    return;
  }

  if (reportKey === 'donations') {
    const rows: ExcelSheetRow[] = [
      headerRow([
        'التاريخ',
        'النوع',
        'المبلغ (ج.م)',
        'الصنف العيني',
        'الكمية',
        'الوحدة',
        'القيمة التقديرية (غير نقدية)',
        'المتبرع',
        'المُحصِّل',
        'العهدة الأولية',
        'المُسجِّل',
        'قيد عكسي',
        'مرجع المصدر',
        'ملاحظات',
      ]),
      ...data.donations.map((d) => [
        textCell(d.donation_date),
        textCell(d.donation_kind === 'cash' ? 'نقدي' : 'عيني'),
        numCell(d.amount_egp),
        textCell(d.item_name),
        numCell(d.quantity, false),
        textCell(d.unit_of_measure),
        numCell(d.estimated_value_egp),
        textCell(d.donor_display),
        textCell(d.collector_name),
        textCell(d.custodian_name),
        textCell(d.recorded_by_name),
        textCell(d.is_reversal ? 'نعم' : 'لا'),
        textCell(d.source_reference),
        textCell(d.notes),
      ]),
    ];
    await downloadSheet(`${prefix}_التبرعات.xlsx`, 'التبرعات', rows);
    return;
  }

  if (reportKey === 'expenses') {
    const rows: ExcelSheetRow[] = [
      headerRow([
        'التاريخ',
        'التصنيف',
        'الوصف',
        'الإجمالي (ج.م)',
        'من أموال الحملة',
        'من مالي الخاص',
        'طريقة الدفع',
        'مصدر الصرف',
        'المشتري / العضو صاحب المستحقات',
        'المُسجِّل',
        'حالة المراجعة',
        'المراجع',
        'قيد عكسي',
        'مرجع المصدر',
      ]),
      ...data.expenses.map((e) => [
        textCell(e.expense_date),
        textCell(e.category),
        textCell(e.description),
        numCell(e.total_egp),
        numCell(e.campaign_funded_egp),
        numCell(e.personal_funded_egp),
        textCell(PAYMENT_SOURCE_MODE_LABELS_AR[e.payment_source_mode]),
        textCell(e.payment_source_label),
        textCell(e.purchaser_name),
        textCell(e.recorded_by_name),
        textCell(EXPENSE_REVIEW_LABELS_AR[e.review_status]),
        textCell(e.reviewed_by_name),
        textCell(e.is_reversal ? 'نعم' : 'لا'),
        textCell(e.source_reference),
      ]),
    ];
    await downloadSheet(`${prefix}_المصروفات.xlsx`, 'المصروفات', rows);
    return;
  }

  if (reportKey === 'custody') {
    const rows: ExcelSheetRow[] = [
      headerRow([
        'الحساب',
        'النوع',
        'افتتاحي',
        'تبرعات نقدية',
        'تحويلات واردة مؤكدة',
        'تحويلات صادرة مؤكدة',
        'محجوز صادر معلق',
        'وارد معلق',
        'مصروفات الحملة',
        'رد المستحقات المدفوع',
        'المتاح للصرف',
        'الإجمالي شامل المحجوز',
      ]),
      ...data.custody_balances.map((c) => [
        textCell(c.custodian_label),
        textCell(c.custodian_kind === 'treasury' ? 'الخزينة المركزية' : 'عهدة عضو'),
        numCell(c.opening_egp),
        numCell(c.cash_donations_egp),
        numCell(c.transfers_in_egp),
        numCell(c.transfers_out_confirmed_egp),
        numCell(c.transfers_out_reserved_egp),
        numCell(c.transfers_in_pending_egp),
        numCell(c.expenses_funded_egp),
        numCell(c.reimbursements_paid_egp),
        numCell(c.available_egp),
        numCell(c.total_including_reserved_egp),
      ]),
    ];
    await downloadSheet(`${prefix}_العهد_والخزينة.xlsx`, 'العهد والخزينة', rows);
    return;
  }

  if (reportKey === 'transfers') {
    const rows: ExcelSheetRow[] = [
      headerRow([
        'التاريخ',
        'من',
        'إلى',
        'المبلغ (ج.م)',
        'الحالة',
        'بواسطة',
        'مؤكِّد الاستلام',
        'قيد عكسي',
        'سبب القرار',
        'ملاحظات',
      ]),
      ...data.transfers.map((t) => [
        textCell(t.transfer_date),
        textCell(t.from_label),
        textCell(t.to_label),
        numCell(t.amount_egp),
        textCell(TRANSFER_STATUS_LABELS_AR[t.status]),
        textCell(t.initiated_by_name),
        textCell(t.confirmed_by_name),
        textCell(t.is_reversal ? 'نعم' : 'لا'),
        textCell(t.resolution_reason),
        textCell(t.notes),
      ]),
    ];
    await downloadSheet(`${prefix}_التحويلات_الداخلية.xlsx`, 'التحويلات الداخلية', rows);
    return;
  }

  if (reportKey === 'reimbursements') {
    const rows: ExcelSheetRow[] = [
      headerRow([
        'تاريخ المصروف',
        'الوصف',
        'العضو صاحب المستحقات',
        'المبلغ المستحق الأصلي',
        'المسدد',
        'المتبقي للعضو',
        'حالة المراجعة',
      ]),
      ...data.obligations.map((o) => [
        textCell(o.expense_date),
        textCell(o.expense_description),
        textCell(o.paying_member_name),
        numCell(o.original_amount_egp),
        numCell(o.settled_amount_egp),
        numCell(o.outstanding_amount_egp),
        textCell(EXPENSE_REVIEW_LABELS_AR[o.expense_review_status]),
      ]),
    ];
    await downloadSheet(`${prefix}_رد_المستحقات.xlsx`, 'رد المستحقات', rows);
    return;
  }

  if (reportKey === 'beneficiaries') {
    // Non-PII report: masked ID only, no phone/ID images (PM #39)
    const rows: ExcelSheetRow[] = [
      headerRow(['الاسم الكامل', 'الرقم القومي (مقنّع)', 'حالة القيد بالحملة', 'عدد الشنط المستلمة', 'حالة التسليم', 'مرجع المصدر']),
      ...data.beneficiaries.map((b) => [
        textCell(b.full_name),
        textCell(b.national_id_masked ?? '—'),
        textCell(b.allocation_status),
        numCell(b.bags_delivered, false),
        textCell(b.delivery_status_label),
        textCell(b.source_reference),
      ]),
    ];
    await downloadSheet(`${prefix}_المستحقون_ملخص.xlsx`, 'المستحقون', rows);
    return;
  }

  if (reportKey === 'bag-requests') {
    const rows: ExcelSheetRow[] = [
      headerRow(['التاريخ', 'مقدم الطلب', 'المطلوب', 'المعتمد', 'المسلَّم', 'المتبقي', 'الحالة', 'ملاحظات']),
      ...data.bag_requests.map((r) => [
        textCell(r.request_date),
        textCell(r.requester_name),
        numCell(r.requested_qty, false),
        numCell(r.approved_qty, false),
        numCell(r.fulfilled_qty, false),
        numCell(r.remaining_to_fulfill_qty, false),
        textCell(BAG_REQUEST_STATUS_LABELS_AR[r.status]),
        textCell(r.notes),
      ]),
    ];
    await downloadSheet(`${prefix}_طلبات_الشنط.xlsx`, 'طلبات الشنط', rows);
    return;
  }

  if (reportKey === 'team-distribution') {
    const rows: ExcelSheetRow[] = [
      headerRow(['العضو', 'المسلَّم للعضو', 'توزيع مسجل', 'توزيع عام صافي', 'الإجمالي الموزع', 'مرتجع مؤكد', 'تالف/مفقود مؤكد', 'محجوز', 'متاح بعهدة العضو']),
      ...data.team_distribution.map((m) => [
        textCell(m.full_name),
        numCell(m.handed_over_qty, false),
        numCell(m.delivered_named_qty, false),
        numCell(m.delivered_unnamed_net_qty, false),
        numCell(m.delivered_total_qty, false),
        numCell(m.confirmed_returned_qty, false),
        numCell(m.confirmed_damage_loss_qty, false),
        numCell(m.reserved_pending_qty + m.reserved_disputed_qty, false),
        numCell(m.available_custody_qty, false),
      ]),
    ];
    await downloadSheet(`${prefix}_توزيع_الفريق.xlsx`, 'توزيع الفريق', rows);
    return;
  }

  if (reportKey === 'distribution') {
    const rows: ExcelSheetRow[] = [
      headerRow(['التاريخ', 'النوع', 'المستحق', 'الرقم القومي (مقنّع)', 'الكمية', 'المتبقي غير المرتبط', 'المنفّذ', 'المنطقة', 'تسليم إضافي', 'ملاحظات']),
      ...data.distributions.map((d) => [
        textCell(d.distribution_date),
        textCell(BAG_DISTRIBUTION_KIND_LABELS_AR[d.distribution_kind]),
        textCell(d.recipient_label),
        textCell(d.national_id_masked ?? '—'),
        numCell(d.qty, false),
        numCell(d.remaining_unnamed_qty, false),
        textCell(d.member_name),
        textCell(d.area),
        textCell(d.is_additional_delivery ? d.additional_reason ?? 'نعم' : 'لا'),
        textCell(d.notes),
      ]),
    ];
    await downloadSheet(`${prefix}_التوزيع.xlsx`, 'التوزيع', rows);
    return;
  }

  if (reportKey === 'historical') {
    const rows: ExcelSheetRow[] = [
      headerRow(['الحملة', 'النوع', 'الحالة', 'تاريخ البداية', 'التبرعات النقدية (ج.م)', 'إجمالي المصروفات (ج.م)', 'الشنط المجهزة', 'المسجل (شنطة)', 'العام (شنطة)', 'عدد المستحقين الفريد']),
      ...data.historical_comparison.map((h) => [
        textCell(h.name),
        textCell(h.campaign_type),
        textCell(h.status),
        textCell(h.start_date),
        numCell(h.cash_donations_egp),
        numCell(h.expenses_total_egp),
        numCell(h.bags_prepared, false),
        numCell(h.bags_named, false),
        numCell(h.bags_unnamed, false),
        numCell(h.unique_beneficiaries, false),
      ]),
    ];
    await downloadSheet(`${brandPrefix}_مقارنة_الحملات.xlsx`, 'مقارنة الحملات', rows);
  }
}

export async function exportBeneficiariesPiiToExcel(
  campaignName: string,
  rowsData: BeneficiaryPiiExportRow[],
  branding?: ExportBranding
): Promise<void> {
  const brandPrefix = buildBrandingExportPrefix(branding?.arabic_name);
  const rows: ExcelSheetRow[] = [
    headerRow([
      'الاسم الكامل',
      'اللقب',
      'رقم الهاتف',
      'صاحب الهاتف',
      'العنوان',
      'جهة الترشيح',
      'بيانات الأسرة',
      'الرقم القومي (مقنّع)',
      'حالة القيد',
      'عدد الشنط المستلمة',
      'حالة التسليم',
      'ملاحظات',
    ]),
    ...rowsData.map((r) => [
      textCell(r.full_name),
      textCell(r.nickname),
      textCell(r.phone),
      textCell(r.phone_owner),
      textCell(r.address),
      textCell(r.referral),
      textCell(r.family_info),
      textCell(r.national_id_masked ?? '—'),
      textCell(r.allocation_status),
      numCell(r.bags_delivered, false),
      textCell(r.delivery_status_label),
      textCell(r.notes),
    ]),
  ];
  await downloadSheet(`${brandPrefix}_${campaignName}_المستحقون_شخصي.xlsx`, 'المستحقون (مصرح)', rows);
}

export async function downloadImportTemplate(domain: ImportDomain): Promise<void> {
  if (domain === 'donations') {
    await downloadSheet('قالب_استيراد_التبرعات.xlsx', 'التبرعات', [
      headerRow(['النوع', 'التاريخ', 'المبلغ', 'اسم المتبرع', 'هاتف المتبرع', 'اسم الصنف العيني', 'الكمية', 'الوحدة', 'قيمة تقديرية', 'مرجع المصدر', 'ملاحظات']),
      [textCell('نقدي'), textCell('2026-03-01'), numCell(500), textCell('فاعل خير'), textCell(''), textCell(''), null, textCell(''), null, textCell('REF-001'), textCell('مثال — يُسجَّل بعهدة المُحصِّل')],
      [textCell('عيني'), textCell('2026-03-02'), null, textCell('متبرع تجريبي'), textCell('01000000000'), textCell('أرز أبيض'), numCell(25, false), textCell('كجم'), numCell(750), textCell('REF-002'), textCell('لا يُضاف للنقدية')],
    ]);
    return;
  }
  if (domain === 'expenses') {
    await downloadSheet('قالب_استيراد_المصروفات.xlsx', 'المصروفات', [
      headerRow(['التاريخ', 'التصنيف', 'الوصف', 'الإجمالي', 'من أموال الحملة', 'من مالي الخاص', 'المورد', 'مرجع المصدر', 'ملاحظات']),
      [textCell('2026-03-03'), textCell('مشتريات غذائية'), textCell('شراء زيت طعام'), numCell(1000), numCell(600), numCell(400), textCell('مورد تجريبي'), textCell('INV-001'), textCell('مثال دفع مختلط')],
    ]);
    return;
  }
  if (domain === 'beneficiaries') {
    await downloadSheet('قالب_استيراد_المستحقين.xlsx', 'المستحقون', [
      headerRow(['الاسم الكامل', 'اللقب', 'الهاتف', 'صاحب الهاتف', 'العنوان', 'الرقم القومي', 'حالة التسليم', 'مرجع المصدر', 'ملاحظات']),
      [textCell('أحمد محمد علي'), textCell(''), textCell('01012345678'), textCell('نفس الشخص'), textCell('المختلط - المنصورة'), textCell(''), textCell(''), textCell('OLD-01'), textCell('ترك حالة التسليم فارغة يحفظها كـ غير محدد')],
    ]);
    return;
  }
  await downloadSheet('قالب_استيراد_طلبات_الشنط.xlsx', 'طلبات الشنط', [
    headerRow(['التاريخ', 'الكمية المطلوبة', 'ملاحظات / أسماء استرشادية', 'مرجع المصدر']),
    [textCell('2026-03-05'), numCell(15, false), textCell('منطقة شرق المختلط'), textCell('REQ-01')],
  ]);
}
