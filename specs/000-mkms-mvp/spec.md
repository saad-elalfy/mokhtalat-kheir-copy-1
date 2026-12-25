# Mokhtalat Kheir Management System (`MKMS`) — MVP V1.0.0 System Specification

> **Document Path:** `specs/000-mkms-mvp/spec.md` *(Parent System Specification)*  
> **Project:** Mokhtalat Kheir (`خير المختلط`) — جروب الخير, El Mokhtalat, Mansoura, Dakahlia, Egypt  
> **Constitution Basis:** [`.specify/memory/constitution.md`](../../.specify/memory/constitution.md) (`v1.1.0` — Approved `2026-12-24`, incl. `P16` / `UX-01`)  
> **Workflow Phase:** Phase 02 **Closed & Approved (`2026-12-24`)** · Phase 03 (`/speckit.checklist` + `UX-01` Amendment) **Drafted / Pending Owner Review**  
> **Document Status:** **Approved Functional Baseline (`SCOPE-01` & `UX-01` Active — No Unnecessary Expansion)**  
> **Last Updated:** `2026-12-24`  
> **Scope Notice:** Focuses strictly on **WHAT** and **WHY**. Contains no database schema, API endpoints, implementation code, UI layouts, wireframes, or approved technology stack choices.

**Companion Artifacts (`specs/000-mkms-mvp/`):**
- Phase 02 Clarification Record: [`clarifications.md`](clarifications.md) *(Approved `2026-12-24`)*
- Functional Permission Matrix (42 rows): [`permission-matrix.md`](permission-matrix.md) *(Updated with `OQ-33`)*
- End-to-End Business Workflows (Scenarios A–K): [`workflows.md`](workflows.md)
- Requirements Traceability Matrix: [`traceability-matrix.md`](traceability-matrix.md)
- Phase 03 Requirements Checklist: [`checklists/requirements.md`](checklists/requirements.md) *(Updated w/ `UX-01` — Pending Owner Review)*
- UX/UI Principles Reference: [`docs/ux-ui-principles.md`](../../docs/ux-ui-principles.md) *(`UX-01` — Approved `2026-12-24`)*
- Specification Summary: [`summary.md`](summary.md)

---

## 1. Executive Summary

**Mokhtalat Kheir (خير المختلط)** replaces the fragmented Excel spreadsheets currently used by **جروب الخير** in El Mokhtalat, Mansoura to coordinate seasonal charitable campaigns — starting with the **Ramadan Food Bag Campaign (حملة شنط رمضان)** — without restricting the platform to Ramadan alone.

This parent specification establishes the functional baseline for **MVP `V1.0.0`** across the 10 approved modular monolith business domains (`MOD-01`–`MOD-10`). Every requirement enforces operational simplicity for fast mobile field entry alongside strict financial integrity, custody clarity, privacy by design for beneficiary identity data, auditable corrections, and safe reconciliation of historical Excel records.

**Legal Notice (`OQ-11`):** **جروب الخير** is a local charitable community group. Nothing in the system, reports, exports, or communications may represent it as a legally registered charity, association, or foundation or make unsupported legal/compliance claims.

---

## 2. Objectives

1. Establish a single authoritative operational record replacing live Excel spreadsheets (`P07`).
2. Provide real-time visibility into **who collected**, **who recorded**, and **who currently holds** every pound of campaign cash across the central treasury and individual member custody (`OQ-01`).
3. Ensure internal transfers, personal-fund purchases, reimbursements, in-kind donations, and opening balances never distort campaign income, expense, or cash totals (`OQ-01`, `OQ-02`, `OQ-07`, `OQ-09`, `P04`).
4. Enable fast "record first, review later" expense tracking with preserved history and auditable corrections (`OQ-03`).
5. Protect beneficiary dignity and confidential national ID documents via separated upload/view permissions, masking, private access, audit logging, and exclusion from standard exports/AI services (`OQ-05`, `P06`).
6. Track food bag lifecycles end-to-end — from quantity-first requests through preparation, member handover, named and unnamed final distribution, partial deliveries, returns, and damaged/lost write-offs — without double counting (`OQ-04`, `OQ-10`).
7. Support reviewed, reconciled historical Excel imports without duplicate imports or blind auto-merging (`OQ-08`).
8. Deliver a calm, Arabic-first, RTL, mobile-first experience grounded in minimal mandatory fields (`P03`, `P13`).

---

## 3. Stakeholders, Personas & User Roles

### 3.1 Stakeholders
- **Project Owner / Group Leadership:** Approves governance, policies, campaign closures, financial accuracy, and privacy controls.
- **Campaign Coordinators & Supervisors:** Monitor daily operations, review expenses, verify transfers/reconciliations, oversee bag distribution, and (only when explicitly authorized) inspect sensitive national ID documents.
- **Field Volunteers / Team Members:** Collect donations, buy supplies (campaign or personal funds), transfer funds, request bags, register beneficiaries, and record field deliveries from mobile phones.
- **Donors (External, Non-Users in MVP):** Contribute cash or in-kind items; may remain anonymous.
- **Beneficiaries (External, Non-Users in MVP):** Households/individuals whose records and identity documents require strict confidentiality and dignified handling.

### 3.2 User Personas
- **Persona A — Campaign Administrator ("أحمد"):** Coordinates Ramadan campaigns, assigns team members, approves opening balances, monitors treasury & custody, runs closing reconciliations, exports authorized reports, and holds explicit permission to view sensitive ID images.
- **Persona B — Operations Supervisor ("منى"):** Reviews recorded expenses, checks pending transfers and bag requests, tracks team distribution progress, and assists with beneficiary verification (views ID images **only** if explicitly granted).
- **Persona C — Field Team Member ("كريم"):** Primarily uses a smartphone on the street. Records donations in seconds, logs purchases immediately, requests food bags by quantity, logs named or unnamed deliveries, and confirms cash handed to him — without needing complex administrative menus.

### 3.3 Required System Roles
- **Administrator (`مدير النظام / الحملة`):** System administration, campaign lifecycle, user/role & campaign membership management, permission management (including sensitive document viewing), financial oversight, opening balances, reporting, and authorized sensitive document access.
- **Supervisor (`مشرف`):** Operational supervision, expense review, distribution monitoring, request oversight, reconciliation review, and **explicitly authorized** sensitive document viewing.
- **Team Member (`عضو فريق`):** Permitted donation recording, expense recording, assigned cash/bag custody visibility, transfer initiation & recipient confirmation, bag requests, distribution recording, and beneficiary registration (without ID image viewing unless separately escalated via approved policy — see `OQ-05`).

> **Access Rule:** No role has unrestricted cross-campaign access; all operational access is strictly scoped to assigned campaigns (`P10`), except authorized system-level administration where explicitly defined in [`permission-matrix.md`](permission-matrix.md).

---

## 4. MVP Scope & Explicit Non-Goals

### 4.1 In Scope — MVP `V1.0.0`
All 10 approved business domains (`MOD-01`–`MOD-10`) supporting the Ramadan Food Bag Campaign and extensible to future charitable campaigns, plus cross-cutting capabilities (`XCT-01`–`XCT-05`, with `XCT-05` retention policy deferred as a mandatory pre-production release gate `OQ-06`).

### 4.2 Explicit Out-of-Scope / MVP Non-Goals *(Potential Future Enhancements Only)*
Unless separately approved by the Project Owner, the following are **excluded** from MVP `V1.0.0`:
- Public donation website
- Online payment gateway
- Full accounting ERP (general ledger, double-entry tax accounting, payroll, fixed assets)
- Public beneficiary directory
- Comprehensive social assessment system
- Automated eligibility scoring
- AI-based beneficiary classification (and any generative AI processing of beneficiary or ID data)
- Native mobile apps (iOS / Android)
- Advanced warehouse management (bin/aisle/barcode/expiry tracking)
- Automated WhatsApp integration
- Multi-organization SaaS platform
- Public donor portal
- Automated fundraising campaigns

---

## 5. Functional Domains (`MOD-01`–`MOD-10`)

| Module | Domain | Primary Responsibility (WHAT & WHY) |
| :--- | :--- | :--- |
| `MOD-01` | **Authentication & Team Management** | Verify identity, manage team activation/deactivation, assign campaign-scoped roles, and enforce least-privilege access including separated ID upload vs. view permissions. |
| `MOD-02` | **Campaign Management** | Create and manage campaigns (Ramadan first, not limited to Ramadan), dates, objectives, assigned team, status lifecycle, opening balances, closure, archival, and historical access. |
| `MOD-03` | **Donations** | Capture cash, in-kind, and anonymous donations with optional donor details, collector, recorder, actual custodian, campaign, date, notes, history, and corrections while separating cash from in-kind. |
| `MOD-04` | **Expenses & Purchases** | Support record-first/review-later campaign expenses, categories, optional qty/unit price/supplier/receipt, personal-fund purchases, reimbursement obligations, settlements, disputes, and corrections. |
| `MOD-05` | **Financial Transfers & Custody** | Track central treasury and distributed individual custody, recipient-confirmed internal transfers, pending vs. confirmed status, available balances, opening balances, reconciliation, and reimbursement balances. |
| `MOD-06` | **Beneficiaries & Documents** | Maintain permanent beneficiary profiles separated from campaign allocations, duplicate warnings without auto-merge, masked optional national IDs, private front/back ID images via camera/upload with separate upload/view access, replacement, audit logs, and aid history. |
| `MOD-07` | **Bag Requests** | Allow quantity-first bag requests without mandatory beneficiary names, optional named allocations, approved quantities, status tracking, partial fulfillment, remaining quantities, corrections, and history. |
| `MOD-08` | **Bag Preparation & Distribution** | Track prepared bags, available stock, handover to team custody (distinct from delivery), named and unnamed final distribution, partial delivery, returns, damaged/lost bags, remaining quantities, confirmations, and corrections. |
| `MOD-09` | **Dashboard & Reports** | Provide real-time transaction-derived financial and operational dashboards plus 11 core reports (excluding sensitive ID images from standard reports/exports). |
| `MOD-10` | **Excel Import & Export** | Enable reviewed/reconciled historical imports (donations, expenses, beneficiaries, bag requests) with column mapping, preview, validation, duplicate & summary-row separation, import history, and permission-scoped Excel & printable exports. |

---

## 6. Functional Requirements (`FR-001`–`FR-061`)

### `MOD-01` — Authentication & Team Management
- **`FR-001`**: The system shall authenticate users securely using individual accounts before granting access to any operational data or documents.
- **`FR-002`**: Administrators shall be able to invite/create, view, update, activate, and deactivate team member accounts without deleting their historical operational attribution.
- **`FR-003`**: Administrators shall be able to assign each user a system role (`Administrator`, `Supervisor`, or `Team Member`) and explicit campaign memberships.
- **`FR-004`**: The system shall strictly isolate operational access to campaigns for which the user has explicit permission (no unrestricted cross-campaign access).
- **`FR-005`**: The system shall separate **upload/capture** permission from **view/download** permission for beneficiary national ID images; only authorized Administrators and explicitly authorized Supervisors may view ID images (`OQ-05`).
- **`FR-006`**: Deactivated users shall immediately lose system access and session validity while retaining full historical references on past donations, expenses, transfers, reviews, and deliveries.

