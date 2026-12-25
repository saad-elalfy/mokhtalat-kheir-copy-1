# Architecture & Project Decision Register — Mokhtalat Kheir (`MKMS`)

> **Status:** Active Register — Phase 00–06 **Approved (`2026-12-24`)** · Phase 07 **Increment 01 (`T001`–`T007`) Authorized** *(Increments 02–06 NOT authorized)*  
> **Last Updated:** 2026-12-24

This register preserves complete decision history across Constitution, identity, branding, business rules, and architecture. Entries marked **Proposed** or **Pending** (historical) must not be treated as approved unless superseded by a later approved decision.

---

## Decision Summary

| ID | Decision Title | Category | Date | Status | Source / Ref |
| :--- | :--- | :--- | :--- | :--- | :--- |
| `DEC-001` | Official Project Identity & Naming | Identity | 2026-12-24 | **Approved by Owner** | Phase 00 Amendment |
| `DEC-002` | Visual Brand Identity (Slogan, Colors, Typography) | Branding / UX | 2026-12-24 | **Provisionally Approved** | `OQ-12` (may be refined later) |
| `DEC-003` | Interim Text-Based Logo Policy | Branding / UX | 2026-12-24 | **Approved Constraint (Official Logo Deferred)** | `OQ-13` |
| `DEC-004` | Community Group Legal Representation Constraint | Governance / Legal | 2026-12-24 | **Approved & Confirmed** | `OQ-11` |
| `DEC-005` | Modular Monolith Architecture (10 Domains) | Architecture | 2026-12-24 | **Approved (Conceptual Structure)** | Constitution `v1.0.0` `P09` |
| `DEC-006` | Approved Technology Stack *(Exact Excel pkg/version verified in `T030`)* | Tech Stack | 2026-12-24 | **Approved by Owner** | `OQ-14`, `DEC-048` |
| `DEC-007` | Single Authoritative Database (PostgreSQL SSOT) | Data Architecture | 2026-12-24 | **Approved (Supabase confirmed via `DEC-006`/`DEC-048`)** | Constitution `v1.1.0` `P07` |
| `DEC-008` | UUID Primary Keys & Fixed-Precision Monetary Values | Data Integrity | 2026-12-24 | **Approved Principle** | Constitution `v1.0.0` `P04`, `P05` |
| `DEC-009` | Private Storage, Signed URLs & No AI Processing for IDs | Security / Privacy | 2026-12-24 | **Approved Principle** | Constitution `v1.0.0` `P06`, `OQ-05` |
| `DEC-010` | Arabic-First RTL UI, `EGP` & `Africa/Cairo` Timezone | Localization / UX | 2026-12-24 | **Approved** | Constitution `v1.0.0` `P13` |
| `DEC-011` | Adapted GitHub Spec Kit SDD Workflow & Quality Gates | Governance | 2026-12-24 | **Approved** | Constitution `v1.0.0` §6 & §8 |
| `DEC-012` | Distributed Financial Custody + Central Treasury | Business Rule | 2026-12-24 | **Approved** | `OQ-01` |
| `DEC-013` | Personal Purchases & Reimbursement Obligations | Business Rule | 2026-12-24 | **Approved** | `OQ-02` |
| `DEC-014` | Record-First, Review-Later Expense Governance | Business Rule | 2026-12-24 | **Approved** | `OQ-03` |
| `DEC-015` | Named & Unnamed Aggregate Distribution | Business Rule | 2026-12-24 | **Approved** | `OQ-04` |
| `DEC-016` | Restricted National ID Viewing & Separated Upload/View | Privacy / RBAC | 2026-12-24 | **Approved** | `OQ-05` |
| `DEC-017` | National ID Retention & Deletion Policy | Privacy / Release | 2026-12-24 | **Deferred — Mandatory Pre-Production Gate** | `OQ-06` |
| `DEC-018` | Recipient-Confirmed Internal Financial Transfers | Business Rule | 2026-12-24 | **Approved** | `OQ-07` |
| `DEC-019` | Reviewed & Reconciled Historical Excel Imports | Data Migration | 2026-12-24 | **Approved** | `OQ-08` |
| `DEC-020` | Conditional Opening Balances (Zero Only If No Prior Custody) | Business Rule | 2026-12-24 | **Approved with Condition** | `OQ-09` |
| `DEC-021` | Quantity-First Bag Requests Without Mandatory Names | Business Rule | 2026-12-24 | **Approved** | `OQ-10` |
| `DEC-022` | Constitution `v1.0.0` Approval & Phase 01 Authorization | Governance | 2026-12-24 | **Approved by Owner** | Owner Approval (`OQ-14`) |
| `DEC-023` | Transfer Reservation, Cancel/Reject, No Auto-Expiry | Business Rule | 2026-12-24 | **Approved (Subq `OQ-27` Open)** | `OQ-15` |
| `DEC-024` | Partial & Multi-Expense Reimbursements Post-Review | Business Rule | 2026-12-24 | **Approved (Subq `OQ-28` Open)** | `OQ-16` |
| `DEC-025` | Self-Review Prohibition & Disputed Expense Preservation | Business Rule | 2026-12-24 | **Approved (Subq `OQ-29` Open)** | `OQ-17` |
| `DEC-026` | Non-Zero Campaign Closure & Surplus Disposition | Business Rule | 2026-12-24 | **Approved (Subq `OQ-30` Open)** | `OQ-18` |
| `DEC-027` | Beneficiary Duplicate Signals & Authorized Manual Merge | Business Rule | 2026-12-24 | **Approved (Subq `OQ-31` Open)** | `OQ-19` |
| `DEC-028` | Return Confirmation & Damage/Loss Review | Business Rule | 2026-12-24 | **Approved (Subq `OQ-32` Open)** | `OQ-20` |
| `DEC-029` | Supervisor-Reviewed Unnamed→Named Distribution Linking | Business Rule | 2026-12-24 | **Approved** | `OQ-21` |
| `DEC-030` | Role Permission Matrix Baseline (17-Action Reconciled) | Privacy / RBAC | 2026-12-24 | **Superseded by `DEC-041` (`OQ-33` Final)** | `OQ-22` |
| `DEC-031` | Multi-Field Excel Duplicate Check & Blank Status = `غير محدد` | Data Migration | 2026-12-24 | **Approved (Subq `OQ-34` Open)** | `OQ-23` |
| `DEC-032` | Block Expense > Custody; Explicit Manual Mixed Split | Business Rule | 2026-12-24 | **Approved** | `OQ-24` |
| `DEC-033` | In-Kind Item/Unit, Separated Est. Value & Batch Link | Business Rule | 2026-12-24 | **Approved (Subq `OQ-35` Open)** | `OQ-25` |
| `DEC-034` | Two-Decimal `EGP` Precision & Optional Receipts | Data Integrity | 2026-12-24 | **Approved** | `OQ-26`, `OQ-36` |
| `DEC-035` | Disputed Financial Handovers (Admin Resolve, Stay Reserved) | Business Rule | 2026-12-24 | **Approved** | `OQ-27` |
| `DEC-036` | Partial/Multi-Expense Reimbursement Allocation & Admin Reversal | Business Rule | 2026-12-24 | **Approved** | `OQ-28` |
| `DEC-037` | Expense Review States & Admin Dispute Resolution | Business Rule | 2026-12-24 | **Approved** | `OQ-29` |
| `DEC-038` | Closure Surplus Disposition, Carryover & Admin Reopen | Business Rule | 2026-12-24 | **Approved** | `OQ-30` |
| `DEC-039` | Conflicting IDs/Docs Prevent Auto-Merge | Privacy / Data | 2026-12-24 | **Approved** | `OQ-31` |
| `DEC-040` | Disputed Bag Quantities Reserved Until Admin Resolution | Business Rule | 2026-12-24 | **Approved** | `OQ-32` |
| `DEC-041` | Final Permission Decisions (`OQ-33` Mapped to 42 Rows) | Privacy / RBAC | 2026-12-24 | **Approved (tightened vs. `OQ-22`)** | `OQ-33` |
| `DEC-042` | Composite Excel Duplicate Matching Guidance | Data Migration | 2026-12-24 | **Approved (algo deferred to Plan)** | `OQ-34` |
| `DEC-043` | Partial In-Kind Consumption (No Warehouse Module) | Business Rule | 2026-12-24 | **Approved** | `OQ-35` |
| `DEC-044` | Decimal `ROUND_HALF_UP` & Receipt View Permissions | Data Integrity | 2026-12-24 | **Approved** | `OQ-36` |
| `DEC-045` | Scope Control — Keep MVP Simple, Stop Expansion | Governance | 2026-12-24 | **Approved** | `SCOPE-01` |
| `DEC-046` | **`UX-01` — Simplicity & Task-Focused Experience (*One Page, One Primary Goal*)** | UX/UI / Governance | 2026-12-24 | **Approved by Owner** | Constitution `v1.1.0` `P16`; [`docs/ux-ui-principles.md`](ux-ui-principles.md) |
| `DEC-047` | **Phase 03 Closure, Constitution `v1.1.0` Confirmation & Phase 04 `/speckit.plan` Entry** | Governance | 2026-12-24 | **Approved by Owner** | Owner Authorization (`2026-12-24`) |
| `DEC-048` | **Phase 04 Plan, Stack (`OQ-14`), `OQ-34` Rules, 6 Increments Approval & Phase 05 `/speckit.tasks` Entry** | Governance / Architecture | 2026-12-24 | **Approved by Owner** | Owner Authorization (`2026-12-24`) |
| `DEC-049` | **Phase 05 Task List Approval (`T001`–`T038`) & Phase 06 `/speckit.analyze` Entry** | Governance | 2026-12-24 | **Approved by Owner** | Owner Authorization (Phase 06 Prompt) |
| `DEC-050` | **Phase 06 Closure, `F-01`–`F-05` Resolutions & Phase 07 Increment 01 (`T001`–`T007`) Authorization** | Governance / Implementation | 2026-12-24 | **Approved by Owner** *(Inc 02–06 NOT authorized)* | Owner Authorization (Phase 07 Prompt) |
| `DEC-051` | **Increment 01 Pre-Migration SQL Hardening (`M-01`–`M-03`, `L-01`–`L-06`)** | Security / Data Integrity | 2026-12-24 | **Hardened Locally — Pending Live Migration Approval** | Pre-Migration Audit (Inc 01 Only) |
| `DEC-052` | **Financial Workflows Refactoring (Parts I–III: Initial Custody, Dynamic Expenses & Admin/Treasurer Separation)** | Financial Integrity / RBAC / UX | 2026-12-25 | **Approved & Applied Live (`20261225000100`)** | `MKMS_Financial_Workflows_Refactoring.md` |
| `DEC-053` | **Dynamic Application Branding (`إعدادات التطبيق`, Dedicated `app-branding` Bucket & Magic-Byte Edge Function)** | Branding / Security / UX | 2026-12-25 | **Approved & Applied Live (`20261225000300`–`000400`)** | Pre-Launch Enhancement 01 (`OQ-13`) |

