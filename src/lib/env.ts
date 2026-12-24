import { z } from 'zod';

/**
 * Environment validation guardrails (T001 / P10 / NFR-007).
 * - Only client-safe public Supabase variables are read (VITE_SUPABASE_URL, VITE_SUPABASE_ANON_KEY).
 * - Rejects obvious privileged/secret keys if accidentally placed in a VITE_ variable.
 * - Fails closed when unconfigured (never falls back to mock auth or localStorage).
 */

function decodeJwtRole(token: string): string | null {
  const parts = token.split('.');
  if (parts.length !== 3) return null;
  try {
    const base64 = parts[1].replace(/-/g, '+').replace(/_/g, '/');
    const padded = base64.padEnd(base64.length + ((4 - (base64.length % 4)) % 4), '=');
    const decoded =
      typeof atob === 'function'
        ? atob(padded)
        : Buffer.from(padded, 'base64').toString('utf8');
    const payload = JSON.parse(decoded) as { role?: unknown };
    return typeof payload.role === 'string' ? payload.role : null;
  } catch {
    return null;
  }
}

const supabaseUrlSchema = z
  .string()
  .trim()
  .url('رابط مشروع Supabase غير صالح.')
  .refine(
    (val) => val.startsWith('https://') || val.startsWith('http://localhost') || val.startsWith('http://127.0.0.1'),
    'يجب أن يستخدم رابط Supabase بروتوكول HTTPS (أو localhost للتطوير المحلي).'
  )
  .transform((val) => val.replace(/\/+$/, ''));

const supabaseClientKeySchema = z
  .string()
  .trim()
  .min(20, 'مفتاح عميل Supabase العام غير مكتمل.')
  .refine(
    (val) => !val.startsWith('sb_secret_'),
    'تم رفض المفتاح السري (sb_secret_). لا تضع مفاتيح سرية داخل متغيرات VITE_.'
  )
  .refine(
    (val) => decodeJwtRole(val) !== 'service_role',
    'تم رفض مفتاح service_role. لا يُسمح بوضعه داخل متغيرات الواجهة.'
  );

export interface ClientEnvResult {
  configured: boolean;
  supabaseUrl: string | null;
  supabaseAnonKey: string | null;
  issues: string[];
}

export function validateClientEnv(raw: Record<string, unknown>): ClientEnvResult {
  const rawUrl = typeof raw.VITE_SUPABASE_URL === 'string' ? raw.VITE_SUPABASE_URL.trim() : '';
  const rawKey =
    typeof raw.VITE_SUPABASE_ANON_KEY === 'string' ? raw.VITE_SUPABASE_ANON_KEY.trim() : '';

  const issues: string[] = [];

  if (!rawUrl && !rawKey) {
    return {
      configured: false,
      supabaseUrl: null,
      supabaseAnonKey: null,
      issues: [
        'لم يتم ربط مشروع Supabase للتطوير بعد (VITE_SUPABASE_URL و VITE_SUPABASE_ANON_KEY غير مهيأين).',
      ],
    };
  }

  const parsedUrl = supabaseUrlSchema.safeParse(rawUrl);
  const parsedKey = supabaseClientKeySchema.safeParse(rawKey);

  if (!parsedUrl.success) {
    issues.push(parsedUrl.error.issues[0]?.message ?? 'رابط مشروع Supabase غير صالح.');
  }
  if (!parsedKey.success) {
    issues.push(parsedKey.error.issues[0]?.message ?? 'مفتاح عميل Supabase غير صالح.');
  }

  if (!parsedUrl.success || !parsedKey.success) {
    return {
      configured: false,
      supabaseUrl: null,
      supabaseAnonKey: null,
      issues,
    };
  }

  return {
    configured: true,
    supabaseUrl: parsedUrl.data,
    supabaseAnonKey: parsedKey.data,
    issues: [],
  };
}

export const clientEnv: ClientEnvResult = validateClientEnv(
  (import.meta as ImportMeta & { env?: Record<string, unknown> }).env ?? {}
);
