/**
 * Detects missing PostgREST / PostgreSQL tables or RPC functions so pending
 * migrations degrade gracefully instead of crashing the UI or showing blank states.
 */
export interface DbErrorLike {
  code?: string | null;
  message?: string | null;
  details?: string | null;
  hint?: string | null;
  status?: number | null;
}

export function isMissingDbObjectError(error: DbErrorLike | null | undefined): boolean {
  if (!error) return false;
  const code = String(error.code ?? '').toUpperCase();
  if (code === 'PGRST202' || code === 'PGRST205' || code === '42883' || code === '42P01') {
    return true;
  }
  const status = Number(error.status ?? 0);
  if (status === 404) return true;
  const msg = String(error.message ?? '').toLowerCase();
  return (
    msg.includes('could not find the function') ||
    msg.includes('could not find the table') ||
    msg.includes('does not exist') ||
    (msg.includes('schema cache') && msg.includes('could not find'))
  );
}

export const PENDING_INC2_MIGRATION_MSG_AR =
  'ترحيلات قاعدة البيانات للمرحلة الثانية (الإدارة المالية) لم تُطبَّق بالكامل على Supabase بعد. ستعمل هذه الشاشة تلقائياً بعد تنفيذ ملفي SQL بالترتيب.';

export const PENDING_INC3_MIGRATION_MSG_AR =
  'ترحيلات قاعدة البيانات للمرحلة الثالثة (المستحقون وصور البطاقات الخاصة) لم تُطبَّق على Supabase بعد. ستعمل هذه الشاشة تلقائياً بعد تنفيذ ملفي SQL.';

export const PENDING_INC4_MIGRATION_MSG_AR =
  'ترحيلات قاعدة البيانات للمرحلة الرابعة (طلبات الشنط والتجهيز والتوزيع) لم تُطبَّق على Supabase بعد. ستعمل هذه الشاشة تلقائياً بعد تنفيذ ملفي SQL.';

export const PENDING_INC5_MIGRATION_MSG_AR =
  'ترحيلات قاعدة البيانات للمرحلة الخامسة (لوحة المتابعة والتقارير واستيراد Excel) لم تُطبَّق على Supabase بعد.';

export const PENDING_BRANDING_MIGRATION_MSG_AR =
  'ترحيل إعدادات هوية التطبيق لم يُطبَّق على Supabase بعد. يتم عرض الهوية الافتراضية مؤقتاً.';
