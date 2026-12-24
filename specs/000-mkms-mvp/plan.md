# Integrated Technical & UX Architecture Plan — Mokhtalat Kheir (`MKMS`)

> **Document Path:** `specs/000-mkms-mvp/plan.md`  
> **Phase:** Phase 04 — `/speckit.plan` *(Planning Only — **NO code, SQL, migrations, installs, or configuration**)*  
> **Owner Authorization:** Phase 03, Constitution **`v1.1.0`** (`P01`–`P16`, `UX-01`), and entry into Phase 04 **Approved (`2026-12-24`)**  
> **Plan Status:** **Approved by Project Owner (`DEC-048` / `DEC-050`, `2026-12-24`)** *(Stack `OQ-14` / `DEC-006` & planning-level `OQ-34` approved; exact Excel pkg/version verified in `T030`.)*  
> **Scope Control:** `SCOPE-01` & `UX-01` (*One Page, One Primary Goal*) active.  
> **Companion Planning Docs:** [`data-model.md`](data-model.md) (Logical Data Model & `OQ-34` Normalization) · [`ux-plan.md`](ux-plan.md) (UX/UI Architecture & Low-Fi Sketches)

---

## 1. Baseline Verification & Planning Scope

Inspected actual repository baseline on `2026-12-24` (zero duplicate IDs across primary specs):
- **Verified Counts:** `MOD: 10`, `US: 32`, `FR: 61`, `NFR: 17`, `BR: 33`, `AC: 29`, `EC: 20`, `SC: 10`, `OQ: 36`, `DEC: 46` *(updated to `47` with Phase 03 approval entry)*, Permission Matrix: `42` rows, Checklist: `43` items (`38 Pass / 0 Fail / 5 Deferred`).
- **Stale Secondary Metadata Found (Synced in Phase 04 except `project-overview.md`):** `summary.md` reflected pre-`UX-01` counts (`NFR: 16`, `DEC: 45`, `P01`–`P15`); `open-questions.md` row `OQ-14` still said `Constitution v1.0.0`; `README.md` row for `permission-matrix.md` still mentioned `OQ-22` provisional; `docs/project-overview.md` remains at Phase 01 header status (noted, left untouched to stay minimal). No requirement conflicts exist.
- **Preserved Non-Goals (`§4.2`):** No ERP, public donation website/portal, payment gateway, advanced WMS, AI scoring, native apps, WhatsApp automation, multi-org SaaS, or full offline sync engine.

---

## 2. Technical Architecture & Technology Stack Evaluation (`OQ-14` / `DEC-006`)

> **Decision Status:** **Proposed — Pending Explicit Project Owner Approval.** Do **not** install, configure, or provision services until approved.

### 2.1 Current AI Studio Workspace Reality
`package.json` currently provides **React `^19.0.1`**, **Vite `^8.3.0`**, **TypeScript `^7.0.2`**, **Tailwind CSS `^4.3.3`**, **`lucide-react` `^0.546.0`**, **Express `^4.21.2`**, **`dotenv`**, **`tsx`**, and template-default **`@google/genai` `^2.4.0`** *(must remain strictly **unused** for any beneficiary/national ID data per `P06`)*. Not installed: backend DB SDK, validation (`zod`), Excel library, routing, charts, or test runner.

### 2.2 Evaluation & Material Tradeoffs

