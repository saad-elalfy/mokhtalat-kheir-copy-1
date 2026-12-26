/**
 * Centralized application branding defaults, types, and validation helpers.
 * Single source of truth used by BrandingProvider, AppSettingsSection,
 * LoginPage, AppShell, Dashboard, Printable Reports, Excel exports, and tests.
 */

export interface AppBrandingPublic {
  arabic_name: string;
  english_name: string;
  tagline: string | null;
  logo_url: string | null;
  updated_at: string | null;
}

export interface AppBrandingAdmin extends AppBrandingPublic {
  logo_storage_path: string | null;
  logo_mime_type: string | null;
  logo_size_bytes: number | null;
  updated_by: string | null;
}

export const DEFAULT_APP_BRANDING: AppBrandingPublic = {
  arabic_name: 'خير المختلط',
  english_name: 'Mokhtalat Kheir',
  tagline: 'خيرنا في لمّتنا',
  logo_url: null,
  updated_at: null,
};

export const BRANDING_MAX_LOGO_BYTES = 2 * 1024 * 1024; // 2 MB

export const BRANDING_ALLOWED_MIME_TYPES = [
  'image/png',
  'image/jpeg',
  'image/webp',
] as const;

export const BRANDING_ACCEPT_ATTR = 'image/png,image/jpeg,image/webp';

export const BRANDING_NAME_MIN = 2;
export const BRANDING_NAME_MAX = 80;
export const BRANDING_TAGLINE_MAX = 120;

export function normalizeBrandingMime(raw: string | null | undefined): string {
  const lower = String(raw ?? '').split(';')[0].trim().toLowerCase();
  if (lower === 'image/jpg' || lower === 'image/pjpeg') return 'image/jpeg';
  if (lower === 'image/x-png') return 'image/png';
  return lower;
}

/**
 * Only permit safe image URLs:
 * - Persisted URLs must be HTTPS without `.svg` extension.
 * - Local draft preview URLs (`blob:`) are only allowed when explicitly enabled.
 */
export function isSafeLogoUrl(url: string | null | undefined, allowBlob = false): boolean {
  if (!url) return false;
  const trimmed = url.trim();
  if (!trimmed) return false;
  if (allowBlob && trimmed.startsWith('blob:')) return true;
  if (!trimmed.startsWith('https://')) return false;
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== 'https:') return false;
    if (/\.svgz?$/i.test(parsed.pathname)) return false;
    return true;
  } catch {
    return false;
  }
}

export function validateBrandingLogoFile(file: {
  name?: string | null;
  type?: string | null;
  size: number;
}): { ok: true } | { ok: false; error: string } {
  const name = String(file.name ?? '').trim().toLowerCase();
  const mime = normalizeBrandingMime(file.type);

  if (mime.includes('svg') || name.endsWith('.svg') || name.endsWith('.svgz')) {
    return {
      ok: false,
      error: 'ملفات SVG غير مسموح بها لأسباب أمنية. يرجى اختيار صورة PNG أو JPG أو WebP.',
    };
  }

  if (file.size <= 0) {
    return { ok: false, error: 'ملف الصورة المختار فارغ.' };
  }

  if (file.size > BRANDING_MAX_LOGO_BYTES) {
    return { ok: false, error: 'حجم الشعار يتجاوز الحد الأقصى المسموح به (2 ميجابايت).' };
  }

  const allowedExt = /\.(png|jpe?g|webp)$/i.test(name);
  const allowedMime = (BRANDING_ALLOWED_MIME_TYPES as readonly string[]).includes(mime);

  if (!allowedMime && !allowedExt) {
    return {
      ok: false,
      error: 'صيغة الملف غير مدعومة. الصيغ المسموح بها فقط: PNG أو JPG أو WebP.',
    };
  }

  if (mime !== '' && !allowedMime) {
    return {
      ok: false,
      error: 'نوع الملف غير مدعوم. الصيغ المسموح بها فقط: PNG أو JPG أو WebP.',
    };
  }

  return { ok: true };
}

