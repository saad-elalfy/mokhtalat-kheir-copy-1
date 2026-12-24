# Mokhtalat Kheir Management System (MKMS) — Project Constitution

> **Document Status:** **Approved by Project Owner**  
> **Constitution Version:** `1.1.0` (incorporating `UX-01` Simplicity & Task-Focused UX Amendment)  
> **Approval Date:** 2026-12-24 *(v1.0.0 baseline & v1.1.0 UX-01 amendment)*  
> **Approving Authority:** Project Owner (`elfaunder@gmail.com`)  
> **Phase Status:** Phase 00–02 — **Approved** · Phase 03 (`/speckit.checklist` + `UX-01` Amendment) — **Pending Owner Review**  
> **Implementation Authorization:** **Not Authorized** (technology stack approval remains pending `/speckit.plan`; UX/UI Architecture deferred to Phase 04).  
> **Governance Rule:** This Constitution takes precedence over all individual specifications, technical plans, and implementation instructions unless formally amended and approved by the Project Owner.

---

## 1. Official Project Identity

| Attribute | Value | Approval Status |
| :--- | :--- | :--- |
| **Official App Name (English)** | Mokhtalat Kheir | Approved by Owner |
| **Official App Name (Arabic)** | خير المختلط | Approved by Owner |
| **Organization Name** | جروب الخير | Approved by Owner |
| **Location** | El Mokhtalat, Mansoura, Dakahlia, Egypt | Approved by Owner |
| **Full Project Name** | Mokhtalat Kheir Management System | Approved by Owner |
| **Project Code** | `MKMS` | Approved by Owner |
| **Repository Name** | `mokhtalat-kheir` | Approved by Owner |
| **Database Name** | `mokhtalat_kheir` | Approved by Owner |
| **Initial Version** | MVP `V1.0.0` | Approved by Owner |
| **First Use Case** | Ramadan Food Bag Campaign Management (حملة شنط رمضان) | Approved by Owner |
| **Primary Language** | Arabic (`ar`) | Approved by Owner |
| **Layout Direction** | RTL (`dir="rtl"`) | Approved by Owner |
| **Currency** | Egyptian Pound (`EGP` / ج.م) | Approved by Owner |
| **Timezone** | `Africa/Cairo` | Approved by Owner |
| **Platform** | Responsive Web Application (Mobile-First) | Approved by Owner |
| **Legal Status Note** | Local charitable community group (`جروب الخير`, El Mokhtalat, Mansoura, Egypt). Do **not** represent as a legally registered charity, association, or foundation, and make no unsupported legal/compliance claims. | Confirmed by Owner (`OQ-11`) |

---

## 2. Project Mission

Replace the existing Excel-based campaign workflow for **جروب الخير** in El Mokhtalat, Mansoura with a simple, secure, centralized web application (**Mokhtalat Kheir / خير المختلط**) that enables team members to:

1. Collect and record donations (cash and in-kind).
2. Track who collected each donation, who recorded it, and where campaign funds or goods are held.
3. Track distributed financial custody alongside a central treasury.
4. Record internal financial transfers between team members with recipient confirmation.
5. Record purchases and operational expenses (including campaign-funded and personal-fund purchases with reimbursement tracking).
6. Review expenses on a record-first, review-later basis.
7. Maintain permanent beneficiary profiles separated from campaign allocations, with optional national ID images under strict access control.
8. Request food bags (quantity-first without mandatory names) and track approved, prepared, handed-over, distributed, returned, damaged/lost, and remaining bags.
9. Support both named beneficiary distribution and unnamed aggregate distribution without double counting.
10. Generate accurate, transaction-derived financial and operational reports.
11. Import and reconcile historical Excel records safely prior to confirmation.

The system must remain extensible for future charitable activities without becoming a full ERP or comprehensive charity CRM during the MVP.

---

## 3. Brand & Visual Identity

> **Approval Status:** **Provisionally Approved** (`OQ-12`, initial design direction may be refined later).  
> **Official Logo Status:** **Deferred** (`OQ-13` — owner will provide later; use a temporary text-based logo `خير المختلط` / `Mokhtalat Kheir` without blocking progress or generating/finalizing an official logo autonomously).

