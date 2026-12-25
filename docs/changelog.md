# Changelog — Mokhtalat Kheir (`MKMS`)

All notable updates to the Project Constitution, governance documents, specifications, and releases are documented in this file.

The format follows Semantic Versioning (`MAJOR.MINOR.PATCH`) as defined in Constitution Section 9.

---

## [1.7.0] — 2026-12-25 *(Pre-Launch Enhancement 01 — Dynamic Application Branding)*

### Applied & Verified Live (`mokhtalat-kheir-dev` / `yjkblpuwjnyeahniypmi`)
- **Forward-Only Migrations Applied (`HTTP 201`):** `20261225000300_prelaunch_app_branding.sql` and compensating regex-precedence patch `20261225000400_fix_branding_url_regex.sql`. Added singleton `public.app_branding_settings` (defaults: `خير المختلط`, `Mokhtalat Kheir`, `خيرنا في لمّتنا`), column-scoped public read (`arabic_name`, `english_name`, `tagline`, `logo_url`, `updated_at`) for the Login page (keeping `anon` RPC execute grants at **`0`**), dedicated `app-branding` Storage bucket (`public: true`, `2 MB` limit, `PNG`/`JPG`/`WebP` only — completely separate from private `beneficiary-ids` and `expense-receipts`), and System-Admin-only audited RPCs (`get_app_branding_admin`, `update_app_branding`, `set_app_branding_logo`, `remove_app_branding_logo`).
- **Edge Function `manage-branding-logo` v1 `ACTIVE` (`verify_jwt: true`):** Exact-origin CORS, active System Admin check via caller JWT, server-side `<= 2 MB` size limit and magic-byte validation (`PNG`/`JPEG`/`WebP`), explicit rejection of SVG/XML/HTML/scripts/executables (`MZ`/`ELF`/`PK`/`%PDF`), randomized UUID filenames, audit-actor integrity via caller JWT RPCs, and automatic cleanup of replaced/removed objects.
- **Centralized Branding Provider & Dynamic Integration:** Added `BrandingProvider`/`useBranding`, `src/lib/branding.ts`, reusable aspect-ratio-preserving `BrandLogo` (`object-contain`), and System-Admin-only `إعدادات التطبيق` tab (`AppSettingsSection`) inside `AdminPage` with live preview before saving, logo upload/replace/remove, and instant dynamic updates across `LoginPage`, `AppShell` (desktop sidebar, mobile header, mobile drawer), `HomeInc1`, printable `ReportsPage`, Excel exports (`exportExcel.ts`), and `document.title` / meta tags.
- **Verification Passed:** `73/73` unit/contract tests (incl. 7 new branding suites in `tests/branding/unit.test.ts`), live rollback-only DB/RLS/audit verification (`audit_added=3`, SVG/oversize/external-URL/dot-spoof/non-admin/anon denials), live HTTP checks (`200` on approved public columns, `401` on internal columns/`select *`/`PATCH`/missing or invalid Edge Function JWT), `compile_applet`, `tsc --noEmit`, `dist/` secret scan clean, and preview `HTTP 200`. Existing live DB rows preserved (`profiles: 1`, `campaigns: 1`, `audit_log: 3`, `branding_rows: 1`).
- **Production Status — HOLD:** `OQ-06` remains a mandatory hard block; **no** production deployment performed.

---

## [1.6.0] — 2026-12-25 *(Increment 06 — Integrated QA, Usability & Release Readiness `T034`–`T038`)*