export function validateBrandingTextInput(input: {
  arabicName: string;
  englishName: string;
  tagline: string;
}):
  | {
      ok: true;
      data: { arabic_name: string; english_name: string; tagline: string | null };
    }
  | {
      ok: false;
      errors: { arabic_name?: string; english_name?: string; tagline?: string };
    } {
  const arabic = input.arabicName.trim();
  const english = input.englishName.trim();
  const tagline = input.tagline.trim();
  const errors: { arabic_name?: string; english_name?: string; tagline?: string } = {};

  if (arabic.length < BRANDING_NAME_MIN || arabic.length > BRANDING_NAME_MAX) {
    errors.arabic_name = `اسم التطبيق بالعربية يجب أن يكون بين ${BRANDING_NAME_MIN} و${BRANDING_NAME_MAX} حرفاً.`;
  }

  if (english.length < BRANDING_NAME_MIN || english.length > BRANDING_NAME_MAX) {
    errors.english_name = `اسم التطبيق بالإنجليزية يجب أن يكون بين ${BRANDING_NAME_MIN} و${BRANDING_NAME_MAX} حرفاً.`;
  }

  if (tagline.length > BRANDING_TAGLINE_MAX) {
    errors.tagline = `الشعار اللفظي يجب ألا يتجاوز ${BRANDING_TAGLINE_MAX} حرفاً.`;
  }

  if (Object.keys(errors).length > 0) {
    return { ok: false, errors };
  }

  return {
    ok: true,
    data: {
      arabic_name: arabic,
      english_name: english,
      tagline: tagline.length > 0 ? tagline : null,
    },
  };
}

export function formatLogoSizeAr(bytes: number | null | undefined): string {
  if (!bytes || bytes <= 0) return '—';
  if (bytes < 1024) return `${bytes} بايت`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} كيلوبايت`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} ميجابايت`;
}

export function buildBrandingExportPrefix(arabicName?: string | null): string {
  const raw = (arabicName ?? '').trim() || DEFAULT_APP_BRANDING.arabic_name;
  return raw.replace(/\s+/g, '_').replace(/[^\u0600-\u06FFa-zA-Z0-9_-]/g, '_');
}

export function mergePublicBranding(
  row: Partial<AppBrandingPublic> | null | undefined
): AppBrandingPublic {
  if (!row) return { ...DEFAULT_APP_BRANDING };
  const arabic = (row.arabic_name ?? '').trim();
  const english = (row.english_name ?? '').trim();
  const taglineRaw = row.tagline === undefined ? DEFAULT_APP_BRANDING.tagline : row.tagline;
  const tagline = taglineRaw === null ? null : String(taglineRaw).trim() || null;
  const logoUrl = isSafeLogoUrl(row.logo_url) ? row.logo_url!.trim() : null;

  return {
    arabic_name: arabic || DEFAULT_APP_BRANDING.arabic_name,
    english_name: english || DEFAULT_APP_BRANDING.english_name,
    tagline,
    logo_url: logoUrl,
    updated_at: row.updated_at ?? null,
  };
}

function readUint16BE(bytes: Uint8Array, offset: number): number {
  return (bytes[offset] << 8) | bytes[offset + 1];
}

function readUint32BE(bytes: Uint8Array, offset: number): number {
  return (
    ((bytes[offset] << 24) |
      (bytes[offset + 1] << 16) |
      (bytes[offset + 2] << 8) |
      bytes[offset + 3]) >>>
    0
  );
}

function readUint32LE(bytes: Uint8Array, offset: number): number {
  return (
    (bytes[offset] |
      (bytes[offset + 1] << 8) |
      (bytes[offset + 2] << 16) |
      (bytes[offset + 3] << 24)) >>>
    0
  );
}

function readAscii(bytes: Uint8Array, offset: number, length: number): string {
  let out = '';
  for (let i = 0; i < length; i++) {
    out += String.fromCharCode(bytes[offset + i]);
  }
  return out;
}

function isAsciiLetters(bytes: Uint8Array, offset: number, length: number): boolean {
  for (let i = 0; i < length; i++) {
    const c = bytes[offset + i];
    if (!((c >= 0x41 && c <= 0x5a) || (c >= 0x61 && c <= 0x7a))) return false;
  }
  return true;
}

function containsDangerousMarkup(bytes: Uint8Array, start: number, end: number): boolean {
  const sliceEnd = Math.min(end, bytes.byteLength);
  let text = '';
  for (let i = start; i < sliceEnd; i++) {
    text += String.fromCharCode(bytes[i]);
  }
  const lower = text.toLowerCase();
  return lower.includes('<script') || lower.includes('<svg') || lower.includes('<html');
}

