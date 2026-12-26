import React, { useCallback, useEffect, useRef, useState } from 'react';
import { ImagePlus, RotateCcw, Trash2, Upload } from 'lucide-react';
import { supabase } from '../../lib/supabase';
import { clientEnv } from '../../lib/env';
import { isMissingDbObjectError, PENDING_BRANDING_MIGRATION_MSG_AR } from '../../lib/supabaseErrors';
import {
  BRANDING_ACCEPT_ATTR,
  BRANDING_NAME_MAX,
  BRANDING_TAGLINE_MAX,
  DEFAULT_APP_BRANDING,
  detectBrandingImageFormat,
  formatLogoSizeAr,
  mapBrandingUploadErrorAr,
  normalizeBrandingMime,
  validateBrandingLogoFile,
  validateBrandingTextInput,
  type AppBrandingAdmin,
} from '../../lib/branding';
import { formatCairoDateTime } from '../../lib/normalize';
import { useAuth } from '../auth/AuthContext';
import { useBranding } from '../branding/BrandingContext';
import { BrandLogo } from '../../components/ui/BrandLogo';
import { Button } from '../../components/ui/Button';
import { TextInput } from '../../components/ui/FormFields';
import { Card, FeedbackBanner, LoadingState } from '../../components/ui/Primitives';

