# MKMS --- Financial Workflows Refactoring

Unified implementation specification for the existing Mokhtalat Kheir application. Implement all three parts together: donation registration, expense registration, and internal transfers with financial permissions. The explicit Admin/Treasurer separation in Part III governs every treasury operation in Parts I and II. Preserve existing approved posting stages, historical transactions, and campaign scope. This is an implementation request, not a new increment or a database reset.

# Part I --- Simplify Donation Registration & Custody Logic

## 1. Approved business logic

-   Every new cash donation initially belongs to the collecting member's custody; collector and initial custodian are the same person.
-   Default the collector to the authenticated user. Selecting another collector is allowed only under existing authorized on-behalf-of permissions.
-   Do not allow direct donation registration into central treasury or another member's custody independently of the collector.
-   Money subsequently moves between members and treasury exclusively through the internal transfer workflow, with recipient confirmation.
-   Preserve distributed member custody and separate central treasury.

## 2. Donation UI

Remove the redundant fields:

-   العهدة الفعلية المستلمة
-   نوع العهدة
-   العضو صاحب العهدة

Retain donation type, amount or in-kind details, donation date, collector (المحصل --- من استلم التبرع), optional donor information, purpose, reference and notes. Default collector to current user; automatically derive initial custody without duplicate input. Preserve anonymous donations and existing optional fields.

## 3. Backend and financial integrity

Update affected RPCs, services, validation and constraints. For new cash donations enforce server-side `custodian_kind = 'member'` and `custodian_user_id = collector_user_id` (map to actual schema identifiers if different). Reject manipulated requests assigning donations directly to treasury or a different custodian. Preserve in-kind donations without increasing monetary custody balances. Preserve historical records and reversal behavior; do not rewrite old transactions. Opening balances and campaign carryovers remain separate operations under existing rules.

## 4. Cross-system dependencies

Update donation registration, listing, details, reversals, custody and treasury balances, transfers, expense funding, reimbursements, financial summaries, dashboards, reports, closure and carryover, audit logs, permissions/RLS, RPC contracts, TypeScript and generated Supabase types, validation, Arabic labels, tests and Spec Kit documentation. Do not change unrelated logic.

## 5. Acceptance criteria

-   A: Saad collects EGP 500. His custody increases by 500, treasury unchanged, campaign donations increase by 500.
-   B: Saad transfers 200 to Ahmed; Ahmed confirms. Saad has 300, Ahmed has 200, campaign donations remain 500.
-   C: Saad transfers 100 to treasury; authorized treasurer confirms. Saad has 200, treasury increases by 100, campaign donations remain 500.
-   D: Manipulated direct-to-treasury or different-custodian donation request is rejected server-side.
-   E: In-kind donation does not increase monetary balances.

# Part II --- Simplify Expense Registration & Payment Logic

## 1. Objective

Display only fields relevant to the selected payment source. Eliminate redundant inputs, automatically derive information where possible, and preserve financial accuracy, permissions and auditability.

## 2. Payment sources

Retain three payment sources:

-   أموال الحملة
-   مالي الخاص
-   دفع مختلط

Replace تقسيم مشترك with دفع مختلط. Dynamically change the form according to the selected source.

## 3. Campaign Funds --- أموال الحملة

-   Display campaign funding source; default to current member's custody (عهدتي).
-   Allow other custody sources only according to authorized permissions; central treasury requires explicit treasury permission.
-   Default purchaser to logged-in user.
-   Hide reimbursement beneficiary field and remove label المشتري (يستحق التعويض إن كان الدفع شخصياً).
-   Deduct expense amount from selected campaign custody according to existing approved expense lifecycle. Personal reimbursement must equal zero.

## 4. Personal Funds --- مالي الخاص

-   Hide campaign custody selection and campaign custodian field.
-   Default purchaser and personal payer to logged-in user.
-   Display personal payer as العضو صاحب المستحقات where necessary.
-   Allow changing personal payer only for authorized users registering on behalf of another member.
-   Record full expense amount as reimbursement obligation owed to actual personal payer, according to existing expense review workflow. Do not deduct campaign custody.

## 5. Mixed Payment --- دفع مختلط

Display:

-   إجمالي المصروف
-   المبلغ المدفوع من أموال الحملة
-   المبلغ المدفوع من المال الشخصي
-   العهدة المستخدمة
-   العضو صاحب المستحقات

Default custody and personal payer to logged-in member where permitted. Automatically calculate remaining portion when one portion is entered. Enforce Total Expense = Campaign Payment + Personal Payment; both portions must be positive. Deduct only campaign-funded portion and record only personally funded portion as reimbursement obligation. Never count reimbursement settlement as a second expense.

## 6. Purchaser and custodian fields

