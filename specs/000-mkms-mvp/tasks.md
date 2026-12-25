# Executable MVP Task List — Mokhtalat Kheir (`MKMS`) V1.0.0

> **Document Path:** `specs/000-mkms-mvp/tasks.md`  
> **Phase:** Phase 07 — Increments 01–05 Live (`mokhtalat-kheir-dev`), Increment 06 QA Complete (`2026-12-25`, **`OQ-06` Production Hold**) · *See [`docs/qa-report.md`](../../docs/qa-report.md) & [`docs/deployment-runbook.md`](../../docs/deployment-runbook.md)*  
> **Approved Inputs:** Constitution **`v1.1.0`** (`P01`–`P16`, `UX-01`), [`spec.md`](spec.md), [`permission-matrix.md`](permission-matrix.md) (`42` rows), [`plan.md`](plan.md), [`data-model.md`](data-model.md) (incl. `OQ-34` rules), [`ux-plan.md`](ux-plan.md) (`10` screens) (`DEC-048`–`DEC-050`, `2026-12-24`)  
> **Approved Stack (`OQ-14` / `DEC-006`):** React, TypeScript, Tailwind CSS, Lucide Icons, Supabase (PostgreSQL `mokhtalat_kheir`, Auth, Private Storage, RLS), Zod, GitHub, maintained Excel library *(exact package/version subject to compatibility & security check in `T030` — no `shadcn/ui` or heavy charting by default)*  
> **Constraints:** `SCOPE-01` & `UX-01` (*One Page, One Primary Goal*). Zero real beneficiary/ID data in dev/test or generative AI services (`P06`). No estimates, tickets, or invented owners. `[P]` marks genuinely independent tasks within their increment.

---

## Global `UX-01` Acceptance Constraint *(Applies to Every UI Task)*
Every task touching UI must use the approved **10 screens** from [`ux-plan.md`](ux-plan.md) (no unnecessary redesigns or extra screens) and satisfy: one primary goal per screen, **one primary action** per task-focused screen, mobile-first Arabic RTL, role-filtered navigation, minimal mandatory fields, smart defaults (editable numeric inputs **never** initialized with `0`), progressive disclosure of optional details, accessible touch targets (≥44×44px) & contrast, clear Arabic loading/empty/success/error states, recoverable form state on errors, duplicate-submit protection, provisional visual tokens (`OQ-12`), and interim text logo (`OQ-13`). *Targets (unverified until `T036` volunteer testing):* simple donation ≤15s, simple expense ≤30s, daily workflows ≤2 taps from Home.

---

## Critical External Prerequisites *(Not Provisioned in Phase 05)*
- Owner-controlled **GitHub repository** (`mokhtalat-kheir`) with branch protection/PR workflow.
- Owner-controlled **Supabase projects** (separate dev/staging & production — zero real IDs in dev/staging).
- **Environment variables** (`VITE_SUPABASE_URL`, public anon key client-side only; privileged/service-role credentials server-side only where needed).
- **Test environment** with synthetic/anonymized seed fixtures & anonymized sample legacy Excel sheets (`OQ-08`).
- **Owner release decisions:** **`OQ-06`** mandatory pre-production retention/deletion policy; optional **`OQ-13`** official logo before launch; **`OQ-12`** visual polish (non-blocking).

---

## Increment 1 — Foundation, Authentication & Campaigns (`MOD-01`, `MOD-02`, `XCT-01`–`XCT-03`)

- **Prerequisites:** Owner Phase 05 approval, GitHub repo, dev/staging Supabase project, env vars.
- **Runnable Outcome:** Authenticated user signs into an Arabic RTL mobile-first shell, switches only among assigned campaigns, and sees Admin-configured team & opening-balance records.
- **Essential Acceptance Checks:** `PM #1–#7, #41–#42`; `US-001`–`US-005`; `AC-003`; zero privileged secrets in client bundle; deactivated user blocked; cross-campaign access denied via RLS.
- **Stop / Review Checkpoint:** Owner verifies auth, RLS campaign isolation, and RTL navigation shell before starting Increment 2.

