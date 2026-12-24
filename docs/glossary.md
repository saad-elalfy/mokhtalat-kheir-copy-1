# Business Glossary — Mokhtalat Kheir (`MKMS`)

> **Status:** Approved Baseline (Expanded for Phase 01 System Specification)  
> **Primary Language:** Arabic (`ar`) with English equivalents  
> **Last Updated:** 2026-12-24

This glossary standardizes domain and governance terminology across all MKMS specifications, models, UI copy, reports, and documentation.

---

## 1. Identity & Project Terms

| English Term | Arabic Term | Definition |
| :--- | :--- | :--- |
| **Mokhtalat Kheir** | خير المختلط | Official application name for the digital platform serving **جروب الخير**. |
| **MKMS** | نظام إدارة خير المختلط | Project code for Mokhtalat Kheir Management System. |
| **Community Group (جروب الخير)** | جروب الخير | The local charitable community group in El Mokhtalat, Mansoura, Dakahlia, Egypt. Not a legally registered charity/foundation unless confirmed (`OQ-11`). |
| **Campaign** | حملة | A bounded charitable initiative (e.g., Ramadan Food Bag Campaign) that scopes operational and financial records. |
| **MVP V1.0.0** | الإصدار الأولي | Minimum Viable Product replacing Excel workflows without ERP/CRM overhead. |

---

## 2. Financial & Custody Terms

| English Term | Arabic Term | Definition |
| :--- | :--- | :--- |
| **Cash Donation** | تبرع نقدي | Monetary contribution in `EGP` increasing campaign cash balance and assigned to the actual financial custodian. |
| **In-Kind Donation** | تبرع عيني | Non-monetary donated goods (e.g., rice, oil, sugar, ready food bags). Must **not** increase cash balances. |
| **Anonymous Donation** | تبرع مجهول / فاعل خير | Donation recorded without identifying donor information. |
| **Collector** | المحصّل | Team member who physically received the donation from the donor. |
| **Recorder** | مُسجّل العملية | Team member who entered the transaction into MKMS. May differ from the collector and custodian. |
| **Central Treasury** | الخزينة المركزية | Designated central campaign cash account alongside distributed individual member custody (`OQ-01`). |
| **Individual Cash Custody** | عهدة مالية شخصية | Campaign cash held directly by an authorized team member (`OQ-01`). |
| **Internal Financial Transfer** | تحويل مالي داخلي | Movement of existing campaign funds between custodians/treasury. Creates zero revenue or expense; requires recipient confirmation (`OQ-07`). |
| **Pending Transfer** | تحويل معلّق | Initiated internal transfer awaiting recipient confirmation. Amount is unavailable for spending by either party simultaneously. |
| **Expense / Purchase** | مصروف / مشتريات | Campaign outflow paid from campaign funds or personal funds. Recorded immediately and reviewed later (`OQ-03`). |
| **Expense Review** | مراجعة المصروف | Supervisor verification recorded after an expense is entered, preserving original data, reviewer identity, and timestamp. |
| **Personal Purchase** | شراء من المال الخاص | Campaign expense paid using a team member's personal funds, creating an outstanding reimbursement obligation (`OQ-02`). |
| **Reimbursement Obligation** | التزام تعويض / استرداد | Amount owed by a campaign to a team member for a personal purchase. |
| **Reimbursement Settlement** | سداد / تسوية تعويض | Repayment from campaign cash reducing an outstanding reimbursement obligation without creating a second expense. |
| **Opening Balance** | رصيد افتتاحي | Verified cash or existing custody carried into a campaign from prior activity. Distinguished from new donations (`OQ-09`). |
| **Derived Balance** | رصيد مشتق | Any financial or bag quantity total computed dynamically from recorded entries rather than manually edited. |
| **Reversal / Correction Entry** | قيد تصحيح / عكس | Auditable adjustment preserving original transaction history along with reason and actor metadata. |
| **EGP** | جنيه مصري (ج.م) | Official currency used for all monetary records and display. |

---

## 3. Beneficiary & Privacy Terms