Default purchaser to logged-in member; do not require ordinary members to repeatedly select their own identity. Preserve separate identities for recording user, actual purchaser, funding custody and personal payer entitled to reimbursement. Derive automatically in normal workflows; expose additional selectors only for authorized on-behalf-of registration. Preserve accounting and audit information in database.

## 7. Arabic terminology

-   التعويض → رد المستحقات
-   مبلغ التعويض → المبلغ المستحق للعضو
-   مستحق التعويض → العضو صاحب المستحقات
-   تقسيم مشترك → دفع مختلط

Keep internal identifiers unless technically necessary to change. Apply consistently across forms, dashboards, reports, details, notifications and reimbursement workflows.

## 8. Backend and financial integrity

Update affected RPCs, services, validation schemas and database constraints as necessary. Enforce payment-source rules server-side. Prevent campaign-only reimbursement, personal-only custody deductions, invalid mixed amounts, unauthorized custody use or treasury spending, duplicate obligations or expense accounting, negative available custody balances subject to existing approved rules, and hidden/stale form values affecting transactions. Clear or normalize irrelevant fields when source changes. Preserve registration, review, approval, rejection, reversal and settlement workflows; do not change existing financial posting stages.

## 9. Cross-system impact

Inspect and update expense registration, details/listings, review/approval, rejection/reversal, member balances, treasury, personal obligations, settlements, campaign summaries, dashboards, reports, closure/carryover, audit logs, permissions/RLS, Supabase RPCs, TypeScript types, validation schemas, automated tests and project specifications/business rules. Preserve collector-as-initial-custodian donation workflow.

## 10. Acceptance criteria

### A --- Campaign funds

Initial custody EGP 2,000; expense 500 from campaign funds. After applicable posting: custody 1,500, expense 500, personal reimbursement zero.

### B --- Personal funds

Initial custody EGP 2,000; expense 500 personal. Custody remains 2,000, expense 500, obligation 500.

### C --- Mixed payment

Initial custody EGP 2,000; expense 500, campaign portion 300, personal portion 200. Custody 1,700, expense 500, obligation 200.

### D --- Reimbursement settlement

Settle 200 from Scenario C using authorized campaign custody. Outstanding obligation decreases by 200; paying custody decreases by 200; total expense remains 500; no duplicate expense.

### E --- Payment source switching

Switch among all three sources before saving. Only relevant fields appear; hidden values cannot affect transaction; submitted data matches selected source.

## 11. Execution requirements

Apply directly to existing project; preserve historical records, security and authorization. No reset, applied migration edits, duplicate declarations, unrelated features or next increment. Use forward-only migrations if necessary. Maintain Arabic RTL mobile-first UI; run build, type checking and relevant tests; ensure preview works. Use authorized Supabase access only; prepare and report pending migrations if write access unavailable. Include results in unified implementation summary.

# Part III --- Internal Transfers, Custody Management & Financial Permissions

## 01 --- Objective

Implement the approved internal transfer workflow and role-based financial permissions across the existing Mokhtalat Kheir Management System (MKMS). Simplify ordinary member workflows while providing authorized administrators and treasury custodians with financial management capabilities. Preserve existing records, donation and expense workflows, and accounting integrity.

## 02 --- Core Business Rules

-   Internal transfers move existing campaign funds between custody accounts; they are not donations, expenses, or reimbursement obligations and do not change total campaign funds.
-   Require actual recipient confirmation. Reserve the amount until confirmation, rejection, or authorized cancellation.
-   Maintain separate Member Custody (عهدة عضو) and Central Treasury (الخزينة المركزية) accounts, even when managed by the same person.
-   The treasury must be managed by authorized human users.

## 03 --- Roles & Financial Permissions

### Member --- عضو

Can register donations and expenses under approved rules, transfer from own custody to another member or treasury, confirm incoming transfers to own custody, and view own balance and history. Cannot operate another member's custody, initiate treasury transfers, confirm on behalf of another member, or confirm treasury receipts or settle reimbursements from treasury without authorization.

### Admin --- مسؤول الإدارة

Can manage campaign members and operations, view financial records according to existing permissions, register transfers and expenses on behalf of members, review transactions, and monitor pending transfers and discrepancies. Registration on behalf of a member does not prove physical delivery. Keep actual sender, recipient and recording administrator separately identifiable. Administrative permissions alone do not authorize treasury spending, outgoing treasury transfers, or receipt confirmation on behalf of another member.

### Treasurer --- مسؤول الخزينة

Separate campaign-scoped financial permission. Can view treasury balances and history, manage treasury transactions, confirm incoming treasury transfers, initiate treasury transfers to members including own member custody, register authorized treasury-funded expenses, and settle approved reimbursements using treasury funds. Does not automatically grant administrative privileges.