- [x] `T001` — Configure project foundation, GitHub baseline, env templates & dependency guardrails (`XCT-01`, `P01`, `P02`, `P09`, `P10`, `P12`, `P15`, `NFR-007`, `NFR-014`). Area: `package.json`, `.env.example`, `src/lib/env.ts` *(proposed)*. Depends: none. Done when: approved stack packages (Supabase SDK, Zod — no `shadcn/ui`, no heavy charting, no Excel lib yet) configured without committing secrets or exposing service-role keys client-side; `@google/genai` unused for beneficiary/ID data.
- [x] `T002` `[P]` — Build lightweight Arabic RTL design tokens, provisional branding (`OQ-12`, interim text logo `OQ-13`) & shared reusable UI primitives (`XCT-01`, `XCT-03`, `P03`, `P13`, `P16`, `NFR-001`–`NFR-004`, `NFR-010`, `NFR-011`, `NFR-013`, `NFR-017`). Area: `src/index.css`, `src/components/ui/*`, `src/lib/normalize.ts` *(proposed)*. Depends: `T001`. Done when: `Cairo`/`Inter` tokens, reusable task-form layout w/ collapsed optional section, empty-init numeric input normalizing `٠-٩`→`0-9`, confirm modal, Arabic feedback states, and ≥44px touch targets work cleanly on 320px–desktop RTL.
- [x] `T003` — Create core Supabase migration foundation for profiles, campaigns, memberships, explicit grants, opening balances, append-only audit log & default-deny RLS (`MOD-01`, `MOD-02`, `XCT-02`, `P05`, `P07`, `P08`, `P10`, `FR-002`–`FR-010`, `FR-054`, `BR-001`, `BR-004`, `NFR-008`, `NFR-012`, `PM #41–#42`). Area: `supabase/migrations/*`, `src/types/domain.ts` *(proposed)*. Depends: `T001`. Done when: UUID keys, UTC timestamps (`Africa/Cairo` display helper), immutable audit log blocking UPDATE/DELETE (`PM #42`), and default-deny RLS policies deploy cleanly to dev/staging.
- [x] `T004` — Implement individual authentication, deactivated-user lockout, secure initial Admin bootstrap procedure (no hardcoded secrets), login screen (`/login`), and role-filtered navigation shell (`MOD-01`, `US-001`, `FR-001`, `FR-004`, `FR-006`, `NFR-007`, `PM #1`). Area: `src/features/auth/*`, `src/components/layout/AppShell.tsx` *(proposed)*. Depends: `T002`, `T003`. Done when: sign-in/out works, deactivated accounts lose access immediately while preserving history, mobile bottom nav (4 items + `المزيد`) & RTL desktop sidebar mirror `ux-plan.md` §6.
- [x] `T005` — Build Admin-only team roster, campaign membership & separated explicit permission controls inside `/admin` (`MOD-01`, `US-002`, `FR-002`–`FR-005`, `BR-025`, `PM #2–#4, #41`). Area: `src/features/admin/TeamSection.tsx`, `src/features/admin/AuditLogView.tsx` *(proposed)*. Depends: `T003`, `T004`. Done when: Admin creates/deactivates members, assigns roles/campaigns, toggles explicit grants (incl. ID-view separate from upload), and views append-only audit log; `S`/`M` receive server-side deny.
- [x] `T006` — Build campaign lifecycle, campaign switcher & verified opening-balance entry inside `/admin` (`MOD-02`, `US-003`, `US-004`, `FR-007`–`FR-010`, `BR-001`, `BR-004`, `OQ-09`, `PM #5–#7`). Area: `src/features/admin/CampaignsSection.tsx`, `src/features/campaigns/*` *(proposed)*. Depends: `T003`, `T004`. Done when: Admin creates Ramadan/general campaigns, records verified opening balance (distinct from donations; zero only if no prior custody), and archives read-only campaigns; members see only assigned campaigns.
- [x] `T007` — Write synthetic seed fixture & Increment 1 automated verification (auth, campaign RLS isolation, explicit grants, immutable audit log, RTL shell checks) (`US-001`–`US-004`, `AC-003`, `AC-020`, `EC-016`, `P11`, `NFR-015`, `PM #1–#7, #41–#42`). Area: `tests/inc1/*`, `supabase/seed.sql` *(proposed — synthetic data only)*. Depends: `T005`, `T006`. Done when: positive/negative tests pass against dev/staging Supabase with zero real personal data and no secrets in built client bundle.

