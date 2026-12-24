import { supabase } from '../../lib/supabase';

const BUCKET = 'expense-receipts';
const MAX_BYTES = 5 * 1024 * 1024; // 5 MB
const ALLOWED_MIME = new Set(['image/jpeg', 'image/png', 'image/webp', 'application/pdf']);

function safeExtension(file: File): string {
  if (file.type === 'application/pdf') return 'pdf';
  if (file.type === 'image/png') return 'png';
  if (file.type === 'image/webp') return 'webp';
  return 'jpg';
}

export async function uploadExpenseReceipt(
  campaignId: string,
  userId: string,
  file: File
): Promise<{ path?: string; error?: string }> {
  if (!supabase) return { error: 'الاتصال غير مهيأ.' };
  if (!ALLOWED_MIME.has(file.type)) {
    return { error: 'نوع الملف غير مدعوم. المسموح: JPG, PNG, WebP, PDF.' };
  }
  if (file.size > MAX_BYTES) {
    return { error: 'حجم الإيصال يتجاوز الحد الأقصى (5 ميجابايت).' };
  }

  const fileId =
    typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
      ? crypto.randomUUID()
      : `${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
  const path = `${campaignId}/${userId}/${fileId}.${safeExtension(file)}`;

  const { error } = await supabase.storage.from(BUCKET).upload(path, file, {
    contentType: file.type,
    upsert: false,
  });

  if (error) {
    return { error: 'تعذر رفع صورة الإيصال. يمكنك حفظ المصروف بدون إيصال.' };
  }
  return { path };
}

export async function createReceiptSignedUrl(path: string): Promise<{ url?: string; error?: string }> {
  if (!supabase) return { error: 'الاتصال غير مهيأ.' };
  if (!path || path.includes('..')) return { error: 'مسار الإيصال غير صالح.' };

  const { data, error } = await supabase.storage.from(BUCKET).createSignedUrl(path, 120);
  if (error || !data?.signedUrl) {
    return { error: 'غير مصرح لك بعرض هذا الإيصال أو تعذر فتح الرابط المؤقت.' };
  }
  return { url: data.signedUrl };
}