### Combined Responsibilities

Support cumulative explicitly assigned Member, Admin and Treasurer responsibilities, including Admin + Treasurer. Do not automatically assign treasury permissions to all administrators or implement mutually exclusive roles that prevent combined responsibilities.

## 04 --- Permission Matrix

  ---------------------------------------------------------------------------------------------------------------------------------
  Operation                                       Member            Admin                           Treasurer
  ----------------------------------------------- ----------------- ------------------------------- -------------------------------
  Own custody to another member                   Yes               Yes                             Yes

  Own custody to treasury                         Yes               Yes                             Yes

  Another member to another member                No                Yes                             Only if separately authorized

  Another member to treasury                      No                Yes                             Only if separately authorized

  Treasury to another member                      No                Only with treasury permission   Yes

  Treasury to own member custody                  No                Only with treasury permission   Yes

  Confirm receipt into own custody                Yes               Yes                             Yes

  Confirm receipt into another member's custody   No                No                              No

  Confirm treasury receipt                        No                Only with treasury permission   Yes

  Spend from treasury                             No                Only with treasury permission   Yes

  Settle reimbursements from treasury             No                Only with treasury permission   Yes
  ---------------------------------------------------------------------------------------------------------------------------------

Preserve campaign membership requirements and approved review permissions. Validate all operations server-side.

## 05 --- Simplified Member Transfer UI

Rename "تحويل داخلي جديد" to "تسليم أموال". - Automatically display "من عهدتي --- \[Member Name\]"; derive source from authenticated member. Remove redundant source type and sender selectors. - Display "الرصيد المتاح للتحويل" after pending reservations and existing financial commitments. - Use one "تسليم إلى" selector containing eligible campaign members and الخزينة المركزية. Exclude source account. Derive destination type and identity automatically. - Display مبلغ التحويل (ج.م), التاريخ (default current local date), and ملاحظات (optional). - Primary button: "تسجيل تسليم الأموال". - Helper: "يظل المبلغ محجوزًا حتى يؤكد المستلم استلامه."

## 06 --- Admin & Treasurer Transfer UI

Use unified source and destination selectors according to actual permissions. - Source (من): عهدتي; eligible member accounts for authorized admins; الخزينة المركزية only with treasury permission. - Destination (إلى): eligible member accounts, عهدتي when different from source, and treasury when different from source. - Each selector identifies the complete custody account without redundant type/member fields. - Display selected source available balance, amount, date and optional notes. - When acting on behalf of another member, display "تسجيل تحويل نيابة عن \[Member Name\]". Record authenticated creator separately from actual source custodian.

## 07 --- Transfer Lifecycle

### Pending --- بانتظار تأكيد الاستلام

Validate source and available balance, reserve amount, record source/destination and authenticated creator, create pending transfer, display or notify authorized recipient. Do not credit destination before confirmation. Prevent reserved funds from being spent or transferred again.

### Confirmed --- تم الاستلام

Only actual recipient or authorized treasury custodian may confirm. Atomically debit source, credit destination, release reservation, record confirming identity and timestamp. Preserve total campaign funds.

### Rejected --- تم رفض الاستلام

Do not debit source or credit destination. Release reservation according to approved lifecycle. Record rejection reason and responsible user.

### Cancellation & Disputes

Preserve approved cancellation and dispute rules. Never silently delete records. Confirmed transfers must not be directly edited or deleted; use authorized reversal or correction workflows.

## 08 --- Treasury and Personal Custody Separation

Example: Saad is Admin + Treasurer. Initial member custody EGP 2,000; treasury EGP 20,000; total EGP 22,000. Transfer EGP 3,000 from treasury to Saad's member custody. After explicit confirmation: member custody EGP 5,000; treasury EGP 17,000; total EGP 22,000. This is valid because accounts differ even if managed by one person. Do not automatically confirm; audit initiation and confirmation separately.

## 09 --- Member Custody Dashboard

Improve "عهدتي" to display إجمالي رصيد العهدة, مبالغ محجوزة للتحويل, الرصيد المتاح, تحويلات واردة بانتظار الاستلام, تحويلات صادرة بانتظار التأكيد, سجل التحويلات. Provide actions تسليم أموال, تأكيد الاستلام, رفض الاستلام, عرض التفاصيل. Provide separate treasury view for authorized custodians; never merge personal and treasury balances.

## 10 --- Role & Permission Management

Update administration interface so authorized permission managers can view responsibilities, assign/revoke treasury permissions, and identify treasury custodians. Audit changes and prevent unauthorized self-escalation. Preserve existing valid treasury assignments; do not grant automatically to all admins. If no custodian exists, block operations requiring treasury authorization and show clear message. Ensure pending transfers remain accessible to authorized successors when custodians change.

