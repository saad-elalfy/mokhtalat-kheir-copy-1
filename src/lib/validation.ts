import { z } from 'zod';
import { normalizeDigits, roundHalfUp2 } from './normalize';
import { compareEgp, isPositiveFiniteDecimal, parseEgpToCents } from './money';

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

// =============================================================================
// Increment 02 — Financial Validation Schemas (MOD-03, MOD-04, MOD-05)
// =============================================================================

export const donationSchema = z
  .object({
    campaign_id: z.string().uuid('يرجى اختيار حملة صحيحة.'),
    donation_kind: z.enum(['cash', 'in_kind']),
    donation_date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'تاريخ التبرع غير صحيح.'),
    collector_user_id: z.string().uuid('يرجى اختيار المحصل.'),
    custodian_kind: z.enum(['treasury', 'member']),
    custodian_user_id: z.string().optional(),
    amount_raw: z.string().optional(),
    item_name: z.string().trim().optional(),
    quantity_raw: z.string().optional(),
    unit_of_measure: z.string().trim().optional(),
    estimated_value_raw: z.string().optional(),
    is_anonymous: z.boolean(),
    donor_name: z.string().trim().max(120).optional(),
    donor_phone: z.string().trim().max(30).optional(),
    purpose_tag: z.string().trim().max(100).optional(),
    source_reference: z.string().trim().max(120).optional(),
    notes: z.string().trim().max(500).optional(),
  })
  .superRefine((val, ctx) => {
    if (val.custodian_kind === 'member' && (!val.custodian_user_id || !z.string().uuid().safeParse(val.custodian_user_id).success)) {
      ctx.addIssue({ code: z.ZodIssueCode.custom, message: 'يرجى اختيار العضو صاحب العهدة.', path: ['custodian_user_id'] });
    }
    if (val.donation_kind === 'cash') {
      const cents = parseEgpToCents(val.amount_raw);
      if (cents === null || cents <= 0n) {
        ctx.addIssue({ code: z.ZodIssueCode.custom, message: 'أدخل مبلغ تبرع نقدي صحيح أكبر من صفر.', path: ['amount_raw'] });
      }
    } else {
      if (!val.item_name || val.item_name.length < 2) {
        ctx.addIssue({ code: z.ZodIssueCode.custom, message: 'وصف الصنف العيني مطلوب (حرفان على الأقل).', path: ['item_name'] });
      }
      if (!isPositiveFiniteDecimal(val.quantity_raw)) {
        ctx.addIssue({ code: z.ZodIssueCode.custom, message: 'أدخل كمية عينية موجبة وصحيحة.', path: ['quantity_raw'] });
      }
      if (!val.unit_of_measure || val.unit_of_measure.length < 1) {
        ctx.addIssue({ code: z.ZodIssueCode.custom, message: 'وحدة القياس مطلوبة.', path: ['unit_of_measure'] });
      }
      if (val.estimated_value_raw && val.estimated_value_raw.trim() !== '') {
        const estCents = parseEgpToCents(val.estimated_value_raw);
        if (estCents === null || estCents < 0n) {
          ctx.addIssue({ code: z.ZodIssueCode.custom, message: 'القيمة التقديرية غير صالحة.', path: ['estimated_value_raw'] });
        }
      }
    }
  });