### Verified Live (`mokhtalat-kheir-dev` / `yjkblpuwjnyeahniypmi`)
- **End-to-End Scenarios A–K & RLS (`E2E_QA_OK`, Rollback-Only):** Executed full synthetic lifecycle across 7 isolated identities (`Admin`, `Treasurer`, `Admin+Treasurer`, `Supervisor`, `Member`, `Camp B Outsider`, `Deactivated`). Verified `DEC-052` collector-as-initial-custodian, Admin/Treasurer separation, transfer reserves/disputes, self-review prohibition, personal/mixed reimbursements & Admin reversals, beneficiary normalization/dedup/merge & private ID path-traversal protection, bag conservation (`conservation_delta = 0`), staged Excel import & repeat-hash guard, campaign closure carryover (`500.00 EGP` separate from donations), archived lock, immutable `audit_log`, cross-campaign isolation, and immediate revocation of explicit Supervisor ID-view grant. Live DB row counts verified unchanged post-rollback.
- **Live HTTP Negative Security & Hygiene:** `anon` RPCs and table reads returned `401` (`42501`); unauth public Storage URLs returned `400/404`; Edge Function `sign-beneficiary-id` returned `401` on missing/invalid JWT and locked CORS to exact allowlisted dev origin; `dist/` secret scan found `0` hardcoded secrets/tokens; isolated temp `npm audit` reported `0` vulnerabilities across `342` packages.
- **Mobile & RTL Audit Fix:** Verified `dir="rtl"`, `lang="ar"`, all 12 tables wrapped in `overflow-x-auto`, zero unsafe DOM calls, zero registered-charity claims (`OQ-11`). Fixed `ExcelImport.tsx` row decision `<select>` touch target (`min-h-[34px]` → `min-h-[44px]`). Re-ran `66/66` tests, `compile_applet`, `tsc --noEmit`, and preview `HTTP 200`.
- **Release Documentation:** Added `docs/qa-report.md` and `docs/deployment-runbook.md`; updated `specs/000-mkms-mvp/tasks.md` and `README.md`.
- **Production Status — HOLD:** `OQ-06` national ID retention/deletion policy remains a mandatory hard block; `T016`/`T036` physical-device volunteer QA, `T037` isolated staging backup/restore drill, interactive multi-session browser logins, and explicit `مسؤول الخزينة` assignment remain open human actions.

---

## [1.5.0] — 2026-12-25 *(Increment 05 — Dashboard, Reports & Excel Import/Export `T028`–`T033` Live)*

### Applied & Verified Live (`mokhtalat-kheir-dev` / `yjkblpuwjnyeahniypmi`)
- **Forward-Only Migration Applied (`20261225000200_inc5_reports_imports.sql`):** Added `import_batches` and `import_staged_rows` (RLS enabled, direct writes revoked, repeat confirmed file-hash guard `idx_import_batches_confirmed_hash_unique`), plus trusted RPCs: `can_export_pii`, `get_campaign_dashboard_stats`, `get_campaign_reports_data`, `get_beneficiaries_pii_export`, `stage_import_batch`, `commit_import_batch`, `cancel_import_batch`, `list_import_batches`, and `get_import_batch_rows`.
- **Live Security & Smoke Checks Passed:** 31/31 public tables with RLS enabled, `anon_exec_count: 0`, existing rows preserved (`profiles: 1`, `campaigns: 1`, `audit_count: 3`). Rollback-only smoke test (`SMOKE_INC5_OK`) passed Admin/Treasurer/Member dashboard scoping, `DEC-052` collector-as-initial-custody on imported donations, summary exclusion, same-file repeat retention, opening-balance overlap warning, repeat-file block (`23505`), blank delivery status = `غير محدد`, and Member denials on Reports & PII export.
- **Excel Library Provenance (`T030`):** Installed `read-excel-file@9.3.32` (MIT, updated `2026-12-22`, Web Worker browser parsing) and `write-excel-file@4.1.23` (MIT, updated `2026-12-22`, native RTL `.xlsx` export). Avoided legacy `xlsx@0.18.5`. Every untrusted text cell neutralized against formula injection (`=`, `+`, `-`, `@`, `\t`, `\r`).
- **Arabic RTL UI Delivered:** Upgraded `HomeInc1` to role-based Dashboard (separate `عهدتي الشخصية` and `الخزينة المركزية` cards), enabled `التقارير` (`ReportsPage` with 11 authoritative reports, filters, print layout, RTL `.xlsx` export, and permission-gated PII export without ID images), and added Admin-only `استيراد Excel` tab (`ExcelImport`) with 4 downloadable templates, mapping, preview, duplicate/overlap review, reconciliation, atomic commit, and history.
- **Remaining External Items (NOT claimed passed):** Multi-user live browser/RLS QA and real-device mobile RTL QA remain pending.