export function AppSettingsSection() {
  const { isSystemAdmin, session } = useAuth();
  const { applyBranding, refreshBranding } = useBranding();

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const fileCheckSeqRef = useRef(0);

  const [loading, setLoading] = useState(true);
  const [pendingMigration, setPendingMigration] = useState(false);
  const [saving, setSaving] = useState(false);
  const [removingLogo, setRemovingLogo] = useState(false);

  const [savedMeta, setSavedMeta] = useState<AppBrandingAdmin | null>(null);
  const [arabicName, setArabicName] = useState(DEFAULT_APP_BRANDING.arabic_name);
  const [englishName, setEnglishName] = useState(DEFAULT_APP_BRANDING.english_name);
  const [tagline, setTagline] = useState(DEFAULT_APP_BRANDING.tagline ?? '');

  const [pendingLogoFile, setPendingLogoFile] = useState<File | null>(null);
  const [pendingLogoPreviewUrl, setPendingLogoPreviewUrl] = useState<string | null>(null);
  const [markRemoveLogo, setMarkRemoveLogo] = useState(false);

  const [fieldErrors, setFieldErrors] = useState<{
    arabic_name?: string;
    english_name?: string;
    tagline?: string;
    logo?: string;
  }>({});
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);

  const revokePreviewUrl = useCallback((url: string | null) => {
    if (url && url.startsWith('blob:')) {
      URL.revokeObjectURL(url);
    }
  }, []);

  useEffect(() => {
    return () => {
      revokePreviewUrl(pendingLogoPreviewUrl);
    };
  }, [pendingLogoPreviewUrl, revokePreviewUrl]);

  const loadSettings = useCallback(async () => {
    if (!supabase || !isSystemAdmin) {
      setLoading(false);
      return;
    }

    setLoading(true);
    setError(null);
    setPendingMigration(false);

    try {
      const { data, error: rpcErr } = await supabase.rpc('get_app_branding_admin');
      if (rpcErr) {
        if (isMissingDbObjectError(rpcErr)) {
          setPendingMigration(true);
        } else {
          setError(rpcErr.message || 'تعذر تحميل إعدادات التطبيق.');
        }
      } else if (Array.isArray(data) && data[0]) {
        const row = data[0] as AppBrandingAdmin;
        setSavedMeta(row);
        setArabicName(row.arabic_name);
        setEnglishName(row.english_name);
        setTagline(row.tagline ?? '');
      }
    } catch {
      setError('تعذر الاتصال بقاعدة البيانات لتحميل إعدادات التطبيق.');
    }

    setLoading(false);
  }, [isSystemAdmin]);

  useEffect(() => {
    void loadSettings();
  }, [loadSettings]);

  if (!isSystemAdmin) {
    return (
      <FeedbackBanner
        tone="error"
        title="غير مصرح بالوصول"
        message="إعدادات التطبيق وهويته البصرية متاحة لمدير النظام فقط."
      />
    );
  }

  if (loading) {
    return <LoadingState label="جاري تحميل إعدادات التطبيق..." />;
  }

  const effectiveLogoUrl = markRemoveLogo
    ? null
    : pendingLogoPreviewUrl ?? savedMeta?.logo_url ?? null;

  const hasTextChanges =
    savedMeta !== null &&
    (arabicName.trim() !== savedMeta.arabic_name ||
      englishName.trim() !== savedMeta.english_name ||
      (tagline.trim() || null) !== (savedMeta.tagline ?? null));

  const hasChanges = Boolean(pendingLogoFile || markRemoveLogo || hasTextChanges);

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    setError(null);
    setSuccess(null);
    setFieldErrors((prev) => ({ ...prev, logo: undefined }));

    const file = e.target.files?.[0];
    // Reset input so re-selecting the same file after fixing triggers onChange
    e.target.value = '';
    if (!file) return;

    const validation = validateBrandingLogoFile(file);
    if (!validation.ok) {
      setFieldErrors((prev) => ({ ...prev, logo: validation.error }));
      return;
    }

    const seq = ++fileCheckSeqRef.current;
    try {
      const bytes = new Uint8Array(await file.arrayBuffer());
      if (seq !== fileCheckSeqRef.current) return;

      const detected = detectBrandingImageFormat(bytes);
      if (!detected) {
        setFieldErrors((prev) => ({
          ...prev,
          logo: 'محتوى الملف غير مدعوم أو تالف. يُسمح فقط بصور PNG أو JPG أو WebP حقيقية.',
        }));
        return;
      }

      const declaredMime = normalizeBrandingMime(file.type);
      if (declaredMime !== '' && declaredMime !== detected.mime) {
        setFieldErrors((prev) => ({
          ...prev,
          logo: 'نوع الملف المعلن لا يطابق محتواه الفعلي. يرجى رفع صورة PNG أو JPG أو WebP سليمة.',
        }));
        return;
      }
    } catch {
      if (seq !== fileCheckSeqRef.current) return;
      setFieldErrors((prev) => ({
        ...prev,
        logo: 'تعذر قراءة ملف الصورة المختار. يرجى اختيار ملف سليم.',
      }));
      return;
    }

    revokePreviewUrl(pendingLogoPreviewUrl);
    const objectUrl = URL.createObjectURL(file);
    setPendingLogoFile(file);
    setPendingLogoPreviewUrl(objectUrl);
    setMarkRemoveLogo(false);
  };

  const handleClearPendingOrMarkRemove = () => {
    setError(null);
    setSuccess(null);
    setFieldErrors((prev) => ({ ...prev, logo: undefined }));

    if (pendingLogoFile) {
      revokePreviewUrl(pendingLogoPreviewUrl);
      setPendingLogoFile(null);
      setPendingLogoPreviewUrl(null);
      return;
    }

    if (savedMeta?.logo_url) {
      setMarkRemoveLogo(true);
    }
  };

  const handleUndoRemove = () => {
    setMarkRemoveLogo(false);
  };

  const handleResetDefaults = () => {
    setError(null);
    setSuccess(null);
    setFieldErrors({});
    setArabicName(DEFAULT_APP_BRANDING.arabic_name);
    setEnglishName(DEFAULT_APP_BRANDING.english_name);
    setTagline(DEFAULT_APP_BRANDING.tagline ?? '');
  };

  const callLogoFunction = async (method: 'POST' | 'DELETE', file?: File) => {
    if (!clientEnv.supabaseUrl || !clientEnv.supabaseAnonKey) {
      throw new Error('إعدادات الاتصال بالخادم غير مكتملة.');
    }

    let accessToken = session?.access_token ?? null;
    if (supabase) {
      try {
        const { data: sessionData } = await supabase.auth.getSession();
        accessToken = sessionData.session?.access_token ?? accessToken;
      } catch {
        // Fall back to current context token; server still validates JWT authoritatively
      }
    }

    if (!accessToken) {
      throw new Error('جلسة الدخول غير متوفرة أو منتهية. يرجى تسجيل الدخول مرة أخرى.');
    }

    const endpoint = `${clientEnv.supabaseUrl.replace(/\/$/, '')}/functions/v1/manage-branding-logo`;
    const headers: Record<string, string> = {
      Authorization: `Bearer ${accessToken}`,
      apikey: clientEnv.supabaseAnonKey,
    };

    let body: BodyInit | undefined;
    if (method === 'POST' && file) {
      const form = new FormData();
      form.append('file', file, file.name || 'logo');
      body = form;
    }

    const controller = new AbortController();
    const timeoutId = window.setTimeout(() => controller.abort(), 30_000);

    let response: Response;
    try {
      response = await fetch(endpoint, { method, headers, body, signal: controller.signal });
    } catch (err) {
      throw new Error(mapBrandingUploadErrorAr(err));
    } finally {
      window.clearTimeout(timeoutId);
    }

    const rawText = await response.text().catch(() => '');
    let json: { error?: string; branding?: Partial<AppBrandingAdmin> } = {};
    if (rawText) {
      try {
        json = JSON.parse(rawText) as { error?: string; branding?: Partial<AppBrandingAdmin> };
      } catch {
        json = {};
      }
    }

    if (!response.ok) {
      throw new Error(
        (json.error && json.error.trim()) || mapBrandingUploadErrorAr(null, response.status)
      );
    }

    return json.branding;
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!supabase || pendingMigration) return;

    setError(null);
    setSuccess(null);

    const textCheck = validateBrandingTextInput({ arabicName, englishName, tagline });
    if (!textCheck.ok) {
      setFieldErrors((prev) => ({ ...prev, ...textCheck.errors }));
      return;
    }
    setFieldErrors({});

    const wasRemovingLogo = markRemoveLogo && Boolean(savedMeta?.logo_url);
    setSaving(true);
    try {
      // 1. Upload / replace / remove logo via server-side Edge Function (magic-byte check + Storage cleanup)
      let latestLogoUrl = savedMeta?.logo_url ?? null;
      let logoUpdated = false;

      if (pendingLogoFile) {
        const logoResult = await callLogoFunction('POST', pendingLogoFile);
        if (!logoResult?.logo_url) {
          throw new Error('لم يُرجع الخادم رابط الشعار بعد الرفع. يرجى إعادة المحاولة.');
        }
        latestLogoUrl = logoResult.logo_url;
        logoUpdated = true;
      } else if (wasRemovingLogo) {
        await callLogoFunction('DELETE');
        latestLogoUrl = null;
        logoUpdated = true;
      }

      // 2. Persist text fields via audited System-Admin-only RPC
      let textUpdated = false;
      if (hasTextChanges || !savedMeta) {
        const { data: updatedRows, error: rpcErr } = await supabase.rpc('update_app_branding', {
          p_arabic_name: textCheck.data.arabic_name,
          p_english_name: textCheck.data.english_name,
          p_tagline: textCheck.data.tagline,
        });
        if (rpcErr) {
          if (logoUpdated) {
            await loadSettings();
            await refreshBranding();
          }
          throw new Error(rpcErr.message || 'تعذر حفظ بيانات الهوية.');
        }
        if (Array.isArray(updatedRows) && updatedRows[0]) {
          const row = updatedRows[0] as Partial<AppBrandingAdmin>;
          latestLogoUrl = row.logo_url ?? latestLogoUrl;
        }
        textUpdated = true;
      }

      // Clear draft file state
      revokePreviewUrl(pendingLogoPreviewUrl);
      setPendingLogoFile(null);
      setPendingLogoPreviewUrl(null);
      setMarkRemoveLogo(false);

      // Apply dynamically across the entire app without rebuild
      applyBranding({
        arabic_name: textCheck.data.arabic_name,
        english_name: textCheck.data.english_name,
        tagline: textCheck.data.tagline,
        logo_url: latestLogoUrl,
        updated_at: new Date().toISOString(),
      });

      await loadSettings();
      await refreshBranding();

      if (logoUpdated && textUpdated) {
        setSuccess('تم حفظ شعار التطبيق وبيانات الهوية وتطبيقها فوراً.');
      } else if (logoUpdated) {
        setSuccess(
          wasRemovingLogo
            ? 'تمت إزالة الشعار المخصص والعودة إلى الشعار الافتراضي.'
            : 'تم رفع شعار التطبيق وتطبيقه فوراً.'
        );
      } else {
        setSuccess('تم حفظ إعدادات هوية التطبيق وتطبيقها فوراً.');
      }
    } catch (err) {
      setError(mapBrandingUploadErrorAr(err));
    } finally {
      setSaving(false);
    }
  };

  const handleRemoveImmediately = async () => {
    if (!savedMeta?.logo_url || removingLogo || saving) return;
    setError(null);
    setSuccess(null);
    setRemovingLogo(true);
    try {
      await callLogoFunction('DELETE');
      revokePreviewUrl(pendingLogoPreviewUrl);
      setPendingLogoFile(null);
      setPendingLogoPreviewUrl(null);
      setMarkRemoveLogo(false);
      applyBranding({ logo_url: null, updated_at: new Date().toISOString() });
      await loadSettings();
      await refreshBranding();
      setSuccess('تمت إزالة الشعار المخصص والعودة إلى الشعار الافتراضي.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'تعذر إزالة الشعار.');
    } finally {
      setRemovingLogo(false);
    }
  };

  return (
    <div className="space-y-4">
      {pendingMigration && <FeedbackBanner tone="info" message={PENDING_BRANDING_MIGRATION_MSG_AR} />}
      {error && <FeedbackBanner tone="error" message={error} onDismiss={() => setError(null)} />}
      {success && <FeedbackBanner tone="success" message={success} onDismiss={() => setSuccess(null)} />}

      <form onSubmit={handleSave} className="space-y-4" noValidate>
        <Card className="space-y-5">
          <div className="space-y-1">
            <h2 className="text-lg font-bold text-text-primary">إعدادات التطبيق والهوية</h2>
            <p className="text-xs text-text-secondary">
              تظهر هذه الإعدادات ديناميكياً في صفحة تسجيل الدخول، الشريط الجانبي والعلوي، لوحة المتابعة،
              التقارير المطبوعة، ملفات Excel، وعنوان المتصفح دون الحاجة لإعادة بناء التطبيق.
            </p>
          </div>

          {/* Live Preview before saving */}
          <div className="rounded-2xl border border-border-subtle bg-surface-bg p-4 space-y-4">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-bold text-text-secondary">معاينة مباشرة قبل الحفظ</span>
              {hasChanges && (
                <span className="text-[11px] font-semibold text-brand-primary">تغييرات غير محفوظة</span>
              )}
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              {/* Login Header Preview */}
              <div className="rounded-xl border border-border-subtle bg-surface-card p-4 text-center space-y-2">
                <span className="block text-[11px] text-text-secondary">شاشة تسجيل الدخول</span>
                <div className="flex flex-col items-center gap-2">
                  <BrandLogo
                    logoUrl={effectiveLogoUrl}
                    alt={arabicName.trim() || DEFAULT_APP_BRANDING.arabic_name}
                    size="lg"
                    allowBlob
                  />
                  <div className="text-lg font-bold text-brand-primary">
                    {arabicName.trim() || DEFAULT_APP_BRANDING.arabic_name}
                  </div>
                  {tagline.trim() && (
                    <p className="text-xs font-medium text-brand-secondary">{tagline.trim()}</p>
                  )}
                </div>
              </div>

              {/* Sidebar / App Header Preview */}
              <div className="rounded-xl border border-border-subtle bg-surface-card p-4 flex flex-col justify-between gap-3">
                <span className="block text-[11px] text-text-secondary">ترويسة التطبيق والقائمة</span>
                <div className="flex items-center gap-3 rounded-xl bg-surface-bg p-3">
                  <BrandLogo
                    logoUrl={effectiveLogoUrl}
                    alt={arabicName.trim() || DEFAULT_APP_BRANDING.arabic_name}
                    size="md"
                    allowBlob
                  />
                  <div className="min-w-0">
                    <p className="text-sm font-bold text-brand-primary truncate">
                      {arabicName.trim() || DEFAULT_APP_BRANDING.arabic_name}
                    </p>
                    <p className="text-[11px] text-text-secondary truncate" dir="ltr">
                      {englishName.trim() || DEFAULT_APP_BRANDING.english_name}
                    </p>
                  </div>
                </div>
                <p className="text-[11px] text-text-secondary truncate">
                  عنوان المتصفح: {(englishName.trim() || DEFAULT_APP_BRANDING.english_name)} —{' '}
                  {arabicName.trim() || DEFAULT_APP_BRANDING.arabic_name}
                </p>
              </div>
            </div>
          </div>

          {/* Logo Upload Control */}
          <div className="space-y-3 border-t border-border-subtle pt-4">
            <div className="space-y-0.5">
              <h3 className="text-sm font-bold text-text-primary">شعار التطبيق (اختياري)</h3>
              <p className="text-xs text-text-secondary">
                الصيغ المسموح بها: PNG أو JPG أو WebP بحد أقصى 2 ميجابايت. يُمنع رفع ملفات SVG أو الملفات
                التنفيذية. يتم الحفاظ على أبعاد الشعار الأصلية دون قص أو تشويه.
              </p>
            </div>

            <input
              ref={fileInputRef}
              type="file"
              accept={BRANDING_ACCEPT_ATTR}
              onChange={(e) => void handleFileChange(e)}
              className="sr-only"
              aria-label="اختيار ملف شعار التطبيق"
            />

            <div className="flex flex-wrap items-center gap-2">
              <Button
                type="button"
                variant="secondary"
                disabled={pendingMigration || saving || removingLogo}
                onClick={() => fileInputRef.current?.click()}
              >
                {effectiveLogoUrl ? (
                  <Upload className="h-4 w-4" aria-hidden="true" />
                ) : (
                  <ImagePlus className="h-4 w-4" aria-hidden="true" />
                )}
                {pendingLogoFile
                  ? 'اختيار صورة أخرى'
                  : savedMeta?.logo_url && !markRemoveLogo
                    ? 'استبدال الشعار'
                    : 'رفع شعار جديد'}
              </Button>

              {pendingLogoFile && (
                <Button
                  type="button"
                  variant="ghost"
                  disabled={saving}
                  onClick={handleClearPendingOrMarkRemove}
                >
                  إلغاء الصورة المختارة
                </Button>
              )}

              {!pendingLogoFile && savedMeta?.logo_url && !markRemoveLogo && (
                <Button
                  type="button"
                  variant="danger"
                  loading={removingLogo}
                  disabled={pendingMigration || saving}
                  onClick={() => void handleRemoveImmediately()}
                >
                  <Trash2 className="h-4 w-4" aria-hidden="true" />
                  إزالة الشعار
                </Button>
              )}

              {markRemoveLogo && (
                <Button type="button" variant="secondary" onClick={handleUndoRemove}>
                  التراجع عن إزالة الشعار
                </Button>
              )}
            </div>

            {pendingLogoFile && (
              <p className="text-xs text-brand-primary font-medium">
                صورة جاهزة للرفع عند الحفظ: {pendingLogoFile.name} ({formatLogoSizeAr(pendingLogoFile.size)})
              </p>
            )}

            {!pendingLogoFile && savedMeta?.logo_url && !markRemoveLogo && (
              <p className="text-xs text-text-secondary">
                الشعار الحالي: {savedMeta.logo_mime_type ?? 'صورة'} · {formatLogoSizeAr(savedMeta.logo_size_bytes)}
              </p>
            )}

            {fieldErrors.logo && (
              <p className="text-xs font-medium text-status-error">{fieldErrors.logo}</p>
            )}
          </div>

          {/* Text Fields */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 border-t border-border-subtle pt-4">
            <TextInput
              id="branding-arabic-name"
              label="اسم التطبيق بالعربية"
              required
              maxLength={BRANDING_NAME_MAX}
              disabled={pendingMigration || saving}
              value={arabicName}
              onChange={(e) => setArabicName(e.target.value)}
              placeholder="خير المختلط"
              error={fieldErrors.arabic_name}
            />

            <TextInput
              id="branding-english-name"
              label="اسم التطبيق بالإنجليزية"
              required
              dir="ltr"
              maxLength={BRANDING_NAME_MAX}
              disabled={pendingMigration || saving}
              value={englishName}
              onChange={(e) => setEnglishName(e.target.value)}
              placeholder="Mokhtalat Kheir"
              error={fieldErrors.english_name}
            />

            <div className="sm:col-span-2">
              <TextInput
                id="branding-tagline"
                label="الشعار اللفظي (اختياري)"
                maxLength={BRANDING_TAGLINE_MAX}
                disabled={pendingMigration || saving}
                value={tagline}
                onChange={(e) => setTagline(e.target.value)}
                placeholder="خيرنا في لمّتنا"
                hint="اتركه فارغاً لإخفاء الشعار اللفظي من صفحة تسجيل الدخول."
                error={fieldErrors.tagline}
              />
            </div>
          </div>

          {/* Actions */}
          <div className="flex flex-wrap items-center justify-between gap-3 border-t border-border-subtle pt-4">
            <div className="flex flex-wrap items-center gap-2">
              <Button
                type="submit"
                size="lg"
                loading={saving}
                disabled={pendingMigration || removingLogo || (!hasChanges && savedMeta !== null)}
              >
                حفظ وتطبيق الهوية
              </Button>
              <Button
                type="button"
                variant="secondary"
                disabled={pendingMigration || saving || removingLogo}
                onClick={handleResetDefaults}
              >
                <RotateCcw className="h-4 w-4" aria-hidden="true" />
                استعادة النصوص الافتراضية
              </Button>
            </div>

            {savedMeta?.updated_at && (
              <p className="text-[11px] text-text-secondary tabular-nums">
                آخر تحديث: {formatCairoDateTime(savedMeta.updated_at)}
              </p>
            )}
          </div>
        </Card>
      </form>
    </div>
  );
}