export const expenseSchema = z
  .object({
    campaign_id: z.string().uuid('يرجى اختيار حملة صحيحة.'),
    category: z.string().trim().min(2, 'فئة المصروف مطلوبة.'),
    description: z.string().trim().min(2, 'وصف المصروف مطلوب (حرفان على الأقل).').max(200),
    expense_date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'تاريخ المصروف غير صحيح.'),
    purchaser_user_id: z.string().uuid('يرجى اختيار العضو المشتري.'),
    funding_mode: z.enum(['campaign', 'personal', 'mixed']),
    payment_custodian_kind: z.enum(['treasury', 'member']).optional(),
    payment_custodian_user_id: z.string().optional(),
    total_raw: z.string().trim().min(1, 'يرجى إدخال إجمالي المصروف.'),
    campaign_funded_raw: z.string().optional(),
    personal_funded_raw: z.string().optional(),
    quantity_raw: z.string().optional(),
    unit_price_raw: z.string().optional(),
    supplier_name: z.string().trim().max(120).optional(),
    notes: z.string().trim().max(500).optional(),
  })
  .superRefine((val, ctx) => {
    const totalCents = parseEgpToCents(val.total_raw);
    if (totalCents === null || totalCents <= 0n) {
      ctx.addIssue({ code: z.ZodIssueCode.custom, message: 'أدخل إجمالي مصروف صحيح أكبر من صفر.', path: ['total_raw'] });
      return;
    }

    if (val.funding_mode === 'mixed') {
      const campCents = parseEgpToCents(val.campaign_funded_raw);
      const persCents = parseEgpToCents(val.personal_funded_raw);
      if (campCents === null || campCents < 0n) {
        ctx.addIssue({ code: z.ZodIssueCode.custom, message: 'أدخل حصة الحملة بشكل صحيح.', path: ['campaign_funded_raw'] });
        return;
      }
      if (persCents === null || persCents < 0n) {
        ctx.addIssue({ code: z.ZodIssueCode.custom, message: 'أدخل الحصة الشخصية بشكل صحيح.', path: ['personal_funded_raw'] });
        return;
      }
      if (campCents + persCents !== totalCents) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          message: 'يجب أن يساوي (حصة الحملة + الحصة الشخصية) إجمالي المصروف تماماً.',
          path: ['campaign_funded_raw'],
        });
      }
    }

    if (val.funding_mode === 'campaign' || (val.funding_mode === 'mixed' && (parseEgpToCents(val.campaign_funded_raw) ?? 0n) > 0n)) {
      if (!val.payment_custodian_kind) {
        ctx.addIssue({ code: z.ZodIssueCode.custom, message: 'يرجى تحديد مصدر الدفع من أموال الحملة.', path: ['payment_custodian_kind'] });
      }
      if (
        val.payment_custodian_kind === 'member' &&
        (!val.payment_custodian_user_id || !z.string().uuid().safeParse(val.payment_custodian_user_id).success)
      ) {
        ctx.addIssue({ code: z.ZodIssueCode.custom, message: 'يرجى تحديد صاحب العهدة.', path: ['payment_custodian_user_id'] });
      }
    }

    if (val.quantity_raw && val.quantity_raw.trim() !== '' && !isPositiveFiniteDecimal(val.quantity_raw)) {
      ctx.addIssue({ code: z.ZodIssueCode.custom, message: 'الكمية غير صالحة.', path: ['quantity_raw'] });
    }
    if (val.unit_price_raw && val.unit_price_raw.trim() !== '') {
      const clean = normalizeDigits(val.unit_price_raw).trim();
      if (!/^\d+(?:\.\d+)?$/.test(clean)) {
        ctx.addIssue({ code: z.ZodIssueCode.custom, message: 'سعر الوحدة غير صالح.', path: ['unit_price_raw'] });
      }
    }
  });

export const transferSchema = z
  .object({
    campaign_id: z.string().uuid(),
    from_custodian_kind: z.enum(['treasury', 'member']),
    from_custodian_user_id: z.string().optional(),
    to_custodian_kind: z.enum(['treasury', 'member']),
    to_custodian_user_id: z.string().optional(),
    amount_raw: z.string().trim().min(1, 'يرجى إدخال مبلغ التحويل.'),
    transfer_date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'تاريخ التحويل غير صحيح.'),
    available_egp: z.string().optional(),
    notes: z.string().trim().max(500).optional(),
  })
  .superRefine((val, ctx) => {
    const cents = parseEgpToCents(val.amount_raw);
    if (cents === null || cents <= 0n) {
      ctx.addIssue({ code: z.ZodIssueCode.custom, message: 'أدخل مبلغ تحويل صحيح أكبر من صفر.', path: ['amount_raw'] });
      return;
    }
    if (val.from_custodian_kind === 'member' && !z.string().uuid().safeParse(val.from_custodian_user_id).success) {
      ctx.addIssue({ code: z.ZodIssueCode.custom, message: 'يرجى تحديد المرسل.', path: ['from_custodian_user_id'] });
    }
    if (val.to_custodian_kind === 'member' && !z.string().uuid().safeParse(val.to_custodian_user_id).success) {
      ctx.addIssue({ code: z.ZodIssueCode.custom, message: 'يرجى تحديد المستلم.', path: ['to_custodian_user_id'] });
    }
    if (
      val.from_custodian_kind === val.to_custodian_kind &&
      (val.from_custodian_user_id ?? '') === (val.to_custodian_user_id ?? '')
    ) {
      ctx.addIssue({ code: z.ZodIssueCode.custom, message: 'لا يمكن التحويل لنفس حساب العهدة.', path: ['to_custodian_user_id'] });
    }
    if (val.available_egp !== undefined) {
      const cmp = compareEgp(val.amount_raw, val.available_egp);
      if (cmp !== null && cmp > 0) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          message: 'مبلغ التحويل يتجاوز الرصيد المتاح حالياً (بعد خصم المحجوز).',
          path: ['amount_raw'],
        });
      }
    }
  });

