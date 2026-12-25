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
  const lower = String(raw ?? '').trim().toLowerCase();
  if (lower === 'image/jpg') return 'image/jpeg';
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