### `MOD-02` — Campaign Management
- **`FR-007`**: Authorized Administrators shall be able to create campaigns of any charitable type (starting with Ramadan Food Bag Campaign; not limited to Ramadan) with name, type/category, description, objectives, start/end dates, status, and assigned team.
- **`FR-008`**: Every operational transaction (donation, expense, transfer, reimbursement settlement, opening balance, bag request, preparation, handover, distribution, return, damage/loss) shall belong to exactly one campaign.
- **`FR-009`**: Campaigns shall support lifecycle states (`Draft`, `Active`, `Closing / Under Review`, `Closed`, `Archived`) with controlled transitions preserving full historical read-only access after archival.
- **`FR-010`**: Campaigns shall start with zero opening balance **only** when verified that no prior custody exists; otherwise authorized Administrators shall record verified opening balances specifying actual custodian, source reference, and review/approval record (`OQ-09`).
- **`FR-011`**: Campaign closure shall not require a zero cash balance, but shall settle open operations, reconcile all balances, and document/authorize surplus disposition: either retain surplus inside the closed campaign (**not spendable**) or transfer it to another campaign with Administrator approval subject to original donation-purpose restrictions. Carryover is recorded separately from donations and expenses, preserving total funds. Administrators alone may reopen a closed campaign with recorded reason and date (`OQ-18`, `OQ-30`).

### `MOD-03` — Donations (Cash & In-Kind)
- **`FR-012`**: Authorized users shall be able to record **cash donations** (in `EGP`, decimal arithmetic, `ROUND_HALF_UP` to 2 decimals — `OQ-26`, `OQ-36`) and **in-kind donations** (item description, quantity, unit of measure, and optional estimated value strictly separated from cash — `OQ-25`, `OQ-35`) within an active campaign using minimal mandatory fields for rapid mobile entry.
- **`FR-013`**: Donations shall support optional donor information (name, phone/contact, notes) and explicit **anonymous donation** recording.
- **`FR-014`**: Every donation shall distinctly record: campaign, donation type (`Cash` vs. `In-Kind`), amount or item/quantity/unit (plus optional separated estimated value), date, **collector** (defaults to authenticated user; selecting another requires Admin), **recorder** (authenticated actor), and **actual financial or physical custodian** — **`DEC-052`:** for every new non-reversal donation, initial custody is strictly assigned to the **collector** (`custodian_kind = 'member'`, `custodian_user_id = collector_user_id`), rejecting direct-to-treasury entry server-side.
- **`FR-015`**: Cash donations shall increase derived campaign cash balance and the assigned custodian's cash balance; in-kind donations (and any estimated value recorded on them) shall **never** increase campaign cash balances or cash donations (`OQ-25`, `OQ-35`).
- **`FR-016`**: Donations shall prevent duplicate submission on repeated taps/retries and preserve full immutable history; financial reversals require **Administrator** authorization (`OQ-33`) with recorded reason, actor, and timestamp.
- **`FR-056`**: Authorized users shall be able to optionally link **partial or full** quantities of recorded in-kind donations to **bag preparation batches**, tracking **quantity used and remaining** and preventing duplicate consumption or attribution; optional estimated value stays separated from cash (`OQ-25`, `OQ-35`; no advanced warehouse module).

### `MOD-04` — Expenses & Purchases
- **`FR-017`**: Authorized users shall be able to record campaign expenses immediately (**record first, review later** — `OQ-03`) with category, description, total amount (`EGP`, decimal arithmetic `ROUND_HALF_UP` to 2 decimals, keeping sufficient qty/unit-price precision before rounding — `OQ-26`, `OQ-36`), purchase date, **purchasing member**, **recorder**, **payment source** (`Campaign Cash — Treasury`, `Campaign Cash — Member Custody`, `Personal Funds`, or explicit manual split of `Campaign Cash + Personal Funds` — `OQ-24`), and optional quantity, unit price, supplier, notes, and optional receipt/invoice attachment (missing receipt never blocks entry; receipt viewing: Admin/Supervisor authorized, Team Member own transactions only — `OQ-33`, `OQ-36`).
- **`FR-018`**: Authorized Supervisors/Administrators (excluding the user who recorded the expense — `OQ-17`) shall review recorded expenses using states **`Pending Review`**, **`Reviewed`**, **`Disputed`**, and **`Resolved`**, recording reviewer identity, timestamp, reason, and history without altering original expense values (`OQ-29`).
- **`FR-019`**: When a payment source includes a **Personal Funds** component (full or explicitly confirmed split), the system shall record the campaign expense once, identify the paying member, and create an **outstanding reimbursement obligation** strictly equal to the personal-funded portion (`OQ-02`, `OQ-24`).
- **`FR-020`**: Authorized users shall be able to record **reimbursement settlements** (referencing reviewed obligation(s), paying custody from treasury or an explicitly authorized custodian with sufficient available funds, recipient member, amount, date, and notes), updating original, settled, and outstanding amounts without creating a second campaign expense (`OQ-16`, `OQ-28`).
- **`FR-021`**: Confirmed/recorded expenses shall never be silently deleted or erased due to a review dispute; corrections and **Administrator** reversals preserve original values, actual cash movements, objection reasons, actors, and timestamps (`OQ-17`, `OQ-29`, `OQ-33`).
- **`FR-055`**: The system shall block any campaign-funded expense component that exceeds available recorded custody and validate on mixed-payment expenses (`دفع مختلط`) that `Campaign-Funded Component + Personal-Funded Component == Expense Total` with **both portions strictly `> 0` (`DEC-052`)**; personal reimbursement obligations (`رد المستحقات`) shall **never** be created automatically without explicit user confirmation (`OQ-24`).
- **`FR-058`**: Reimbursement settlements shall support **partial and full settlement** strictly **after expense review**, allow settling **multiple reviewed expenses in one payment** with explicit allocation of each payment to its expenses, track original/settled/outstanding amounts per expense, block overpayment or duplicate settlement, and allow **Administrator-only** error correction via documented reversal (`OQ-16`, `OQ-28`).
- **`FR-059`**: The system shall enforce **self-review prohibition** across all roles (no user may approve/review an expense they recorded themselves) and route it to another authorized Supervisor or Administrator; **Administrators resolve `Disputed` expenses (`→ Resolved`)** while preserving actual financial impact and full history (`OQ-17`, `OQ-29`).

### `MOD-05` — Financial Transfers & Custody
- **`FR-022`**: The system shall maintain one or more designated **central treasury** custody accounts alongside **individual member custody** balances within each campaign (`OQ-01`). **`DEC-052`:** Central Treasury access (spending, outgoing transfers, incoming receipt confirmation, and treasury `رد المستحقات` payouts) is strictly decoupled from the `Administrator` role and requires the explicit `treasury_custodian` grant (assignable to any active role incl. `Team Member`).
- **`FR-023`**: Every authorized user shall see their own custody, reserved/in-transit outgoing transfers, and pending incoming transfers; **Administrators and Supervisors** may view other members' custody and campaign-wide dashboards, while pure `Team Member + treasury_custodian` sees Central Treasury + **own** member custody only, and plain **Team Members** see own custody only (`OQ-33`, `DEC-052`).
- **`FR-024`**: Authorized users shall be able to initiate internal financial transfers between custodians (member → member, member → central treasury, central treasury → member) specifying campaign, sender, recipient/account, amount (`EGP`, 2 decimals), date, and optional notes; transfers exceeding sender's **available** custody shall be blocked (`OQ-15`).
- **`FR-025`**: Transfers shall enter `Pending Confirmation` (`بانتظار تأكيد الاستلام`) status with **no automatic expiry** and require explicit confirmation by the **recipient member or explicit `treasury_custodian` for Central Treasury** (Admin alone cannot confirm on behalf of another member or treasury — `DEC-052`), recording confirmer identity and timestamp (`OQ-07`, `OQ-15`).
- **`FR-026`**: While a transfer is `Pending Confirmation`, the transfer amount shall be **reserved against sender's available balance** and **not yet spendable by the recipient**, distinguishing reserved/in-transit funds from spendable funds while preserving campaign-wide total cash (`OQ-15`).
- **`FR-027`**: Duplicate confirmations of the same transfer shall be rejected atomically; internal transfers shall never create campaign income or expenses; **confirmed** transfers cannot be cancelled and require an **Administrator-only** documented reversal/correction (`OQ-15`, `OQ-33`).
- **`FR-028`**: The system shall expose custody reconciliation views comparing opening balance + confirmed cash inflows + confirmed incoming transfers − confirmed outgoing transfers − reserved outgoing transfers − campaign-funded expenses − reimbursement settlements against each holder's actual reported balance.
- **`FR-057`**: Pending transfers shall support **sender cancellation** (only if physical funds have **not** been handed over) and **recipient rejection** with recorded reason and timestamp; if physical handover is disputed, funds **remain reserved and unavailable for spending until an Administrator resolves the dispute**, recording reason and outcome while preserving original history (`OQ-15`, `OQ-27`; no separate dispute-management module).
- **`FR-060`**: Authorized Administrators closing a campaign with a financial surplus shall record and authorize its disposition — either retained in the closed campaign (**not spendable**) or transferred as a separate **carryover** entry to another campaign subject to original donation-purpose restrictions (`OQ-18`, `OQ-30`).

### `MOD-06` — Beneficiaries & Documents
- **`FR-029`**: Authorized users shall be able to create and maintain **permanent beneficiary profiles** separate from campaign-specific allocations, capturing full name, optional nickname, phone, phone owner, address, referral, family information, notes, and optional national ID number.
- **`FR-030`**: The system shall allow non-unique phone numbers across beneficiaries, normalize Arabic-Indic (`٠-٩`) and Western (`0-9`) digits before matching, and enforce uniqueness on **national ID number when provided** (`OQ-19`).
- **`FR-031`**: Before/during beneficiary creation or update, the system shall flag potential duplicates (names, phone numbers, addresses) for **manual Administrator review**; **conflicting national IDs or documents prevent automatic merge**. Authorized merges preserve aid/campaign history and document change history without retaining unnecessary sensitive copies (`OQ-19`, `OQ-31`).
- **`FR-032`**: Beneficiary profiles shall display **campaign participation** and **previous aid history** across campaigns (`Administrator`: Yes; `Supervisor`: **Explicit permission**; `Team Member`: No — `OQ-33`).
- **`FR-033`**: Authorized users (`Administrator`, `Supervisor`, and `Team Member` — `OQ-22`/`OQ-33`) shall be able to optionally attach **front and back national ID images** via mobile camera capture or file upload, including authorized replacement with history; ID images remain optional during initial registration, and upload never grants viewing rights.
- **`FR-034`**: National ID numbers shall be **masked** in general list views; national ID images shall reside exclusively in private storage, be accessed only via short-lived authorized links by Administrators and explicitly authorized Supervisors (`OQ-05`, `OQ-33`), generate an **access audit log entry** on every view/upload/replace/delete, and be excluded from standard reports and exports.
- **`FR-035`**: The system shall never transmit beneficiary personal information or identity documents to generative AI services, and shall support future authorized retention/deletion enforcement once `OQ-06` is approved prior to production.

### `MOD-07` — Bag Requests
- **`FR-036`**: Authorized team members shall be able to submit **quantity-first bag requests** for a campaign without mandatory beneficiary names (`OQ-10`), recording requesting member, campaign, requested quantity, date, optional notes, and optional linked beneficiary allocations.
- **`FR-037`**: Authorized Supervisors/Administrators shall be able to record approved quantity (supporting full or **partial approval**), updating request status and remaining unfulfilled quantity.
- **`FR-038`**: Requests shall support tracking requested, approved, handed-over (fulfilled), finally distributed (where linked), and remaining quantities, plus full history and auditable corrections.

