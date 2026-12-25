/**
 * Client-side `.xlsx` parser & OQ-34 staging payload builder (T031).
 * Uses `read-excel-file/browser` (v9.3.32, MIT, updated Dec 2026 — Web Worker parsing, zero legacy xlsx CVEs).
 */
import readXlsxFile from 'read-excel-file/browser';
import type { ImportDomain, ImportRowType } from '../../types/domain';
import { addEgp, compareEgp, parseEgpToCents } from '../../lib/money';
import { normalizeDigits } from '../../lib/normalize';
import {
  buildBagRequestMatchKey,
  buildBeneficiaryMatchKey,
  buildDonationMatchKey,
  buildExpenseMatchKey,
  isSummarySpreadsheetRow,
  normalizeArabicMatchKey,
  normalizeHistoricalDeliveryStatus,
  parseExcelDate,
  parseExcelMoney2,
  parseExcelNumber,
  sha256Hex,
} from './sanitize';

export interface ParsedWorkbookSheet {
  name: string;
  headers: string[];
  rows: unknown[][];
}

export interface ParsedWorkbook {
  fileName: string;
  fileHash: string;
  sheets: ParsedWorkbookSheet[];
}

export interface ImportFieldDef {
  key: string;
  label: string;
  required?: boolean;
  aliases: string[];
}

export const IMPORT_FIELDS_BY_DOMAIN: Record<ImportDomain, ImportFieldDef[]> = {
  donations: [
    { key: 'donation_kind', label: 'النوع (نقدي / عيني)', aliases: ['النوع', 'نوع التبرع', 'kind', 'type'] },
    { key: 'donation_date', label: 'التاريخ', required: true, aliases: ['التاريخ', 'تاريخ', 'date'] },
    { key: 'amount_egp', label: 'المبلغ (للنقدي)', aliases: ['المبلغ', 'مبلغ', 'amount', 'egp'] },
    { key: 'donor_name', label: 'اسم المتبرع', aliases: ['اسم المتبرع', 'المتبرع', 'donor'] },
    { key: 'donor_phone', label: 'هاتف المتبرع', aliases: ['هاتف المتبرع', 'هاتف', 'phone'] },
    { key: 'item_name', label: 'اسم الصنف (للعيني)', aliases: ['اسم الصنف', 'الصنف', 'item'] },
    { key: 'quantity', label: 'الكمية (للعيني)', aliases: ['الكمية', 'كمية', 'qty', 'quantity'] },
    { key: 'unit_of_measure', label: 'الوحدة (للعيني)', aliases: ['الوحدة', 'وحدة', 'unit'] },
    { key: 'estimated_value_egp', label: 'قيمة تقديرية (غير نقدية)', aliases: ['قيمة تقديرية', 'التقديرية', 'estimated'] },
    { key: 'source_reference', label: 'مرجع المصدر', aliases: ['مرجع المصدر', 'المرجع', 'ref', 'source'] },
    { key: 'notes', label: 'ملاحظات', aliases: ['ملاحظات', 'notes'] },
  ],
  expenses: [
    { key: 'expense_date', label: 'التاريخ', required: true, aliases: ['التاريخ', 'تاريخ', 'date'] },
    { key: 'category', label: 'التصنيف', aliases: ['التصنيف', 'البند', 'category'] },
    { key: 'description', label: 'الوصف', required: true, aliases: ['الوصف', 'البيان', 'description'] },
    { key: 'total_egp', label: 'الإجمالي', required: true, aliases: ['الاجمالي', 'الإجمالي', 'المبلغ', 'total', 'amount'] },
    { key: 'campaign_funded_egp', label: 'من أموال الحملة', aliases: ['من اموال الحملة', 'من أموال الحملة', 'الحملة', 'campaign'] },
    { key: 'personal_funded_egp', label: 'من مالي الخاص', aliases: ['من مالي الخاص', 'شخصي', 'personal'] },
    { key: 'supplier_name', label: 'المورد', aliases: ['المورد', 'supplier'] },
    { key: 'source_reference', label: 'مرجع المصدر', aliases: ['مرجع المصدر', 'المرجع', 'ref'] },
    { key: 'notes', label: 'ملاحظات', aliases: ['ملاحظات', 'notes'] },
  ],
  beneficiaries: [
    { key: 'full_name', label: 'الاسم الكامل', required: true, aliases: ['الاسم الكامل', 'الاسم', 'name', 'full name'] },
    { key: 'nickname', label: 'اللقب', aliases: ['اللقب', 'nickname'] },
    { key: 'phone', label: 'الهاتف', aliases: ['الهاتف', 'رقم الهاتف', 'موبايل', 'phone'] },
    { key: 'phone_owner', label: 'صاحب الهاتف', aliases: ['صاحب الهاتف', 'phone owner'] },
    { key: 'address', label: 'العنوان', aliases: ['العنوان', 'address'] },
    { key: 'national_id', label: 'الرقم القومي', aliases: ['الرقم القومي', 'بطاقة', 'national id', 'id'] },
    { key: 'delivery_status', label: 'حالة التسليم', aliases: ['حالة التسليم', 'التسليم', 'status', 'delivery'] },
    { key: 'source_reference', label: 'مرجع المصدر', aliases: ['مرجع المصدر', 'المرجع', 'ref'] },
    { key: 'notes', label: 'ملاحظات', aliases: ['ملاحظات', 'notes'] },
  ],
  bag_requests: [
    { key: 'request_date', label: 'التاريخ', required: true, aliases: ['التاريخ', 'تاريخ', 'date'] },
    { key: 'requested_qty', label: 'الكمية المطلوبة', required: true, aliases: ['الكمية المطلوبة', 'الكمية', 'عدد الشنط', 'qty', 'quantity'] },
    { key: 'beneficiary_hints', label: 'ملاحظات / أسماء استرشادية', aliases: ['اسماء استرشادية', 'ملاحظات / أسماء', 'hints', 'beneficiaries'] },
    { key: 'source_reference', label: 'مرجع المصدر', aliases: ['مرجع المصدر', 'المرجع', 'ref'] },
    { key: 'notes', label: 'ملاحظات', aliases: ['ملاحظات', 'notes'] },
  ],
};