function isValidPngBytes(bytes: Uint8Array): boolean {
  if (bytes.byteLength < 57) return false;
  if (
    bytes[0] !== 0x89 ||
    bytes[1] !== 0x50 ||
    bytes[2] !== 0x4e ||
    bytes[3] !== 0x47 ||
    bytes[4] !== 0x0d ||
    bytes[5] !== 0x0a ||
    bytes[6] !== 0x1a ||
    bytes[7] !== 0x0a
  ) {
    return false;
  }
  if (readUint32BE(bytes, 8) !== 13 || readAscii(bytes, 12, 4) !== 'IHDR') return false;
  const width = readUint32BE(bytes, 16);
  const height = readUint32BE(bytes, 20);
  const bitDepth = bytes[24];
  const colorType = bytes[25];
  const compression = bytes[26];
  const filter = bytes[27];
  const interlace = bytes[28];
  if (width < 1 || height < 1) return false;
  if (compression !== 0 || filter !== 0 || (interlace !== 0 && interlace !== 1)) return false;

  const validBitDepths: Record<number, number[]> = {
    0: [1, 2, 4, 8, 16],
    2: [8, 16],
    3: [1, 2, 4, 8],
    4: [8, 16],
    6: [8, 16],
  };
  const allowedDepths = validBitDepths[colorType];
  if (!allowedDepths || !allowedDepths.includes(bitDepth)) return false;

  let offset = 33;
  let hasIdat = false;
  while (offset + 12 <= bytes.byteLength) {
    const chunkLen = readUint32BE(bytes, offset);
    if (!isAsciiLetters(bytes, offset + 4, 4)) return false;
    const chunkType = readAscii(bytes, offset + 4, 4);
    const nextOffset = offset + 12 + chunkLen;
    if (nextOffset > bytes.byteLength) return false;
    if (chunkType === 'IHDR') return false;
    if (chunkType === 'IDAT') hasIdat = true;
    if (chunkType === 'IEND') {
      if (chunkLen !== 0 || !hasIdat) return false;
      if (
        nextOffset < bytes.byteLength &&
        containsDangerousMarkup(bytes, nextOffset, Math.min(bytes.byteLength, nextOffset + 1024))
      ) {
        return false;
      }
      return true;
    }
    offset = nextOffset;
  }
  return false;
}

function isValidJpegBytes(bytes: Uint8Array): boolean {
  if (bytes.byteLength < 12) return false;
  if (bytes[0] !== 0xff || bytes[1] !== 0xd8 || bytes[2] !== 0xff) return false;
  let offset = 2;
  let hasSof = false;
  while (offset < bytes.byteLength) {
    if (bytes[offset] !== 0xff) return false;
    while (offset < bytes.byteLength && bytes[offset] === 0xff) offset++;
    if (offset >= bytes.byteLength) return false;
    const marker = bytes[offset++];
    if (marker === 0x00 || marker === 0xd9) return false;
    if (marker === 0xd8 || marker === 0x01 || (marker >= 0xd0 && marker <= 0xd7)) continue;
    if (offset + 2 > bytes.byteLength) return false;
    const segLen = readUint16BE(bytes, offset);
    if (segLen < 2 || offset + segLen > bytes.byteLength) return false;
    const isSof =
      (marker >= 0xc0 && marker <= 0xc3) ||
      (marker >= 0xc5 && marker <= 0xc7) ||
      (marker >= 0xc9 && marker <= 0xcb) ||
      (marker >= 0xcd && marker <= 0xcf);
    if (isSof) {
      if (segLen < 8) return false;
      if (readUint16BE(bytes, offset + 3) < 1 || readUint16BE(bytes, offset + 5) < 1) return false;
      hasSof = true;
    }
    if (marker === 0xda) return hasSof;
    offset += segLen;
  }
  return false;
}

function isValidWebpBytes(bytes: Uint8Array): boolean {
  if (bytes.byteLength < 20) return false;
  if (
    bytes[0] !== 0x52 ||
    bytes[1] !== 0x49 ||
    bytes[2] !== 0x46 ||
    bytes[3] !== 0x46 ||
    bytes[8] !== 0x57 ||
    bytes[9] !== 0x45 ||
    bytes[10] !== 0x42 ||
    bytes[11] !== 0x50
  ) {
    return false;
  }
  const riffSize = readUint32LE(bytes, 4);
  if (riffSize < 12 || riffSize + 8 > bytes.byteLength) return false;
  const fourCC = readAscii(bytes, 12, 4);
  const chunkSize = readUint32LE(bytes, 16);
  if (20 + chunkSize > bytes.byteLength) return false;
  if (fourCC === 'VP8 ') {
    if (chunkSize < 10 || bytes.byteLength < 30) return false;
    if (bytes[23] !== 0x9d || bytes[24] !== 0x01 || bytes[25] !== 0x2a) return false;
    const width = (bytes[26] | (bytes[27] << 8)) & 0x3fff;
    const height = (bytes[28] | (bytes[29] << 8)) & 0x3fff;
    return width >= 1 && height >= 1;
  }
  if (fourCC === 'VP8L') {
    if (chunkSize < 5 || bytes.byteLength < 25) return false;
    if (bytes[20] !== 0x2f) return false;
    const width = 1 + (bytes[21] | ((bytes[22] & 0x3f) << 8));
    const height = 1 + (((bytes[22] & 0xc0) >> 6) | (bytes[23] << 2) | ((bytes[24] & 0x0f) << 10));
    return width >= 1 && height >= 1;
  }
  if (fourCC === 'VP8X') {
    if (chunkSize !== 10 || bytes.byteLength < 30) return false;
    const width = 1 + (bytes[24] | (bytes[25] << 8) | (bytes[26] << 16));
    const height = 1 + (bytes[27] | (bytes[28] << 8) | (bytes[29] << 16));
    return width >= 1 && height >= 1;
  }
  return false;
}

