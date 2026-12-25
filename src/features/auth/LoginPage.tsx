import React, { useState } from 'react';
import { ShieldCheck } from 'lucide-react';
import { useAuth } from './AuthContext';
import { useBranding } from '../branding/BrandingContext';
import { BrandLogo } from '../../components/ui/BrandLogo';
import { loginSchema } from '../../lib/validation';
import { clientEnv } from '../../lib/env';
import { Button } from '../../components/ui/Button';
import { TextInput } from '../../components/ui/FormFields';
import { Card, FeedbackBanner } from '../../components/ui/Primitives';

export function LoginPage() {
  const { configured, signIn } = useAuth();
  const { branding } = useBranding();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [fieldErrors, setFieldErrors] = useState<{ email?: string; password?: string }>({});
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!configured) return;

    setSubmitError(null);
    setFieldErrors({});

    const parsed = loginSchema.safeParse({ email, password });
    if (!parsed.success) {
      const nextErrors: { email?: string; password?: string } = {};
      for (const issue of parsed.error.issues) {
        if (issue.path[0] === 'email') nextErrors.email = issue.message;
        if (issue.path[0] === 'password') nextErrors.password = issue.message;
      }
      setFieldErrors(nextErrors);
      return;
    }

    setSubmitting(true);
    const result = await signIn(parsed.data.email, parsed.data.password);
    setSubmitting(false);

    if (!result.ok) {
      setSubmitError(result.error ?? 'تعذر تسجيل الدخول. يرجى المحاولة مرة أخرى.');
    }
  };

  return (
    <main className="min-h-[100dvh] flex flex-col items-center justify-center bg-surface-bg px-4 py-8">
      <div className="w-full max-w-md space-y-5">
        <div className="text-center space-y-2">
          <div className="flex flex-col items-center gap-2">
            <BrandLogo logoUrl={branding.logo_url} alt={branding.arabic_name} size="lg" />
            <div className="inline-flex items-center justify-center rounded-2xl bg-brand-primary-soft px-4 py-1.5 text-brand-primary">
              <span className="text-xl font-bold tracking-tight">{branding.arabic_name}</span>
            </div>
          </div>
          {branding.tagline && (
            <p className="text-xs font-medium text-brand-secondary">{branding.tagline}</p>
          )}
          <p className="text-xs text-text-secondary">
            نظام إدارة حملات مجموعة جروب الخير — المختلط، المنصورة
          </p>
        </div>

        <Card className="space-y-4">
          <div className="space-y-1">
            <h1 className="text-xl font-bold text-text-primary">تسجيل الدخول</h1>
            <p className="text-sm text-text-secondary">
              استخدم حسابك الفردي المصرح به للوصول إلى الحملات المسندة إليك.
            </p>
          </div>

          {!configured && (
            <FeedbackBanner
              tone="warning"
              title="بيئة Supabase للتطوير غير مربوطة بعد"
              message={
                clientEnv.issues.join(' ') +
                ' راجع دليل الإعداد (docs/inc1-setup.md) لإضافة VITE_SUPABASE_URL و VITE_SUPABASE_ANON_KEY وتطبيق الترحيلات. لا يتم استخدام تسجيل دخول وهمي.'
              }
            />
          )}

          {submitError && (
            <FeedbackBanner
              tone="error"
              message={submitError}
              onDismiss={() => setSubmitError(null)}
            />
          )}

          <form onSubmit={handleSubmit} className="space-y-4" noValidate>
            <TextInput
              id="login-email"
              label="البريد الإلكتروني"
              type="email"
              dir="ltr"
              autoComplete="email"
              required
              disabled={!configured || submitting}
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="name@example.com"
              error={fieldErrors.email}
            />

            <TextInput
              id="login-password"
              label="كلمة المرور"
              type="password"
              dir="ltr"
              autoComplete="current-password"
              required
              disabled={!configured || submitting}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="••••••••"
              error={fieldErrors.password}
            />

            <Button
              type="submit"
              fullWidth
              size="lg"
              loading={submitting}
              disabled={!configured}
            >
              دخول
            </Button>
          </form>

          <div className="flex items-start gap-2 rounded-xl bg-surface-bg p-3 text-xs text-text-secondary">
            <ShieldCheck className="h-4 w-4 shrink-0 mt-0.5 text-brand-primary" aria-hidden="true" />
            <span>
              في حال نسيت كلمة المرور أو لم يُفعَّل حسابك بعد، تواصل مع مدير المجموعة. لا توجد
              إمكانية للتسجيل العام أو تعيين الصلاحيات ذاتياً.
            </span>
          </div>
        </Card>

        <p className="text-center text-xs text-text-secondary">
          جروب الخير — مبادرة مجتمعية محلية بالمختلط، المنصورة.
        </p>
      </div>
    </main>
  );
}
