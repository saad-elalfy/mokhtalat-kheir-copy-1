# UX/UI Architecture Plan — Mokhtalat Kheir (`MKMS`)

> **Document Path:** `specs/000-mkms-mvp/ux-plan.md`  
> **Supporting Artifact for:** [`plan.md`](plan.md) (Phase 04 — `/speckit.plan`)  
> **Binding Design Reference:** [`docs/ux-ui-principles.md`](../../docs/ux-ui-principles.md) (`UX-01` / Constitution `v1.1.0` `P16`)  
> **Status:** **Approved by Project Owner (`DEC-048`, `2026-12-24`)** *(Architecture reference for implementation; usability targets remain untested until `T036`)*  
> **Core Philosophy:** **One Page, One Primary Goal.**

---

## 1. Information Architecture (Grouped by User Intent & Role)

Instead of mirroring database tables, workflows are grouped into **4 human-intent clusters** scaled by role:

1. **اليومي / التنفيذ السريع (Daily Actions — All Roles):** Record donation, record expense, confirm pending cash transfer, submit bag request, record delivery, register beneficiary (optional ID upload).
2. **عهدتي ومتابعاتي (My Custody & Pending — All Roles):** Own cash balance (available vs. reserved), own bag custody, pending incoming/outgoing transfers, own expenses & own receipts.
3. **المراجعة والإشراف (Review & Oversight — Supervisor & Admin):** Expense review queue (`Pending Review` / `Disputed`), bag request approvals, handover to members, damage/loss review, unnamed→named link approvals, campaign dashboard & 11 reports.
4. **الإدارة والنظام (Administration — Admin Only):** Team & explicit permissions, campaign lifecycle/opening balance/closure/reopen, duplicate beneficiary merges, disputed handovers/bags resolution, financial reversals, Excel import, audit logs.

---

## 2. Sitemap *(Compact — No 1:1 Screen-per-Table Bloat)*

- **Public / Entry:** تسجيل الدخول (`/login`)
- **Daily Mobile Workspace (≤ 2 taps from Home):**
  - **الرئيسية** (`/`) — Role-tailored tasks & pending actions
  - **التبرعات** (`/donations`) — Record cash/in-kind donation + recent list
  - **المصروفات** (`/expenses`) — Record expense (campaign/personal/mixed) + review queue (`S/A`) + settlements
  - **عهدتي والتحويلات** (`/custody`) — My cash & bag custody + initiate/confirm/cancel/reject transfers *(reuses one screen so members never hunt across two menus)*
  - **المستحقون** (`/beneficiaries`) — Search/list (masked IDs), register/edit, optional front/back ID camera upload; restricted ID viewer (`A` / Explicit `S`)
  - **طلبات الشنط** (`/bag-requests`) — Quantity-first request + approval (`S/A`)
  - **التوزيع والشنط** (`/distribution`) — Named/unnamed delivery, returns/damage/loss, plus `S/A` preparation & handover tabs
- **Oversight & Occasional Admin (`S/A` or `A` only):**
  - **التقارير** (`/reports`) — Campaign dashboard summary + 11 reports + scoped Excel/printable exports
  - **إدارة الحملة والفريق** (`/admin`) — Campaigns (lifecycle, opening balance, closure/carryover, reopen), team roster & explicit permissions, Excel import staging, duplicate merge, dispute resolution, audit log

---

## 3. Core User Flows *(Short Paths + Necessary Review/Error Paths)*

- **Record Cash Donation (Target ≤ 15s):** الرئيسية → `تسجيل تبرع` → enter amount (empty field, accepts `٠-٩`), defaults set (`الحملة الحالية`, `اليوم`, `المحصل = المستخدم الحالي`, `العهدة = عهدتي`) → `حفظ التبرع` → instant confirmation & updated balance. *(Optional donor name/phone/notes & in-kind toggle collapsed.)* *Error path:* invalid/empty amount preserves inputs with inline Arabic hint; double-tap blocked.
- **Record Expense (Target ≤ 30s):** الرئيسية → `تسجيل مصروف` → enter description, category, amount, payment source (`عهدتي` / `الخزينة` / `مالي الخاص`) → `حفظ المصروف` (`Pending Review`). *(Optional qty/unit price/supplier/receipt collapsed.)* *Mixed-split path (`OQ-24`):* if `amount > available custody`, inline alert blocks save and offers explicit manual split confirmation (`حملة + شخصي = الإجمالي`). *Review path:* different `S/A` marks `Reviewed` or `Disputed` (self-review disabled); `A` resolves disputes.
- **Confirm Internal Transfer:** الرئيسية (pending badge) → `عهدتي والتحويلات` → incoming item → `تأكيد الاستلام` (confirmation dialog showing sender & amount) → atomically available. *Exception:* `رفض الاستلام` (reason required) → if sender marked physical handover, enters **`موقوف للمراجعة`** (reserved until Admin resolves).
- **Register Beneficiary + Optional ID Upload:** `المستحقون` → `إضافة مستحق` → name, optional phone/owner/address/national ID → duplicate warning banner if matching ID/name/phone (*hard block on duplicate ID; warning on shared phone/name*) → `حفظ المستحق` → optional collapsed step: camera capture/upload front/back ID (upload ≠ view).
- **Quantity-First Bag Request:** الرئيسية or `طلبات الشنط` → `طلب شنط` → enter quantity (optional names collapsed) → `إرسال الطلب` → `S/A` approves full/partial qty.
- **Record Final Distribution (Named or Unnamed):** الرئيسية or `التوزيع` → toggle `مستحق مسجل` / `توزيع عام بدون أسماء` → quantity (and beneficiary if named) → `تسجيل التسليم` → custody drops, distributed updates. *Return/damage/loss path:* secondary action `مرتجع / تالف / مفقود` records pending movement awaiting confirmation/review.