### 3.1 Provisionally Approved Slogan
**خيرنا في لمّتنا**

### 3.2 Provisionally Approved Color Palette (Design Tokens)

| Token Role | Hex Value | Intended Usage |
| :--- | :--- | :--- |
| Primary Green | `#16866B` | Primary actions, active navigation, brand headers |
| Secondary Gold | `#D5AE65` | Subtle highlights, secondary accents |
| Background | `#F8FAF9` | Global page background |
| Surface | `#FFFFFF` | Cards, forms, tables, modals |
| Primary Text | `#1F2937` | Headings, body copy, key metrics |
| Secondary Text | `#64748B` | Captions, labels, metadata |
| Border | `#E2E8F0` | Dividers, input borders, table borders |
| Success | `#16A34A` | Confirmed entries, completed deliveries |
| Warning | `#D97706` | Pending confirmations, partial deliveries, alerts |
| Error | `#DC2626` | Validation errors, rejected actions, destructive prompts |

### 3.3 Provisionally Approved Typography
- **Arabic Primary Font:** `Cairo`
- **English / Numeric Fallback Font:** `Inter`

### 3.4 Brand Personality
The interface must communicate trust, transparency, community, cooperation, generosity, simplicity, accountability, and human dignity. Avoid excessive decoration, unnecessary animations, and complex visual elements.

### 3.5 UI Branding & Design System Rules
- Apply the provisionally approved brand identity consistently across: login screen, application sidebar, mobile navigation, dashboard, forms, reports, printable documents, Excel exports, loading states, empty states, application favicon, application metadata, and page titles.
- Enforce centralized design tokens; never hardcode brand colors independently across components.
- Ensure accessible color contrast, clear visual hierarchy, consistent spacing, and reusable UI components.
- Maintain Arabic-first, RTL-compatible, mobile-first administrative ergonomics optimized for fast data entry.

---

## 4. Core Constitution Principles (P01–P16)

### P01 — MVP First
- Implement only features required for the approved MVP (`V1.0.0`).
- Prioritize operational simplicity over feature breadth.
- Avoid premature optimization and overengineering.
- Do not introduce unnecessary modules or dependencies.
- Future extensibility must not increase current operational complexity.

### P02 — Specification Before Implementation
- Every feature must have an approved specification before implementation begins.
- Functional requirements must define **what** the feature does and **why** it exists.
- Technical decisions must be documented separately from functional requirements.
- Unresolved requirements must be explicitly marked as open questions.
- Never invent or assume business rules without Project Owner approval.

### P03 — Mobile First
- Design for mobile field usage before desktop enhancement.
- Minimize the number of steps required to record transactions.
- Provide quick actions for frequent field operations.
- Avoid unnecessary mandatory fields.
- Ensure forms remain ergonomic and readable on small screens.
- **Do not initialize editable numeric fields with `0`.**

### P04 — Financial Integrity
- Every financial operation must belong to a specific campaign.
- Monetary values must use fixed-precision decimal types (never floating-point).
- Cash donations increase campaign cash balances.
- Expenses paid from campaign funds decrease campaign cash balances.
- Personal-fund purchases record a campaign expense and a reimbursement obligation; settlement must not duplicate the expense.
- Internal financial transfers must **not** create new income or expenses and require recipient/custodian confirmation so pending funds are never spendable by both parties simultaneously.
- In-kind donations must **not** increase cash balances.
- Opening balances must be distinguished from new donations.
- Financial balances must be derived dynamically from recorded transactions.
- Prevent duplicate financial submissions (idempotency / duplicate checks).
- Prevent unauthorized financial modifications.
- Financial operations must be atomic and consistent.
- Confirmed financial transactions must never be silently deleted or overwritten.
- Corrections must preserve full transaction history (e.g., reversals/adjustments with reason).