| Layer | Recommended Candidate *(Proposed)* | Key Tradeoff / Alternative Considered | Rationale |
| :--- | :--- | :--- | :--- |
| **Frontend & Styling** | **React + TypeScript + Tailwind CSS + Lucide Icons** *(existing workspace stack; no `shadcn/ui` by default)* | Optional `shadcn/ui`: adds extra boilerplate/components for an MVP that only needs a handful of calm RTL forms & modals. | Reuses existing template; zero extra UI weight; full Arabic RTL support; fast mobile-first loading. |
| **Database, Auth, Storage & RLS** | **Supabase** (PostgreSQL `mokhtalat_kheir`, Auth, Private Storage, Row Level Security) | **vs. Firebase/Firestore:** NoSQL makes relational foreign keys, atomic decimal accounting, multi-expense allocation, and campaign SQL constraints error-prone.<br>**vs. AI Studio Cloud SQL (PostgreSQL) + Express + Firebase Auth:** Viable fallback if keeping provisioning strictly inside AI Studio is preferred, **but** requires building custom Express routes + separate private object storage & signed URL plumbing instead of Supabase's integrated private Storage + RLS. | Strongest fit for `P04`/`P05`/`P06`/`P07`/`P10`: exact decimal arithmetic, foreign keys, atomic DB transactions, RLS campaign isolation, built-in private ID-image buckets & short-lived signed URLs. |
| **Validation** | **Zod** *(shared rules conceptual between client UX & trusted backend/DB checks)* | Manual validation risks drift between UI hints and trusted boundary checks. | Small, clear TypeScript-first schema validation; clean Arabic error messages. |
| **Excel Import / Export** | **Excel library evaluated prior to install** (e.g., **`exceljs`** OR verified official **SheetJS** distribution — **avoid** unpatched legacy npm `xlsx@0.18.5`) | Legacy npm SheetJS build carries known security advisories and weaker RTL styling helpers. | Supports `.xlsx` reading/writing, Arabic UTF-8/RTL sheet flags, and avoids known vulnerable package versions. |
| **Charts** | **Defer heavy chart library (`Recharts`)** until needed; start with clean KPI summaries & tables | Adding charts early adds visual clutter against `UX-01` & extra bundle weight. | Simple numbers + 11 crisp reports fit `UX-01` better; adopt lightweight chart library only if owner later wants visuals. |
| **Version Control & Deploy** | **Git / GitHub** + standard web hosting for React SPA + managed Supabase project | AI Studio preview hosts dev/staging easily; production requires owner-owned Git repo & Supabase project. | Clean ownership for **جروب الخير**, versioned migrations, clear rollback path. |

### 2.3 Trust Boundaries, External Setup & Cost Categories
- **Trust Boundaries:**
  - *Untrusted:* Browser SPA (React) — renders role-scoped UI, performs convenience validation, holds short-lived user auth token **only**. **Never** holds service-role / admin DB credentials.
  - *Trusted:* Supabase Auth + PostgreSQL RLS + atomic server-side / DB functions (for balance checks, transfer confirmation, reimbursement allocations, closures, merges, Excel batch commits, Admin reversals) + private Storage signed-URL endpoint (checks explicit ID-view grant & writes access audit log). If Express (`server.ts`) is retained for production hosting or signed-URL proxying, secrets live strictly in server-side env vars.
- **External Setup Required (When Approved):** Owner-controlled Supabase project (dev + prod separate), GitHub repo, env config (`VITE_SUPABASE_URL`, anon key client-side only; service-role server-only if used), zero real IDs in dev/staging.
- **Expected Cost Categories *(No Invented Prices)*:** Free/hobby-tier categories usually cover low-volume local community groups during early dev/MVP, while production hosting, automated DB backups/PITR, custom domain, private storage growth (ID images), and higher egress may incur monthly SaaS/cloud charges depending on chosen provider tier — verify live provider pricing at approval time.
- **Known Environment Limitations:** AI Studio sandbox disables HMR and runs on port `3000`; external Supabase provisioning is done outside AI Studio's built-in Firebase/Cloud SQL shortcuts (unless owner pivots to Cloud SQL + Express during `OQ-14` approval). **No automated offline-first sync engine** (requires internet with recoverable form errors & duplicate-submit guards).

---

## 3. Logical Architecture & Data Integrity Summary

Modular Monolith (`P09`) cleanly aligned with the 10 approved domains (`MOD-01`–`MOD-10`), detailed in **[`data-model.md`](data-model.md)**:
- **Financial SSOT (`MOD-03`/`04`/`05`):** Derived custody & campaign balances only; collector/recorder/custodian distinct; central treasury + distributed member custody; `EGP` decimal `ROUND_HALF_UP` (2 dec); pending/disputed transfers reserved & unspendable with no auto-expiry; explicit manual mixed-payment splits; partial/multi-expense post-review reimbursements; no self-review; Admin-only documented reversals; non-zero closure reconciliation with separate carryover & Admin-only reopen.
- **Beneficiaries & Privacy (`MOD-06`):** Permanent profiles separated from campaigns; shared phones allowed; normalized unique national ID; conflicting IDs/docs block auto-merge; Admin manual merge preserving history.
- **Bags & In-Kind (`MOD-03`/`07`/`08`):** Quantity-first requests; distinct prepared/available/custody/named/unnamed/returned/damaged/lost; disputed bag quantities reserved until Admin resolves; `A/S/M` propose / `A/S` approve unnamed→named links without increasing total distributed; partial in-kind consumption with separated optional estimated value.
- **Excel (`MOD-10` — `OQ-34` Plan Proposal):** Normalization rules (digits, Arabic/English text, dates, decimals), composite candidate matching, file-hash repeat guard, source-row overlap tracking, summary-row exclusion, `غير محدد` blank delivery status, staged preview & manual review preserving legitimate repeats (`data-model.md` §4).