---

## Increment 2 — Financial Workflows (`MOD-03`, `MOD-04`, `MOD-05`)

- **Prerequisites:** Increment 1 checkpoint passed.
- **Runnable Outcome:** End-to-end live campaign finances: cash/in-kind donations, record-first expenses (with self-review ban & mixed splits), personal purchases & partial/multi-expense reimbursements, treasury + member custody, recipient-confirmed transfers (+ reserved disputes), Admin reversals, and campaign closure/carryover/reopen.
- **Essential Acceptance Checks:** `PM #5, #8–#19`; `US-005`–`US-015`, `US-031`; `AC-001`–`AC-010`, `AC-021`, `AC-022`, `AC-024`–`AC-026`; `ROUND_HALF_UP`; atomic/idempotent transactions; derived balances only.
- **Stop / Review Checkpoint:** Owner reviews live test reconciliation matching `AC-021`, `AC-022`, `AC-024`, `AC-025`, `AC-026` before Increment 3.

- [x] `T008` — Add financial schema, atomic DB functions, idempotency keys, exact decimal (`NUMERIC` / `ROUND_HALF_UP` 2 dec) & derived custody/balance views (`MOD-03`–`MOD-05`, `P04`, `P05`, `P07`, `NFR-005`, `NFR-009`, `NFR-016`, `BR-001`–`BR-013`, `BR-027`–`BR-030`, `BR-032`, `BR-033`, `OQ-36`). *(Live + `DEC-052` v1.4.0 refactor applied.)*
- [x] `T009` — Implement cash, anonymous & in-kind donation entry and recent list on `/donations` (`MOD-03`, `US-006`, `US-007`, `US-008`, `FR-012`–`FR-016`, `BR-002`, `BR-003`, `BR-029`, `BR-030`, `PM #8`). *(Live; collector-as-initial-custodian enforced server-side per `DEC-052`.)*
- [x] `T010` — Implement record-first expense entry (campaign/personal/explicit manual mixed split), optional receipt upload (private bucket w/ scoped viewing: `A/S` auth, `M` own) on `/expenses` (`MOD-04`, `US-009`, `US-010`, `US-031`, `FR-017`, `FR-019`, `FR-055`, `BR-008`, `BR-009`, `BR-028`, `BR-029`, `OQ-24`, `OQ-36`, `PM #10`).
- [x] `T011` — Implement expense review queue (4 states: `Pending Review`/`Reviewed`/`Disputed`/`Resolved`), **strict self-review prohibition**, and Admin dispute resolution on `/expenses` (`MOD-04`, `US-012`, `FR-018`, `FR-021`, `FR-059`, `BR-011`, `BR-027`, `OQ-17`, `OQ-29`, `PM #11`).
- [x] `T012` — Implement post-review personal-purchase reimbursement settlements & multi-expense allocations (`MOD-04`, `US-011`, `FR-020`, `FR-058`, `BR-010`, `OQ-16`, `OQ-28`, `PM #12`).
- [x] `T013` — Implement custody overview & internal transfers (pending/disputed reservation, no auto-expiry, recipient-only confirm, cancel/reject, Admin disputed-handover resolution) on `/custody` (`MOD-05`, `US-013`, `US-014`, `US-015`, `FR-022`–`FR-028`, `FR-057`, `BR-005`–`BR-007`, `BR-033`, `OQ-15`, `OQ-27`, `PM #14–#19`).
- [x] `T014` — Implement Admin-only documented financial reversals & campaign closure reconciliation/surplus carryover/Admin-only reopen (`MOD-02`–`MOD-05`, `US-005`, `US-008`, `FR-011`, `FR-016`, `FR-021`, `FR-027`, `FR-060`, `BR-012`, `BR-032`, `OQ-18`, `OQ-30`, `OQ-33`, `PM #5, #9, #13`).
- [x] `T015` — Write & run Increment 2 automated financial, concurrency, idempotency & RLS tests (`tests/inc2/*`, `tests/refactor/financial_workflows.test.ts` + live rollback-only E2E Scenarios A–D & K).
- [ ] `T016` `[P]` — Verify `UX-01` ergonomics & recoverable error states on `/donations`, `/expenses`, `/custody` (`P03`, `P16`, `NFR-003`, `NFR-004`, `NFR-011`, `NFR-017`). *(Static audit passed; real-device manual mobile walkthrough pending `T036`.)*