### P05 — Data Integrity
- Use UUID primary keys across entities.
- Enforce foreign key relationships at the database layer.
- Validate data at both application and database layers.
- Normalize Arabic-Indic (`٠-٩`) and Western (`0-9`) numeric characters where required.
- National ID numbers must be unique when provided.
- Phone numbers must **not** be globally unique for beneficiaries (households may share phones).
- Detect potential duplicate beneficiaries without automatically merging uncertain records.
- Prevent duplicate delivery transactions and duplicate historical imports.
- Preserve historical campaign records across seasons/years.

### P06 — Privacy by Design
- Beneficiary data is confidential personal data.
- National ID documents are **highly sensitive information**.
- Support both front and back national ID images.
- Allow mobile camera capture and file upload.
- Store identity documents strictly in private storage buckets.
- Never expose permanent public document URLs.
- Serve documents solely via authorized, short-lived signed URLs.
- Restrict document viewing to authorized administrators and explicitly authorized supervisors (`OQ-05`); separate upload and viewing permissions.
- Log all sensitive document access and modification events.
- Mask national ID numbers in general list views.
- Exclude identity documents from standard reports and Excel exports.
- Validate uploaded file types and file sizes strictly.
- **Do not send beneficiary personal information or identity documents to generative AI services.**
- Do not use real beneficiary data in development or test environments.
- Collect identity documents only when operationally necessary.
- Document retention and deletion policy (`OQ-06`) is a **mandatory pre-production release gate**.
- National ID images are **optional** during initial beneficiary registration.

### P07 — Single Source of Truth
- PostgreSQL (`mokhtalat_kheir`) is the authoritative source of operational data (exact hosting/provider evaluated in `/speckit.plan`).
- Excel files serve strictly as import and export formats — never the live database.
- Historical Excel data is imported only after review, validation, duplicate detection, and reconciliation (`OQ-08`).
- Financial reports must be generated from actual recorded transactions.
- Delivery reports must be generated from actual distribution records.
- Do not maintain independent, manually editable summary totals.
- Mock data must never replace functional database integration.

### P08 — Auditability
Record relevant operational actions, including:
- User identity (actor)
- Action type
- Related entity & entity ID
- Timestamp (`Africa/Cairo` display, UTC storage)
- Previous values (where appropriate)
- Updated values (where appropriate)
- Correction reason (for reversals/amendments)
- Approval, review, or confirmation metadata

Audit records must be append-only and protected from unauthorized modification or deletion. Do not store raw sensitive document contents inside audit logs.

### P09 — Modular Architecture
Use a **modular monolith** architecture suitable for an MVP. Avoid microservices. Separate MKMS into 10 independent business domains communicating through clearly defined interfaces and shared business rules:

1. Authentication and Team Management (`MOD-01`)
2. Campaign Management (`MOD-02`)
3. Donations — Cash & In-Kind (`MOD-03`)
4. Expenses and Purchases (`MOD-04`)
5. Financial Transfers and Custody (`MOD-05`)
6. Beneficiaries and Documents (`MOD-06`)
7. Bag Requests (`MOD-07`)
8. Bag Preparation and Distribution (`MOD-08`)
9. Dashboard and Reports (`MOD-09`)
10. Excel Import and Export (`MOD-10`)

### P10 — Security First
- Implement strong authentication and role-based + campaign-level authorization.
- Enforce row-level security policies on all tables (database technology details confirmed in `/speckit.plan`).
- Enforce private storage access policies.
- Validate sensitive operations on trusted backend or database layers (never frontend-only).
- Never expose privileged/service-role credentials in frontend code.
- Protect against unauthorized cross-campaign access.
- Protect against duplicate submissions and concurrent transaction conflicts.
- Store secrets securely in environment variables / secret management.
- Apply least-privilege access by default.

### P11 — Testing and Verification
Every implemented feature must include appropriate automated/verified tests covering critical risk areas:
- Financial balance calculations
- Internal financial transfers & transfer confirmations
- Expense recording, personal purchases & reimbursement settlement
- Duplicate submission prevention
- Beneficiary registration & national ID uniqueness
- Private document access restrictions (separated upload vs. view permissions)
- Bag request calculations & bag custody balances
- Partial delivery, returns & duplicate distribution prevention
- Named vs. unnamed distribution reconciliation
- Campaign-level permissions & row-level security
- Historical Excel import validation & reconciliation