---

## Detailed Decision Records (Summary of Key Updates)

### `DEC-001` — Official Project Identity & Naming *(Approved 2026-12-24)*
- App: **Mokhtalat Kheir** (`خير المختلط`) · Organization: **جروب الخير** (El Mokhtalat, Mansoura, Dakahlia, Egypt) · Full Name: **Mokhtalat Kheir Management System** (`MKMS`) · Repository: **`mokhtalat-kheir`** · Database: **`mokhtalat_kheir`** · Version: **MVP `V1.0.0`** · First Use Case: **Ramadan Food Bag Campaign Management**.

### `DEC-002` — Visual Brand Identity *(Provisionally Approved 2026-12-24 — `OQ-12`)*
- Slogan: **خيرنا في لمّتنا** · Primary `#16866B`, Secondary `#D5AE65`, Background `#F8FAF9`, Surface `#FFFFFF`, Text `#1F2937` / `#64748B`, Border `#E2E8F0`, Success `#16A34A`, Warning `#D97706`, Error `#DC2626` · Fonts: `Cairo` (Arabic) / `Inter` (English). Initial direction may be refined later.

### `DEC-003` — Interim Text-Based Logo Policy *(Approved Constraint — `OQ-13` Deferred)*
- Owner will provide the official logo later. Use temporary text-based logo (`خير المختلط` / `Mokhtalat Kheir`). Do not block progress or generate/finalize an official logo without approval.