### `MOD-08` — Bag Preparation & Distribution
- **`FR-039`**: Authorized users shall be able to record **bag preparation batches** (quantity prepared, date, responsible member, optional notes/batch reference, optional linked partial/full in-kind donation quantities), increasing **available prepared bags** independently of requested quantities (`OQ-35`).
- **`FR-040`**: Authorized users shall be able to record **bag handover** from available prepared stock to a team member's individual **bag custody** (linked optionally to a bag request), clearly distinguishing handover from final delivery.
- **`FR-041`**: Authorized users shall be able to record **named final distribution** against specific registered beneficiary profiles (recording campaign, beneficiary, quantity, responsible member, date, optional notes/delivery confirmation), preventing duplicate delivery to the same beneficiary for the same allocation unless intentionally permitted as a distinct additional delivery with reason.
- **`FR-042`**: Authorized users shall be able to record **unnamed aggregate distribution** (quantity, campaign, responsible member, date, optional area/notes) without requiring beneficiary names (`OQ-04`).
- **`FR-043`**: All roles (`A/S/M`) may **propose** linking part or all of an existing unnamed distribution to registered beneficiaries, while **Administrators and Supervisors approve** (`OQ-33`). Links are capped strictly at remaining unnamed quantity, preserve campaign & source references, reclassify only, and **never** increase total distributed quantity (`OQ-21`).
- **`FR-044`**: The system shall support **partial distribution**, **returns** (from member custody back to available stock), and **damaged/lost bag** records (distinct from deliveries and returns), preventing negative or duplicate quantities and reconciling every movement continuously (`OQ-20`).
- **`FR-045`**: Every bag movement (preparation, handover, named/unnamed delivery, unnamed-to-named allocation, return, damaged/lost) shall prevent duplicate submission and preserve full immutable history with auditable corrections.
- **`FR-061`**: Team members may **record** returned, damaged, or lost bags within authorized custody; returns remain **pending until confirmed by the receiving custodian**, damage/loss requires **Supervisor or Administrator review**, and **disputed bag quantities remain reserved from further allocation until Administrator review resolves the discrepancy** (`OQ-20`, `OQ-32`).

### `MOD-09` — Dashboard & Reports
- **`FR-046`**: The **Financial Dashboard** (`A/S` campaign-wide; `M` own custody/operations only — `OQ-33`) shall dynamically derive and display: total cash donations, total expenses, current campaign cash balance, central treasury balance, individual custody balances, **reserved/in-transit pending & disputed transfers**, outstanding reimbursements, and `Pending Review`/`Reviewed`/`Disputed`/`Resolved` expenses. (In-kind donations, optional estimated values, opening balances, and carryover displayed separately from cash donation revenue.)
- **`FR-047`**: The **Operational Dashboard** shall dynamically derive and display: requested, approved, prepared, available, member-held (bag custody), pending/disputed returns/damage/loss, finally distributed (split by **named** vs. **unnamed**), remaining, confirmed returned, and confirmed damaged/lost bags, plus unique registered beneficiary count and delivery progress — never equating bag count with unique beneficiary count.
- **`FR-048`**: The system shall provide the following 11 transaction-derived reports scoped by campaign and user permissions: (1) Campaign Financial Statement, (2) Donations Report, (3) Expenses Report, (4) Custody Report, (5) Internal Transfers Report, (6) Reimbursements Report, (7) Beneficiaries Report (masked IDs, no images), (8) Bag Requests Report, (9) Team Distribution Report, (10) Campaign Distribution Report, and (11) Historical Campaigns Comparison Report.
- **`FR-049`**: No dashboard KPI or report total shall be stored or presented as a manually editable summary value; all figures shall reconcile directly to underlying recorded transactions and clearly label `EGP` (2 decimals) and `Africa/Cairo` timestamps.

### `MOD-10` — Excel Import & Export
- **`FR-050`**: Authorized users shall be able to import historical Excel files for **donations**, **expenses**, **beneficiaries**, and **bag requests** through a mandatory staged workflow: upload → **column mapping** → preview → validation → **composite duplicate matching** (donations: date/amount/collector/ref; expenses: date/amount/description/member; beneficiaries: ID or name/phone/address; bag requests: campaign/member/date/qty) → summary-row separation → reconciliation → authorized confirmation (`OQ-08`, `OQ-23`, `OQ-34`).
- **`FR-051`**: Historical imports shall reject or flag invalid/incomplete rows, flag possible duplicates (including overlapping imports) for review without silent merge/delete, preserve legitimate repeated transactions, separate subtotal/total rows, preserve source refs, keep **blank historical delivery statuses as `غير محدد`** (never confirmed non-delivery), and prevent re-importing identical confirmed batches (`OQ-23`, `OQ-34`; exact normalization/fingerprint deferred to Plan).
- **`FR-052`**: Authorized users shall export **non-personal reports** (`A/S: Yes`, `M: No`) and **personal/beneficiary data** (`A: Yes`, `S: Explicit permission`, `M: No`) to RTL-friendly Excel and printable views, strictly excluding national ID images (`OQ-33`).
- **`FR-053`**: The system shall maintain an auditable **import history** recording source file name/identifier, importer, campaign, target domain, row counts (imported, flagged, skipped, summary excluded), reconciliation totals, and confirmation timestamp.

### Cross-Cutting Functional Requirement
- **`FR-054`**: The system shall maintain an **append-only operational audit log** recording actor identity, action type, related entity/ID, timestamp (`Africa/Cairo` display), previous values, updated values, correction/objection reason, and approval/review/confirmation metadata — without storing raw sensitive document images inside log records (`P08`).

---

## 7. Non-Functional Requirements (`NFR-001`–`NFR-017`)

- **`NFR-001` (Arabic-First & RTL):** Primary UI, validation messages, navigation, reports, printable views, and Excel exports shall be in Arabic (`ar`) with consistent RTL (`dir="rtl"`) layout while supporting both Arabic and English names.
- **`NFR-002` (Numeral Normalization & Formatting):** Input fields shall accept and normalize Arabic-Indic (`٠-٩`) and Western (`0-9`) digits consistently; money displays in `EGP`; operational timestamps display in `Africa/Cairo`.
- **`NFR-003` (Mobile-First Ergonomics):** Core field tasks (record donation, record expense, confirm transfer, request bags, register beneficiary, record delivery) shall be usable comfortably on small smartphone screens with minimal mandatory fields and quick actions.
- **`NFR-004` (No Zero-Initialized Numeric Fields):** Editable numeric input fields shall **never** be pre-filled with `0` (`P03`).
- **`NFR-005` (Financial Precision & Atomicity):** Monetary amounts shall use fixed-precision decimal representation (no floating-point rounding drift). Multi-step financial and custody operations (e.g., transfer confirmation, reimbursement settlement, handover) shall execute atomically with concurrent-conflict protection.
- **`NFR-006` (Privacy & Sensitive Document Security):** National ID images shall reside exclusively in private storage with no permanent public URLs, short-lived permission-checked links, strict file type/size validation, masked ID numbers in lists, mandatory access logging, and zero transmission to generative AI services.
- **`NFR-007` (Authorization & Least Privilege):** Every action and data read/write shall be enforced by trusted backend/data-layer checks (never UI-only), strictly scoped by role and campaign membership, with zero privileged credentials exposed to clients.
- **`NFR-008` (Auditability & Immutability):** Confirmed financial, delivery, review, and sensitive-document-access records shall be protected from silent deletion or modification; history remains inspectable.
- **`NFR-009` (Duplicate Submission Prevention):** Repeated clicks, flaky mobile networks, or retried requests shall not create duplicate financial transactions, transfer confirmations, deliveries, or import batches.
- **`NFR-010` (Accessibility & Brand Consistency):** Provisionally approved brand tokens (`#16866B`, `#D5AE65`, `#F8FAF9`, `#FFFFFF`, `#1F2937`, `#64748B`, `#E2E8F0`, `#16A34A`, `#D97706`, `#DC2626`) and typography (`Cairo` / `Inter`) shall meet readable contrast standards via centralized tokens, using an interim text-based logo until `OQ-13` is delivered.
- **`NFR-011` (Clear Error Handling):** Validation and authorization failures shall show actionable, plain Arabic messages without leaking sensitive system internals or personal data.
- **`NFR-012` (Historical Preservation):** Closing/archiving campaigns or deactivating team members shall preserve full read-only history across seasons.
- **`NFR-013` (Operational Simplicity):** Frequent field entries shall require minimal steps and avoid unnecessary confirmation popups, multi-tier approval chains, or ERP-style complexity.
- **`NFR-014` (Legal Representation Accuracy):** No copy, metadata, report header, or export may represent **جروب الخير** as a legally registered charity/association/foundation (`OQ-11`).
- **`NFR-015` (Test & Dev Data Safety):** Real beneficiary data and national ID images shall **never** be used in development or testing environments (`P06`, `OQ-06`).
- **`NFR-016` (Exact Two-Decimal `EGP` Precision):** All `EGP` monetary totals shall use decimal arithmetic and **`ROUND_HALF_UP`** to two decimal places, retaining sufficient quantity/unit-price precision before rounding (`OQ-26`, `OQ-36`).
- **`NFR-017` (Simplicity, Task Focus & Mandatory UX/UI Standards — `UX-01`):** Guided by *One Page, One Primary Goal* ([`docs/ux-ui-principles.md`](../../docs/ux-ui-principles.md), `P16`), each task-focused screen shall define one clear primary objective, target user, and primary action, using minimal required fields, progressive disclosure of optional details, smart defaults (campaign, user, date — never zero-initialized numeric inputs per `NFR-004`), simple predictable navigation, role-based interface visibility (never replacing backend authorization), clear Arabic terminology, consistent components, explicit success/error/loading/empty states, error prevention, confirmation for sensitive/irreversible operations, accessible typography/contrast/touch targets, and preservation of entered values on recoverable errors — without unnecessary distractions or sacrificing financial integrity, privacy, or security.
  - *Initial Proposed Usability Targets (For Future Usability Testing — **Not Yet Achieved or Tested**):* simple cash donation recording **≤ 15s**; simple expense recording **≤ 30s**; access to primary daily workflows **≤ 2 navigation interactions** from home; **1 primary action** per task-focused screen; minimal or no training for routine operations.

---

## 8. Business Rules & System Invariants (`BR-001`–`BR-033`)