---

## 4. Screen Inventory Table *(Single Compact Reference)*

| Screen | Target Role | One Primary Goal | Primary Action | Essential Fields / Information | Secondary Actions (Subordinate) |
| :--- | :--- | :--- | :--- | :--- | :--- |
| **تسجيل الدخول** | All | Sign in securely | `دخول` | Email/phone, password; clear Arabic error state | Password help (contact Admin) |
| **الرئيسية** | All *(role-scoped)* | Start today's task & act on pending items | Role-specific top quick action (e.g., `تسجيل تبرع`) | Active campaign banner, pending transfer/review counts, own custody snippet (`M`) or concise campaign snapshot (`S/A`) | Shortcuts to daily screens (≤ 2 taps); switch campaign (if assigned >1) |
| **التبرعات** | `A`, `S`, `M` | Record a donation fast | `حفظ التبرع` | Type (`نقدي` / `عيني`), amount or item+qty+unit, date (default today), collector, custodian | Expand optional donor/notes/est. value/purpose/batch link; view recent list; Admin-only reversal |
| **المصروفات** | `A`, `S`, `M` | Record a purchase fast (or review queue for `S/A`) | `حفظ المصروف` *(Entry)* / `اعتماد المراجعة` *(Review)* | Description, category, amount, date, payment source (mixed split only when explicitly chosen) | Expand qty/unit price/supplier/receipt; `S/A` filter tabs (`للمراجعة`, `اعتراض`, `تسويات`); Admin resolve/reverse |
| **عهدتي والتحويلات** | `A`, `S`, `M` | Know available cash & confirm/send transfers | `تأكيد الاستلام` *(if pending)* or `تحويل جديد` | Available vs. reserved cash, pending incoming/outgoing transfers, own bag custody count | View others' custody (`S/A` tab); cancel/reject transfer; Admin resolve disputed handover |
| **المستحقون** | `A`, `S`, `M` | Find or register a beneficiary safely | `إضافة مستحق` / `حفظ المستحق` | Search box, masked ID list; name, phone, phone owner, address, optional national ID | Optional front/back ID camera upload (`A/S/M`); view ID (`A`/Exp `S`, audit-logged); cross-campaign history (`A`/Exp `S`); Admin merge |
| **طلبات الشنط** | `A`, `S`, `M` | Request food bags by quantity | `إرسال الطلب` | Requested qty, date (default today), status/remaining qty | Optional beneficiary hints; `S/A` approve full/partial qty |
| **التوزيع والشنط** | `A`, `S`, `M` | Record bag delivery to beneficiaries | `تسجيل التسليم` | Mode (`مسجل` / `عام`), member's bag custody, qty, beneficiary (if named), date | Record return/damage/loss; propose unnamed→named link (`A/S` approve); `S/A` preparation & handover; Admin resolve disputed bags |
| **التقارير** | `A`, `S` *(hidden for `M`)* | Review live campaign numbers & export reports | `عرض / تصدير التقرير` | Campaign KPI summary (cash, reserved, in-kind separate, bags vs. unique beneficiaries), 11 report picker | Printable view; Excel export (non-PII `A/S`; PII `A`/Exp `S`; zero ID images) |
| **إدارة الحملة والفريق** | `A` only *(hidden for `S/M`)* | Manage campaign lifecycle, team, imports & disputes | Context action inside selected section (e.g., `حفظ الإعدادات`) | Campaigns (create/open balance/close/carryover/reopen), team/explicit permissions, Excel import staging, audit log | Duplicate beneficiary merges; dispute resolution center (inline links — **no standalone dispute module**) |