### `DEC-004` — Legal Status Confirmation *(Approved & Confirmed — `OQ-11`)*
- **جروب الخير** is a local charitable community group in El Mokhtalat, Mansoura, Egypt. Never describe it as a legally registered charity, association, or foundation or make unsupported legal/compliance claims.

### `DEC-006` — Technology Stack *(Approved by Owner `2026-12-24` — `OQ-14`, `DEC-048`)*
- Owner approved **React, TypeScript, Tailwind CSS, Lucide Icons, Supabase (PostgreSQL `mokhtalat_kheir`, Auth, Private Storage, RLS), Zod, GitHub**, and the plan's **maintained Excel library selection approach** (no `shadcn/ui` or heavy charting by default). Exact Excel package/version remains subject to provenance, security, and compatibility verification during `T030` (do **not** invent an approved version).

### `DEC-012` — Financial Custody (`OQ-01`, Approved 2026-12-24)
- Support distributed financial custody alongside a central treasury. Each authorized member may hold campaign funds. Track actual location and holder, distinguish collector, recorder, and custodian, display individual and campaign balances. Internal transfers never create revenue or expenses.

### `DEC-013` — Personal Purchases & Reimbursement (`OQ-02`, Approved 2026-12-24)
- Allow purchases using personal funds. Record campaign expense, paying member, payment source, outstanding reimbursement obligation, settlement payments, and outstanding vs. settled amounts. Settlement never creates a second expense. Detailed lifecycle clarifications tracked in `OQ-16`.