### A. Financial Integrity Rules & Invariants
- **`BR-001` (Campaign Scoping):** Every financial record belongs to a single campaign; cross-campaign mixing of balances is forbidden.
- **`BR-002` (Cash Donation Effect):** Confirmed cash donations increase campaign cash balance and the designated custodian's balance.
- **`BR-003` (In-Kind Non-Cash Invariant):** In-kind donations — and any optional estimated value — must **never** increase campaign cash balances or cash donations (`OQ-25`).
- **`BR-004` (Opening Balance Invariant):** Opening balances are permitted only when prior verified custody exists (otherwise campaign starts at zero) and must **never** be counted as new donations or double counted with imported transactions.
- **`BR-005` (Internal Transfer Neutrality Invariant):** Internal transfers move custody only; they create **zero** campaign revenue and **zero** campaign expense, preserving campaign-wide total cash (`Total Cash Before == Total Cash After`).
- **`BR-006` (Pending Transfer Exclusivity Invariant):** Funds in a `Pending Confirmation` transfer must **never** be simultaneously spendable by both sender and recipient. Sender's available balance decreases immediately upon initiation (reserved/in-transit); recipient's available balance increases only upon confirmation (`OQ-15`).
- **`BR-007` (Single Transfer Confirmation):** A transfer may be confirmed at most once, strictly by the designated recipient or authorized recipient-account custodian.
- **`BR-008` (Campaign-Funded Expense Effect):** Expenses paid from central treasury or member custody decrease that source's cash balance and increase total campaign expenses.
- **`BR-009` (Personal Purchase & Reimbursement Invariant):** Personal-fund purchases record the campaign expense once and create an equal reimbursement obligation owed to the paying member without reducing campaign cash until settled.
- **`BR-010` (Settlement Non-Duplication Invariant):** Settling a reimbursement (full, partial, or multi-expense, strictly **after expense review**) reduces campaign cash (from treasury or an explicitly authorized custodian with sufficient available funds) and reduces the outstanding obligation — it must **never** create a second expense or allow overpayment (`OQ-16`).
- **`BR-011` (Record-First, Review-Later):** Authorized members may record expenses immediately; review status (`Pending Review` / `Reviewed` / `Disputed`) tracks oversight without erasing or hiding cash already spent (`OQ-17`).
- **`BR-012` (Immutable Corrections):** Confirmed financial records are never silently deleted or overwritten; corrections require auditable reversal/adjustment entries with reason, actor, and timestamp.
- **`BR-013` (Derived Totals Only):** Campaign cash, treasury, member custody, reserved/pending transfers, and outstanding reimbursements are always computed from underlying recorded transactions.
- **`BR-027` (Self-Review Prohibition):** No user (regardless of role) may approve or review an expense they recorded themselves; it must be reviewed by another authorized Supervisor or Administrator (`OQ-17`).
- **`BR-028` (Explicit Mixed-Payment Split & Custody Cap):** Campaign-funded spending cannot exceed sender/payer's available recorded custody. Mixed payments require explicit manual splitting (`Campaign + Personal == Expense Total`); personal reimbursement obligations are never created automatically (`OQ-24`).
- **`BR-029` (Two-Decimal `EGP` Precision & Optional Receipts):** Monetary totals use decimal arithmetic and `ROUND_HALF_UP` to 2 decimals; receipts/invoices are optional (viewable by Admin/Supervisor, and Team Member for own transactions only — `OQ-26`, `OQ-33`, `OQ-36`).
- **`BR-030` (In-Kind Partial Consumption & Batch Link Guard):** In-kind donations support partial consumption across bag preparation batches tracking used & remaining quantities, preventing duplicate consumption/attribution; optional estimated values remain separate from cash (`OQ-25`, `OQ-35`).
- **`BR-032` (Campaign Closure, Surplus Disposition & Reopening):** Zero cash balance is not mandatory. Before closure, settle open operations and reconcile balances. Any surplus is either retained in the closed campaign (not spendable) or transferred via separate carryover record to another campaign with Administrator approval and original donation-purpose restrictions. Only Administrators may reopen closed campaigns with reason and date (`OQ-18`, `OQ-30`).
- **`BR-033` (No Auto-Expiry, Disputed Handovers & Confirmed Transfer Immutability):** Pending transfers never expire automatically. Sender may cancel only if not handed over; recipient may reject; disputed handovers **remain reserved and unavailable for spending until Administrator resolves the dispute** with recorded reason/outcome. Confirmed transfers require **Administrator-only** documented reversal (`OQ-15`, `OQ-27`, `OQ-33`).

### B. Operational & Bag Distribution Invariants
- **`BR-014` (Requested ≠ Prepared Invariant):** Submitting or approving a bag request does **not** increase prepared or available bag counts.
- **`BR-015` (Prepared ≠ Distributed Invariant):** Recording prepared bags increases available stock only and does **not** count as handed-over or finally distributed bags.
- **`BR-016` (Handover ≠ Final Delivery Invariant):** Handing bags over to a team member moves bags from available stock into that member's **bag custody** — it does **not** count as final delivery to beneficiaries.
- **`BR-017` (Named & Unnamed Distribution Coexistence):** Final distributions may be recorded as **named** (linked to beneficiary profiles) or **unnamed** (aggregate quantity); both count toward total distributed bags while remaining separately reportable.
- **`BR-018` (Zero Double Counting on Link):** All roles may propose linking unnamed bags to named beneficiaries; **Administrators/Supervisors approve** (`OQ-33`), capped at remaining unnamed qty. Linking reclassifies only — total distributed bags must **never** increase (`OQ-21`).
- **`BR-019` (Bags ≠ Unique Beneficiaries):** Reports and dashboards must **never** treat total bags distributed as equal to the count of unique beneficiaries served.
- **`BR-020` (Partial Fulfillment & Delivery):** Requests, handovers, and beneficiary distributions may be fulfilled partially while accurately tracking remaining quantities.
- **`BR-021` (Returns vs. Distributions Invariant):** Confirmed returned bags reduce member bag custody and restore available stock; they are strictly distinct from final distributions.
- **`BR-022` (Damaged / Lost Bags Reconciliation):** Confirmed damaged or lost bags reduce available or member-held custody separately and must never be counted as delivered or returned.
- **`BR-023` (Bag Conservation Equation):** At all times per campaign:
  `Total Prepared == Available + Sum(Member Bag Custody) + Final Distributed (Named + Unnamed) + Damaged/Lost` *(tracking pending/disputed returns and damage/loss separately until confirmed/resolved)*.
- **`BR-031` (Return Confirmation, Damage/Loss Review & Disputed Bag Reserve):** Team members may record returns, damage, or loss within authorized custody. Returns require **receiving custodian confirmation**; damage and loss require **Supervisor or Administrator review**. **Disputed bag quantities remain reserved from further allocation until Administrator review resolves the discrepancy** (`OQ-20`, `OQ-32`).

### C. Privacy, Identity & Import Rules
- **`BR-024` (Beneficiary Profile Independence & Uniqueness):** Beneficiary profiles persist permanently across campaigns independently of campaign allocations. National ID numbers are unique when provided (normalized first); phone numbers are **not** unique. Conflicting national IDs or documents prevent automatic merge; Administrators manually review preserving aid & document change history without keeping unnecessary sensitive copies (`OQ-19`, `OQ-31`).
- **`BR-025` (National ID Access & Exclusion):** ID images are optional at initial registration. Upload (`A/S/M: Yes`) and view (`A: Yes`, `S: Explicit`, `M: No`) permissions are strictly separated. ID images are excluded from standard reports, exports, audit log payloads, and generative AI services (`OQ-05`, `OQ-33`).
- **`BR-026` (Safe Historical Import):** Historical Excel data enters live operational records **only** after column mapping, preview, validation, composite duplicate matching (including overlapping imports), summary-row exclusion, reconciliation, and authorized confirmation. Blank historical delivery statuses stay **`غير محدد`** (`OQ-08`, `OQ-23`, `OQ-34`).

---

## 9. Prioritized User Stories (`US-001`–`US-032`)

Every story follows: **ID · Title · Priority · Role · Objective · Business Value · Independent Test · Acceptance Criteria (Given/When/Then) · Related `FR`/`BR` · Dependencies**.

### `MOD-01` — Authentication & Team Management

#### `US-001` — Secure Sign-In & Campaign Context
- **Priority:** P0 | **Role:** All Roles
- **Objective:** As an authorized team member, I want to sign in securely and see only my assigned campaigns so that campaign and beneficiary data stay protected.
- **Business Value:** Prevents unauthorized access and cross-campaign data leakage.
- **Independent Test:** Sign in as a member assigned to Campaign A only; verify Campaign B is inaccessible and unreachable.
- **Acceptance Criteria:**
  - *Given* an active account assigned to Campaign A, *When* the user signs in, *Then* Campaign A loads and Campaign B records are invisible and blocked.
  - *Given* a deactivated account, *When* the user attempts to sign in or continue an active session, *Then* access is denied immediately while past history remains intact.
- **Refs:** `FR-001`, `FR-004`, `FR-006`, `BR-001` | **Deps:** None.

#### `US-002` — Team Management & Separated Document Permissions
- **Priority:** P0 | **Role:** Administrator
- **Objective:** As an Administrator, I want to manage team accounts, assign campaign roles, and independently grant ID upload vs. view permissions so that least privilege is enforced.
- **Business Value:** Enables safe delegation of field uploads without exposing sensitive ID documents broadly.
- **Independent Test:** Grant a Team Member ID upload permission without view permission; confirm upload succeeds and viewing is blocked.
- **Acceptance Criteria:**
  - *Given* a Supervisor without explicit ID-view permission, *When* they open a beneficiary profile with an ID image, *Then* the image cannot be viewed or fetched.
  - *Given* an Administrator grants explicit ID-view permission to that Supervisor, *When* they view the image, *Then* access is granted and logged in the audit trail.
- **Refs:** `FR-002`, `FR-003`, `FR-005`, `BR-025` | **Deps:** `US-001`.

### `MOD-02` — Campaign Management

#### `US-003` — Create & Configure Campaign
- **Priority:** P0 | **Role:** Administrator
- **Objective:** As an Administrator, I want to create a new campaign (e.g., Ramadan Food Bag Campaign or any future initiative) with dates, objectives, and assigned team.
- **Business Value:** Makes MKMS reusable across seasons without resetting historical records.
- **Independent Test:** Create two campaigns of different types; confirm records remain completely segregated.
- **Acceptance Criteria:**
  - *Given* an Administrator submits valid campaign details, *When* saved, *Then* the campaign becomes available to its assigned team members with zero opening balance unless prior custody is recorded.
- **Refs:** `FR-007`, `FR-008`, `BR-001`, `BR-004` | **Deps:** `US-002`.

#### `US-004` — Record Verified Opening Balances
- **Priority:** P0 | **Role:** Administrator
- **Objective:** As an Administrator, I want to record verified opening cash balances with custodian, source reference, and review when prior custody exists.
- **Business Value:** Preserves financial accuracy at launch without inflating new donation totals.
- **Independent Test:** Record an opening balance of `5,000 EGP` to Central Treasury; verify cash balance is `5,000 EGP` while total cash donations remain `0 EGP`.
- **Acceptance Criteria:**
  - *Given* prior custody exists, *When* an opening balance is recorded with custodian, source, and review approval, *Then* custody and campaign cash increase while new cash donations remain unchanged.
- **Refs:** `FR-010`, `BR-004` | **Deps:** `US-003`.

#### `US-005` — Campaign Closure Review & Archival
- **Priority:** P1 | **Role:** Administrator
- **Objective:** As an Administrator, I want to inspect a complete closure summary (cash, treasury, custody, pending transfers, reimbursements, unreviewed expenses, remaining bags) before closing and archiving a campaign.
- **Business Value:** Prevents forgotten custody or unresolved balances at season end.
- **Independent Test:** Open closure screen on a campaign with pending items; confirm all open items surface clearly.
- **Acceptance Criteria:**
  - *Given* a campaign with pending transfers or remaining bags, *When* the Administrator opens the closure checklist, *Then* every unresolved item is displayed *(blocking vs. override rule pending `OQ-18`)*.
  - *Given* a campaign is archived, *When* authorized users open historical views, *Then* all records remain accessible in read-only mode.
- **Refs:** `FR-009`, `FR-011`, `BR-012` | **Deps:** `US-003`, `US-012`, `US-022`.

### `MOD-03` — Donations

#### `US-006` — Record Cash Donation (Quick Mobile Entry)
- **Priority:** P0 | **Role:** Team Member / Supervisor / Administrator
- **Objective:** As a Team Member, I want to quickly record a cash donation specifying amount, collector, actual custodian, and optional donor info (or anonymous).
- **Business Value:** Eliminates lost spreadsheet entries and tracks exactly who holds donated cash.
- **Independent Test:** Record a `1,000 EGP` cash donation collected by Member A, held by Central Treasury, entered by Member B.
- **Acceptance Criteria:**
  - *Given* a valid cash donation, *When* submitted, *Then* campaign cash and the **actual custodian's** balance increase by `1,000 EGP`, while collector, recorder, and custodian are stored distinctly.
  - *Given* the numeric amount input opens on mobile, *When* rendered, *Then* it is empty (never pre-filled with `0`) and accepts Arabic-Indic digits (`١٠٠٠`).