const MAX_FILE_BYTES = 5 * 1024 * 1024; // 5 MB safety limit
const MAX_ROWS = 2000;

export async function parseExcelUpload(file: File): Promise<ParsedWorkbook> {
  if (!file.name.toLowerCase().endsWith('.xlsx')) {
    throw new Error('يرجى رفع ملف بصيغة .xlsx فقط.');
  }
  if (file.size === 0) {
    throw new Error('الملف المرفوع فارغ.');
  }
  if (file.size > MAX_FILE_BYTES) {
    throw new Error('حجم الملف يتجاوز الحد الأقصى المسموح به (5 ميجابايت).');
  }

  const buffer = await file.arrayBuffer();
  const fileHash = await sha256Hex(buffer);

  // read-excel-file v9 returns array of { sheet, data }
  const rawSheets = (await readXlsxFile(file)) as Array<{ sheet: string; data: unknown[][] }>;
  const sheets: ParsedWorkbookSheet[] = rawSheets
    .map((s) => {
      const nonEmptyRows = (s.data ?? []).filter((r) =>
        Array.isArray(r) && r.some((cell) => cell !== null && cell !== undefined && String(cell).trim() !== '')
      );
      if (nonEmptyRows.length === 0) return null;
      const headers = nonEmptyRows[0].map((c, idx) => {
        const label = c === null || c === undefined ? '' : String(c).trim();
        return label || `عمود ${idx + 1}`;
      });
      return {
        name: s.sheet,
        headers,
        rows: nonEmptyRows.slice(1, MAX_ROWS + 1),
      };
    })
    .filter((s): s is ParsedWorkbookSheet => s !== null);

  if (sheets.length === 0) {
    throw new Error('لم يتم العثور على بيانات صالحة داخل ملف Excel.');
  }

  return { fileName: file.name, fileHash, sheets };
}

export function suggestColumnMapping(domain: ImportDomain, headers: string[]): Record<string, number | null> {
  const mapping: Record<string, number | null> = {};
  const normHeaders = headers.map((h) => normalizeArabicMatchKey(h));
  for (const field of IMPORT_FIELDS_BY_DOMAIN[domain]) {
    const idx = normHeaders.findIndex((h) =>
      field.aliases.some((alias) => {
        const normAlias = normalizeArabicMatchKey(alias);
        return h === normAlias || h.includes(normAlias);
      })
    );
    mapping[field.key] = idx >= 0 ? idx : null;
  }
  return mapping;
}

export interface StagedRowCandidate {
  row_number: number;
  row_type: ImportRowType;
  match_key: string | null;
  normalized_payload: Record<string, unknown>;
  raw_payload: Record<string, unknown>;
  validation_errors: string[];
}

