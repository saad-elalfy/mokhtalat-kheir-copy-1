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
        val.grant_pii_export)
    ) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: 'صلاحيات عرض الهوية أو السجل بين الحملات أو التصدير غير متاحة لدور عضو الفريق.',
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
      if (campCents === null || campCents <= 0n) {
        ctx.addIssue({ code: z.ZodIssueCode.custom, message: 'في الدفع المختلط يجب أن يكون المبلغ المدفوع من أموال الحملة أكبر من صفر.', path: ['campaign_funded_raw'] });
        return;
      }
      if (persCents === null || persCents <= 0n) {
        ctx.addIssue({ code: z.ZodIssueCode.custom, message: 'في الدفع المختلط يجب أن يكون المبلغ المدفوع من المال الشخصي أكبر من صفر.', path: ['personal_funded_raw'] });
        return;
      }
      if (campCents + persCents !== totalCents) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          message: 'يجب أن يساوي (المبلغ من أموال الحملة + المبلغ من المال الشخصي) إجمالي المصروف تماماً.',
          path: ['campaign_funded_raw'],
        });
      }
    }

    if (val.funding_mode === 'campaign' || val.funding_mode === 'mixed') {
      if (!val.payment_custodian_kind) {
        ctx.addIssue({ code: z.ZodIssueCode.custom, message: 'يرجى تحديد العهدة المستخدمة للدفع.', path: ['payment_custodian_kind'] });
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
// Increment 04 — Bag Requests, Preparation, Handover & Distribution (MOD-07/08)
// =============================================================================

export function parsePositiveInt(raw: string | undefined | null): number | null {
  if (!raw) return null;
  const clean = normalizeDigits(raw).trim();
  if (!/^[0-9]+$/.test(clean)) return null;
  const n = Number(clean);
  if (!Number.isSafeInteger(n) || n <= 0 || n > 100000) return null;
  return n;
}

const isoDateRegex = /^\d{4}-\d{2}-\d{2}$/;

export const bagRequestSchema = z
  .object({
    campaign_id: z.string().uuid('يرجى اختيار حملة صحيحة.'),
    requested_qty_raw: z.string().trim().min(1, 'يرجى إدخال عدد الشنط المطلوبة.'),
    request_date: z.string().regex(isoDateRegex, 'تاريخ الطلب غير صحيح.'),
    beneficiary_hints: z.string().trim().max(500).optional(),
    notes: z.string().trim().max(500).optional(),
  })
  .superRefine((val, ctx) => {
    if (parsePositiveInt(val.requested_qty_raw) === null) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: 'أدخل عدداً صحيحاً موجباً للشنط (1 إلى 100,000).',
        path: ['requested_qty_raw'],
      });
    }
  });

export const bagReviewSchema = z
  .object({
    request_id: z.string().uuid(),
    decision: z.enum(['approve', 'reject']),
    requested_qty: z.number().int().positive(),
    approved_qty_raw: z.string().optional(),
    decision_notes: z.string().trim().max(500).optional(),
  })
  .superRefine((val, ctx) => {
    if (val.decision === 'approve') {
      const qty = parsePositiveInt(val.approved_qty_raw);
      if (qty === null || qty > val.requested_qty) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          message: `الكمية المعتمدة يجب أن تكون بين 1 و ${val.requested_qty}.`,
          path: ['approved_qty_raw'],
        });
      }
    }
  });

export const bagPrepSchema = z
  .object({
    campaign_id: z.string().uuid(),
    qty_prepared_raw: z.string().trim().min(1, 'يرجى إدخال عدد الشنط المجهزة.'),
    batch_date: z.string().regex(isoDateRegex, 'تاريخ التجهيز غير صحيح.'),
    batch_ref: z.string().trim().max(80).optional(),
    notes: z.string().trim().max(500).optional(),
    in_kind_donation_id: z.string().optional(),
    in_kind_consumed_raw: z.string().optional(),
    in_kind_remaining_qty: z.string().optional(),
  })
  .superRefine((val, ctx) => {
    if (parsePositiveInt(val.qty_prepared_raw) === null) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: 'أدخل عدداً صحيحاً موجباً للشنط المجهزة.',
        path: ['qty_prepared_raw'],
      });
    }
    if (val.in_kind_donation_id && val.in_kind_donation_id.trim() !== '') {
      if (!z.string().uuid().safeParse(val.in_kind_donation_id).success) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          message: 'يرجى اختيار تبرع عيني صالح.',
          path: ['in_kind_donation_id'],
        });
      }
      if (!isPositiveFiniteDecimal(val.in_kind_consumed_raw)) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          message: 'أدخل كمية استهلاك عيني موجبة وصحيحة.',
          path: ['in_kind_consumed_raw'],
        });
      } else if (val.in_kind_remaining_qty !== undefined) {
        const used = Number(normalizeDigits(val.in_kind_consumed_raw ?? ''));
        const rem = Number(normalizeDigits(val.in_kind_remaining_qty));
        if (Number.isFinite(used) && Number.isFinite(rem) && used > rem + 1e-9) {
          ctx.addIssue({
            code: z.ZodIssueCode.custom,
            message: `الكمية المستهلكة تتجاوز المتبقي من الصنف العيني (${val.in_kind_remaining_qty}).`,
            path: ['in_kind_consumed_raw'],
          });
        }
      }
    }
  });