- **Refs:** `FR-012`, `FR-013`, `FR-014`, `FR-015`, `BR-002`, `NFR-002`, `NFR-004` | **Deps:** `US-003`.

#### `US-007` — Record In-Kind Donation Separately from Cash
- **Priority:** P0 | **Role:** Team Member / Supervisor / Administrator
- **Objective:** As a Team Member, I want to record an in-kind donation (e.g., 50 kg rice) and who physically holds it without inflating cash balances.
- **Business Value:** Gives full visibility into donated goods while safeguarding cash accuracy.
- **Independent Test:** Record 50 bags of rice donated anonymously; verify campaign cash balance is unchanged.
- **Acceptance Criteria:**
  - *Given* an active campaign with `1,000 EGP` cash, *When* an in-kind donation is saved, *Then* cash remains `1,000 EGP` and the in-kind item appears separately with physical custodian attribution.
- **Refs:** `FR-012`, `FR-014`, `FR-015`, `BR-003` | **Deps:** `US-003`.

#### `US-008` — Prevent Duplicate Donation & Audit Corrections
- **Priority:** P0 | **Role:** Supervisor / Administrator / Team Member
- **Objective:** As a user on mobile data, I want repeated taps not to double-record donations, and I want errors corrected via auditable adjustments rather than silent deletion.
- **Business Value:** Protects donor trust and financial integrity.
- **Independent Test:** Double-submit the same donation rapidly; verify one entry exists, then record a reasoned correction and verify both original and adjustment remain visible.
- **Acceptance Criteria:**
  - *Given* a confirmed donation, *When* submitted twice rapidly, *Then* only one donation affects balances.
  - *Given* a correction with a reason is applied, *When* history is viewed, *Then* the original entry, adjustment, reason, actor, and timestamp are preserved.
- **Refs:** `FR-016`, `FR-054`, `BR-012`, `NFR-009` | **Deps:** `US-006`.

### `MOD-04` — Expenses & Purchases

#### `US-009` — Record Campaign-Funded Purchase Immediately
- **Priority:** P0 | **Role:** Team Member / Supervisor / Administrator
- **Objective:** As a Team Member buying supplies, I want to record the expense immediately (campaign-funded) with optional qty, unit price, supplier, and receipt photo.
- **Business Value:** Reflects real cash spent in real time without waiting for supervisor pre-approval.
- **Independent Test:** Member holding `2,000 EGP` logs a `750 EGP` campaign-funded purchase; confirm custody drops to `1,250 EGP` and expense status is `Pending Review`.
- **Acceptance Criteria:**
  - *Given* sufficient member custody, *When* a campaign-funded expense is recorded, *Then* member custody decreases immediately, total campaign expenses increase, and status is `Pending Review`.
- **Refs:** `FR-017`, `BR-008`, `BR-011` | **Deps:** `US-003`.

#### `US-010` — Record Personal-Fund Purchase & Reimbursement Obligation
- **Priority:** P0 | **Role:** Team Member / Supervisor / Administrator
- **Objective:** As a Team Member paying from my own pocket, I want to log the purchase as a campaign expense paid by Personal Funds so the group tracks what it owes me.
- **Business Value:** Stops informal IOUs and keeps true campaign spending accurate.
- **Independent Test:** Member logs `500 EGP` purchase paid from Personal Funds; confirm expense increases by `500 EGP`, campaign cash is unchanged, and outstanding reimbursement is `500 EGP`.
- **Acceptance Criteria:**
  - *Given* a personal-fund purchase of `500 EGP`, *When* saved, *Then* campaign expense rises by `500 EGP`, cash balance stays unchanged, and member reimbursement owed becomes `500 EGP`.
- **Refs:** `FR-017`, `FR-019`, `BR-009` | **Deps:** `US-003`.

#### `US-011` — Settle Reimbursement Without Duplicating Expense
- **Priority:** P0 | **Role:** Administrator / Supervisor *(confirm exact role in `OQ-22`)*
- **Objective:** As a custodian settling what is owed to a member, I want to record a reimbursement payment without counting the purchase as a second expense.
- **Business Value:** Prevents double-counted campaign expenses.
- **Independent Test:** Settle `500 EGP` owed to Member A from Central Treasury; confirm Treasury drops by `500 EGP`, outstanding reimbursement drops to `0 EGP`, and total campaign expenses remain `500 EGP`.
- **Acceptance Criteria:**
  - *Given* an outstanding reimbursement of `500 EGP`, *When* a `500 EGP` settlement is confirmed from Central Treasury, *Then* Treasury cash decreases by `500 EGP`, obligation becomes `0 EGP`, and total expenses remain unchanged.
- **Refs:** `FR-020`, `BR-010` | **Deps:** `US-010`.

#### `US-012` — Review Expenses (Record First, Review Later)
- **Priority:** P0 | **Role:** Supervisor / Administrator
- **Objective:** As a Supervisor, I want to review recorded expenses, mark them `Reviewed` or `Disputed`, and leave notes while keeping original values intact.
- **Business Value:** Balances field speed with transparent oversight.
- **Independent Test:** Supervisor reviews a `Pending Review` expense; verify status changes with reviewer identity & timestamp while original amount/data remain unchanged.
- **Acceptance Criteria:**
  - *Given* an unreviewed expense, *When* a Supervisor marks it `Reviewed` or `Disputed`, *Then* reviewer identity, timestamp, and notes are logged without modifying the original expense amount *(self-review & dispute rules pending `OQ-17`)*.
- **Refs:** `FR-018`, `FR-021`, `BR-011`, `BR-012` | **Deps:** `US-009`.

### `MOD-05` — Financial Transfers & Custody

#### `US-013` — Initiate Internal Cash Transfer (Member / Treasury)
- **Priority:** P0 | **Role:** Team Member / Supervisor / Administrator
- **Objective:** As a cash custodian, I want to initiate an internal transfer of campaign funds to another member or the central treasury.
- **Business Value:** Tracks real cash handoffs without distorting income or expense totals.
- **Independent Test:** Member A (`1,000 EGP` custody) initiates transfer of `600 EGP` to Central Treasury; confirm A's available balance becomes `400 EGP`, Treasury available balance is unchanged, pending is `600 EGP`, and campaign total cash is still `1,000 EGP`.
- **Acceptance Criteria:**
  - *Given* an initiated transfer of `600 EGP`, *When* saved as `Pending Confirmation`, *Then* sender's available balance drops by `600 EGP`, recipient's available balance does not increase yet, revenue/expense are unchanged, and total campaign cash is preserved.
- **Refs:** `FR-022`, `FR-024`, `FR-026`, `BR-005`, `BR-006` | **Deps:** `US-006`.

#### `US-014` — Confirm Incoming Transfer (Recipient / Account Custodian)
- **Priority:** P0 | **Role:** Recipient Member / Authorized Treasury Custodian
- **Objective:** As the recipient custodian, I want to confirm receipt of an incoming transfer so the funds enter my available balance exactly once.
- **Business Value:** Eliminates custody disputes and double-counted funds.
- **Independent Test:** Confirm the pending `600 EGP` transfer once, then try confirming again; verify second attempt is rejected and balances equal A: `400 EGP`, Treasury: `600 EGP`.
- **Acceptance Criteria:**
  - *Given* a `Pending Confirmation` transfer, *When* the recipient confirms it, *Then* status becomes `Confirmed` with confirmer identity & timestamp, and recipient available balance rises by the transfer amount.
  - *Given* an already `Confirmed` transfer, *When* confirmation is retried, *Then* it is rejected with no balance change.
- **Refs:** `FR-025`, `FR-027`, `BR-006`, `BR-007` | **Deps:** `US-013`.

#### `US-015` — View Custody Breakdown & Reconcile Balances
- **Priority:** P0 | **Role:** Administrator / Supervisor / Team Member (own balance)
- **Objective:** As a custodian or Administrator, I want to see derived individual custody, central treasury, pending transfers, and campaign total cash to reconcile physical cash with records.
- **Business Value:** Surfaces discrepancies immediately before season closure.
- **Independent Test:** Compare derived custody total against sum of opening + cash donations − expenses − settlements across all custodians.
- **Acceptance Criteria:**
  - *Given* recorded cash donations, transfers, expenses, and settlements, *When* custody view opens, *Then* `Central Treasury + Sum(Member Custody) + Pending Transfers == Campaign Total Cash`.
- **Refs:** `FR-023`, `FR-028`, `BR-013` | **Deps:** `US-006`, `US-009`, `US-014`.

### `MOD-06` — Beneficiaries & Documents

#### `US-016` — Register Permanent Beneficiary Profile (Non-Unique Phone, Duplicate Warning)
- **Priority:** P0 | **Role:** Team Member / Supervisor / Administrator
- **Objective:** As a Team Member, I want to register a beneficiary permanently with name, nickname, phone, phone owner, address, referral, family info, and optional national ID number while catching potential duplicates.
- **Business Value:** Reuses profiles across campaigns while preserving households that share phones.
- **Independent Test:** Register two different family members with the same phone number (allowed); then enter a matching national ID (blocked) and a similar name (warned, not auto-merged).
- **Acceptance Criteria:**
  - *Given* two distinct beneficiaries sharing one phone number, *When* saved, *Then* both records are accepted.
  - *Given* a duplicate national ID number (even using Arabic-Indic digits), *When* saved, *Then* submission is blocked with a clear Arabic error.
  - *Given* a likely name/address match without identical ID, *When* entered, *Then* a duplicate warning appears without auto-merging.
- **Refs:** `FR-029`, `FR-030`, `FR-031`, `BR-024`, `NFR-002` | **Deps:** `US-001`.

#### `US-017` — Upload Optional Front/Back National ID Images (Mobile Camera or File)
- **Priority:** P1 | **Role:** Authorized Uploader (`OQ-05`)
- **Objective:** As an authorized member, I want to optionally attach or replace front and back national ID images from my phone camera or gallery during or after registration.
- **Business Value:** Supports verification when operationally necessary without blocking fast initial registration.
- **Independent Test:** Register a beneficiary with zero ID images (succeeds); later upload front & back images and verify list view masks the ID number.
- **Acceptance Criteria:**
  - *Given* initial beneficiary registration without ID images, *When* saved, *Then* registration succeeds.
  - *Given* an authorized uploader captures/uploads a valid front or back image, *When* saved, *Then* it is stored privately, logged in the audit trail, and never exposes a permanent public link.
- **Refs:** `FR-033`, `FR-034`, `BR-025`, `NFR-006` | **Deps:** `US-002`, `US-016`.

#### `US-018` — Authorized Viewing & Audit Logging of Sensitive ID Images
- **Priority:** P0 | **Role:** Administrator / Explicitly Authorized Supervisor
- **Objective:** As an authorized Administrator or explicitly authorized Supervisor, I want to view private national ID images via temporary authorized access while every view is logged.
- **Business Value:** Protects highly sensitive identity documents from unauthorized exposure.
- **Independent Test:** View an ID image as an authorized Admin (succeeds, logged) and try as a Team Member or unauthorized Supervisor (blocked, logged/denied).
- **Acceptance Criteria:**
  - *Given* an authorized viewer opens an ID image, *When* loaded, *Then* access uses a short-lived authorized link and creates an immutable audit log record without storing raw image bytes in the log.
  - *Given* any standard list view, report, or Excel export, *When* rendered, *Then* national ID numbers are masked and ID images are completely excluded.
- **Refs:** `FR-005`, `FR-034`, `FR-035`, `FR-054`, `BR-025`, `NFR-006` | **Deps:** `US-017`.