---

## 5. Primary Actions Rule

Every task-focused screen renders **one visually prominent solid primary button** (Primary Green `#16866B`). Secondary actions (`تفاصيل اختيارية`, `إلغاء`, `مرتجع`, `عرض السجل`, filters) use text links or subtle bordered controls so they never compete. Dashboards (`الرئيسية`, `التقارير`) may show related quick shortcuts while keeping a single calm hierarchy. Destructive or sensitive operations (financial reversal, campaign closure/reopen, beneficiary merge, transfer rejection) require an explicit Arabic confirmation modal naming the exact consequence.

---

## 6. Navigation Structure *(≤ 2 Interactions to Primary Daily Workflows)*

- **Mobile (Primary):** Sticky top bar (interim text logo `خير المختلط`, active campaign badge, back/home button) + **compact bottom navigation (4 items + `المزيد` drawer)**:
  - `الرئيسية` · `المالية` *(التبرعات / المصروفات / عهدتي)* · `الشنط` *(طلبات الشنط / التوزيع)* · `المستحقون` · `المزيد` *(role-filtered: التقارير for `S/A`, الإدارة for `A`, حسابي / خروج for all)*.
  - Plus direct Home quick-action buttons (`+ تبرع`, `+ مصروف`, `+ تسليم`, `تأكيد تحويل`) → **1 tap** from Home to primary daily tasks; **2 taps** maximum to any daily screen.
- **Desktop:** Right-side collapsible RTL sidebar mirroring the exact same role-filtered Arabic labels. Hidden items for unauthorized roles improve clarity while **backend/RLS remains the authoritative security barrier**.

---

## 7. Design System *(Lightweight — Provisional `OQ-12` & Deferred Logo `OQ-13`)*

- **Tokens (centralized, never hardcoded per component):** Primary `#16866B`, Secondary Accent `#D5AE65`, Background `#F8FAF9`, Surface `#FFFFFF`, Text `#1F2937` / Muted `#64748B`, Border `#E2E8F0`, Success `#16A34A`, Warning `#D97706`, Error `#DC2626`.
- **Identity:** Interim text-based logo (`خير المختلط` / `Mokhtalat Kheir`) and optional subtle slogan `خيرنا في لمّتنا` until official logo (`OQ-13`) is provided. Never use registered-charity wording (`OQ-11`).
- **Typography & Sizing:** `Cairo` (Arabic primary), `Inter` (Latin/numeric fallback), `tabular-nums` for `EGP` & counts. Base body ≥ 15–16px on mobile; touch targets ≥ 44×44px; WCAG AA contrast verified during UI implementation.
- **Reusable Patterns:** Single task-form layout (required fields top, collapsible `تفاصيل اختيارية`), status badges (color + Arabic label — never color alone), consistent Arabic states (**Loading** skeleton/spinner, **Empty** calm message + single action, **Success** inline toast, **Error** actionable Arabic copy preserving entered form inputs). Avoid decorative charts/widgets or nested card soup.

---

## 8. Low-Fidelity Wireframes *(Text/Markdown Sketches — Daily Screens Only)*

*(Shared layout pattern reused across Donations, Expenses, Bag Requests, and Distribution task screens — no rendered HTML/React/mockups.)*

### A. الرئيسية (Home — Team Member View Example)
```text
┌─────────────────────────────────────┐
│ [خير المختلط]   [حملة رمضان ▾]      │  ← Sticky RTL header (logo + campaign)
├─────────────────────────────────────┤
│  عهدتك المتاحة: ١٬٢٥٠٫٠٠ ج.م       │  ← Single compact card (hidden if 0/irrel)
│  محجوز تحويلات: ٣٠٠٫٠٠ ج.م         │  ← Distinct pending line
│  شنط في عهدتك: ٤ شنطة              │
├─────────────────────────────────────┤
│  [!] تحويل وارد بانتظار تأكيدك (1) │  ← Actionable pending strip → 1 tap
├─────────────────────────────────────┤
│  إجراءات يومية سريعة                │
│  [ + تسجيل تبرع ]  [ + تسجيل مصروف ]│  ← 1-tap daily workflows
│  [ + طلب شنط   ]  [ + تسجيل تسليم ] │
├─────────────────────────────────────┤
│  الرئيسية | المالية | الشنط | المستحقون │  ← Bottom nav (role-filtered)
└─────────────────────────────────────┘
```
*(Supervisor/Admin view adds a concise compact strip for `مصروفات للمراجعة (N)` & `طلبات معلقة (N)` + shortcut to `التقارير`.)*