### `DEC-014` — Expense Review Governance (`OQ-03`, Approved 2026-12-24)
- Record first, review later. Authorized members record expenses immediately; authorized supervisors review. Preserve original transaction, review history, reviewer identity, and timestamps. Distinguish recorded vs. reviewed expenses; document corrections and disputes; never silently delete transactions or misrepresent cash already spent.

### `DEC-015` — Named & Unnamed Distribution (`OQ-04`, Approved 2026-12-24)
- Support both registered beneficiaries and aggregate unnamed distribution. Distinguish both, recording quantities, campaign, responsible member, and date. Prevent double counting when unnamed distribution is linked to named beneficiaries. Never equate bag count with unique beneficiary count.

### `DEC-016` — National ID Access (`OQ-05`, Approved 2026-12-24)
- Only authorized administrators and explicitly authorized supervisors may view national ID images. Upload and viewing permissions are separate. Enforce private storage, short-lived signed URLs, access logs, masked ID numbers, exclusion from standard reports/exports, and no generative AI processing.

### `DEC-017` — Retention & Deletion Policy (`OQ-06`, Deferred — Mandatory Pre-Production Gate)
- Kept open until before production deployment. Must not invent a retention period or use real national IDs in dev/test. System design must support future authorized deletion and retention policies.

### `DEC-018` — Financial Transfer Confirmation (`OQ-07`, Approved 2026-12-24)
- Require confirmation by recipient or authorized recipient-account custodian. Record sender, recipient, amount, campaign, date, pending/confirmed status, confirmation identity, and timestamp. Prevent duplicate confirmation and simultaneous availability to both parties. Preserve campaign-wide cash totals. Cancellation/rejection/correction rules tracked in `OQ-15`.

### `DEC-019` — Historical Excel Import Governance (`OQ-08`, Approved 2026-12-24)
- Import only after review and reconciliation. Support column mapping, preview, required-field validation, duplicate detection, invalid/incomplete record identification, separation of transactions from summary rows, financial reconciliation, source references, and authorized confirmation. Do not auto-merge uncertain beneficiaries or treat blank historical delivery statuses as confirmed non-delivery. Prevent duplicate imports.

### `DEC-020` — Opening Balances (`OQ-09`, Approved with Condition 2026-12-24)
- Start at zero **only** when no prior custody exists. Otherwise record verified opening balances, actual custodian, authorized review, and source. Distinguish opening balances from new donations and prevent double counting with imported transactions.

