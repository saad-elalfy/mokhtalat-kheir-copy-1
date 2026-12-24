import { supabase } from '../../lib/supabase';
import {
  computeFileSha256Hex,
  idImageExtensionForMime,
  validateIdImageMeta,
} from '../../lib/beneficiary';
import { isMissingDbObjectError, PENDING_INC3_MIGRATION_MSG_AR } from '../../lib/supabaseErrors';
import type { IdDocumentSide } from '../../types/domain';

const BUCKET = 'beneficiary-ids';

export interface UploadIdResult {
  documentId?: string;
  error?: string;
}

/**
 * Uploads an optional front/back national ID image into the PRIVATE `beneficiary-ids` bucket
 * and records metadata via RPC `register_beneficiary_id_document`.
 * Uploading NEVER grants viewing permission (OQ-05, OQ-33, PM #23–#24).
 */
export async function uploadAndRegisterBeneficiaryId(
  campaignId: string,
  beneficiaryId: string,
  side: IdDocumentSide,
  file: File
): Promise<UploadIdResult> {
  if (!supabase) return { error: 'الاتصال بـ Supabase غير مهيأ.' };

  const validationError = validateIdImageMeta(file);
  if (validationError) return { error: validationError };

  const fileId =
    typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
      ? crypto.randomUUID()
      : `${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
  const storageKey = `${campaignId}/${beneficiaryId}/${side}/${fileId}.${idImageExtensionForMime(file.type)}`;
  const sha256Hex = await computeFileSha256Hex(file);

  const { error: uploadError } = await supabase.storage.from(BUCKET).upload(storageKey, file, {
    contentType: file.type,
    upsert: false,
  });

  if (uploadError) {
    return {
      error:
        'تعذر رفع صورة البطاقة إلى المخزن الخاص. تأكد من تطبيق ترحيلات المرحلة الثالثة ووجود حاوية beneficiary-ids الخاصة.',
    };
  }

  const { data, error: rpcError } = await supabase.rpc('register_beneficiary_id_document', {
    p_campaign_id: campaignId,
    p_beneficiary_id: beneficiaryId,
    p_side: side,
    p_private_storage_key: storageKey,
    p_mime_type: file.type,
    p_file_size_bytes: file.size,
    p_sha256_hex: sha256Hex,
  });

  if (rpcError) {
    if (isMissingDbObjectError(rpcError)) {
      return { error: PENDING_INC3_MIGRATION_MSG_AR };
    }
    return {
      error: rpcError.message || 'تم رفع الملف لكن تعذر تسجيل بياناته. يرجى إبلاغ المدير.',
    };
  }

  return { documentId: typeof data === 'string' ? data : undefined };
}

export interface SignedIdViewResult {
  signedUrl?: string;
  expiresInSeconds?: number;
  error?: string;
}

/**
 * Requests a short-lived signed URL exclusively through the trusted Supabase Edge Function
 * `sign-beneficiary-id` (F-01 / DEC-050 / T019).
 * Never calls storage.from('beneficiary-ids').createSignedUrl() from the browser directly.
 */
export async function requestSignedBeneficiaryIdUrl(
  campaignId: string,
  documentId: string
): Promise<SignedIdViewResult> {
  if (!supabase) return { error: 'الاتصال بـ Supabase غير مهيأ.' };

  try {
    const { data, error } = await supabase.functions.invoke('sign-beneficiary-id', {
      body: { campaignId, documentId },
    });

    if (error) {
      const msg = String(error.message ?? '').toLowerCase();
      if (msg.includes('403') || msg.includes('forbidden')) {
        return { error: 'غير مصرح لك بعرض صورة البطاقة القومية. رفع الصورة لا يمنح صلاحية العرض.' };
      }
      return {
        error:
          'تعذر إصدار رابط العرض المؤقت. تأكد من نشر دالة sign-beneficiary-id على Supabase وتوفر صلاحية العرض الصريحة.',
      };
    }

    const payload = data as { signedUrl?: unknown; expiresInSeconds?: unknown; error?: unknown } | null;
    if (payload && typeof payload.signedUrl === 'string' && payload.signedUrl.startsWith('https://')) {
      return {
        signedUrl: payload.signedUrl,
        expiresInSeconds:
          typeof payload.expiresInSeconds === 'number' ? payload.expiresInSeconds : 60,
      };
    }
    return {
      error:
        typeof payload?.error === 'string'
          ? payload.error
          : 'تعذر الحصول على رابط العرض المؤقت الآمن.',
    };
  } catch {
    return { error: 'تعذر الاتصال بخدمة عرض البطاقات الآمنة.' };
  }
}