#### `US-019` — View Cross-Campaign Participation & Aid History
- **Priority:** P1 | **Role:** Authorized Member / Supervisor / Administrator
- **Objective:** As an authorized user, I want to see a beneficiary's previous campaign participation and deliveries separated from the permanent profile.
- **Business Value:** Improves fairness and coordination across Ramadan and future campaigns.
- **Independent Test:** Deliver bags in Campaign 1 and open the same profile in Campaign 2; verify past aid shows under Campaign 1 only.
- **Acceptance Criteria:**
  - *Given* a beneficiary aided in Campaign 1, *When* opened in Campaign 2 by an authorized user, *Then* profile details are shared while Campaign 1 aid remains distinctly tagged to Campaign 1 *(respecting campaign-level permissions)*.
- **Refs:** `FR-029`, `FR-032`, `BR-001`, `BR-024` | **Deps:** `US-016`, `US-023`.

### `MOD-07` — Bag Requests

#### `US-020` — Submit Quantity-First Bag Request
- **Priority:** P0 | **Role:** Team Member / Supervisor
- **Objective:** As a Team Member, I want to request a specific number of food bags for my area/team without having to list every beneficiary name upfront.
- **Business Value:** Matches real field workflow and speeds up campaign planning.
- **Independent Test:** Submit a request for `25` bags with zero named beneficiaries; confirm it saves cleanly with status `Pending`.
- **Acceptance Criteria:**
  - *Given* an active campaign, *When* a member requests `25` bags without beneficiary names, *Then* the request saves cleanly with optional named allocations left empty and remaining quantity tracked.
- **Refs:** `FR-036`, `BR-014`, `BR-020` | **Deps:** `US-003`.

#### `US-021` — Approve & Partially Fulfill Bag Requests
- **Priority:** P0 | **Role:** Supervisor / Administrator
- **Objective:** As a Supervisor, I want to approve all or part of a bag request and monitor how many bags remain unfulfilled.
- **Business Value:** Allocates scarce prepared bags fairly while preserving visibility of unmet demand.
- **Independent Test:** Approve `20` of `25` requested bags, hand over `12`; verify remaining approved unfulfilled is `8` and prepared/distributed counts are unaffected by approval alone.
- **Acceptance Criteria:**
  - *Given* a request for `25` bags, *When* `20` are approved, *Then* prepared and distributed bag totals remain unchanged and remaining approved quantity is `20`.
- **Refs:** `FR-037`, `FR-038`, `BR-014`, `BR-020` | **Deps:** `US-020`.

### `MOD-08` — Bag Preparation & Distribution

#### `US-022` — Record Prepared Bag Batches & Handover to Member Custody
- **Priority:** P0 | **Role:** Supervisor / Administrator / Authorized Team Member
- **Objective:** As a coordinator, I want to record prepared bags separately from handing them over to a team member's bag custody.
- **Business Value:** Prevents mistaking packed or handed-over bags for delivered aid.
- **Independent Test:** Prepare `100` bags, hand over `30` to Member A; verify available is `70`, Member A bag custody is `30`, and finally distributed is `0`.
- **Acceptance Criteria:**
  - *Given* `100` prepared bags, *When* `30` are handed to Member A, *Then* available = `70`, Member A custody = `30`, and final distributed = `0`.
- **Refs:** `FR-039`, `FR-040`, `BR-015`, `BR-016`, `BR-023` | **Deps:** `US-003`, `US-021`.

#### `US-023` — Record Named Final Distribution
- **Priority:** P0 | **Role:** Team Member / Supervisor / Administrator
- **Objective:** As a Team Member holding bag custody, I want to record final delivery of bags to named registered beneficiaries while preventing accidental duplicate deliveries.
- **Business Value:** Produces verified recipient accountability and accurate delivery progress.
- **Independent Test:** Deliver `1` bag to Beneficiary X from Member A's custody of `30`; verify custody becomes `29`, named distributed becomes `1`, and retrying the exact same submission is blocked.
- **Acceptance Criteria:**
  - *Given* Member A holds `30` bags, *When* `1` bag is delivered to Beneficiary X, *Then* custody = `29`, named distributed = `1`, and unique beneficiaries served rises by `1`.
  - *Given* the same delivery is submitted twice rapidly, *When* processed, *Then* only one delivery record is created.
- **Refs:** `FR-041`, `FR-045`, `BR-016`, `BR-017`, `BR-019`, `NFR-009` | **Deps:** `US-016`, `US-022`.

#### `US-024` — Record Unnamed Aggregate Distribution (Zero Double Counting)
- **Priority:** P0 | **Role:** Team Member / Supervisor / Administrator
- **Objective:** As a Team Member distributing to walk-up families without individual registration, I want to record aggregate distributed quantities cleanly separated from named deliveries.
- **Business Value:** Reflects field reality while keeping counts honest and auditable.
- **Independent Test:** Record `10` unnamed bags delivered from Member A's custody; verify custody decreases by `10`, unnamed distributed = `10`, and unique registered beneficiary count does **not** increase by `10`.
- **Acceptance Criteria:**
  - *Given* Member A holds `29` bags, *When* `10` unnamed bags are recorded as distributed, *Then* custody = `19`, unnamed distributed = `10`, total distributed rises by `10`, and registered beneficiary count is unchanged.
  - *Given* named records are later linked to `4` of those `10` unnamed bags *(rules pending `OQ-21`)*, *When* reconciled, *Then* total distributed remains unchanged (`+0` net increase).
- **Refs:** `FR-042`, `FR-043`, `BR-017`, `BR-018`, `BR-019` | **Deps:** `US-022`.

#### `US-025` — Record Partial Distribution, Returns & Damaged/Lost Bags
- **Priority:** P0 | **Role:** Team Member / Supervisor / Administrator
- **Objective:** As a Team Member returning from distribution, I want to return undistributed bags to available stock and record any damaged/lost bags separately from deliveries.
- **Business Value:** Ensures every prepared bag is fully accounted for.
- **Independent Test:** From `19` bags in custody, return `17` and report `2` damaged; verify custody = `0`, available increases by `17`, damaged increases by `2`, and final distributed is unchanged.
- **Acceptance Criteria:**
  - *Given* `19` bags in custody, *When* `17` are returned and `2` are marked damaged, *Then* custody = `0`, available rises by `17`, damaged = `2`, distributed is unchanged, and the conservation equation holds (`BR-023`).
- **Refs:** `FR-044`, `FR-045`, `BR-020`, `BR-021`, `BR-022`, `BR-023` | **Deps:** `US-022`, `US-023`.

### `MOD-09` — Dashboard & Reports

#### `US-026` — View Real-Time Financial & Operational Dashboards
- **Priority:** P1 | **Role:** Administrator / Supervisor *(scoped view for Team Member per `OQ-22`)*
- **Objective:** As a campaign coordinator, I want one dashboard showing derived financial KPIs and operational bag progress so I never have to tally spreadsheets manually.
- **Business Value:** Gives immediate, trustworthy visibility into cash, custody, obligations, and delivery progress.
- **Independent Test:** Compare every KPI on both dashboards against the raw list of recorded campaign transactions.
- **Acceptance Criteria:**
  - *Given* live campaign records, *When* dashboards load, *Then* all financial KPIs (`donations`, `expenses`, `cash balance`, `treasury`, `individual custody`, `pending transfers`, `outstanding reimbursements`, `reviewed/unreviewed expenses`) and operational KPIs (`requested`, `approved`, `prepared`, `available`, `member-held`, `distributed named/unnamed`, `remaining`, `returned`, `damaged`, `unique beneficiaries`, `progress`) match underlying records exactly with zero editable totals.
- **Refs:** `FR-046`, `FR-047`, `FR-049`, `BR-013`, `BR-019` | **Deps:** `US-006`, `US-009`, `US-014`, `US-022`, `US-024`.

#### `US-027` — Generate 11 Derived Campaign & Historical Reports
- **Priority:** P1 | **Role:** Administrator / Supervisor *(scoped per `OQ-22`)*
- **Objective:** As a coordinator, I want to generate accurate financial, custody, transfer, reimbursement, beneficiary, request, distribution, and historical campaign reports.
- **Business Value:** Replaces manual Excel summaries with transparent, reproducible reporting.
- **Independent Test:** Generate each of the 11 reports for a test campaign and verify ID images are absent and national ID numbers are masked.
- **Acceptance Criteria:**
  - *Given* recorded campaign data, *When* any of the 11 reports runs, *Then* totals derive directly from records, timestamps display in `Africa/Cairo`, money displays in `EGP`, ID numbers are masked, and ID images are excluded.
- **Refs:** `FR-048`, `FR-049`, `BR-025`, `NFR-001`, `NFR-002` | **Deps:** `US-026`.

### `MOD-10` — Excel Import & Export

#### `US-028` — Stage, Validate & Reconcile Historical Excel Imports
- **Priority:** P1 | **Role:** Administrator *(or authorized importer per `OQ-22`)*
- **Objective:** As an Administrator migrating legacy sheets, I want to map columns, preview rows, exclude summary rows, detect duplicates, review blank statuses, and reconcile totals before confirming import.
- **Business Value:** Safely transitions **جروب الخير** from Excel without corrupting live balances or duplicating records.
- **Independent Test:** Upload a sample legacy sheet containing 10 valid rows, 2 subtotal rows, 1 duplicate row, and 1 blank delivery status; verify subtotals are excluded, duplicate is flagged, blank status is not treated as confirmed non-delivery, and nothing enters live records until confirmed.
- **Acceptance Criteria:**
  - *Given* an uploaded historical spreadsheet, *When* staged, *Then* column mapping, preview, validation errors, duplicate warnings, summary-row exclusions, and reconciliation totals appear before confirmation.
  - *Given* blank historical delivery statuses, *When* previewed, *Then* they are flagged as unconfirmed/unknown — never as confirmed non-delivery.
- **Refs:** `FR-050`, `FR-051`, `BR-026` | **Deps:** `US-003`, `US-004`.

#### `US-029` — Prevent Duplicate Imports & Record Import History
- **Priority:** P1 | **Role:** Administrator
- **Objective:** As an Administrator, I want re-uploading an already-imported Excel file to be detected and prevented, with a full import history log preserved.
- **Business Value:** Eliminates accidental double-loading of historical campaigns.
- **Independent Test:** Confirm an import batch, then upload the same file again; verify the system warns/blocks duplicate import and displays the prior import log.
- **Acceptance Criteria:**
  - *Given* a confirmed import batch, *When* the same batch is submitted again, *Then* duplicate insertion is blocked and the original import history (file ref, counts, totals, actor, timestamp) remains inspectable.
- **Refs:** `FR-051`, `FR-053`, `BR-026`, `NFR-009` | **Deps:** `US-028`.

#### `US-030` — Export Permission-Scoped Excel & Printable Reports
- **Priority:** P1 | **Role:** Administrator / Authorized Supervisor *(pending `OQ-22`)*
- **Objective:** As an authorized user, I want to export reports to RTL-friendly Excel and printable formats without leaking sensitive national ID documents.
- **Business Value:** Supports community transparency and offline meetings safely.
- **Independent Test:** Export the Beneficiaries Report as Excel and printable view; verify RTL formatting, masked IDs, no ID images, and blocked export for unauthorized roles.
- **Acceptance Criteria:**
  - *Given* a user with export permission, *When* exporting any report, *Then* the output matches live derived data, uses `EGP` and `Africa/Cairo`, masks national IDs, and excludes all ID images.
  - *Given* a user without export permission, *When* attempting export, *Then* access is denied.
- **Refs:** `FR-052`, `BR-025`, `NFR-001` | **Deps:** `US-027`.

### Added Phase 02 Clarification Stories (`OQ-21`, `OQ-24`)

