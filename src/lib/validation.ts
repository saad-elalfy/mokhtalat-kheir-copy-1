import { z } from 'zod';
import { normalizeDigits, roundHalfUp2 } from './normalize';

/**
 * Shared Zod validation schemas for Increment 01 (MOD-01, MOD-02).
 * Mirrors trusted PostgreSQL RPC checks for instant Arabic UX feedback (P05 / NFR-011).
 */

export const loginSchema = z.object({
  email: z.string().trim().email('يرجى إدخال بريد إلكتروني صحيح.'),
  password: z.string().min(6, 'كلمة المرور مطلوبة (6 أحرف على الأقل).'),
});

export const createCampaignSchema = z
  .object({
    name: z.string().trim().min(2, 'اسم الحملة مطلوب (حرفان على الأقل).').max(120),
    campaign_type: z.string().trim().min(2, 'نوع الحملة مطلوب.').max(80),
    description: z.string().trim().max(500).optional(),
    objectives: z.string().trim().max(500).optional(),
    start_date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'تاريخ البداية غير صحيح.'),
    end_date: z
      .string()
      .optional()
      .refine((v) => !v || /^\d{4}-\d{2}-\d{2}$/.test(v), 'تاريخ النهاية غير صحيح.'),
    status: z.enum(['draft', 'active']),
  })
  .refine((data) => !data.end_date || data.end_date >= data.start_date, {
    message: 'تاريخ النهاية لا يمكن أن يسبق تاريخ البداية.',
    path: ['end_date'],
  });

export const openingBalanceSchema = z
  .object({
    campaign_id: z.string().uuid('يرجى اختيار حملة صحيحة.'),
    custodian_kind: z.enum(['treasury', 'member']),
    custodian_user_id: z.string().optional(),
    amount_raw: z.string().trim().min(1, 'يرجى إدخال مبلغ الرصيد الافتتاحي (أو 0 مع تأكيد عدم وجود عهد سابقة).'),
    no_prior_custody_verified: z.boolean(),
    source_reference: z.string().trim().optional(),
    notes: z.string().trim().max(500).optional(),
  })
  .superRefine((val, ctx) => {
    const rounded = roundHalfUp2(val.amount_raw);
    if (rounded === null) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: 'يرجى إدخال رقم صحيح للمبلغ.',
        path: ['amount_raw'],
      });
      return;
    }
    if (rounded.startsWith('-')) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: 'لا يمكن أن يكون الرصيد الافتتاحي سالباً.',
        path: ['amount_raw'],
      });
      return;
    }
    const isZero = rounded === '0.00';
    if (isZero && !val.no_prior_custody_verified) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: 'لا يُسمح برصيد افتتاحي صفري إلا بعد التحقق من عدم وجود عهد سابقة (OQ-09).',
        path: ['no_prior_custody_verified'],
      });
    }
    if (!isZero && (!val.source_reference || val.source_reference.length < 3)) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: 'الرصيد الافتتاحي الموجب يتطلب مرجعاً موثقاً للمصدر (3 أحرف على الأقل).',
        path: ['source_reference'],
      });
    }
    if (val.custodian_kind === 'member' && (!val.custodian_user_id || !z.string().uuid().safeParse(val.custodian_user_id).success)) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: 'يرجى اختيار العضو صاحب العهدة.',
        path: ['custodian_user_id'],
      });
    }
  });

export const membershipSchema = z
  .object({
    campaign_id: z.string().uuid(),
    user_id: z.string().uuid(),
    role: z.enum(['admin', 'supervisor', 'member']),
    is_active: z.boolean(),
    grant_id_view: z.boolean(),
    grant_treasury_custodian: z.boolean(),
    grant_reimburse_payer: z.boolean(),
    grant_bag_prep: z.boolean(),
    grant_cross_campaign_aid_history: z.boolean(),
    grant_pii_export: z.boolean(),
    reason: z.string().trim().max(300).optional(),
  })
  .superRefine((val, ctx) => {
    if (
      val.role === 'member' &&
      (val.grant_id_view ||
        val.grant_cross_campaign_aid_history ||
        val.grant_pii_export ||
        val.grant_treasury_custodian)
    ) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: 'الصلاحيات الحساسة (عرض الهوية/الخزينة/السجل بين الحملات/تصدير بيانات المستحقين) غير متاحة لدور عضو الفريق.',
        path: ['role'],
      });
    }
  });

export function normalizePhoneInput(raw: string): string {
  return normalizeDigits(raw).replace(/[\s\-()]/g, '');
}