---

## Increment 3 — Beneficiaries & Private ID Documents (`MOD-06`)

- **Prerequisites:** Increment 1 checkpoint passed (may run after Increment 2 review to keep vertical delivery sequential).
- **Runnable Outcome:** Permanent beneficiary registry with shared phones, normalized unique national ID, duplicate warnings, Admin manual merge, separated private ID upload vs. short-lived authorized view with access logging.
- **Essential Acceptance Checks:** `PM #20–#26`; `US-016`–`US-019`; `AC-018`, `AC-029`; `SC-005`, `SC-006`; direct unauthorized bucket/URL access blocked; zero real IDs in dev/test; **`OQ-06` deletion remains disabled/deferred**.
- **Stop / Review Checkpoint:** Owner verifies negative ID-access tests & masking before Increment 4.

- [x] `T017` — Create beneficiary, campaign-allocation, private ID-document metadata, sensitive access log schema, private storage bucket & RLS policies (`MOD-06`, `P05`, `P06`, `P10`, `FR-029`–`FR-035`, `BR-024`, `BR-025`, `NFR-006`, `NFR-015`). *(Live; deletion locked pending `OQ-06`.)*
- [x] `T018` — Build `/beneficiaries` search (masked IDs), registration/edit form, shared-phone support, duplicate warning banner & scoped cross-campaign aid history (`MOD-06`, `US-016`, `US-019`, `FR-029`–`FR-032`, `BR-024`, `OQ-19`, `OQ-33`, `PM #20–#22`).
- [x] `T019` — Implement optional front/back ID camera/file upload & trusted short-lived signed-URL viewer via Edge Function `sign-beneficiary-id` v2 (`verify_jwt: true`, exact-origin CORS; deletion disabled pending `OQ-06`).
- [x] `T020` — Build Admin-only manual duplicate review & merge tool inside `/admin` (`src/features/admin/BeneficiaryMerge.tsx`).
- [x] `T021` — Write & run Increment 3 privacy, storage & negative authorization tests (`tests/inc3/*` + live HTTP `401`/Storage `400/404` + rollback-only Scenario E & revoked-grant check).

---

## Increment 4 — Bag Requests, Preparation & Distribution (`MOD-07`, `MOD-08`)

- **Prerequisites:** Increments 2 & 3 checkpoints passed (uses in-kind donations from `MOD-03` and beneficiaries from `MOD-06`).
- **Runnable Outcome:** Quantity-first requests → partial approvals → prepared batches (simple partial in-kind consumption) → custody handover → named/unnamed delivery → unnamed→named linking → confirmed returns, damage/loss & reserved disputed bags, continuously conserving quantities.
- **Essential Acceptance Checks:** `PM #27–#35`; `US-020`–`US-025`, `US-032`; `AC-011`–`AC-017`, `AC-023`, `AC-027`; `BR-023` conservation; zero negative balances; zero double counting.
- **Stop / Review Checkpoint:** Owner validates bag conservation trace (`EC-010`, `AC-023`, `AC-027`) before Increment 5.