Use unit, integration, security, and end-to-end tests where appropriate. Never claim test success without actual execution and reported results.

### P12 — No Regression
- Do not rewrite unrelated working modules.
- Preserve approved business rules and existing working behavior.
- Evaluate dependencies before modifying shared components.
- Use version-controlled database migrations.
- Never reset or destroy production data as a normal development action.
- Run relevant regression tests after changes.

### P13 — Arabic First
- Arabic is the primary user interface language.
- Support RTL layout consistently across all screens, modals, tables, and exports.
- Support both Arabic and English names.
- Support Arabic-Indic and English numeric input with safe normalization.
- Store monetary values consistently and format display values in `EGP`.
- Display operational timestamps in `Africa/Cairo` timezone.
- Maintain accessible typography and clear Arabic validation messages.

### P14 — Human Approval
The Project Owner must explicitly approve:
- Project Constitution *(Approved 2026-12-24)*
- Functional specifications
- Unresolved business rules
- Technical architecture & technology stack
- Database schema
- Implementation plans
- Scope changes
- Security-sensitive decisions (including pre-production retention policy `OQ-06`)
- Production deployment

Do not proceed automatically past any unsatisfied approval gate.

### P15 — Documentation First
Maintain version-controlled documentation covering:
- Project requirements & feature specifications
- Business rules
- Architecture & database models
- Technical decisions & open questions
- Implementation tasks & test results
- Security requirements, deployment instructions, and known issues

Documentation must remain synchronized with the actual implementation.

### P16 — Simplicity & Task-Focused UX (`UX-01`)
**Core Philosophy:** *One Page, One Primary Goal.* Usability is a mandatory product requirement, not an optional visual enhancement.
- The application must be simple enough for **جروب الخير** team members to use with minimal or no prior training.
- Task-focused screens must have **one clear primary objective** and **one primary action**, minimal required fields, progressive disclosure of optional details, and smart defaults (campaign, user, date) while **never** initializing editable numeric fields with `0` (`P03`).
- Provide simple predictable navigation, role-based interface visibility (backed by server/data-layer enforcement per `P10`), clear Arabic terminology (`P13`), consistent components, accessible typography/contrast/touch targets, clear success/error/loading/empty states, error prevention, confirmation for sensitive/irreversible actions, and preservation of entered data on recoverable errors.
- Avoid unnecessary dashboards, buttons, cards, menus, and visual distractions.
- Never sacrifice financial integrity (`P04`), privacy (`P06`), or security (`P10`) for convenience.
- Full reference & initial measurable usability targets (untested until future usability testing): [`docs/ux-ui-principles.md`](../../docs/ux-ui-principles.md).

---

## 5. Proposed Technology Stack

> **Status:** **Proposed — Pending Evaluation and Approval during `/speckit.plan`** (`OQ-14`). Do not treat any specific vendor, framework, or library below as approved, and do not install or configure dependencies until `/speckit.plan` is approved.

- **Frontend:** React, TypeScript, Tailwind CSS, Lucide Icons
- **Backend / Database / Auth / Storage:** Supabase PostgreSQL (`mokhtalat_kheir`), Supabase Auth, Supabase Storage, Supabase Row Level Security (RLS)
- **Validation:** Zod
- **Charts & Reporting:** Recharts
- **Excel Import / Export:** SheetJS
- **Version Control:** Git

---

## 6. Adapted Spec Kit Development Workflow

Every feature must progress through the following workflow steps:

1. Constitution compliance review (`/speckit.constitution`) — **Completed & Approved (2026-12-24)**
2. Specify (`/speckit.specify`) — **Approved Baseline**
3. Clarify (`/speckit.clarify`) — **Closed & Approved (`SCOPE-01` active)**
4. Requirements checklist (`/speckit.checklist`) — **Pending Owner Review (incl. `UX-01` amendment)**
5. Plan (`/speckit.plan`) *(includes technology stack evaluation & approval **plus dedicated UX/UI Architecture section** per `UX-01`)*
6. Tasks (`/speckit.tasks`)
7. Analyze (`/speckit.analyze`)
8. Implement (`/speckit.implement`)
9. Test *(MKMS quality gate)*
10. Verify *(MKMS quality gate)*
11. Human approval *(MKMS quality gate)*