---

## 4. Security, Privacy & Release Gates

Authoritative baseline: **[`permission-matrix.md`](permission-matrix.md)** (42 rows, least privilege, default Deny):
- **Enforcement:** Every table, query, mutation, report, and export enforces **role + campaign membership + explicit grants** in backend/RLS (UI visibility only complements it).
- **Critical Locks:** Financial reversals & campaign reopen = `Admin` only (`OQ-30`, `OQ-33`); cross-campaign aid history & PII export = `Admin` or explicit `Supervisor` (`OQ-33`); self-review prohibited across all roles; Members see own custody/ops/own receipts only.
- **Sensitive ID Documents:** Private bucket, upload (`A/S/M`) strictly separate from view (`A` / Explicit `S`), short-lived signed URLs, mandatory access log without raw image bytes, masked numbers in lists, excluded from standard reports/exports/AI services, zero real IDs in dev/test.
- **Backup, Restore & Deletion:** Plan automated DB backups, periodic restore drills in isolated staging (synthetic data), and deletion hooks supporting future retention enforcement — **without inventing a retention period**.
- **Mandatory Pre-Production Gate:** **`OQ-06` / `DEC-017`** (national ID retention & deletion policy) **must** be approved by the owner before production deployment.
- **Unchanged Deferrals:** `OQ-13` (official logo; interim text logo active) and `OQ-12` (provisional visual identity).

---

## 5. UX/UI Architecture Summary (`UX-01`)

Full 10-area design plan in **[`ux-plan.md`](ux-plan.md)** grounded in [`docs/ux-ui-principles.md`](../../docs/ux-ui-principles.md):
- **10 Compact Screens** (not 1:1 per DB table): Login, Home (`الرئيسية`), Donations (`التبرعات`), Expenses (`المصروفات`), My Custody & Transfers (`عهدتي والتحويلات`), Beneficiaries (`المستحقون`), Bag Requests (`طلبات الشنط`), Distribution (`التوزيع والشنط`), Reports (`التقارير`, `S/A` only), Campaign & Team Admin (`إدارة الحملة والفريق`, `A` only).
- **Navigation:** Mobile bottom bar (4 role-filtered items + `المزيد`) + 1-tap Home quick actions → ≤ 2 taps to all primary daily workflows. RTL desktop sidebar mirrors the same labels.
- **Safeguards:** Empty numeric inputs (never `0`), Arabic/English digit normalization, smart defaults, collapsed optional fields, preserved entered data on recoverable errors, duplicate-submit guards, clear Arabic states (success/error/loading/empty), confirmations for sensitive actions.
- **Usability Targets (Untested Until Future User Testing):** donation ≤15s, expense ≤30s, ≤2 taps from Home, 1 primary action/task screen, minimal/no training.

---

## 6. Dependency-Ordered Implementation Increments *(Planning Only — No Task IDs / No Code)*