## 11 --- Cross-System Financial Permissions

### Donations

Preserve collector as automatic initial custodian. No direct treasury donation registration. Funds reach treasury through confirmed transfers. \### Expenses Preserve أموال الحملة / مالي الخاص / دفع مختلط. Ordinary members use own custody; authorized admins may register on behalf of members. Treasury spending requires explicit treasury permission. Personal reimbursement belongs to actual personal payer. \### Reimbursements Preserve approved lifecycle. Treasury settlement requires treasury permission. Settlement is not a new expense. Admin without treasury permission cannot spend treasury funds. \### Reports & Dashboards Separate custody accounts. Maintain accurate donations, expenses, outstanding reimbursements, pending reservations, member balances, treasury balance and total campaign funds. Never double-count pending or confirmed transfers.

## 12 --- Backend & Database Integrity

Inspect/update affected Supabase RPCs, constraints, RLS, permission checks, transaction services, balance and reservation calculations, TypeScript and generated Supabase types, validation schemas, UI guards and audit logs. Enforce authorization server-side, not merely through UI visibility.

Prevent unauthorized treasury/member operations, identical source/destination accounts, cross-campaign transfers, ineligible recipients, nonpositive amounts, insufficient available balance, double confirmation, duplicate posting, concurrent overspending, manipulated API requests and unauthorized confirmation. Use atomic database transactions and concurrency controls. Maintain historical compatibility.

## 13 --- Audit Trail

Record campaign ID, transfer ID, source and destination custody types and identifiers, amount, transfer date, transaction creator, actual source custodian or authorized treasury actor, recipient, confirming user, confirmation timestamp, status, notes and cancellation/rejection/reversal information where applicable. Creator, source custodian and confirmer must remain independently identifiable.

## 14 --- Acceptance Criteria

### A --- Member to Member

Saad EGP 5,000; Ahmed EGP 0. Transfer EGP 2,000. Before confirmation: Saad available EGP 3,000, reserved EGP 2,000, Ahmed credited EGP 0, total EGP 5,000. After Ahmed confirms: Saad EGP 3,000, Ahmed EGP 2,000, reserved zero, total EGP 5,000. \### B --- Member to Treasury Transfer EGP 1,000; pending until authorized treasury custodian confirms. Member decreases and treasury increases upon confirmation; total unchanged. \### C --- Treasury to Member Authorized treasurer transfers EGP 2,000 to Ahmed. Reserve treasury funds; Ahmed confirms; treasury decreases and Ahmed increases by EGP 2,000. No donation or expense created. \### D --- Treasurer to Own Member Custody Admin + Treasurer transfers treasury funds to own member account. Allowed; accounts separate; explicit confirmation required; both actions audited; total unchanged. \### E --- Admin Acting on Behalf of Members Admin registers Ahmed-to-Mohamed transfer. Admin is creator, Ahmed source custodian, Mohamed recipient. Mohamed must confirm; no automatic confirmation. \### F --- Admin Without Treasury Permission Treasury source unavailable in UI; manipulated API request rejected server-side. \### G --- Unauthorized Member Attempt to transfer another member's funds rejected server-side. \### H --- Insufficient Available Balance Member has EGP 5,000 with EGP 2,000 reserved; attempted EGP 4,000 transfer rejected; available balance remains EGP 3,000. \### I --- Rejected Transfer Reservation released under approved lifecycle; neither balance incorrectly changed; rejection audited. \### J --- Duplicate Confirmation Repeated confirmation causes no duplicate debit or credit; balances unchanged.

## 15 --- Documentation Updates

Update existing project documentation and Spec Kit artifacts: functional specifications, business rules, permission matrix, data model, RPC contracts, workflows, acceptance criteria, tasks and decision records. Record Admin/Treasurer separation as approved. Ensure documentation matches implementation.

## 16 --- Execution Instructions

Implement directly in the existing project. Preserve all data and approved donation/expense changes. Do not reset or recreate Supabase or modify applied migrations. Use forward-only migrations where required. Avoid duplicate declarations and conflicting implementations. Reuse existing components/services. Maintain Arabic RTL and mobile-first design. Keep ordinary workflows simple and advanced controls permission-based. Do not introduce unrelated features or proceed to another increment.

Run build, type checking, relevant automated tests, permission enforcement tests and financial balance integrity tests. Ensure preview remains functional. Use Supabase within authorized permissions. If database write access is unavailable, prepare migrations and identify them as pending; never claim unapplied migrations are live.

Execute now. Return only a concise implementation summary: completed changes, updated permission model, affected modules, migration status, test results and remaining blockers.
