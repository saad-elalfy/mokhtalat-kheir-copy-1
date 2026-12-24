import { normalizeDigits } from './normalize';

/**
 * Beneficiary & private national ID helpers (MOD-06 / T017–T020 / BR-024 / BR-025).
 * - Converts Arabic-Indic & Eastern-Arabic digits to Western digits before matching.
 * - Masks national IDs strictly for UI lists/logs (last 4 digits visible only).
 * - Validates optional ID image uploads (JPEG/PNG/WebP, max 5 MB).
 */

export const MAX_ID_IMAGE_BYTES = 5 * 1024 * 1024;
export const ALLOWED_ID_IMAGE_TYPES = ['image/jpeg', 'image/png', 'image/webp'] as const;

export function normalizeNationalId(raw: string | null | undefined): string {
  if (!raw) return '';
  return normalizeDigits(raw).replace(/[^0-9]/g, '');
}

export function isValidEgyptianNationalId(raw: string | null | undefined): boolean {
  const normalized = normalizeNationalId(raw);
  if (!normalized) return true; // Optional field
  return /^[0-9]{14}$/.test(normalized);
}

export function maskNationalId(raw: string | null | undefined): string {
  const normalized = normalizeNationalId(raw);
  if (!normalized) return 'غير مسجل';
  if (normalized.length <= 4) return '•'.repeat(normalized.length);
  return `${'•'.repeat(Math.max(normalized.length - 4, 6))}${normalized.slice(-4)}`;
}

export function normalizeArabicMatchText(raw: string | null | undefined): string {
  if (!raw) return '';
  return normalizeDigits(raw)
    .replace(/[أإآ]/g, 'ا')
    .replace(/ة/g, 'ه')
    .replace(/ى/g, 'ي')
    .replace(/[ـًٌٍَُِّْ]/g, '')
    .replace(/\s+/g, ' ')
    .trim()
    .toLowerCase();
}

export function validateIdImageMeta(file: { type: string; size: number }): string | null {
  if (!ALLOWED_ID_IMAGE_TYPES.includes(file.type as (typeof ALLOWED_ID_IMAGE_TYPES)[number])) {
    return 'نوع الصورة غير مدعوم. المسموح: JPG أو PNG أو WebP.';
  }
  if (file.size <= 0) {
    return 'ملف الصورة فارغ.';
  }
  if (file.size > MAX_ID_IMAGE_BYTES) {
    return 'حجم صورة البطاقة يتجاوز الحد الأقصى (5 ميجابايت).';
  }
  return null;
}

export async function computeFileSha256Hex(file: Blob): Promise<string | null> {
  try {
    if (typeof crypto === 'undefined' || !crypto.subtle) return null;
    const buffer = await file.arrayBuffer();
    const digest = await crypto.subtle.digest('SHA-256', buffer);
    return Array.from(new Uint8Array(digest))
      .map((b) => b.toString(16).padStart(2, '0'))
      .join('');
  } catch {
    return null;
  }
}

export function idImageExtensionForMime(mimeType: string): 'jpg' | 'png' | 'webp' {
  if (mimeType === 'image/png') return 'png';
  if (mimeType === 'image/webp') return 'webp';
  return 'jpg';
}

export function canClientOfferIdView(
  isSystemAdmin: boolean,
  isCampaignAdmin: boolean,
  role: string | null,
  grantIdView: boolean | undefined
): boolean {
  if (isSystemAdmin || isCampaignAdmin) return true;
  return role === 'supervisor' && grantIdView === true;
}

export function canClientOfferCrossCampaignHistory(
  isSystemAdmin: boolean,
  isCampaignAdmin: boolean,
  role: string | null,
  grantCrossCampaign: boolean | undefined
): boolean {
  if (isSystemAdmin || isCampaignAdmin) return true;
  return role === 'supervisor' && grantCrossCampaign === true;
}