export const reversalSchema = z.object({
  reason: z.string().trim().min(5, 'سبب العكس المالي مطلوب (5 أحرف على الأقل).').max(500),
});

// =============================================================================
// Increment 03 — Beneficiary & Merge Validation Schemas (MOD-06)
// =============================================================================

export const beneficiarySchema = z
  .object({
    campaign_id: z.string().uuid('يرجى اختيار حملة صحيحة.'),
    full_name: z.string().trim().min(2, 'الاسم الكامل للمستحق مطلوب (حرفان على الأقل).').max(150),
    nickname: z.string().trim().max(80).optional(),
    phone: z.string().trim().max(30).optional(),
    phone_owner: z.string().trim().max(80).optional(),
    address: z.string().trim().max(250).optional(),
    referral: z.string().trim().max(120).optional(),
    family_info: z.string().trim().max(300).optional(),
    notes: z.string().trim().max(500).optional(),
    allocation_notes: z.string().trim().max(300).optional(),
    national_id_raw: z.string().trim().optional(),
  })
  .superRefine((val, ctx) => {
    if (val.national_id_raw) {
      const normalized = normalizeDigits(val.national_id_raw).replace(/[^0-9]/g, '');
      if (normalized && !/^[0-9]{14}$/.test(normalized)) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          message: 'الرقم القومي يجب أن يتكون من 14 رقماً (أو اتركه فارغاً).',
          path: ['national_id_raw'],
        });
      }
    }
  });

export const beneficiaryMergeSchema = z
  .object({
    source_id: z.string().uuid(),
    target_id: z.string().uuid(),
    reason: z.string().trim().min(5, 'سبب الدمج اليدوي مطلوب (5 أحرف على الأقل).').max(500),
  })
  .refine((val) => val.source_id !== val.target_id, {
    message: 'لا يمكن دمج السجل مع نفسه.',
    path: ['target_id'],
  });


// =============================================================================
// Increment 03 — Beneficiary & Merge Validation Schemas (MOD-06)
// =============================================================================

export const beneficiarySchema = z
  .object({
    campaign_id: z.string().uuid('يرجى اختيار حملة صحيحة.'),
    full_name: z.string().trim().min(2, 'الاسم الكامل للمستحق مطلوب (حرفان على الأقل).').max(150),
    nickname: z.string().trim().max(80).optional(),
    phone: z.string().trim().max(30).optional(),
    phone_owner: z.string().trim().max(80).optional(),
    address: z.string().trim().max(250).optional(),
    referral: z.string().trim().max(120).optional(),
    family_info: z.string().trim().max(300).optional(),
    notes: z.string().trim().max(500).optional(),
    allocation_notes: z.string().trim().max(300).optional(),
    national_id_raw: z.string().trim().optional(),
  })
  .superRefine((val, ctx) => {
    if (val.national_id_raw) {
      const normalized = normalizeDigits(val.national_id_raw).replace(/[^0-9]/g, '');
      if (normalized && !/^[0-9]{14}$/.test(normalized)) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          message: 'الرقم القومي يجب أن يتكون من 14 رقماً (أو اتركه فارغاً).',
          path: ['national_id_raw'],
        });
      }
    }
  });

export const beneficiaryMergeSchema = z
  .object({
    source_id: z.string().uuid(),
    target_id: z.string().uuid(),
    reason: z.string().trim().min(5, 'سبب الدمج اليدوي مطلوب (5 أحرف على الأقل).').max(500),
  })
  .refine((val) => val.source_id !== val.target_id, {
    message: 'لا يمكن دمج السجل مع نفسه.',
    path: ['target_id'],
  });