- [x] `T022` — Create bag operations schema, atomic DB functions, non-negative constraints & conservation views (`supabase/migrations/20261224000700_inc4_bags_schema.sql`, `000800_inc4_bags_rpcs.sql`).
- [x] `T023` — Build `/bag-requests` quantity-first request form & `S/A` full/partial approval (`src/features/bag-requests/*`).
- [x] `T024` — Build bag preparation batches (partial/full in-kind link tracking) & member custody handover inside `/distribution` (`PrepAndHandover.tsx`).
- [x] `T025` — Build named & unnamed final distribution + unnamed→named reclassification inside `/distribution` (`DeliveryForm.tsx`, `LinkProposals.tsx`).
- [x] `T026` — Build return recording/confirmation, damage/loss review (`S/A`) & Admin resolution for reserved disputed bags (`ReturnsAndIssues.tsx`, `BagDisputes.tsx`).
- [x] `T027` — Write & run Increment 4 bag conservation, duplicate-delivery, partial-consumption & dispute-reservation tests (`tests/inc4/*` + live rollback-only Scenarios F–I, `conservation_delta = 0`).

---

## Increment 5 — Home, Reports & Excel (`MOD-09`, `MOD-10`)

- **Prerequisites:** Increment 4 checkpoint passed; Excel library provenance/security check completed in `T030` before installation.
- **Runnable Outcome:** Role-scoped task-oriented Home (`/`), 11 live derived reports with printable RTL views (`/reports`), safe RTL Excel exports (no ID images, formula-injection neutralized), and staged historical Excel import with `OQ-34` composite matching & reconciliation.
- **Essential Acceptance Checks:** `PM #36–#40`; `US-026`–`US-030`; `AC-019`, `AC-028`; `SC-001`–`SC-003`, `SC-008`; Home ≤2 taps to daily tasks; no decorative bloat or heavy charting.
- **Stop / Review Checkpoint:** Owner verifies imported synthetic legacy sheets (w/ summary rows, overlaps, repeats, blank `غير محدد`) and exported files before Increment 6.

- [x] `T028` — Build role-filtered, task-oriented Home Dashboard (`/`) with separate `عهدتي الشخصية` & `الخزينة المركزية` cards (`src/HomeInc1.tsx`).
- [x] `T029` — Build `/reports` (`S/A` only) with all 11 transaction-derived reports + printable RTL view (`src/features/reports/ReportsPage.tsx`).
- [x] `T030` — Verify maintained Excel libraries (`read-excel-file@9.3.32` & `write-excel-file@4.1.23`, MIT; `0` advisories) & implement RTL `.xlsx` export with formula-injection neutralization (`src/features/excel/exportExcel.ts`, `sanitize.ts`).
- [x] `T031` — Build Admin-only staged historical Excel import (`ExcelImport.tsx`, `importExcel.ts`, `20261225000200_inc5_reports_imports.sql`) with `OQ-34` matching, summary exclusion, blank `غير محدد`, repeat-hash guard & atomic commit.
- [x] `T032` — Write & run Increment 5 reporting, formula-injection, overlap/re-import & PII export tests (`tests/inc5/unit.test.ts` + live rollback-only Scenario J).
- [x] `T033` `[P]` — Polish mobile-first RTL responsiveness, printable layouts & `UX-01` copy consistency across `/` and `/reports` (all 12 tables wrapped in `overflow-x-auto`, `ExcelImport` row decision select updated to `min-h-[44px]`).

---

## Increment 6 — Integrated QA, Usability & Release Readiness (`P11`, `P14`, `OQ-06`)

- **Prerequisites:** Increments 1–5 checkpoints passed.
- **Runnable Outcome:** Evidence-backed QA report, verified backup/restore drill, volunteer usability findings, secret/env check, and owner release-gate packet (production deploy **blocked** until `OQ-06` approved & verified).
- **Essential Acceptance Checks:** All `AC-001`–`AC-029`, `EC-001`–`EC-020`, `SC-001`–`SC-010`, all `PM #1–#42`, backup/restore verified, volunteer usability tested, `OQ-06` approved & verified.
- **Stop / Review Checkpoint:** Mandatory Project Owner go-live sign-off (`Gate 05` — **do NOT deploy without explicit approval**).