### `DEC-021` — Quantity-First Bag Requests (`OQ-10`, Approved 2026-12-24)
- Allow quantity-first requests without mandatory beneficiary names. Record campaign, requesting member, requested quantity, optional beneficiary allocation, approved/prepared/handed-over/distributed quantities, and remaining custody. Support partial fulfillment, named and unnamed distribution, and prevent double counting.

### `DEC-022` — Constitution `v1.0.0` Approval & Phase 01 Authorization *(Approved 2026-12-24)*
- Project Owner approved Constitution `v1.0.0`, identity, MVP scope, `P01`–`P15`, methodology, workflow, quality gates, and transition to Phase 01 (`/speckit.specify`). Does **not** authorize implementation, technology stack adoption, or production deployment.

### `DEC-023`–`DEC-034` — Phase 02 Clarification Approvals *(Approved 2026-12-24; `DEC-030` Provisional)*
Full decision details, constraints, and linked requirement IDs are recorded in [`specs/000-mkms-mvp/clarifications.md`](../specs/000-mkms-mvp/clarifications.md):
- **`DEC-023` (`OQ-15`):** Reserve pending transfers against sender balance; recipient cannot spend until confirmation; no auto-expiry; cancel only if not handed over; reject allowed; disputed handover flagged for reconciliation (`OQ-27`); confirmed transfers require auditable correction.
- **`DEC-024` (`OQ-16`):** Partial/full/multi-expense settlements allowed after expense review from treasury or authorized custodian; block overpayment & duplicate settlement (`OQ-28`).
- **`DEC-025` (`OQ-17`):** No self-review across all roles; disputed expenses preserve original record & cash movements with reason/timestamps (`OQ-29`).
- **`DEC-026` (`OQ-18`):** Zero cash balance not mandatory for closure; reconcile all balances; authorize surplus disposition without silent carryover or donation inflation (`OQ-30`).
- **`DEC-027` (`OQ-19`):** Unique normalized national ID when provided; names/phones/addresses as signals only (shared phones allowed); manual Admin review & authorized merge preserving history (`OQ-31`).
- **`DEC-028` (`OQ-20`):** Members record returns/damage/loss within own custody; receiving custodian confirms returns; Supervisor/Admin reviews damage/loss; pending vs. confirmed separate (`OQ-32`).
- **`DEC-029` (`OQ-21`):** Later unnamed→named allocation requires Supervisor review, capped at remaining unnamed qty, reclassifying without increasing total distributed.
- **`DEC-030` (`OQ-22`, Provisional):** Reconciled 17-action baseline across all 42 rows in `permission-matrix.md`. Upload ID (`A/S/M: Yes`) separated from View ID (`A: Yes`, `S: Explicit`, `M: No`). Unapproved sensitive actions denied by default (`OQ-33`).
- **`DEC-031` (`OQ-23`):** Multi-field + source-ref duplicate detection; blank historical delivery statuses preserved as **`غير محدد`**; summary rows excluded (`OQ-34`).
- **`DEC-032` (`OQ-24`):** Prevent campaign-funded spend > available custody; explicit manual mixed split only (never auto-create personal obligation).
- **`DEC-033` (`OQ-25`):** In-kind items record item, qty, unit, separated optional est. value, and optional preparation batch link preventing duplicate consumption (`OQ-35`).
- **`DEC-034` (`OQ-26`):** Two decimal places for `EGP`; optional receipts/invoices never block ordinary expense recording.