### B. Reusable Task-Form Layout *(التبرعات / المصروفات / طلبات الشنط / التسليم)*
```text
┌─────────────────────────────────────┐
│  → رجوع        تسجيل مصروف         │  ← One clear page title & goal
├─────────────────────────────────────┤
│  الوصف *       [ _______________ ]  │  ← Minimal required fields only
│  الفئة *       [ مشتريات غذائية ▾ ] │
│  المبلغ (ج.م)* [               ]    │  ← Empty (NEVER 0!), accepts ٠-٩
│  مصدر الدفع *  (•) عهدتي ( ) مالي   │  ← Mixed split shown ONLY if > custody
│  التاريخ       [ اليوم (تلقائي) ]   │  ← Smart default
├─────────────────────────────────────┤
│  ▸ تفاصيل اختيارية (كمية/إيصال/ملاحظة)│ ← Collapsed progressive disclosure
├─────────────────────────────────────┤
│  [        حفظ المصروف        ]      │  ← ONE dominant primary action
└─────────────────────────────────────┘
```

### C. عهدتي والتحويلات *(My Custody & Transfers)*
```text
┌─────────────────────────────────────┐
│  → رجوع     عهدتي والتحويلات        │
├─────────────────────────────────────┤
│  المتاح: ١٬٢٥٠٫٠٠ | المحجوز: ٣٠٠٫٠٠ │  ← Derived read-only totals
├─────────────────────────────────────┤
│  تحويل وارد من أحمد — ٥٠٠٫٠٠ ج.م   │
│  [ تأكيد الاستلام ]   رفض (بسبب)    │  ← Primary vs. subordinate action
├─────────────────────────────────────┤
│  [ + تحويل جديد ]                   │
│  سجل التحويلات الأخيرة (مؤكد/معلق)  │
└─────────────────────────────────────┘
```

### D. المستحقون *(Beneficiaries — Masked List & Optional ID Upload)*
```text
┌─────────────────────────────────────┐
│  → رجوع         المستحقون           │
├─────────────────────────────────────┤
│  [ بحث بالاسم أو الهاتف...       ]  │  ← Fast search
│  [ + إضافة مستحق ]                  │  ← Primary action
├─────────────────────────────────────┤
│  • أم محمد — 010••••1234            │  ← Masked national ID only (no images!)
│    رقم قومي: ••••••••••1234         │
│    [رفع صورة]  [عرض* (مصرح فقط)]   │  ← Upload ≠ View separated visually
└─────────────────────────────────────┘
```

---

## 9. Responsive Behavior (`Mobile-First RTL`)

- **Mobile (320px–767px):** Single-column layout, full-width primary buttons positioned cleanly for thumb reach, `inputmode="decimal"` for amounts (empty start, accepts Arabic-Indic/Western digits), stacked list rows instead of wide horizontal tables, camera capture button for ID images.
- **Tablet / Desktop (≥768px / ≥1024px):** Right-aligned RTL sidebar navigation; centered max-width readable forms (`~560–680px`) rather than stretched inputs; clean RTL data tables for `التقارير` and `المراجعة` with responsive scroll fallback only where unavoidable (zero page-level horizontal overflow).
- **Keyboard & Focus:** Logical RTL tab order, visible focus outlines, `Enter` submission guards against accidental double-submit, `Escape` closes modals safely, ARIA labels in Arabic for icon buttons.

---

## 10. Future Usability Acceptance Criteria *(Targets Only — **NOT Executed / NOT Achieved**)*

| Test Scenario (Future Representative Users) | Target Threshold | Measurement Method |
| :--- | :--- | :--- |
| First-time member records a simple cash donation on mobile | **≤ 15 seconds**, 0 errors | Timed task test w/ ≥3–5 non-technical volunteers (synthetic data) |
| First-time member records a simple campaign-funded expense on mobile | **≤ 30 seconds**, no confusion on source | Timed task test w/ synthetic custody |
| Navigate from Home to any daily workflow (donation, expense, transfer confirm, beneficiary, bag request, delivery) | **≤ 2 navigation interactions** | Click/tap path count walkthrough |
| Inspect every task-focused screen | **1 primary action** per screen | Design/UI checklist review before release |
| Routine daily tasks without formal manual | **Minimal or no training** | Unassisted task completion observation + post-task feedback |
| Error recovery & Arabic RTL clarity (invalid amount, mixed split, duplicate tap, network error) | Entered data preserved; clear Arabic message; zero duplicate records | Fault-injection usability test |
| Mobile accessibility & privacy check | ≥44×44px touch targets, readable contrast, masked IDs, blocked unauthorized ID view | Device inspection + role-based walkthrough |