---

## 7. Required Documentation Structure

```text
.specify/
  memory/
    constitution.md            # Authoritative approved project constitution
docs/
  project-overview.md          # Mission, background, identity, approved scope & proposed stack
  glossary.md                  # Bilingual Arabic/English domain glossary
  feature-registry.md          # Modular monolith domain & feature registry
  decision-log.md              # Approved, provisionally approved, deferred & proposed decisions
  open-questions.md            # Closed, deferred & new clarification questions
  ux-ui-principles.md          # Approved UX-01 principles, screen philosophy & targets
  changelog.md                 # Constitution & documentation version history
  checklists/
    constitution-compliance.md # Phase 00 compliance & owner approval sign-off
specs/
  000-mkms-mvp/                # Parent system-level MVP specification (Phase 01–03)
    spec.md
    clarifications.md
    permission-matrix.md
    workflows.md
    traceability-matrix.md
    summary.md
    checklists/
      requirements.md
  <feature-slug>/              # Feature-specific specs created ONLY after parent approval
README.md                      # Repository overview & governance entry point
```

---

## 8. Quality Gates

| Gate | Name | Status / Exit Criteria |
| :--- | :--- | :--- |
| **Gate 00** | Constitution | **Passed & Approved (2026-12-24)** — Constitution `v1.0.0`, identity, MVP scope, and core business decisions approved. |
| **Gate 01** | Specification | Requirements clear, user stories documented, acceptance criteria measurable, unresolved decisions identified. *(Phase 01 In Progress)* |
| **Gate 02** | Planning | Architecture & technology stack approved, data models consistent, dependencies identified, security & RLS requirements addressed. |
| **Gate 03** | Implementation | Approved tasks implemented, scope respected, migrations documented, error handling implemented. |
| **Gate 04** | Verification | Relevant tests executed, actual results reported, security restrictions verified, regressions resolved or documented. |
| **Gate 05** | Approval | Project Owner reviews results, pre-production gates (incl. `OQ-06`) satisfied, known limitations documented, explicit approval recorded. |

---

## 9. Constitution Governance & Versioning

All amendments must record version number, date, changed principles/sections, reason for amendment, affected features/documents, migration or compatibility implications, and approval status.

**Semantic Versioning:**
- `MAJOR`: Fundamental governance or architectural changes.
- `MINOR`: New principles or significant additions.
- `PATCH`: Clarifications and non-breaking corrections.

- **Current Version:** `1.1.0` (`MINOR` amendment adding **`P16 — Simplicity & Task-Focused UX (UX-01)`**, approved by Project Owner on `2026-12-24`).
- **Current Status:** **`Approved` (Owner Approval: 2026-12-24)**.

### Amendment Log
| Version | Date | Changed Sections | Reason | Affected Docs | Compatibility Impact | Approval |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| `1.0.0` | `2026-12-24` | Initial Constitution (`P01`–`P15`, Identity, Brand, Workflow, Gates) | Formalized approved baseline | All Phase 00 docs | Baseline | Approved (`elfaunder@gmail.com`) |
| `1.1.0` | `2026-12-24` | Header, §4 (added `P16` / `UX-01`), §6 (Phase 04 UX/UI Architecture note), §7 (`docs/ux-ui-principles.md`), §9 | Owner approved mandatory `UX-01` — Simplicity & Task-Focused Experience (*One Page, One Primary Goal*) | `docs/ux-ui-principles.md`, `spec.md`, `traceability-matrix.md`, `checklists/requirements.md`, `docs/decision-log.md`, `docs/changelog.md`, `README.md` | Non-breaking addition; preserves all `P01`–`P15` rules, business decisions, and `SCOPE-01` | Approved (`elfaunder@gmail.com`) |