### `DEC-035`–`DEC-045` — Phase 02 Final Clarification Approvals & Scope Control *(Approved 2026-12-24)*
Recorded in full in [`specs/000-mkms-mvp/clarifications.md`](../specs/000-mkms-mvp/clarifications.md) §5:
- **`DEC-035` (`OQ-27`):** Disputed financial handovers stay reserved until **Admin** resolves (reason + outcome + history); no separate dispute module.
- **`DEC-036` (`OQ-28`):** Partial/full reimbursement across one or more reviewed expenses, explicit allocation, block overpayment, **Admin-only** documented reversal.
- **`DEC-037` (`OQ-29`):** Expense states: `Pending Review`, `Reviewed`, `Disputed`, `Resolved`; **Admin** resolves disputes preserving cash impact & history; no self-review.
- **`DEC-038` (`OQ-30`):** Retain surplus in closed campaign (not spendable) or transfer via separate carryover w/ Admin approval & donation-purpose restriction; **Admin-only** reopen w/ reason/date.
- **`DEC-039` (`OQ-31`):** Conflicting IDs/docs block auto-merge; manual Admin review preserving aid & doc change history without unnecessary sensitive copies.
- **`DEC-040` (`OQ-32`):** Disputed bag quantities stay reserved until Admin resolves; confirm returns & keep history.
- **`DEC-041` (`OQ-33`):** Applied final 11-row permission decisions across 42-action matrix; default Deny. Tightened `Reverse financial transactions` to `S: No` (narrower than `OQ-22` provisional `Financial corrections: S Explicit`) and `View cross-campaign aid history` to `S: Explicit`.
- **`DEC-042` (`OQ-34`):** Composite Excel duplicate matching (incl. overlapping imports); blank delivery status = `غير محدد`; normalization/fingerprint deferred to Plan.
- **`DEC-043` (`OQ-35`):** Partial in-kind consumption tracking used & remaining; optional est. value separate from cash; no advanced warehouse module.
- **`DEC-044` (`OQ-36`):** Decimal arithmetic + `ROUND_HALF_UP` to 2 decimals; retain sufficient qty/unit-price precision before rounding; receipt viewing: Admin/Supervisor authorized, Member own only.
- **`DEC-045` (`SCOPE-01`):** Stop unnecessary MVP requirement/clarification expansion; keep MKMS simple and operationally useful.

### `DEC-046` — `UX-01` Simplicity & Task-Focused Experience *(Approved 2026-12-24)*
- Mandatory product requirement (*One Page, One Primary Goal*) formalized in Constitution **`v1.1.0` (`P16`)** and [`docs/ux-ui-principles.md`](ux-ui-principles.md) without expanding MVP modules (`SCOPE-01`).
- Enforces single primary objective/action per task-focused screen, mobile-first RTL Arabic UX, minimal required fields, progressive disclosure, smart defaults (no zero-init numeric inputs), role-based UI visibility, clear states/error prevention/confirmations, accessible interaction, preserving inputs on recoverable errors, and never sacrificing financial integrity, privacy, or security.
- Initial measurable usability targets (≤15s cash donation, ≤30s expense, ≤2 navigation interactions from home, 1 primary action per task screen, minimal/no training) recorded for **future usability testing only** (not achieved/tested yet).
- Mandates a dedicated **UX/UI Architecture** section inside Phase 04 (`/speckit.plan`) — drafted in [`specs/000-mkms-mvp/ux-plan.md`](../specs/000-mkms-mvp/ux-plan.md), pending review.

### `DEC-047` — Phase 03 Approval, Constitution `v1.1.0` Confirmation & Phase 04 Entry *(Approved 2026-12-24)*
- Project Owner explicitly approved **Phase 03** (`specs/000-mkms-mvp/checklists/requirements.md`), **Constitution `v1.1.0`**, **`P16` / `UX-01`**, and entry into **Phase 04 (`/speckit.plan`)**.
- Planning artifacts (`plan.md`, `data-model.md`, `ux-plan.md`) subsequently approved via **`DEC-048`**.

### `DEC-048` — Phase 04 Plan Approval & Phase 05 `/speckit.tasks` Authorization *(Approved 2026-12-24)*
- Project Owner explicitly approved **Phase 04** (`plan.md`, `data-model.md`, `ux-plan.md`), planning-level **`OQ-34`** Excel normalization/matching rules (*implementation not yet built/tested*), 6 implementation increments, and the **`DEC-006`/`OQ-14`** stack.
- Authorized **Phase 05 (`/speckit.tasks`)** only — drafted in [`specs/000-mkms-mvp/tasks.md`](../specs/000-mkms-mvp/tasks.md) *(subsequently approved via **`DEC-049`**)*.

### `DEC-049` — Phase 05 Task List Approval & Phase 06 `/speckit.analyze` Entry *(Approved 2026-12-24)*
- Project Owner explicitly approved **Phase 05** (`specs/000-mkms-mvp/tasks.md`: `T001`–`T038`, 6 increments) and authorized read-only **Phase 06 (`/speckit.analyze`)** consistency audit.
- Preserved `SCOPE-01`, `UX-01`, Constitution `v1.1.0`, approved stack (`OQ-14`/`DEC-006`), planning-level `OQ-34` rules, `OQ-06` mandatory pre-production gate (`T038`), `OQ-13` logo deferral, and `OQ-12` provisional branding.