- [x] `T034` — Run full end-to-end regression suite across Scenarios **A–K**, financial reconciliation, idempotency, conservation (`delta = 0`) & immutable audit logs (`66/66` unit/contract tests + live rollback-only `E2E_QA_OK` on `mokhtalat-kheir-dev`). *(Evidence: [`docs/qa-report.md`](../../docs/qa-report.md).)*
- [x] `T035` — Execute RLS, multi-role separation (`Member`/`Supervisor`/`Admin`/`Treasurer`/`Admin+Treasurer`), private-storage/Edge Function negative HTTP tests, revoked-grant check, `dist/` secret scan & `npm audit` (`0` vulns). *(Interactive multi-session browser logins still recommended for human verification prior to production.)*
- [ ] `T036` `[P]` — Conduct mobile RTL, accessibility & representative volunteer usability tests (`P03`, `P13`, `P16`, `UX-01`, `SC-007`, `NFR-001`–`NFR-004`, `NFR-010`, `NFR-017`). **PENDING HUMAN / REAL-DEVICE QA:** Static RTL/touch-target audit passed (`ExcelImport.tsx` fixed to `min-h-[44px]`), but real-device timed volunteer tests (`≤15s` donation, `≤30s` expense) and physical camera upload remain unexecuted.
- [ ] `T037` `[P]` — Execute backup/restore drill in isolated synthetic staging, verify deployment env/secrets hygiene & finalize ops runbook (`docs/deployment-runbook.md`). **PARTIAL:** Deployment runbook & secret/audit hygiene completed; **isolated staging backup/restore drill remains unexecuted (human/ops action).**
- [ ] `T038` — **Mandatory Pre-Production Gate (`OQ-06` Hard Block):** Obtain owner approval of national ID retention & deletion policy, implement & verify approved deletion behavior (no invented period), review all QA evidence & request explicit production sign-off (`SC-010`). **BLOCKED — Production deployment NOT authorized.**

---

## Traceability & Gate Coverage Summary

| Baseline Set | Coverage in `tasks.md` | Notes / Explicit Gate |
| :--- | :--- | :--- |
| **`MOD-01`–`MOD-10` & `XCT-01`–`XCT-03`** | Inc 1 (`MOD-01`/`02`/`XCT-01`–`03`), Inc 2 (`MOD-03`–`05`), Inc 3 (`MOD-06`), Inc 4 (`MOD-07`/`08`), Inc 5 (`MOD-09`/`10`), Inc 6 (QA/`XCT-04`/`05`) | Zero new modules added (`SCOPE-01`) |
| **`US-001`–`US-032` (32)** | Mapped across `T004`–`T034` | Complete |
| **`FR-001`–`FR-061` (61)** | Mapped across `T003`–`T031` | Complete |
| **`NFR-001`–`NFR-017` (17)** | Mapped across `T001`–`T037` | `NFR-017` targets verified in `T036` (future) |
| **`BR-001`–`BR-033` (33)** | Mapped across `T003`–`T031` | Complete |
| **`AC-001`–`AC-029` (29)** | Mapped in Inc 1–5 tests + `T034` E2E regression | Complete (planned, **not executed**) |
| **`EC-001`–`EC-020` (20)** | Mapped in Inc 1–5 tests + `T034` E2E regression | Complete (planned, **not executed**) |
| **`SC-001`–`SC-010` (10)** | Mapped across `T015`, `T021`, `T027`, `T032`, `T034`–`T038` | Complete (planned, **not executed**) |
| **`PM #1–#42` (42 rows)** | Explicitly tagged across `T003`–`T031` & `T035`, `T038` | **`#25`** gated on **`OQ-06`** (`T038`) |
| **`P01`–`P16`, `SCOPE-01`, `UX-01`** | Global `UX-01` constraint + Inc 1–6 tasks | Complete |
| **Deferred / Provisional** | **`OQ-06`** (`T038` pre-prod hard block); **`OQ-13`** logo (`T002`/`T037`); **`OQ-12`** visual identity (`T002`) | Exact Excel library pkg/version verified in `T030` |

**Totals (`2026-12-25`):** **`34` verified/completed**, **`4` unchecked/pending human gates** (`T016` manual mobile walkthrough, `T036` real-device volunteer usability, `T037` isolated staging backup/restore drill, `T038` mandatory **`OQ-06`** ID retention policy & production release sign-off).
