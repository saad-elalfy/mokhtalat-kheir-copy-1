/**
 * Normalization, exact decimal formatting & Africa/Cairo date helpers (T002, XCT-03).
 * - Converts Arabic-Indic (٠-٩) and Eastern-Arabic (۰-۹) digits to Western (0-9).
 * - Preserves empty strings on editable numeric inputs (never initializes with 0 — P03/NFR-004).
 * - Formats EGP monetary values with ROUND_HALF_UP to 2 decimal places using integer/string math
 *   to avoid binary floating-point drift (P04/NFR-016).
 */

const ARABIC_INDIC_MAP: Record<string, string> = {
  '٠': '0',
  '١': '1',
  '٢': '2',
  '٣': '3',
  '٤': '4',
  '٥': '5',
  '٦': '6',
  '٧': '7',
  '٨': '8',
  '٩': '9',
  '۰': '0',
  '۱': '1',
  '۲': '2',
  '۳': '3',
  '۴': '4',
  '۵': '5',
  '۶': '6',
  '۷': '7',
  '۸': '8',
  '۹': '9',
  '٫': '.',
  '٬': '',
};

export function normalizeDigits(input: string): string {
  return input.replace(/[٠-٩۰-۹٫٬]/g, (char) => ARABIC_INDIC_MAP[char] ?? char);
}

/**
 * Sanitizes an editable decimal input while keeping empty string untouched (never "0").
 * Allows optional single decimal separator (`.` or Arabic `٫` normalized to `.`).
 */
export function sanitizeDecimalInput(raw: string): string {
  const normalized = normalizeDigits(raw).replace(/,/g, '').replace(/\s+/g, '');
  if (normalized === '') return '';
  const cleaned = normalized.replace(/[^0-9.]/g, '');
  const firstDot = cleaned.indexOf('.');
  if (firstDot === -1) return cleaned;
  return cleaned.slice(0, firstDot + 1) + cleaned.slice(firstDot + 1).replace(/\./g, '');
}

/**
 * Exact ROUND_HALF_UP to 2 decimal places without floating-point arithmetic.
 * Returns normalized string (e.g. "10.01") or null if invalid.
 */
export function roundHalfUp2(raw: string | number): string | null {
  const text = normalizeDigits(String(raw)).trim().replace(/,/g, '');
  if (!text) return null;
  const match = text.match(/^(-)?(\d+)(?:\.(\d+))?$/);
  if (!match) return null;

  const sign = match[1] ? '-' : '';
  const intPart = match[2].replace(/^0+(?=\d)/, '') || '0';
  const fracPart = match[3] ?? '';

  const paddedFrac = (fracPart + '000').slice(0, 3);
  const keepFrac = paddedFrac.slice(0, 2);
  const thirdDigit = Number(paddedFrac[2]);

  let cents = BigInt(intPart) * 100n + BigInt(keepFrac);
  if (thirdDigit >= 5) {
    cents += 1n;
  }

  const outInt = cents / 100n;
  const outFrac = (cents % 100n).toString().padStart(2, '0');
  const finalSign = cents === 0n ? '' : sign;
  return `${finalSign}${outInt.toString()}.${outFrac}`;
}

export function formatEgp(amount: string | number): string {
  const rounded = roundHalfUp2(amount);
  if (rounded === null) return '—';
  const [intStr, fracStr] = rounded.replace('-', '').split('.');
  const neg = rounded.startsWith('-') ? '-' : '';
  const withCommas = intStr.replace(/\B(?=(\d{3})+(?!\d))/g, ',');
  return `${neg}${withCommas}.${fracStr} ج.م`;
}

export function formatCairoDateTime(isoUtc: string | null | undefined): string {
  if (!isoUtc) return '—';
  const date = new Date(isoUtc);
  if (Number.isNaN(date.getTime())) return '—';
  try {
    return new Intl.DateTimeFormat('ar-EG-u-nu-latn', {
      timeZone: 'Africa/Cairo',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
      hour12: true,
    }).format(date);
  } catch {
    return isoUtc;
  }
}

export function formatCairoDate(isoDate: string | null | undefined): string {
  if (!isoDate) return '—';
  const date = new Date(isoDate.length === 10 ? `${isoDate}T12:00:00Z` : isoDate);
  if (Number.isNaN(date.getTime())) return '—';
  try {
    return new Intl.DateTimeFormat('ar-EG-u-nu-latn', {
      timeZone: 'Africa/Cairo',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
    }).format(date);
  } catch {
    return isoDate;
  }
}

export function todayInCairoIso(): string {
  try {
    const parts = new Intl.DateTimeFormat('en-CA', {
      timeZone: 'Africa/Cairo',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
    }).formatToParts(new Date());
    const y = parts.find((p) => p.type === 'year')?.value;
    const m = parts.find((p) => p.type === 'month')?.value;
    const d = parts.find((p) => p.type === 'day')?.value;
    if (y && m && d) return `${y}-${m}-${d}`;
  } catch {
    // Fallback below
  }
  return new Date().toISOString().slice(0, 10);
}