1. **Foundation, Auth & Campaigns (`MOD-01`, `MOD-02`, `XCT-01`–`XCT-03`):** Project scaffolding (after stack approval), Arabic RTL shell + provisional tokens, Auth, team roster, campaign membership/RLS, opening balances, append-only audit log. *Maps to:* `US-001`–`US-005`, `FR-001`–`FR-011`, `FR-054`, `NFR-001`–`NFR-004`, `NFR-007`–`NFR-014`, `NFR-017`.
2. **Financial Workflows (`MOD-03`, `MOD-04`, `MOD-05`):** Cash & in-kind donations, custody accounts, recipient-confirmed transfers (+ pending/disputed reservation), record-first expenses (+ 4 review states, no self-review, optional receipts), mixed splits, partial/multi-expense post-review reimbursements, Admin reversals. *Maps to:* `US-006`–`US-015`, `US-031`, `FR-012`–`FR-028`, `FR-055`–`FR-060`, `AC-001`–`AC-010`, `AC-021`–`AC-022`, `AC-024`–`AC-026`.
3. **Beneficiaries & Private Documents (`MOD-06`):** Permanent profiles, shared phones, normalized unique ID, duplicate warnings & Admin manual merge, separated upload/view private ID storage w/ short-lived URLs & access logs. *Maps to:* `US-016`–`US-019`, `FR-029`–`FR-035`, `AC-018`, `AC-029`, `SC-005`–`SC-006`.
4. **Bag Requests, Preparation & Distribution (`MOD-07`, `MOD-08`):** Quantity-first requests, partial approvals, preparation batches (partial in-kind links), custody handover, named/unnamed delivery, unnamed→named linking (`A/S/M` propose / `A/S` approve), confirmed returns, damage/loss review & reserved disputed bags. *Maps to:* `US-020`–`US-025`, `US-032`, `FR-036`–`FR-045`, `FR-056`, `FR-061`, `AC-011`–`AC-017`, `AC-023`, `AC-027`.
5. **Dashboards, Reports & Excel Import/Export (`MOD-09`, `MOD-10`):** Role-scoped KPI dashboards, 11 derived reports, scoped Excel/printable exports (no ID images), staged historical Excel import using `OQ-34` matching & reconciliation. *Maps to:* `US-026`–`US-030`, `FR-046`–`FR-053`, `AC-019`, `AC-028`, `SC-001`–`SC-004`, `SC-008`.
6. **Integrated QA, Usability Testing & Release Readiness:** Automated test suite, RLS/security audit, backup/restore drill, representative volunteer usability testing (`UX-01` targets), and pre-production gate review (`OQ-06`, `OQ-13` check, owner sign-off). *Maps to:* `P11`, `SC-001`–`SC-010`, `ux-plan.md` §10.

### Verification Strategy *(Distinguishing Doc Checks vs. Future Runtime Tests)*
- **Document Checks *(Executed in Phase 04)*:** ID integrity, counts, cross-links, matrix coverage, zero legacy refs.
- **Future Automated & Security Tests *(NOT Executed Yet)*:** Decimal `ROUND_HALF_UP` & custody arithmetic; pending/disputed transfer reservations; mixed funding & custody caps; partial/multi-expense reimbursement & no double expense; self-review block & Admin-only reversals; campaign isolation & separated ID upload/view RLS; duplicate Excel imports, partial overlap, blank `غير محدد` & summary exclusion; bag conservation & unnamed→named reclassification; mobile RTL rendering, digit normalization & no zero-init fields.
- **Future Usability Tests *(NOT Executed Yet)*:** Timed volunteer scenarios against `UX-01` targets (`ux-plan.md` §10).
- **Backup/Recovery & Production Gates:** Verified DB restore test on synthetic staging, zero real IDs in dev/test, approved `OQ-06` retention/deletion policy, explicit owner go-live approval.

---

## 7. Risks, Unapproved Proposals & Approval Gate

- **Superseded Planning Gate Note (`DEC-048` / `DEC-050`):** Recommendations (1) **`OQ-14` / `DEC-006`** stack, (2) **`OQ-34`** planning-level Excel normalization/matching rules (`data-model.md` §4), and (3) **UX/UI Architecture** (`ux-plan.md`) were **approved on `2026-12-24`**. Exact Excel pkg/version check stays deferred to `T030`. Per `F-01`/`DEC-050`, signed ID URL issuance uses Supabase Edge Functions in `T019`.
- **Key Risks & Mitigations:**
  - *Excel library supply-chain risk:* Avoid legacy npm `xlsx@0.18.5`; pick maintained `exceljs` or official verified SheetJS build when approving stack.
  - *Flaky mobile connectivity:* No full offline sync in MVP → mitigate with idempotency keys, optimistic UI locks, and preserving form state on failure.
  - *Sensitive ID exposure:* Strict private bucket + backend-only signed URLs + audit logs + `OQ-06` release gate.
  - *Overbuilding:* Enforce `SCOPE-01` & `UX-01` strictly during `/speckit.tasks` and implementation.
- **Readiness:** Ready for **Owner Review of Phase 04 Plan & Stack (`OQ-14`)**. Do **not** begin Phase 05 (`/speckit.tasks`) until explicitly approved.