---

## [1.4.0] — 2026-12-25 *(Financial Workflows Refactoring — Parts I, II & III Live)*

### Applied & Verified Live (`mokhtalat-kheir-dev` / `yjkblpuwjnyeahniypmi`)
- **Forward-Only Migration Applied (`20261225000100_financial_workflows_refactor.sql`):** Enforced collector-as-initial-custodian on new donations (`enforce_donation_initial_custodian` trigger with `public`/`anon`/`authenticated` execute revoked), strict mixed-payment & stale-custody clearing in `record_expense`, and strict **Admin / Treasurer separation** across `can_access_custodian`, `has_active_treasury_custodian`, `upsert_campaign_membership`, `get_campaign_custody_balances`, `get_reimbursement_obligations_summary`, `record_donation`, `record_expense`, `settle_reimbursement`, `initiate_internal_transfer`, `respond_internal_transfer`, and `reverse_financial_entry`.
- **Live Security & Smoke Checks Passed:** `anon_exec_count: 0`, `tables_without_rls: 0`, existing live rows preserved (`memberships_count: 1`, `audit_count: 3`, `donations/expenses/transfers: 0`), and **`active_treasurers_count: 0`** (treasury custody was intentionally NOT auto-granted). Rollback-only transactional smoke test passed Parts I–III invariants (`part1_ok`, `part2_ok`, `part3_ok`, `pure_treasurer_ok`, `self_escalation_blocked`, `pure_treasurer_settle_ok`).
- **UI & Spec Refactoring Completed:** Updated `DonationsPage`, `ExpenseForm`, `ExpensesPage`, `ExpenseReview`, `Reimbursements`, `CustodyPage`, `TeamSection`, `CampaignClosure`, `ReversalModal`, `HomeInc1`, `validation.ts`, `domain.ts`, unit/invariant tests (`tests/refactor/financial_workflows.test.ts`), and Spec Kit documentation (`DEC-052`). Standardized terminology (`دفع مختلط`, `رد المستحقات`, `المبلغ المستحق للعضو`, `العضو صاحب المستحقات`).
- **Action Required / Remaining External Items (NOT claimed passed):** Explicitly assign at least one human `مسؤول الخزينة` (`grant_treasury_custodian`) before executing treasury operations. Multi-user live browser/RLS QA and real-device mobile RTL QA remain pending.

---

## [1.3.0] — 2026-12-25 *(Edge Function `sign-beneficiary-id` v2 Deployed & Increment 04 `T022`–`T027` Live)*

