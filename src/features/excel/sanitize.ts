/**
 * Pure Excel safety, OQ-34 normalization, summary exclusion, duplicate match-key,
 * and SHA-256 helpers (shared across browser runtime & Node unit tests).
 */
import { normalizeDigits, roundHalfUp2 } from '../../lib/normalize.ts';

/**
 * Neutralizes spreadsheet formula-injection payloads (OWASP CSV/Excel injection)
 * on untrusted text cells starting with =, +, -, @, \t, or \r.
 */
export function neutralizeExcelCell(value: string | null | undefined): string {
  if (value === null || value === undefined) return '';
  const str = String(value);
  if (str.length === 0) return '';
  if (/^[=+\-@\t\r]/.test(str)) {
    return `'${str}`;
  }
  return str;
}

/**
 * Arabic/Latin normalization for OQ-34 duplicate matching (display text stays untouched).
 */
export function normalizeArabicMatchKey(input: string | null | undefined): string {
  if (!input) return '';
  return normalizeDigits(String(input))
    .replace(/\u0640/g, '') // tatweel
    .replace(/[\u064B-\u065F\u0670]/g, '') // diacritics
    .replace(/[أإآ]/g, 'ا')
    .replace(/ة/g, 'ه')
    .replace(/ى/g, 'ي')
    .replace(/\s+/g, ' ')
    .trim()
    .toLowerCase();
}

/**
 * Parses money/quantity cell text (strips currency labels, commas, Arabic digits).
 */
export function parseExcelNumber(raw: unknown): string | null {
  if (raw === null || raw === undefined) return null;
  if (typeof raw === 'number') {
    if (!Number.isFinite(raw)) return null;
    return String(raw);
  }
  const cleaned = normalizeDigits(String(raw))
    .replace(/ج\.?\s*م/gi, '')
    .replace(/egp/gi, '')
    .replace(/[,٬\s]/g, '')
    .replace(/٫/g, '.')
    .trim();
  if (!cleaned) return null;
  if (!/^-?\d+(\.\d+)?$/.test(cleaned)) return null;
  return cleaned;
}

export function parseExcelMoney2(raw: unknown): string | null {
  const numStr = parseExcelNumber(raw);
  if (numStr === null) return null;
  return roundHalfUp2(numStr);
}

/**
 * Parses Excel dates (Date instance, ISO YYYY-MM-DD, DD/MM/YYYY, or serial number).
 */
export function parseExcelDate(raw: unknown): string | null {
  if (raw === null || raw === undefined) return null;
  if (raw instanceof Date && !Number.isNaN(raw.getTime())) {
    const y = raw.getUTCFullYear();
    const m = String(raw.getUTCMonth() + 1).padStart(2, '0');
    const d = String(raw.getUTCDate()).padStart(2, '0');
    return `${y}-${m}-${d}`;
  }
  if (typeof raw === 'number' && Number.isFinite(raw) && raw > 20000 && raw < 80000) {
    // Excel epoch (1899-12-30 UTC)
    const utcMs = Date.UTC(1899, 11, 30) + Math.round(raw) * 86400000;
    const dt = new Date(utcMs);
    const y = dt.getUTCFullYear();
    const m = String(dt.getUTCMonth() + 1).padStart(2, '0');
    const d = String(dt.getUTCDate()).padStart(2, '0');
    return `${y}-${m}-${d}`;
  }
  const str = normalizeDigits(String(raw)).trim();
  if (!str) return null;
  const isoMatch = /^(\d{4})[-/](\d{1,2})[-/](\d{1,2})$/.exec(str);
  if (isoMatch) {
    const y = Number(isoMatch[1]);
    const m = Number(isoMatch[2]);
    const d = Number(isoMatch[3]);
    if (m >= 1 && m <= 12 && d >= 1 && d <= 31) {
      return `${String(y).padStart(4, '0')}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
    }
    return null;
  }
  const dmyMatch = /^(\d{1,2})[-/](\d{1,2})[-/](\d{4})$/.exec(str);
  if (dmyMatch) {
    const d = Number(dmyMatch[1]);
    const m = Number(dmyMatch[2]);
    const y = Number(dmyMatch[3]);
    if (m >= 1 && m <= 12 && d >= 1 && d <= 31) {
      return `${String(y).padStart(4, '0')}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
    }
  }
  return null;
}

const SUMMARY_KEYWORDS = [
  'الاجمالي',
  'إجمالي',
  'المجموع',
  'مجموع',
  'اجمالي',
  'صافي',
  'subtotal',
  'grand total',
  'total',
];

/**
 * Detects summary/subtotal/total rows inside historical spreadsheets (OQ-23 / OQ-34).
 */
export function isSummarySpreadsheetRow(cells: unknown[]): boolean {
  const nonEmpty = cells.map((c) => (c === null || c === undefined ? '' : String(c).trim())).filter(Boolean);
  if (nonEmpty.length === 0) return false;
  for (const raw of nonEmpty) {
    const norm = normalizeArabicMatchKey(raw);
    if (SUMMARY_KEYWORDS.some((kw) => norm === normalizeArabicMatchKey(kw) || norm.startsWith(`${normalizeArabicMatchKey(kw)} `))) {
      return true;
    }
  }
  return false;
}

/**
 * Blank historical delivery statuses MUST map strictly to 'غير محدد' (never non-delivery).
 */
export function normalizeHistoricalDeliveryStatus(raw: unknown): string {
  const txt = raw === null || raw === undefined ? '' : String(raw).trim();
  return txt.length === 0 ? 'غير محدد' : txt;
}

export function buildDonationMatchKey(parts: {
  date: string;
  amountOrQty: string;
  donorOrItem: string;
  sourceRef?: string;
}): string {
  return [
    'don',
    parts.date,
    parts.amountOrQty,
    normalizeArabicMatchKey(parts.donorOrItem),
    normalizeArabicMatchKey(parts.sourceRef),
  ].join('|');
}

export function buildExpenseMatchKey(parts: {
  date: string;
  totalEgp: string;
  description: string;
  sourceRef?: string;
}): string {
  return [
    'exp',
    parts.date,
    parts.totalEgp,
    normalizeArabicMatchKey(parts.description),
    normalizeArabicMatchKey(parts.sourceRef),
  ].join('|');
}

export function buildBeneficiaryMatchKey(parts: {
  fullName: string;
  phone?: string;
  address?: string;
  nationalId?: string;
}): string {
  const nid = parts.nationalId ? normalizeDigits(parts.nationalId).replace(/\D/g, '') : '';
  if (nid) return `ben|nid|${nid}`;
  const phone = parts.phone ? normalizeDigits(parts.phone).replace(/\D/g, '') : '';
  return [
    'ben',
    normalizeArabicMatchKey(parts.fullName),
    phone,
    normalizeArabicMatchKey(parts.address),
  ].join('|');
}

export function buildBagRequestMatchKey(parts: {
  date: string;
  qty: string;
  notes?: string;
}): string {
  return ['bag', parts.date, parts.qty, normalizeArabicMatchKey(parts.notes)].join('|');
}

/**
 * Computes SHA-256 hex digest of an uploaded Excel file (Web Crypto API).
 */
export async function sha256Hex(buffer: ArrayBuffer): Promise<string> {
  const hashBuffer = await globalThis.crypto.subtle.digest('SHA-256', buffer);
  return Array.from(new Uint8Array(hashBuffer))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}