#### `US-031` — Record Mixed-Payment Expense (Manual Split: Campaign + Personal Funds)
- **Priority:** P0 | **Role:** Team Member / Supervisor / Administrator
- **Objective:** As a member buying supplies costing more than my available campaign custody, I want to explicitly split the expense between campaign funds and personal funds so both cash deduction and reimbursement owed stay accurate.
- **Business Value:** Prevents negative custody balances and accidental unapproved reimbursement liabilities.
- **Independent Test:** With `EGP 1,000.00` available custody, attempt a `EGP 1,500.00` campaign-funded purchase (blocked), then manually confirm `EGP 1,000.00` campaign + `EGP 500.00` personal.
- **Acceptance Criteria:**
  - *Given* `EGP 1,000.00` available custody, *When* a user attempts to record `EGP 1,500.00` purely from campaign funds, *Then* submission is blocked with a clear Arabic error (`OQ-24`).
  - *Given* the user explicitly confirms `EGP 1,000.00` campaign + `EGP 500.00` personal, *When* saved, *Then* **one** `EGP 1,500.00` expense is recorded, custody drops by `EGP 1,000.00` (to `0.00`), and an `EGP 500.00` reimbursement obligation is created.
  - *Given* split components sum to `EGP 1,400.00` instead of `EGP 1,500.00`, *When* submitted, *Then* validation rejects the entry.
- **Refs:** `FR-017`, `FR-019`, `FR-055`, `BR-028`, `NFR-016` | **Deps:** `US-009`, `US-010`.

#### `US-032` — Reclassify Unnamed Distribution to Named Beneficiaries (Supervisor Review)
- **Priority:** P1 | **Role:** Team Member / Supervisor / Administrator
- **Objective:** As a team member or Supervisor, I want to later link part of an existing unnamed distribution to registered beneficiaries under Supervisor review without increasing total distributed bags.
- **Business Value:** Improves recipient accountability retroactively while strictly preventing double counting.
- **Independent Test:** From `20` unnamed distributed bags, allocate `10` to named beneficiaries and approve as Supervisor; verify `10 named + 10 unnamed = 20 total`.
- **Acceptance Criteria:**
  - *Given* `20` unnamed bags distributed in a campaign, *When* `10` are allocated to registered beneficiaries and reviewed/approved by a Supervisor, *Then* balances become `10 named + 10 unnamed = 20 total` (not `30`).
  - *Given* a request to allocate `21` bags (exceeding remaining `20` unnamed), *When* submitted, *Then* validation blocks the allocation.
- **Refs:** `FR-042`, `FR-043`, `FR-045`, `BR-017`, `BR-018`, `BR-019` | **Deps:** `US-016`, `US-024`.

---

## 10. Business Workflows Reference (Scenarios A–K)

Full step-by-step state transitions, actors, preconditions, postconditions, invariants, and exception branches for all 11 required end-to-end scenarios are documented in [`workflows.md`](workflows.md):

- **A** — Cash Donation Recording & Custody Update
- **B** — Internal Financial Transfer & Recipient Confirmation
- **C** — Campaign-Funded Purchase & Later Review
- **D** — Personal Purchase, Reimbursement Obligation & Non-Duplicating Settlement
- **E** — Beneficiary Registration with Optional ID Images (Separated Upload/View)
- **F** — Quantity-First Bag Request (No Mandatory Names)
- **G** — Named Final Distribution to Registered Beneficiaries
- **H** — Unnamed Aggregate Distribution
- **I** — Partial Distribution, Returns & Damaged/Lost Bags
- **J** — Historical Excel Import, Duplicate Review & Reconciliation
- **K** — Campaign Closure Review & Archival *(unresolved closure preconditions flagged in `OQ-18`)*

---

## 11. Conceptual Domain Entities *(Non-Technical)*

No database tables, column types, or API schemas are defined here (deferred to `/speckit.plan`). Conceptually, MKMS tracks:

- **User / Team Member**, **Role Assignment**, **Campaign Membership**, **Sensitive Document Permission**
- **Campaign**, **Opening Balance Record**
- **Cash Custody Account** *(Central Treasury or Individual Member Custody)*
- **Donation** *(Cash vs. In-Kind)*, **Internal Financial Transfer**
- **Expense / Purchase**, **Expense Review Record**, **Reimbursement Obligation**, **Reimbursement Settlement**
- **Permanent Beneficiary Profile**, **Campaign Beneficiary Allocation**, **Beneficiary Identity Document** *(Front / Back metadata)*, **Sensitive Document Access Log**
- **Bag Request** *(with optional Beneficiary Allocations)*
- **Bag Preparation Batch**, **Bag Handover (Bag Custody)**, **Bag Distribution Record** *(Named vs. Unnamed)*, **Bag Return**, **Damaged/Lost Bag Record**
- **Historical Import Batch** *(with Source References & Reconciliation Summary)*
- **Correction / Adjustment Entry**, **Immutable Audit Log Entry**

---

## 12. Proposed Permission Matrix Reference

The proposed role-based & campaign-scoped functional matrix covering `Administrator`, `Supervisor`, and `Team Member` (including uncertain permissions marked for clarification under `OQ-22`) is maintained in [`permission-matrix.md`](permission-matrix.md).

---

## 13. Measurable Acceptance Criteria for Invariants (`AC-001`–`AC-029`)

> **Verification Note:** `AC-001`–`AC-029` are **specification acceptance examples**, **not** executed application runtime tests.

### Financial Invariant Acceptance Criteria
- **`AC-001`** (`BR-002`, `NFR-016`): Recording a `1,000.00 EGP` cash donation increases campaign cash and the named actual custodian's balance by exactly `1,000.00 EGP`, leaving collector/recorder distinct from custodian if different users.
- **`AC-002`** (`BR-003`, `BR-030`): Recording an in-kind donation (any item/quantity/optional estimated value) changes campaign cash balance and all cash custody balances by exactly `0.00 EGP`; optional batch link blocks duplicate consumption.
- **`AC-003`** (`BR-004`): Recording a verified opening balance of `X.XX EGP` sets/increases campaign cash and actual custodian balance by `X.XX EGP` while increasing total **Cash Donations** by exactly `0.00 EGP`.
- **`AC-004`** (`BR-005`): Initiating and confirming an internal transfer of `T.XX EGP` changes total campaign revenue by `0.00 EGP`, total campaign expenses by `0.00 EGP`, and total campaign cash (including pending) by `0.00 EGP`.
- **`AC-005`** (`BR-006`): While transfer `T.XX EGP` is `Pending Confirmation`, sender's *available* balance decreases by `T.XX EGP` and recipient's *available* balance increases by `0.00 EGP`; the sum `Available Balances + Reserved/Pending Transfers == Campaign Total Cash`.
- **`AC-006`** (`BR-007`): Any second attempt to confirm an already-confirmed transfer — or any confirmation attempt by a user other than the recipient / authorized recipient-account custodian — is rejected with zero balance change.
- **`AC-007`** (`BR-009`): Recording a personal-fund purchase of `E.XX EGP` increases total campaign expenses by `E.XX EGP`, increases the payer's outstanding reimbursement balance by `E.XX EGP`, and changes campaign cash balances by `0.00 EGP`.
- **`AC-008`** (`BR-010`): Settling `S.XX EGP` of a **reviewed** outstanding reimbursement reduces the paying custody account by `S.XX EGP`, reduces outstanding reimbursement by `S.XX EGP`, and increases total campaign expenses by exactly `0.00 EGP`.
- **`AC-009`** (`BR-011`, `BR-027`): Newly recorded expenses appear immediately in campaign expenses and custody deductions with status `Pending Review`; supervisor review records reviewer identity and timestamp without mutating the original expense amount.
- **`AC-010`** (`BR-012`): Attempting to silently delete a confirmed financial entry is disallowed; applying a correction creates a linked adjustment preserving original values, new values, reason, actor, and timestamp.

### Operational Invariant Acceptance Criteria
- **`AC-011`** (`BR-014`): Submitting or approving a request for `R` bags increases `Prepared`, `Available`, and `Distributed` bag totals by exactly `0`.
- **`AC-012`** (`BR-015`): Recording `P` prepared bags increases `Prepared` and `Available` by `P`, while increasing `Member Bag Custody` and `Final Distributed` by exactly `0`.
- **`AC-013`** (`BR-016`): Handing over `H` bags to a team member decreases `Available` by `H`, increases that member's `Bag Custody` by `H`, and increases `Final Distributed` by exactly `0`.
- **`AC-014`** (`BR-017`, `BR-018`): Recording `N` named and `U` unnamed deliveries yields `Total Distributed == N + U`. Later linking `L` (`L <= U`) unnamed bags to named beneficiaries (after Supervisor review) changes `Total Distributed` by exactly `0` (`Unnamed: U - L`, `Named: N + L`).
- **`AC-015`** (`BR-019`): Dashboard/report widgets display `Total Bags Distributed` and `Unique Registered Beneficiaries` as distinct labeled metrics; `2` bags delivered to `1` beneficiary yields `2` bags and `1` unique beneficiary.
- **`AC-016`** (`BR-020`): Partially approving, handing over, or delivering fewer than requested displays exact remaining quantities (`Requested - Handed Over` or `Approved - Handed Over`) without closing the record prematurely.
- **`AC-017`** (`BR-021`, `BR-022`, `BR-023`): Recording `Ret` confirmed returned bags moves `Ret` from member custody back to `Available` (`Distributed` change `= 0`). Recording `D` confirmed damaged/lost bags reduces custody/available by `D` (`Distributed` change `= 0`). After every operation, `Prepared == Available + Sum(Member Custody) + Final Distributed + Damaged/Lost`.

### Privacy, Import & Quality Acceptance Criteria
- **`AC-018`** (`BR-024`, `BR-025`): List views mask national ID numbers; standard reports and Excel exports contain zero ID images; viewing an ID image by an unauthorized user is blocked; viewing by an authorized user creates an immutable access audit log entry with zero raw image data inside the log.
- **`AC-019`** (`BR-026`): Staging a spreadsheet with subtotal rows, a duplicate entry, and blank delivery status excludes subtotals from transaction preview, flags the duplicate, leaves blank status as `غير محدد` (unknown — never confirmed non-delivery), and blocks confirmed re-import of the same batch.
- **`AC-020`** (`NFR-002`, `NFR-004`, `NFR-009`): Editable numeric fields start empty (not `0`); Arabic-Indic numerals (`١٢٥٠`) normalize identically to `1250`; rapid double-submission creates at most `1` operational record.

### Phase 02 Numerical & Edge Acceptance Examples (`AC-021`–`AC-029`)
- **`AC-021`** (*End-to-End Financial Scenario — `OQ-15`, `OQ-16`, `OQ-26`*):
  - *Given* a campaign starting at `0.00 EGP`, *When* recording: `10,000.00 EGP` cash donations → `3,000.00 EGP` confirmed internal transfer → `2,000.00 EGP` campaign-funded expense → `500.00 EGP` personal-funded expense (reviewed) → `500.00 EGP` reimbursement settlement, *Then* **Final Campaign Cash = `7,500.00 EGP`**, **Total Expenses = `2,500.00 EGP`**, **Outstanding Reimbursement = `0.00 EGP`**, and the `3,000.00 EGP` transfer contributes **`0.00 EGP`** to revenue, expense, or total campaign cash.
- **`AC-022`** (*Mixed-Payment Split — `OQ-24`*):
  - *Given* Member A holds `1,000.00 EGP` available custody and purchases supplies for `1,500.00 EGP`, *When* attempting to record `1,500.00 EGP` as campaign-funded, *Then* the system **blocks** it. *When* Member A explicitly splits `1,000.00 EGP` campaign-funded + `500.00 EGP` personal-funded, *Then* **one** `1,500.00 EGP` expense is recorded, custody drops by `1,000.00 EGP` (to `0.00 EGP`), and an `EGP 500.00` reimbursement obligation is created.