### Deployed & Verified Live (`mokhtalat-kheir-dev` / `yjkblpuwjnyeahniypmi`)
- **Edge Function `sign-beneficiary-id` v2 `ACTIVE`:** Deployed with `verify_jwt: true` and exact-origin CORS (`APP_ORIGIN` / exact `.run.app` origins — no wildcard `*`). Unauthenticated `POST` returns `401`; `OPTIONS` preflight returns `204` with exact allowed origin. `SUPABASE_ACCESS_TOKEN` stays strictly server-side.
- **Increment 04 Migrations Applied (`HTTP 201`):** `20261224000700_inc4_bags_schema.sql` & `20261224000800_inc4_bags_rpcs.sql` + `notify pgrst, 'reload schema'`. Fixed `restored_to_available` resolution branch to handle disputed `member_custody` damage/loss consistently in both custody and conservation helpers.
- **Live Schema Checks Passed:** 29/29 public tables have RLS enabled (`tables_without_rls: 0`), 76 routines, zero `anon` execute grants, PostgREST anon RPC returns `401` (`42501`), existing live data preserved (`user_profiles: 1`, `campaigns: 1`, `audit_log: 3`).
- **Rollback-Only Smoke Test Passed (`delta: 0`):** Bag request + idempotency, partial approval, in-kind consumption link + over-consumption block (`23514`, `EC-019`), handover ≠ distributed, named delivery + duplicate block (`23505`) + additional delivery w/ reason, unnamed→named link reclassification (`13 named + 10 unnamed = 23`, `AC-023`), reserved pending/disputed returns/damage/loss + Admin resolution (`restored_to_available` & `confirmed_loss_damage`), and `list_bag_operations` with masked national IDs. Zero synthetic rows persisted.
- **Increment 04 Arabic RTL UI & Navigation:** Enabled `طلبات الشنط` (`BagRequestsPage`), `التجهيز والتوزيع` (`DistributionPage`, `PrepAndHandover`, `ReturnsAndIssues`), and Admin `نزاعات الشنط` (`BagDisputes` inside `AdminPage`), plus home shortcuts and `tests/inc4/unit.test.ts`.
- **Remaining External Items (NOT claimed passed):** Multi-user live RLS suites (`tests/inc1/rls.live.test.ts` and multi-role Inc 02/03/04 live tests requiring separate synthetic test users) and real-device mobile RTL QA remain pending.

---

## [1.2.1] — 2026-12-25 *(Increments 01, 02 & 03 Migrations Applied & Verified Live on `mokhtalat-kheir-dev`)*

### Executed & Verified Live (`mokhtalat-kheir-dev` / `yjkblpuwjnyeahniypmi`)
- **Secrets Diagnosis:** Confirmed Google AI Studio injects user-configured Secrets (`SUPABASE_ACCESS_TOKEN`, `VITE_SUPABASE_URL`, `VITE_SUPABASE_ANON_KEY`) into the app/Vite runtime process (`pid 308`), not the standalone agent shell. Zero secret values printed or saved.
- **Confirmed Existing Increment 01:** Both `000100_inc1_foundation.sql` and `000200_inc1_rpcs.sql` were already live (`user_profiles: 1`, `campaigns: 1`, `audit_log: 3` preserved).
- **Applied Pending Migrations Cleanly (`HTTP 201`):** `20261224000300_inc2_financial_schema.sql`, `20261224000400_inc2_financial_rpcs.sql`, `20261224000500_inc3_beneficiaries_schema.sql`, `20261224000600_inc3_beneficiaries_rpcs.sql`, plus `notify pgrst, 'reload schema'`.
- **Live Verification Passed:** 21/21 public tables with RLS enabled; 57 routines; zero `anon` execute grants; private buckets `expense-receipts` (INSERT + scoped SELECT) & `beneficiary-ids` (INSERT only, no client SELECT/DELETE); PostgREST RPCs return `401` (not `404`/`PGRST202`), clearing the dashboard pending-migrations warning.
- **Rollback-Only Transactional Smoke Test Passed:** Donation + idempotency key, mixed-split expense, strict self-review ban (`42501`), derived custody math, Arabic-digit normalization, duplicate ID block (`23505`), shared phone + conflicting ID merge block (`23514`), and masked search (`••••••••••4567`). All synthetic rows rolled back (`donations: 0`, `expenses: 0`, `beneficiaries: 0`).
- **Remaining External Items (NOT claimed passed):** Deploying Edge Function `sign-beneficiary-id` returned `403 Missing edge_functions_write` on the DB-scoped token (deploy via Dashboard/CLI or add `edge_functions_write` scope); multi-user live RLS tests (`tests/inc1/rls.live.test.ts` + Inc 02/03 live multi-role suites) and mobile RTL QA remain pending.

---

## [1.2.0] — 2026-12-24 *(Increment 03 `T017`–`T021` Implemented Locally)*

