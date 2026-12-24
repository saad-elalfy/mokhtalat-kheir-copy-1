# Changelog — Mokhtalat Kheir (`MKMS`)

All notable updates to the Project Constitution, governance documents, specifications, and releases are documented in this file.

The format follows Semantic Versioning (`MAJOR.MINOR.PATCH`) as defined in Constitution Section 9.

---

## [1.2.0] — 2026-12-24 *(Increment 03 `T017`–`T021` Implemented Locally; Live Supabase Token Not Exposed to Build Runtime)*

### Implemented Locally (Phase 07 — Increment 03 `T017`–`T021` — 2026-12-24)
- **Beneficiaries & Private ID Schema + RPCs:** Added `supabase/migrations/20261224000500_inc3_beneficiaries_schema.sql` (permanent `beneficiaries` with partial unique index on `national_id_normalized`, non-unique shared phones, `campaign_beneficiaries`, `beneficiary_id_documents` metadata only, append-only `sensitive_access_log` & `beneficiary_merge_history`, `OQ-06` deletion lock triggers, insert-only private `beneficiary-ids` bucket with zero client `SELECT`/`DELETE` policies) and `supabase/migrations/20261224000600_inc3_beneficiaries_rpcs.sql` (10 authenticated-only RPCs with masked IDs, duplicate pre-checks, scoped cross-campaign history, upload≠view enforcement, campaign-scope ID view authorization, Admin merge blocking conflicting national IDs, and System Admin access logs).
- **Short-Lived Signed URL Edge Function (`F-01` / `DEC-050`):** Added `supabase/functions/sign-beneficiary-id/index.ts` issuing 60s signed URLs only after verifying caller JWT, campaign scope, and `grant_id_view` via `authorize_beneficiary_id_view_info` (writing allowed/denied entries to `sensitive_access_log`).
- **Arabic RTL UI (`UX-01`):** Added `src/lib/beneficiary.ts`, `src/features/beneficiaries/{idDocumentStorage.ts,IdDocuments.tsx,BeneficiariesPage.tsx}`, `src/features/admin/BeneficiaryMerge.tsx`, wired `/beneficiaries` route in `AppShell`/`App`/`HomeInc1`, and added `دمج المستحقين` tab in `AdminPage`. Delete button stays disabled pending `OQ-06`.
- **Blocker for Live Migration Execution:** `SUPABASE_ACCESS_TOKEN` was not present in the build container environment (`printenv` / `.env*`), so pending migrations (`000200` verification, `000300`, `000400`, `000500`, `000600`), Edge Function deployment, and live multi-user RLS/storage tests remain unexecuted.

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