- **`AC-023`** (*Unnamed-to-Named Reclassification — `OQ-21`*):
  - *Given* `20` bags distributed unnamed, *When* `10` are later linked to registered beneficiaries and approved by a Supervisor, *Then* distribution totals read **`10` named + `10` unnamed = `20` total** (never `30`), and unique registered beneficiaries reflect only the newly linked distinct recipients.
- **`AC-024`** (*Partial & Multi-Expense Reimbursement — `OQ-16`*):
  - *Given* two reviewed personal-fund expenses (`500.00 EGP` + `300.00 EGP` = `800.00 EGP` owed), *When* attempting settlement before review, *Then* blocked. *When* settling `300.00 EGP` partially against the first expense, *Then* outstanding becomes `200.00 EGP` + `300.00 EGP` = `500.00 EGP`. *When* attempting to pay `600.00 EGP` (> `500.00 EGP` owed), *Then* blocked for overpayment. *When* settling the remaining `500.00 EGP` in one payment across both reviewed expenses, *Then* both become `Settled` (`0.00 EGP` outstanding) and total expenses stay `800.00 EGP`.
- **`AC-025`** (*Pending Transfer Reservation, Cancel/Reject & Disputed Handover — `OQ-15`*):
  - *Given* Sender has `1,000.00 EGP` and initiates `400.00 EGP` transfer to Recipient, *Then* Sender available = `600.00 EGP`, Reserved/Pending = `400.00 EGP`, Recipient available gain = `0.00 EGP`, campaign total = `1,000.00 EGP`. *When* Sender attempts to spend `700.00 EGP` or Recipient attempts to spend the `400.00 EGP`, *Then* both are blocked. *When* Sender cancels (no physical handover), *Then* `400.00 EGP` returns to Sender available. *When* Recipient rejects claiming cash was not received while Sender marks physical handover occurred, *Then* transfer is **flagged for reconciliation** and funds are **not** silently released.
- **`AC-026`** (*Self-Review Denial & Disputed Expense — `OQ-17`*):
  - *Given* Supervisor S records an expense of `200.00 EGP`, *When* Supervisor S attempts to approve/review it, *Then* system **denies** self-review and routes it to another authorized Supervisor/Admin. *When* another Supervisor marks an expense `Disputed` with a reason, *Then* the original `200.00 EGP` expense and actual cash deduction remain intact and un-erased alongside the objection history.
- **`AC-027`** (*Return Confirmation & Pending/Confirmed Bag Movements — `OQ-20`*):
  - *Given* Member holds `5` bags and records `3` returned and `1` damaged, *Then* pending movements do **not** increment `Available` stock or `Confirmed Damaged` until the receiving custodian confirms the `3` returned bags and a Supervisor/Admin reviews the `1` damaged bag; neither count enters `Final Distributed`.
- **`AC-028`** (*Blank Imported Delivery Status & Multi-Field Duplicates — `OQ-23`*):
  - *Given* a legacy Excel sheet with a blank delivery status cell and a row matching another row on date + amount + donor/beneficiary, *When* previewed, *Then* the blank delivery status displays **`غير محدد`** (unknown — never undelivered), summary rows are excluded, and the multi-field duplicate is flagged for reviewer action prior to import.
- **`AC-029`** (*Shared Phone Numbers & Restricted ID Access — `OQ-19`, `OQ-22`*):
  - *Given* two distinct family members sharing phone `01000000001`, *When* both register, *Then* both succeed. *Given* a Team Member uploads a beneficiary's ID image, *When* the same Team Member attempts to view that stored ID image, *Then* viewing is **denied** while an Admin or explicitly authorized Supervisor can view it (audit-logged).

---

## 14. Edge Cases (`EC-001`–`EC-020`)

- **`EC-001`**: A member records a donation collected by someone else and handed directly to the Central Treasury (`collector != recorder != custodian`).
- **`EC-002`**: A member initiates a cash transfer while offline/slow network and taps "Submit" twice — must create only one pending transfer.
- **`EC-003`**: A transfer recipient leaves the team (deactivated) while a transfer to them is still `Pending Confirmation` *(resolution linked to `OQ-27`)*.
- **`EC-004`**: A member attempts to record a campaign-funded expense larger than their available custody balance — blocked; must use explicit manual split (`OQ-24`).
- **`EC-005`**: A member pays part of a purchase with campaign custody and part with personal funds — handled as one expense with explicit manual payment split (`OQ-24`, `FR-055`).
- **`EC-006`**: A supervisor attempts to review an expense they personally recorded — denied and routed to another authorized Supervisor/Admin (`OQ-17`, `BR-027`).
- **`EC-007`**: Two different beneficiaries in the same household share the exact same mobile phone number (must be allowed with clear `phone_owner`).
- **`EC-008`**: Beneficiary national ID entered with Arabic-Indic digits matches an existing record stored with Western digits (must be detected as duplicate and rejected).
- **`EC-009`**: Beneficiary uploads front ID image only (back missing) or replaces a blurry image later (must remain optional/allowed with replacement history).
- **`EC-010`**: A team member receives 10 bags, distributes 7 (4 named + 3 unnamed), loses 1 (reviewed), and returns 2 (confirmed) — final custody must be `0`.
- **`EC-011`**: A named beneficiary is mistakenly recorded as delivered twice in the same campaign — duplicate check warns/blocks unless explicitly authorized additional delivery.
- **`EC-012`**: An unnamed distribution of 10 bags is later documented with 12 names (exceeds original remaining unnamed count — blocked per `OQ-21`).
- **`EC-013`**: Legacy Excel file contains Arabic headers, mixed Arabic/English digits, merged cells, and footer "الإجمالي" (Total) rows.
- **`EC-014`**: Historical Excel import includes donations that overlap with a manually entered opening balance *(must flag reconciliation warning per `OQ-09`)*.
- **`EC-015`**: Campaign ends with remaining cash and prepared bags to carry forward into next season's campaign *(surplus disposition required per `OQ-18`; carryover mechanics pending `OQ-30`)*.
- **`EC-016`**: A user's campaign assignment or ID-view permission is revoked while they have an open browser session — next action/view must be denied immediately.
- **`EC-017`**: Sender asserts physical cash was handed over while recipient rejects the pending transfer — transfer is flagged for reconciliation without silently releasing funds (`OQ-15`, `OQ-27`).
- **`EC-018`**: Attempt to settle an unreviewed personal-fund expense or overpay across a multi-expense settlement payment — blocked (`OQ-16`, `OQ-28`).
- **`EC-019`**: Attempt to link the same in-kind donation quantity to two different bag preparation batches — duplicate consumption prevented (`OQ-25`, `OQ-35`).
- **`EC-020`**: Attempt to close a campaign with surplus cash without documenting and authorizing its disposition — blocked (`OQ-18`, `OQ-30`).

---

## 15. Success Criteria (`SC-001`–`SC-010`)

- **`SC-001`**: **100%** of campaign financial balances, custody totals, and bag counts derive from recorded transactions with zero manually editable totals.
- **`SC-002`**: **0** discrepancies between `Central Treasury + Sum(Individual Custody) + Pending Transfers` and `Opening Balance + Cash Donations − Expenses − Reimbursement Settlements` across all test scenarios.
- **`SC-003`**: **0** occurrences of internal transfers inflating revenue/expense, in-kind donations inflating cash, or reimbursement settlements duplicating expenses.
- **`SC-004`**: **100%** of prepared bags reconcile continuously via the conservation equation (`BR-023`).
- **`SC-005`**: **0** unauthorized views of national ID images, **0** ID images present in standard reports/exports, and **100%** audit logging coverage for sensitive document access.
- **`SC-006`**: **0** real beneficiary records or national ID images used in development/testing, and **0** beneficiary/ID data sent to generative AI services.
- **`SC-007`**: Field members can complete common mobile actions (record donation, record expense, submit bag request, log delivery) with minimal mandatory fields and zero pre-filled `0` numeric inputs.
- **`SC-008`**: **100%** of imported historical Excel batches pass staging, validation, summary-row exclusion, duplicate check, and reconciliation confirmation before entering live records.
- **`SC-009`**: Every confirmed financial, review, transfer, delivery, and correction event preserves full actor, timestamp, and reason history.
- **`SC-010`**: All Constitution principles (`P01`–`P15`) and approved Phase 00 decisions (`DEC-001`–`DEC-022`) trace cleanly to requirements and acceptance criteria (verified in [`traceability-matrix.md`](traceability-matrix.md)).

---

## 16. Dependencies, Assumptions & Constraints

### Dependencies
- Owner review and approval of Phase 03 checklist ([`checklists/requirements.md`](checklists/requirements.md)) including the `UX-01` amendment prior to authorizing `/speckit.plan`.
- Evaluation and owner approval of the final technology stack during `/speckit.plan` (`OQ-14` / `DEC-006`).
- Phase 04 (`/speckit.plan`) **must include a dedicated UX/UI Architecture section** covering Information Architecture, Sitemap, User Flows, Screen Objectives, Primary Actions, Navigation Structure, Design System, Low-fidelity Wireframes, Responsive Behavior, and Usability Acceptance Criteria *(not executed yet)*.
- Owner provision of official logo asset (`OQ-13`, non-blocking due to interim text logo).
- **Mandatory Pre-Production Blocker:** Owner approval of national ID retention & deletion policy (`OQ-06`) before production deployment.
- Availability of sample anonymized/synthetic historical Excel sheets from **جروب الخير** to validate column mapping and reconciliation rules during Plan/implementation (`OQ-08`, `OQ-34`).

### Assumptions
- Team members have modern smartphone browsers with intermittent-to-reliable mobile internet (full offline-first sync engine is **not** assumed for MVP).
- One central treasury exists per campaign by default, with capability to designate authorized treasury custodian(s) alongside individual member custody.
- All monetary values in MVP are denominated strictly in `EGP` using decimal arithmetic and `ROUND_HALF_UP` to 2 decimals (`OQ-26`, `OQ-36`).
- Standard Arabic Egypt naming conventions apply while allowing optional English name fields.
- Noncritical edge cases and technical details (exact normalization/fingerprint algorithms, UI layouts, DB schema) are deferred cleanly to feature specs and `/speckit.plan` (`SCOPE-01`).

### Constraints
- Strict adherence to approved Constitution `v1.1.0` (`P01`–`P16`, incl. `UX-01`) and `SCOPE-01` (keep MVP simple; no ERP/CRM/warehouse/dispute-management subsystem).
- No representation of **جروب الخير** as a legally registered charity, association, or foundation (`OQ-11`).
- No implementation, UI creation, wireframes/mockups, DB schema/migrations, API contracts, Supabase setup, dependency installation, or production services during Phase 03.
- Technology stack remains unapproved until `/speckit.plan`.

---

## 17. Open Questions & Traceability

- **Phase 02 Clarification Record (`OQ-15`–`OQ-36` — Closed & Approved):** [`clarifications.md`](clarifications.md)
- **Open Questions Register (Closed, Deferred & `OQ-06`/`OQ-13`/`OQ-14`):** [`docs/open-questions.md`](../../docs/open-questions.md)
- **Full Requirements Traceability Matrix:** [`traceability-matrix.md`](traceability-matrix.md)
- **UX/UI Principles Reference (`UX-01`):** [`docs/ux-ui-principles.md`](../../docs/ux-ui-principles.md)
- **Phase 03 Requirements Quality Checklist:** [`checklists/requirements.md`](checklists/requirements.md)