---

## [1.1.0] — 2026-12-24 *(Phase 07 Increment 01 Foundation Executed; Increment 02 `T008`–`T016` Implemented Locally)*

### Implemented Locally (Phase 07 — Increment 02 `T008`–`T016` — 2026-12-24)
- **Financial Schema & Trusted RPC Migrations:** Added `supabase/migrations/20261224000300_inc2_financial_schema.sql` (9 RLS-enabled, write-revoked tables, immutability triggers, single-source-of-truth balance derivation `compute_custody_balance_internal()`, exception-safe private receipt Storage helpers) and `supabase/migrations/20261224000400_inc2_financial_rpcs.sql` (12 authenticated-only RPCs covering cash/in-kind donations, record-first & manual mixed-split expenses, strict non-self expense review queue, partial/multi-expense reimbursements, internal transfers with recipient confirmation and `disputed_reserved` hold, Admin-only documented reversals, campaign closure snapshots/carryover/reopen).
- **Fixed PL/pgSQL syntax bug in `review_expense()`:** Added `null;` inside empty `elsif` valid-transition branches prior to SQL delivery.
- **Exact EGP Math & UI Screens (`UX-01`, Arabic RTL):** Added `src/lib/money.ts` (`BigInt` cents + `qty × unit_price` pre-rounding), extended `src/types/domain.ts` & `src/lib/validation.ts`, and implemented `DonationsPage`, `ExpensesPage` (`ExpenseForm`, `ExpenseReview`, `Reimbursements`, private `receiptStorage`), `CustodyPage`, `CampaignClosure` (in `AdminPage`), `ReversalModal`, and updated navigation/`HomeInc1`.
- **Unit & Static Tests Passed (30/30):** `tests/inc1/unit.test.ts` + `tests/inc2/unit.test.ts`, `tsc --noEmit`, and production build all passed locally.
- **Unresolved Increment 01 & Increment 02 Items (NOT claimed passed):**
  - Increment 01 `20261224000200_inc1_rpcs.sql` execution on `mokhtalat-kheir-dev` has not yet been confirmed (must run before Inc 02 migrations).
  - Increment 01 live RLS suite (`tests/inc1/rls.live.test.ts`) remains unexecuted (needs synthetic test users & confirmed RPC migration).
  - Increment 01 manual mobile RTL viewport walkthrough remains pending.
  - Increment 02 SQL migrations (`000300`, `000400`) have not yet been executed on `mokhtalat-kheir-dev`; live multi-user RLS/financial race/receipt storage tests and mobile RTL QA remain pending.

### Implemented Locally (Phase 07 — Increment 01 `T001`–`T007` — 2026-12-24)
- **Phase 06 (`/speckit.analyze`) Closed (`DEC-049`, `DEC-050`):** Recorded owner approval of the 38-task baseline and minimal resolutions for `F-01`–`F-05` (`F-01` deferred to `T010`/`T019`, `F-04` note on `T016`, `F-05` note on `T038`).
- **Local Increment 01 Foundation Built:** Added `@supabase/supabase-js` & `zod`, RTL design tokens (`OQ-12` provisional, `OQ-13` interim text logo), normalization helpers (`٠-٩`→`0-9`, `ROUND_HALF_UP`, `Africa/Cairo`), env fail-closed validator, reusable Arabic UI primitives, core Supabase SQL migrations (`MOD-01`/`MOD-02`/`XCT-02` w/ RLS & immutable `audit_log`), locked RPCs, one-time owner Admin bootstrap template, synthetic seed fixture, Arabic setup guide (`docs/inc1-setup.md`), real Auth/Shell/Home/`/admin` screens, and Inc 1 unit + live RLS test harnesses.
- **External Status:** Owner confirmed `20261224000100_inc1_foundation.sql` and initial Admin bootstrap (`e8327fbf-9b77-4189-930a-08775d9d5b02`) succeeded on `mokhtalat-kheir-dev`. Confirmation of `20261224000200_inc1_rpcs.sql`, live `rls.live.test.ts`, and mobile viewport sign-off remain pending.