### `DEC-050` — Phase 06 Closure, `F-01`–`F-05` Resolutions & Phase 07 Increment 01 Authorization *(Approved 2026-12-24)*
- Project Owner explicitly approved **Phase 06** audit report, the 38-task baseline, findings **`F-01`–`F-05`**, and **Increment 01 (`T001`–`T007`) implementation only**.
- Approved minimal resolutions:
  - **`F-01`:** Private receipt bucket & access policies belong to **`T010`**; signed national ID URL issuance uses **Supabase Edge Functions** in **`T019`** (not a separate Express server), verifying caller identity, campaign scope & explicit permissions server-side with access auditing *(future tasks, NOT authorized now)*.
  - **`F-02`/`F-03`:** Minimal status-header synchronization only, preserving historical decisions/dates.
  - **`F-04`:** If **`T016`** UI edits affect **`T015`**, rerun affected checks; **`T030`** verifies Excel library provenance/version before installation *(future tasks, NOT authorized now)*.
  - **`F-05`:** **`SC-010`** remains a human release approval gate in **`T038`**, not an automated test.
- Does **not** authorize `T008`–`T038`, Increment 02, production provisioning, legacy imports, or deployment.

### `DEC-051` — Increment 01 Pre-Migration SQL Hardening *(2026-12-24 — Pending Owner Migration Approval)*
- Applied targeted local hardening to `supabase/migrations/20261224000100_inc1_foundation.sql` and `supabase/migrations/20261224000200_inc1_rpcs.sql` before dev deployment:
  - **`M-01` (Resolved):** Added `CHECK` constraints rejecting `'NaN'`, `'Infinity'`, `'-Infinity'`, and negatives on `opening_balances.amount_egp`, plus pre-round validation and upper-bound check (`<= 999999999999.99`) in `record_opening_balance()` preserving `numeric(14,2)` and `ROUND_HALF_UP`.
  - **`M-02` (Resolved):** `record_opening_balance()` now checks and `FOR SHARE`-locks **both** active `user_profiles.status = 'active'` and active `campaign_memberships.is_active = true` for member custodians.
  - **`M-03` (Resolved):** Wrapped both migrations in explicit `begin; ... commit;` transaction boundaries (strict order `000100` → `000200`; all included statements verified transaction-safe).
  - **Concurrency & Uniqueness Hardening:** Added partial unique indexes `idx_opening_balances_unique_treasury` (handles `NULL` treasury custodian IDs safely) and `idx_opening_balances_unique_member`, `FOR UPDATE` campaign row locking in `record_opening_balance()` & `update_campaign_status_inc1()`, `unique_violation` → Arabic `23505` handling, `pg_advisory_xact_lock` preventing concurrent last-admin deactivation/demotion in `update_member_profile()`, and strict global lock order (`campaigns → user_profiles → campaign_memberships`).
  - **`L-01` (Resolved):** Explicitly revoked `EXECUTE` on all 4 trigger functions (`set_updated_at`, `prevent_audit_log_mutation`, `prevent_opening_balance_mutation`, `handle_new_auth_user`) from `public, anon, authenticated`.
  - **`L-02` (Documented / Deferred — Non-Blocking):** `handle_new_auth_user()` uses `coalesce(new.email, '')` against unique `lower(email)`. Safe under email-only auth; revisit only if phone-only auth users are introduced later.
  - **`L-03` (Partially Resolved / Deferred Note):** Hardened `upsert_campaign_membership()` to lock campaign `FOR SHARE` and reject edits on `'archived'` campaigns (`T006` read-only archive). Assigning a globally deactivated profile stays safe under RLS (`is_campaign_member` requires `p.status = 'active'`).
  - **`L-04` (Documented / Intentional):** `update_campaign_status_inc1()` & `record_opening_balance()` require explicit `is_campaign_admin()` (not `is_system_admin()`), matching `P10` least-privilege (`create_campaign()` grants creator campaign admin membership).
  - **`L-05` (Documented / Deferred — Non-Blocking):** `opening_balances` read-only `SELECT` policy allows Supervisors (`S`) alongside Admins (`A`) for financial context (`PM #36–#37`), while write remains `A`-only (`PM #6`) and `M` is denied. Narrow same-campaign member picker (`id`, `full_name` only) deferred to Inc 2/4.
  - **`L-06` (Documented / Standard PG):** Client roles hold zero write/`TRUNCATE` privileges; row triggers block `UPDATE`/`DELETE`; PostgreSQL superuser `TRUNCATE` bypasses row triggers by design.
