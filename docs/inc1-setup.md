# دليل ربط بيئة التطوير (Increment 01 — Owner Setup Guide)

> هذا الدليل مخصص **لمالك المشروع فقط** لربط GitHub ومشروع Supabase **للتطوير فقط (`mokhtalat-kheir-dev`)**. **لا تشارك أي كلمات مرور أو مفاتيح سرية داخل المحادثة أو Git.**

## 1. ربط مستودع GitHub الخاص (`mokhtalat-kheir`)
1. أنشئ مستودعاً خاصاً (**Private**) على: https://github.com/new باسم `mokhtalat-kheir`.
2. لا تجعله عاماً (**Public**) ولا تضف ملف `.env` أو أي مفاتيح.
3. بعد تصدير أو نسخ ملفات المشروع محلياً:
   ```bash
   git init -b main
   git add .
   git status   # تأكد من عدم ظهور .env أو أي أسرار
   git commit -m "chore(inc1): add MKMS foundation, auth, campaigns and RLS migrations"
   git remote add origin https://github.com/<OWNER>/mokhtalat-kheir.git
   git push -u origin main
   ```

## 2. إنشاء مشروع Supabase للتطوير فقط (`mokhtalat-kheir-dev`)
1. افتح https://supabase.com/dashboard وأنشئ مشروعاً جديداً للتطوير باسم `mokhtalat-kheir-dev` (اختر المنطقة، كلمة مرور قوية لقاعدة البيانات، والخطة المناسبة لك).
2. **لا تستخدم بيانات مستحقين حقيقية أو صور بطاقات حقيقية في بيئة التطوير** (`P06` / `OQ-06`).
3. اترك مشروع الإنتاج منفصلاً ومؤجلاً حتى ما قبل الإطلاق.

## 3. ضبط متغيرات البيئة (الأسماء فقط)
أضف القيمتين التاليتين داخل إعدادات الأسرار / ملف `.env` المحلي (مُتجاهل في `.gitignore`):
- `VITE_SUPABASE_URL` — رابط المشروع (Project URL)
- `VITE_SUPABASE_ANON_KEY` — المفتاح العام للعميل (`anon` / publishable key فقط)

> **تحذير أمني:** لا تضع مفتاح `service_role` أو أي مفتاح سري داخل أي متغير يبدأ بـ `VITE_`.

## 4. ضبط Authentication Redirect URLs
في لوحة تحكم Supabase (`Authentication -> URL Configuration`):
- **Site URL:** رابط المعاينة الفعلي للتطوير فقط (بدون wildcard واسع `*`).
- **Redirect URLs:** أضف رابط المعاينة الفعلي فقط.
- يُنصح بإيقاف التسجيل العام (`Enable Sign Ups: Off`) واستخدام الدعوة/الإنشاء من لوحة التحكم فقط، مع بقاء القاعدة مغلقة افتراضياً (`status = 'deactivated'`) لأي حساب جديد.

## 5. تطبيق ترحيلات الأساس (Migrations) بالترتيب
في **SQL Editor** لمشروع `mokhtalat-kheir-dev` (أو عبر Supabase CLI بعد تسجيل الدخول):
1. شغّل `supabase/migrations/20261224000100_inc1_foundation.sql`
2. شغّل `supabase/migrations/20261224000200_inc1_rpcs.sql`

## 6. التهيئة الآمنة لحساب المدير الأول (بدون كلمات مرور مكتوبة في الكود)
1. من `Authentication -> Users` أنشئ حسابك الشخصي في بيئة التطوير.
2. انسخ الـ `UUID` الخاص به.
3. افتح `supabase/bootstrap_admin.sql` واستبدل `<INITIAL_ADMIN_USER_UUID>` بالـ UUID ثم نفّذه **مرة واحدة فقط** (يُقفل تلقائياً بعد أول تنفيذ).

## 7. البيانات التجريبية الوهمية واختبارات RLS الحية (`T007`)
1. أنشئ 4 حسابات اختبار وهمية (`admin-test@example.invalid`, `supervisor-test@example.invalid`, `member-test@example.invalid`, `deactivated-test@example.invalid`) عبر لوحة التحكم.
2. استبدل الـ UUIDs الأربعة في `supabase/seed.sql` وشغّله على مشروع التطوير فقط.
3. شغّل اختبارات RLS الحية محلياً بتمرير متغيرات البيئة (بدون طباعة أو حفظ كلمات المرور في Git).