### Approved (Phase 04 Closure & Phase 05 Authorization — 2026-12-24)
- **Project Owner (`elfaunder@gmail.com`) approved Phase 04** (`plan.md`, `data-model.md`, `ux-plan.md`), planning-level **`OQ-34`** Excel normalization/matching rules, 6 implementation increments, and **`DEC-006` / `OQ-14` stack** (React, TypeScript, Tailwind CSS, Lucide, Supabase PostgreSQL/Auth/Private Storage/RLS, Zod, GitHub, maintained Excel library approach — exact Excel pkg/version verified in `T030`; no `shadcn/ui` or heavy charting by default) (`DEC-048`).

### Task Breakdown (Phase 05 — `/speckit.tasks` — 2026-12-24)
- Created single executable task list: **`specs/000-mkms-mvp/tasks.md`** (`T001`–`T038`, 38 unchecked cohesive tasks across 6 increments, covering all `US`/`FR`/`NFR`/`BR`/`AC`/`EC`/`SC`, 42 permission rows, `UX-01`, and `OQ-06` hard block).
- Updated in place: `docs/decision-log.md` (`DEC-006`, `DEC-048`), `docs/open-questions.md` (`OQ-14`, `OQ-34`), `specs/000-mkms-mvp/traceability-matrix.md`, `specs/000-mkms-mvp/summary.md`, `specs/000-mkms-mvp/checklists/requirements.md` (`CHK-030` & `CHK-033` → Pass; `40 Pass / 0 Fail / 3 Deferred`), `docs/project-overview.md` (status sync only), `docs/changelog.md`, and `README.md`.
- **Hard Stop Respected:** Did **not** start `/speckit.analyze`, `/speckit.implement`, code, SQL/migrations, installs, Supabase/GitHub provisioning, or deployment. All tasks remain unchecked.

### Approved (Phase 03 Closure & Phase 04 Authorization — 2026-12-24)
- **Project Owner (`elfaunder@gmail.com`) approved Phase 03** (`checklists/requirements.md`, 38 Pass / 0 Fail / 5 Deferred), **Constitution `v1.1.0`**, **`P16` / `UX-01`**, and entry into **Phase 04 (`/speckit.plan`)** (`DEC-047`).

### Planned (Phase 04 — `/speckit.plan` — 2026-12-24)
- Created planning suite under `specs/000-mkms-mvp/`:
  - **`plan.md`** — Integrated technical/UX plan, AI Studio environment & stack evaluation (`OQ-14`/`DEC-006` kept **Proposed**), trust boundaries, security/privacy, 6 implementation increments, verification strategy, and risks.
  - **`data-model.md`** — Logical data model (no SQL/migrations), derived formulas, atomic/concurrency/idempotency safeguards, and `OQ-34` planning-level Excel normalization/matching proposal.
  - **`ux-plan.md`** — Mandatory 10-area UX/UI Architecture grounded in `docs/ux-ui-principles.md`, compact screen inventory table, low-fidelity Markdown sketches, and untested future usability targets.
- Updated in place: `docs/decision-log.md` (`DEC-006`, `DEC-047`), `docs/open-questions.md` (`OQ-14`, `OQ-34`), `specs/000-mkms-mvp/traceability-matrix.md`, `specs/000-mkms-mvp/summary.md` (synced stale pre-`UX-01` counts), `specs/000-mkms-mvp/checklists/requirements.md` (marked Approved), `docs/changelog.md`, and `README.md`.
- **No implementation:** Did **not** execute `/speckit.tasks`, `/speckit.analyze`, `/speckit.implement`, code, SQL/migrations, Supabase setup, installs, or deployment. Stack remains **Proposed — Pending Owner Approval**.