export function buildStagedRows(
  domain: ImportDomain,
  sheet: ParsedWorkbookSheet,
  mapping: Record<string, number | null>,
  defaultUserId: string
): StagedRowCandidate[] {
  const getCell = (row: unknown[], key: string): unknown => {
    const idx = mapping[key];
    if (idx === null || idx === undefined || idx < 0) return undefined;
    return row[idx];
  };

  const results: StagedRowCandidate[] = [];

  for (let i = 0; i < sheet.rows.length; i += 1) {
    const row = sheet.rows[i];
    const rowNumber = i + 2; // Excel row index (1-based header + data)
    const rawPayload: Record<string, unknown> = {};
    sheet.headers.forEach((h, idx) => {
      const val = row[idx];
      rawPayload[h] = val instanceof Date ? val.toISOString().slice(0, 10) : val ?? '';
    });

    if (isSummarySpreadsheetRow(row)) {
      results.push({
        row_number: rowNumber,
        row_type: 'summary',
        match_key: null,
        normalized_payload: {},
        raw_payload: rawPayload,
        validation_errors: ['تم استبعاد صف إجمالي / مجموع تلقائياً'],
      });
      continue;
    }

    const errors: string[] = [];
    const norm: Record<string, unknown> = {};
    let matchKey: string | null = null;

    if (domain === 'donations') {
      const rawKind = normalizeArabicMatchKey(String(getCell(row, 'donation_kind') ?? ''));
      const hasItem = String(getCell(row, 'item_name') ?? '').trim().length > 0;
      const isInKind = rawKind.includes('عين') || rawKind.includes('kind') || (!rawKind && hasItem);
      const donationKind = isInKind ? 'in_kind' : 'cash';
      const dateIso = parseExcelDate(getCell(row, 'donation_date'));
      if (!dateIso) errors.push('تاريخ غير صالح أو مفقود');

      const donorName = String(getCell(row, 'donor_name') ?? '').trim();
      const sourceRef = String(getCell(row, 'source_reference') ?? '').trim();

      norm.donation_kind = donationKind;
      norm.donation_date = dateIso;
      norm.collector_user_id = defaultUserId;
      norm.is_anonymous = donorName.length === 0 || donorName.includes('فاعل خير');
      norm.donor_name = donorName || null;
      norm.donor_phone = String(getCell(row, 'donor_phone') ?? '').trim() || null;
      norm.source_reference = sourceRef || null;
      norm.notes = String(getCell(row, 'notes') ?? '').trim() || null;

      if (donationKind === 'cash') {
        const amt = parseExcelMoney2(getCell(row, 'amount_egp'));
        if (!amt || (parseEgpToCents(amt) ?? 0n) <= 0n) {
          errors.push('مبلغ التبرع النقدي يجب أن يكون أكبر من صفر');
        }
        norm.amount_egp = amt;
        if (dateIso && amt) {
          matchKey = buildDonationMatchKey({ date: dateIso, amountOrQty: amt, donorOrItem: donorName, sourceRef });
        }
      } else {
        const item = String(getCell(row, 'item_name') ?? '').trim();
        const qty = parseExcelNumber(getCell(row, 'quantity'));
        const unit = String(getCell(row, 'unit_of_measure') ?? '').trim();
        const est = parseExcelMoney2(getCell(row, 'estimated_value_egp'));
        if (item.length < 2) errors.push('اسم الصنف العيني مطلوب');
        if (!qty || Number(qty) <= 0) errors.push('كمية الصنف العيني غير صالحة');
        if (!unit) errors.push('وحدة القياس مطلوبة');
        norm.item_name = item;
        norm.quantity = qty;
        norm.unit_of_measure = unit;
        norm.estimated_value_egp = est;
        if (dateIso && qty) {
          matchKey = buildDonationMatchKey({ date: dateIso, amountOrQty: qty, donorOrItem: item, sourceRef });
        }
      }
    } else if (domain === 'expenses') {
      const dateIso = parseExcelDate(getCell(row, 'expense_date'));
      const desc = String(getCell(row, 'description') ?? '').trim();
      const cat = String(getCell(row, 'category') ?? '').trim() || 'مشتريات مستوردة';
      const total = parseExcelMoney2(getCell(row, 'total_egp'));
      let camp = parseExcelMoney2(getCell(row, 'campaign_funded_egp'));
      let pers = parseExcelMoney2(getCell(row, 'personal_funded_egp'));
      const sourceRef = String(getCell(row, 'source_reference') ?? '').trim();

      if (!dateIso) errors.push('تاريخ غير صالح أو مفقود');
      if (desc.length < 2) errors.push('وصف المصروف مطلوب');
      if (!total || (parseEgpToCents(total) ?? 0n) <= 0n) {
        errors.push('إجمالي المصروف يجب أن يكون أكبر من صفر');
      }
      let campVal: string;
      let persVal: string;
      if (total && camp === null && pers === null) {
        // Default safely to campaign-funded only if neither split column is provided
        campVal = total;
        persVal = '0.00';
      } else {
        campVal = camp ?? '0.00';
        persVal = pers ?? '0.00';
      }
      if (total) {
        const sumSplit = addEgp(campVal, persVal);
        if (!sumSplit || compareEgp(sumSplit, total) !== 0) {
          errors.push('مجموع (أموال الحملة + مالي الخاص) لا يساوي الإجمالي');
        }
      }

      norm.expense_date = dateIso;
      norm.category = cat;
      norm.description = desc;
      norm.purchaser_user_id = defaultUserId;
      norm.total_egp = total;
      norm.campaign_funded_egp = campVal;
      norm.personal_funded_egp = persVal;
      norm.payment_custodian_kind = (parseEgpToCents(campVal) ?? 0n) > 0n ? 'member' : null;
      norm.payment_custodian_user_id = (parseEgpToCents(campVal) ?? 0n) > 0n ? defaultUserId : null;
      norm.supplier_name = String(getCell(row, 'supplier_name') ?? '').trim() || null;
      norm.source_reference = sourceRef || null;
      norm.notes = String(getCell(row, 'notes') ?? '').trim() || null;

      if (dateIso && total && desc) {
        matchKey = buildExpenseMatchKey({ date: dateIso, totalEgp: total, description: desc, sourceRef });
      }
    } else if (domain === 'beneficiaries') {
      const fullName = String(getCell(row, 'full_name') ?? '').trim();
      const phone = String(getCell(row, 'phone') ?? '').trim();
      const address = String(getCell(row, 'address') ?? '').trim();
      const nidRaw = String(getCell(row, 'national_id') ?? '').trim();
      const nidDigits = nidRaw ? normalizeDigits(nidRaw).replace(/\D/g, '') : '';
      const deliveryStatus = normalizeHistoricalDeliveryStatus(getCell(row, 'delivery_status'));

      if (fullName.length < 2) errors.push('الاسم الكامل للمستحق مطلوب');
      if (nidDigits && nidDigits.length !== 14) errors.push('الرقم القومي يجب أن يتكون من 14 رقماً عند إدخاله');

      norm.full_name = fullName;
      norm.nickname = String(getCell(row, 'nickname') ?? '').trim() || null;
      norm.phone = phone || null;
      norm.phone_owner = String(getCell(row, 'phone_owner') ?? '').trim() || null;
      norm.address = address || null;
      norm.national_id = nidDigits || null;
      norm.delivery_status = deliveryStatus;
      norm.source_reference = String(getCell(row, 'source_reference') ?? '').trim() || null;
      norm.notes = String(getCell(row, 'notes') ?? '').trim() || null;

      if (fullName.length >= 2) {
        matchKey = buildBeneficiaryMatchKey({ fullName, phone, address, nationalId: nidDigits });
      }
    } else if (domain === 'bag_requests') {
      const dateIso = parseExcelDate(getCell(row, 'request_date'));
      const qtyStr = parseExcelNumber(getCell(row, 'requested_qty'));
      const qtyInt = qtyStr ? Math.floor(Number(qtyStr)) : 0;
      const notes = String(getCell(row, 'notes') ?? '').trim();

      if (!dateIso) errors.push('تاريخ الطلب غير صالح أو مفقود');
      if (!Number.isInteger(qtyInt) || qtyInt <= 0) errors.push('الكمية المطلوبة يجب أن تكون عدداً صحيحاً موجباً');

      norm.request_date = dateIso;
      norm.requested_qty = qtyInt;
      norm.requester_user_id = defaultUserId;
      norm.beneficiary_hints = String(getCell(row, 'beneficiary_hints') ?? '').trim() || null;
      norm.source_reference = String(getCell(row, 'source_reference') ?? '').trim() || null;
      norm.notes = notes || null;

      if (dateIso && qtyInt > 0) {
        matchKey = buildBagRequestMatchKey({ date: dateIso, qty: String(qtyInt), notes });
      }
    }

    results.push({
      row_number: rowNumber,
      row_type: errors.length > 0 ? 'invalid' : 'data',
      match_key: matchKey,
      normalized_payload: norm,
      raw_payload: rawPayload,
      validation_errors: errors,
    });
  }

  return results;
}