| English Term | Arabic Term | Definition |
| :--- | :--- | :--- |
| **Permanent Beneficiary Profile** | ملف مستفيد دائم | Reusable record of a beneficiary (name, nickname, phone, phone owner, address, referral, family info, optional national ID) preserved across campaigns. |
| **Campaign Allocation** | تخصيص ضمن حملة | Campaign-specific link connecting a permanent beneficiary profile to requested or delivered aid in a particular campaign. |
| **Phone Owner** | صاحب رقم الهاتف | Clarification of whose phone number is recorded (e.g., beneficiary, spouse, relative, neighbor) because phones are non-unique. |
| **Referral** | جهة / شخص التزكية | Optional record of who referred or recommended the beneficiary to **جروب الخير**. |
| **National ID Number** | الرقم القومي | Optional unique identification number when provided; normalized across Arabic/English numerals and masked in general lists. |
| **Masked National ID** | رقم قومي مقنّع | Partially hidden display of a national ID in list views to limit accidental exposure. |
| **National ID Images (Front / Back)** | صور البطاقة (وجه / ظهر) | Optional, highly sensitive document images stored in private storage with separated upload and viewing permissions (`OQ-05`). |
| **Short-Lived Signed URL** | رابط مؤقت موقّع | Time-limited, permission-verified URL enabling authorized viewing without permanent public access. |
| **Duplicate Warning** | تنبيه تكرار محتمل | Flag identifying potential matching beneficiary records without automatically merging uncertain entries. |
| **Retention & Deletion Policy** | سياسة الاحتفاظ والحذف | Governance rule defining how long ID documents are kept and how deletion occurs; mandatory pre-production gate (`OQ-06`). |

---

## 4. Food Bag & Distribution Terms

| English Term | Arabic Term | Definition |
| :--- | :--- | :--- |
| **Food Bag** | شنطة غذائية | Standardized aid package prepared for campaign distribution. |
| **Bag Request (Quantity-First)** | طلب شنط (بالعدد) | Team member request for a bag quantity without requiring named beneficiaries upfront (`OQ-10`). |
| **Approved Quantity** | الكمية المعتمدة | Quantity of requested bags approved for fulfillment. |
| **Prepared Bags** | شنط مجهّزة | Bags actually assembled and recorded as ready for handover. |
| **Available Bags** | شنط متاحة | Prepared bags not yet handed over to team members, damaged, or lost. |
| **Handover (Bag Custody)** | تسليم عهدة شنط | Transfer of prepared bags to a team member's individual bag custody. **Not** final distribution. |
| **Named Distribution** | توزيع بالأسماء | Final delivery recorded against specific registered beneficiary profiles. |
| **Unnamed / Aggregate Distribution** | توزيع مجمّع بدون أسماء | Final delivery recorded by quantity, campaign, responsible member, and date without named beneficiary records (`OQ-04`). |
| **Partial Delivery / Fulfillment** | تسليم / تنفيذ جزئي | Fulfilling fewer bags than requested or allocated while tracking the remaining balance. |
| **Returned Bags** | شنط مرتجعة | Handed-over bags returned undistributed from a team member back to available stock. Distinct from final deliveries. |
| **Damaged / Lost Bags** | شنط تالفة / مفقودة | Bags recorded as unusable or missing, reconciled separately from available and delivered counts. |

---

## 5. Import, Governance & Spec Kit Terms

| English Term | Arabic Term | Definition |
| :--- | :--- | :--- |
| **Column Mapping** | ربط الأعمدة | Matching source Excel columns to MKMS fields prior to import preview. |
| **Summary Row Separation** | فصل صفوف الإجماليات | Excluding Excel subtotal/total rows from imported transaction records to prevent double counting. |
| **Import Reconciliation** | مطابقة الاستيراد | Comparing staged import totals against source spreadsheet totals and existing records before confirmation (`OQ-08`). |
| **Single Source of Truth (SSOT)** | مصدر الحقيقة الوحيد | Authoritative operational database (`mokhtalat_kheir`); Excel is import/export only. |
| **Modular Monolith** | معمارية متجانسة معيارية | Single deployable application structured into 10 independent business domains (`MOD-01`–`MOD-10`). |
| **Audit Log** | سجل التدقيق | Append-only history capturing actor, action, entity, timestamp, before/after, reason, review, and sensitive document access. |
| **Arabic-Indic Normalization** | توحيد الأرقام العربية والإنجليزية | Converting digits such as `٠١٢٣٤٥٦٧٨٩` to canonical numeric form consistently. |
| **Quality Gate** | بوابة جودة | Mandatory checkpoint (`Gate 00`–`Gate 05`) required before advancing phases. |
| **Stable Spec IDs** | معرّفات ثابتة | Standardized identifiers across Phase 01: `US`, `FR`, `NFR`, `BR`, `AC`, `EC`, `SC`, `OQ`. |