### Added & Amended (`UX-01` — Simplicity & Task-Focused Experience)
- **Constitution `MINOR` Amendment (`v1.0.0` → `v1.1.0`):** Added owner-approved principle **`P16 — Simplicity & Task-Focused UX (UX-01)`** (*One Page, One Primary Goal*), updated workflow Phase 04 note (requiring UX/UI Architecture section in `/speckit.plan`), updated §7 structure, and recorded Amendment Log in `.specify/memory/constitution.md`.
- Created single new reference document: **`docs/ux-ui-principles.md`** (19 mandatory UX/UI principles, screen design philosophy, 5 initial untested usability targets, and 10-part Phase 04 UX/UI Architecture scope).
- Recorded **`DEC-046` (`UX-01`)** in `docs/decision-log.md`.
- Updated in place without expanding MVP modules or `US`/`FR`/`BR`/`AC` counts (`SCOPE-01`): `specs/000-mkms-mvp/spec.md` (added `NFR-017`, usability targets note, Phase 04 mandate), `specs/000-mkms-mvp/traceability-matrix.md` (`P16`, `DEC-046`, Phase 04 mandate), `specs/000-mkms-mvp/checklists/requirements.md` (added `CHK-034`–`CHK-043`), and `README.md`.
- Preserved all resolved business decisions, deferred gates (`OQ-06` mandatory pre-production, `OQ-13` logo, `OQ-12` visual identity), and `OQ-14` (`DEC-006`) tech stack pending `/speckit.plan`.

### Boundaries Respected
- Did **not** execute `/speckit.tasks`, create UI screens/high-fidelity mockups, write code, create DB schemas/migrations, install dependencies, or claim usability targets are achieved.

---

## [1.0.0] — 2026-12-24 *(Phases 00–02 Approved; Phase 03 Checklist Pending Review)*

### Approved (Phase 00 Closure — 2026-12-24)
- **Project Owner (`elfaunder@gmail.com`) explicitly approved Constitution `v1.0.0`**, official project identity (`Mokhtalat Kheir` / `خير المختلط` / `MKMS`), MVP scope, principles `P01`–`P15`, adapted Spec Kit workflow, quality gates `Gate 00`–`Gate 05`, and transition to Phase 01 (`/speckit.specify`).
- Closed approved business decisions: `OQ-01` (`DEC-012`), `OQ-02` (`DEC-013`), `OQ-03` (`DEC-014`), `OQ-04` (`DEC-015`), `OQ-05` (`DEC-016`), `OQ-07` (`DEC-018`), `OQ-08` (`DEC-019`), `OQ-09` (`DEC-020`, approved with condition), `OQ-10` (`DEC-021`), `OQ-11` (`DEC-004`, legal status confirmed).
- Marked `OQ-12` (`DEC-002`, visual brand identity) as **Provisionally Approved** (may be refined later).
- Preserved deferred gates: `OQ-06` (`DEC-017`, National ID retention & deletion — mandatory pre-production gate), `OQ-13` (`DEC-003`, official logo deferred; interim text logo active), and `OQ-14` (`DEC-006`, technology stack pending `/speckit.plan`).
- No arbitrary Constitution version increment applied (formalized `1.0.0` from Draft → Approved per Section 9 governance rules).

### Added (Phase 01 — `/speckit.specify`)
- Created parent system specification suite under `specs/000-mkms-mvp/`:
  - `specs/000-mkms-mvp/spec.md` — Comprehensive functional specification (executive summary, objectives, personas, roles, scope/non-goals, `MOD-01`–`MOD-10`, `US`, `FR`, `NFR`, `BR`, conceptual entities, `AC`, `EC`, `SC`, dependencies, assumptions, constraints, open questions).
  - `specs/000-mkms-mvp/permission-matrix.md` — Proposed functional permission matrix across Administrator, Supervisor, and Team Member with unresolved permissions flagged.
  - `specs/000-mkms-mvp/workflows.md` — End-to-end business workflows covering Scenarios **A–K**.
  - `specs/000-mkms-mvp/traceability-matrix.md` — Requirements traceability linking `P01`–`P15`, `DEC-001`–`DEC-022`, `OQ-01`–`OQ-14`, `MOD-01`–`MOD-10`, `US`, `FR`, `BR`, `AC`, and explicit gaps/conflicts.
  - `specs/000-mkms-mvp/summary.md` — Specification summary with audited counts, readiness assessment, and `/speckit.clarify` priorities.