- **Unresolved Business Decision Flagged (No Rule Invented):** `data-model.md` §1 allows `1+` Central Treasury accounts per campaign, whereas Inc 01's `opening_balances` models a single `'treasury'` custodian per campaign (`custodian_user_id IS NULL`). Enforced one verified opening balance per `(campaign, treasury)` and `(campaign, member)` for Inc 01; confirm before Inc 2 whether multiple named treasury accounts or additional opening-balance adjustment entries are needed.

### `DEC-052` — Financial Workflows Refactoring (Parts I–III) *(Approved & Live `2026-12-25`)*
- Applied forward-only migration `supabase/migrations/20261225000100_financial_workflows_refactor.sql` on `mokhtalat-kheir-dev` without resetting data or auto-granting treasury custody:
  - **Part I — Donations & Initial Custody:** Every new non-reversal cash/in-kind donation enters the **collector's custody** (`custodian_kind = 'member'`, `custodian_user_id = collector_user_id`), enforced by both `record_donation()` and trigger `enforce_donation_initial_custodian()` (execute revoked from `public, anon, authenticated`). Collector defaults to signed-in user; selecting another collector requires campaign Admin. Redundant custody inputs removed from `DonationsPage`.
  - **Part II — Expenses & Consistent Arabic Terminology:** Expense sources streamlined to `أموال الحملة`, `مالي الخاص`, and `دفع مختلط` (replacing `تقسيم مشترك`). Dynamic form hides/clears irrelevant fields on mode switch; mixed payment requires both portions strictly `> 0` with exact remaining-amount calculation. Standardized copy across UI and SQL: `التعويض` → `رد المستحقات`, `مبلغ التعويض` → `المبلغ المستحق للعضو`, `مستحق التعويض` → `العضو صاحب المستحقات`.
  - **Part III — Admin / Treasurer Separation:** Decoupled `Admin` role from `Treasurer` (`grant_treasury_custodian`). **Admin alone does NOT authorize treasury spending, outgoing treasury transfers, treasury receipt confirmation, or settling reimbursements from treasury.** Cumulative explicit roles supported including pure `Member + Treasurer` and `Admin + Treasurer`; non-system-admin self-escalation blocked (`42501`). Live DB intentionally remains at `active_treasurers_count: 0` until a human `مسؤول الخزينة` is explicitly assigned.

### `DEC-053` — Dynamic Application Branding *(Live on Dev `2026-12-25`)*
- Added application-level singleton table `public.app_branding_settings` (defaults: `خير المختلط`, `Mokhtalat Kheir`, `خيرنا في لمّتنا`), independent of individual campaigns.
- Enforced strict System-Admin-only mutations via audited `SECURITY DEFINER` RPCs (`branding.updated`, `branding.logo_updated`, `branding.logo_removed`) with zero `anon` RPC execute grants.
- Public read on Login page uses column-scoped `GRANT SELECT (arabic_name, english_name, tagline, logo_url, updated_at)` only.
- Logo assets use a dedicated `app-branding` Storage bucket (`public: true`, `2 MB`, `PNG`/`JPG`/`WebP` only — completely separate from private `beneficiary-ids` and `expense-receipts`) with **zero** direct client write policies; all uploads/replacements/removals run through Edge Function `manage-branding-logo` enforcing server-side magic-byte checks and rejecting SVG/XML/HTML/scripts/executables.
- Centralized `BrandingProvider` applies changes dynamically without rebuilding across Login, AppShell, Dashboard, printable Reports, Excel exports, and `document.title`. Official logo asset (`OQ-13`) can now be uploaded anytime via `إعدادات التطبيق`.