/**
 * Validates actual binary image structure (PNG, JPEG, WebP) while tolerating
 * legitimate EXIF/XMP metadata chunks (e.g., `<?xml`) inside real images.
 * Server-side validation in `manage-branding-logo` remains authoritative.
 */
export function detectBrandingImageFormat(
  bytes: Uint8Array
): { mime: 'image/png' | 'image/jpeg' | 'image/webp'; ext: 'png' | 'jpg' | 'webp' } | null {
  if (bytes.byteLength < 12) return null;
  if (bytes[0] === 0x4d && bytes[1] === 0x5a) return null;
  if (bytes[0] === 0x7f && bytes[1] === 0x45 && bytes[2] === 0x4c && bytes[3] === 0x46) return null;
  if (bytes[0] === 0x50 && bytes[1] === 0x4b) return null;
  if (bytes[0] === 0x25 && bytes[1] === 0x50 && bytes[2] === 0x44 && bytes[3] === 0x46) return null;

  if (isValidPngBytes(bytes)) return { mime: 'image/png', ext: 'png' };
  if (isValidJpegBytes(bytes)) return { mime: 'image/jpeg', ext: 'jpg' };
  if (isValidWebpBytes(bytes)) return { mime: 'image/webp', ext: 'webp' };
  return null;
}

/**
 * Maps network, CORS, timeout, and HTTP errors from the branding logo endpoint
 * into clear Arabic messages so raw errors like "Failed to fetch" never reach users.
 */
export function mapBrandingUploadErrorAr(err: unknown, httpStatus?: number): string {
  if (typeof httpStatus === 'number') {
    if (httpStatus === 401) {
      return 'انتهت صلاحية جلسة الدخول. يرجى تسجيل الدخول مرة أخرى ثم إعادة المحاولة.';
    }
    if (httpStatus === 403) {
      return 'غير مصرح لك بتعديل شعار التطبيق. هذه الصلاحية لمدير النظام فقط أو أن مصدر الطلب غير مسموح به.';
    }
    if (httpStatus === 404) {
      return 'خدمة رفع الشعار غير متوفرة حالياً على الخادم. يرجى التأكد من نشر دالة manage-branding-logo.';
    }
    if (httpStatus === 413) {
      return 'حجم الشعار يتجاوز الحد الأقصى المسموح به (2 ميجابايت).';
    }
    if (httpStatus === 415) {
      return 'صيغة أو محتوى الملف غير مدعوم أو تالف. يُسمح فقط بصور PNG أو JPG أو WebP سليمة.';
    }
    if (httpStatus >= 500) {
      return 'حدث خطأ على الخادم أثناء معالجة الشعار. يرجى المحاولة مرة أخرى لاحقاً.';
    }
  }

  if (err && typeof err === 'object') {
    const name = 'name' in err ? String((err as { name?: unknown }).name ?? '') : '';
    const message = 'message' in err ? String((err as { message?: unknown }).message ?? '') : '';
    const lower = message.toLowerCase();

    if (name === 'AbortError' || lower.includes('timed out') || lower.includes('timeout')) {
      return 'انتهت مهلة الاتصال بخدمة رفع الشعار. تحقق من سرعة الإنترنت ثم أعد المحاولة.';
    }

    if (
      lower.includes('failed to fetch') ||
      lower.includes('networkerror') ||
      lower.includes('load failed') ||
      lower.includes('network request failed') ||
      lower.includes('cors')
    ) {
      return 'تعذر الاتصال بخدمة رفع الشعار. قد يكون السبب انقطاع الاتصال بالإنترنت أو عدم السماح بنطاق التطبيق في إعدادات الخادم (CORS) أو عدم تحديث خدمة الرفع على Supabase.';
    }

    if (message.trim() && /[\u0600-\u06FF]/.test(message)) {
      return message.trim();
    }
  }

  return 'تعذر رفع شعار التطبيق بسبب خطأ غير متوقع أثناء الاتصال بالخادم.';
}