- Added new Phase 01 clarification questions `OQ-15`–`OQ-26` to `docs/open-questions.md`.

### Updated (Phase 00 Docs)
- `.specify/memory/constitution.md`, `README.md`, `docs/project-overview.md`, `docs/glossary.md`, `docs/feature-registry.md`, `docs/decision-log.md`, `docs/open-questions.md`, `docs/changelog.md`, and `docs/checklists/constitution-compliance.md`.

### Clarified (Phase 02 — `/speckit.clarify` — 2026-12-24)
- Owner approved 12 clarification decisions (`OQ-15`–`OQ-26`; `OQ-22` provisional baseline; zero rejections; Constitution `v1.0.0` unchanged).
- Added **`specs/000-mkms-mvp/clarifications.md`** recording every decision, functional duplicate fingerprint proposal (`OQ-23`), consistency audit, and remaining subquestions.
- Updated in place: `specs/000-mkms-mvp/spec.md` (`US-001`–`US-032`, `FR-001`–`FR-061`, `NFR-001`–`NFR-016`, `BR-001`–`BR-033`, `AC-001`–`AC-029`, `EC-001`–`EC-020`), `permission-matrix.md` (all 42 rows preserved & reconciled with 17-action baseline), `workflows.md`, `traceability-matrix.md`, `summary.md`.
- Updated `docs/decision-log.md` (`DEC-023`–`DEC-034`), `docs/open-questions.md` (closed/resolved `OQ-15`–`OQ-26` appropriately, kept `OQ-22` provisional, added unresolved subquestions `OQ-27`–`OQ-36`), `docs/feature-registry.md`, and `README.md`.
- Preserved deferred gates (`OQ-06` mandatory pre-production, `OQ-13` official logo, `OQ-14` tech stack pending `/speckit.plan`) and provisional visual identity (`OQ-12`).

### Closed & Checked (Phase 02 Closure & Phase 03 `/speckit.checklist` — 2026-12-24)
- Owner approved final clarification decisions `OQ-27`–`OQ-36` (`DEC-035`–`DEC-044`) and scope control **`SCOPE-01` (`DEC-045`)**.
- Closed Phase 01 & Phase 02 documentation as **Approved Baseline** (no Constitution `v1.0.0` amendment required).
- Reconciled `permission-matrix.md` (all 42 rows kept) with `OQ-33` — tightened `Reverse financial transactions` to `A: Yes, S: No, M: No` and `View cross-campaign aid history` to `S: Explicit permission`.
- Created concise Phase 03 checklist: **`specs/000-mkms-mvp/checklists/requirements.md`** *(pending owner review)*.
- Updated in place: `spec.md`, `clarifications.md`, `permission-matrix.md`, `workflows.md`, `traceability-matrix.md`, `summary.md`, `docs/decision-log.md`, `docs/open-questions.md`, `docs/feature-registry.md`, `README.md`.
- Kept `OQ-06` deferred (mandatory pre-production gate), `OQ-13` deferred (official logo), `OQ-12` provisional (visual identity), and `OQ-14` (`DEC-006`) pending `/speckit.plan`.

### Boundaries Respected
- No application code, UI screens, database schemas/migrations, API contracts, Supabase configuration, dependency installation, or production services created or authorized.
- Did **not** execute `/speckit.plan`, `/speckit.tasks`, `/speckit.analyze`, or `/speckit.implement`.
- Technology stack remains **Proposed — Pending `/speckit.plan`**.