export const bagHandoverSchema = z
  .object({
    campaign_id: z.string().uuid(),
    member_user_id: z.string().uuid('يرجى اختيار العضو المستلم.'),
    qty_raw: z.string().trim().min(1, 'يرجى إدخال عدد الشنط المسلّمة للعضو.'),
    request_id: z.string().optional(),
    handover_date: z.string().regex(isoDateRegex, 'تاريخ التسليم غير صحيح.'),
    available_stock_qty: z.number().int().nonnegative().optional(),
    request_remaining_qty: z.number().int().nonnegative().optional(),
    notes: z.string().trim().max(500).optional(),
  })
  .superRefine((val, ctx) => {
    const qty = parsePositiveInt(val.qty_raw);
    if (qty === null) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: 'أدخل عدداً صحيحاً موجباً للتسليم.',
        path: ['qty_raw'],
      });
      return;
    }
    if (val.available_stock_qty !== undefined && qty > val.available_stock_qty) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: `الكمية تتجاوز الشنط المتاحة حالياً (${val.available_stock_qty}).`,
        path: ['qty_raw'],
      });
    }
    if (val.request_id && val.request_remaining_qty !== undefined && qty > val.request_remaining_qty) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: `الكمية تتجاوز المتبقي المعتمد في الطلب (${val.request_remaining_qty}).`,
        path: ['qty_raw'],
      });
    }
  });

export const bagDistributionSchema = z
  .object({
    campaign_id: z.string().uuid(),
    distribution_kind: z.enum(['named', 'unnamed']),
    member_user_id: z.string().uuid('يرجى تحديد صاحب العهدة.'),
    beneficiary_id: z.string().optional(),
    qty_raw: z.string().trim().min(1, 'يرجى إدخال عدد الشنط الموزعة.'),
    distribution_date: z.string().regex(isoDateRegex, 'تاريخ التوزيع غير صحيح.'),
    area: z.string().trim().max(120).optional(),
    notes: z.string().trim().max(500).optional(),
    is_additional_delivery: z.boolean(),
    additional_reason: z.string().trim().max(300).optional(),
    available_custody_qty: z.number().int().nonnegative().optional(),
  })
  .superRefine((val, ctx) => {
    const qty = parsePositiveInt(val.qty_raw);
    if (qty === null) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: 'أدخل عدداً صحيحاً موجباً للشنط.',
        path: ['qty_raw'],
      });
      return;
    }
    if (val.available_custody_qty !== undefined && qty > val.available_custody_qty) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: `الكمية تتجاوز عهدة الشنط المتاحة (${val.available_custody_qty}).`,
        path: ['qty_raw'],
      });
    }
    if (val.distribution_kind === 'named') {
      if (!val.beneficiary_id || !z.string().uuid().safeParse(val.beneficiary_id).success) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          message: 'يرجى اختيار المستحق المسجل.',
          path: ['beneficiary_id'],
        });
      }
      if (val.is_additional_delivery && (!val.additional_reason || val.additional_reason.length < 3)) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          message: 'سبب التسليم الإضافي مطلوب (3 أحرف على الأقل).',
          path: ['additional_reason'],
        });
      }
    }
  });

export const bagLinkProposalSchema = z
  .object({
    campaign_id: z.string().uuid(),
    source_unnamed_id: z.string().uuid('يرجى اختيار سجل التوزيع العام.'),
    beneficiary_id: z.string().uuid('يرجى اختيار المستحق.'),
    qty_raw: z.string().trim().min(1, 'يرجى إدخال الكمية المراد ربطها.'),
    remaining_unnamed_qty: z.number().int().nonnegative().optional(),
    notes: z.string().trim().max(500).optional(),
  })
  .superRefine((val, ctx) => {
    const qty = parsePositiveInt(val.qty_raw);
    if (qty === null) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: 'أدخل عدداً صحيحاً موجباً.',
        path: ['qty_raw'],
      });
      return;
    }
    if (val.remaining_unnamed_qty !== undefined && qty > val.remaining_unnamed_qty) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: `الكمية تتجاوز المتبقي من التوزيع العام (${val.remaining_unnamed_qty}).`,
        path: ['qty_raw'],
      });
    }
  });

export const bagIssueSchema = z
  .object({
    campaign_id: z.string().uuid(),
    issue_kind: z.enum(['return', 'damage', 'loss']),
    source_kind: z.enum(['member_custody', 'available_stock']),
    member_user_id: z.string().optional(),
    qty_raw: z.string().trim().min(1, 'يرجى إدخال الكمية.'),
    issue_date: z.string().regex(isoDateRegex, 'تاريخ الحركة غير صحيح.'),
    reason: z.string().trim().min(3, 'يرجى توضيح السبب (3 أحرف على الأقل).').max(500),
    max_qty: z.number().int().nonnegative().optional(),
  })
  .superRefine((val, ctx) => {
    if (val.source_kind === 'available_stock' && val.issue_kind === 'return') {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: 'لا يمكن تسجيل مرتجع من المخزون المتاح نفسه.',
        path: ['issue_kind'],
      });
    }
    if (val.source_kind === 'member_custody' && (!val.member_user_id || !z.string().uuid().safeParse(val.member_user_id).success)) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: 'يرجى تحديد العضو صاحب العهدة.',
        path: ['member_user_id'],
      });
    }
    const qty = parsePositiveInt(val.qty_raw);
    if (qty === null) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: 'أدخل عدداً صحيحاً موجباً.',
        path: ['qty_raw'],
      });
      return;
    }
    if (val.max_qty !== undefined && qty > val.max_qty) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: `الكمية تتجاوز الرصيد المتاح (${val.max_qty}).`,
        path: ['qty_raw'],
      });
    }
  });

export const bagDisputeResolutionSchema = z.object({
  issue_id: z.string().uuid(),
  outcome: z.enum(['restored_to_available', 'confirmed_loss_damage', 'returned_to_custody']),
  reason: z.string().trim().min(5, 'سبب التسوية الموثق مطلوب (5 أحرف على الأقل).').max(500),
});

