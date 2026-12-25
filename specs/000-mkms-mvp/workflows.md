# End-to-End Business Workflows — Mokhtalat Kheir (`MKMS`)

> **Document Path:** `specs/000-mkms-mvp/workflows.md`  
> **Scope:** Required End-to-End Scenarios **A–K** (Updated with `OQ-15`–`OQ-26` and `DEC-052` Financial Workflows Refactoring)  
> **Last Updated:** `2026-12-25`  
> **Notation:** Functional states & actors only (no API/DB implementation details). Unapproved transitions are explicitly flagged rather than invented.

---

## Scenario A — Cash (and In-Kind) Donation Recording & Custody Update
- **Primary Actor:** Team Member / Supervisor / Administrator · **Modules:** `MOD-03`, `MOD-05`, `MOD-09`
- **Preconditions:** Active campaign; authenticated user assigned to campaign.
- **Main Flow:**
  1. User opens quick "Record Donation" action on mobile.
  2. Selects `Cash` donation, enters `EGP` amount (2 decimal places — `OQ-26`, empty input, accepts Arabic-Indic or Western digits), date, **collector** (defaults to authenticated user; selecting another collector requires campaign Admin), optional donor info (or `Anonymous`), and optional notes.
  3. System records **recorder** automatically as the signed-in user and enforces **`custodian = collector` (`member` custody)** on every new donation (`DEC-052`). Direct-to-treasury or mismatched-custodian donations are rejected server-side; moving cash to Central Treasury uses an internal transfer (`Scenario B`).
  4. Duplicate-submission guard blocks repeated taps/retries.
  5. Donation saves; derived **campaign cash** and **collector's member custody balance** increase immediately; audit log records entry (`collector_user_id`, `recorded_by`, `custodian_*`).
- **Alternative Flow — In-Kind Donation (`OQ-25`, `DEC-052`):**
  - Records item description, quantity, unit of measure, initial custodian set to collector, and optional **estimated value** (strictly separated from cash balances & cash donations). May optionally be linked to a bag preparation batch while preventing duplicate consumption (`OQ-35`).
- **Invariants Enforced:** `BR-001`, `BR-002`, `BR-003`, `BR-012`, `BR-013`, `BR-029`, `BR-030`.

---

## Scenario B — Internal Financial Transfer, Confirmation, Cancellation & Rejection (`OQ-15`)
- **Primary Actors:** Sender Custodian → Recipient / Authorized Treasury Custodian · **Modules:** `MOD-05`, `MOD-09`
- **Preconditions:** Active campaign; sender holds sufficient **available** (non-reserved) custody.
- **Main Flow:**
  1. Sender initiates transfer (recipient, `EGP` amount with 2 decimals, date, optional notes). Central Treasury outgoing transfers strictly require explicit `treasury_custodian` grant (`DEC-052`). Blocked if `amount > sender available balance` or identical source/target.
  2. Transfer enters **`Pending Confirmation`** (`بانتظار تأكيد الاستلام`, no automatic expiry).
  3. Amount is **reserved** against sender's available balance immediately; recipient **cannot** spend it until confirmation; campaign total cash (`Available + Reserved/Pending`) stays unchanged (`BR-005`, `BR-006`).
  4. Recipient member (or explicit `treasury_custodian` for Central Treasury — never Admin alone) confirms receipt → atomically transitions to **`Confirmed`** (`تم الاستلام`; confirmer identity + timestamp recorded); recipient available balance increases once.
- **Exception / Alternative Flows (`OQ-15`):**
  - *Duplicate Confirmation:* Rejected atomically (`BR-007`).
  - *Sender Cancellation:* Allowed **only while pending** and **only if funds have not been physically handed over** → transitions to **`Cancelled`** and releases reserved funds back to sender.
  - *Recipient Rejection:* Allowed while pending with recorded reason → if no physical handover is claimed, transitions to **`Rejected`** *(reserved funds released)*.
  - *Disputed Physical Handover (`OQ-27`):* Remains **reserved and unavailable for spending until an Administrator resolves the dispute**, recording reason and outcome while preserving original history (no separate dispute-management module).
  - *Confirmed Transfer Error:* Cannot be cancelled; requires an **Administrator-only** documented reversal (`BR-012`, `BR-033`, `OQ-33`).
- **Allowed Transitions:** `Pending Confirmation` → `Confirmed` | `Cancelled` *(no physical handover)* | `Rejected` | `Disputed / Reserved` → *(Admin resolution)*. *(No auto-expiry; no transition from `Confirmed` back to `Cancelled`.)*

---

## Scenario C — Campaign-Funded Purchase & Record-First Review (`OQ-17`, `OQ-24`, `OQ-26`)
- **Primary Actors:** Purchasing Member → Another Authorized Supervisor/Admin · **Modules:** `MOD-04`, `MOD-05`, `MOD-09`
- **Main Flow:**
  1. Member immediately logs expense: category, description, `EGP` amount (2 decimals), purchase date, purchaser, payment source (`Central Treasury` or `Member Custody`), optional qty/unit price/supplier/notes, and **optional** receipt/invoice (missing receipt never blocks ordinary recording).
  2. Blocked if campaign-funded amount exceeds **available recorded custody** (`OQ-24`).
  3. Expense saves in **`Pending Review`**; source cash decreases and total campaign expenses increase immediately.
  4. A **different** authorized Supervisor or Administrator reviews the expense (**self-review strictly denied for all roles** — `BR-027`), marking **`Reviewed`** or **`Disputed`** with reviewer identity, timestamp, and reason/notes.
- **Disputed Expense Rule (`OQ-17`, `OQ-29`):** States are **`Pending Review` → `Reviewed` | `Disputed` → `Resolved`**. Administrators resolve disputes while preserving original expense records, actual cash movements, objection reasons, actors, timestamps, and history. Never erases expense or restores cash automatically.

---

## Scenario D — Personal-Fund & Mixed-Payment Purchase (`دفع مختلط`) + Non-Duplicating Reimbursement (`رد المستحقات`) (`OQ-16`, `OQ-24`, `OQ-26`, `DEC-052`)
- **Primary Actors:** Paying Member (`العضو صاحب المستحقات`) → Reviewing Supervisor/Admin → Authorized Settling Custodian · **Modules:** `MOD-04`, `MOD-05`, `MOD-09`
- **Path D1 — Full Personal Purchase (`مالي الخاص`):** Member pays full amount from `Personal Funds` (custody fields hidden and cleared server-side) → **one** expense recorded, cash unchanged, equal reimbursement obligation (`رد المستحقات`) created.
- **Path D2 — Explicit Mixed-Payment (`دفع مختلط` — `OQ-24`, `DEC-052`):**
  - Example: `EGP 1,500.00` purchase with `EGP 1,000.00` available custody. Attempting `1,500.00` campaign-funded is **blocked**. User explicitly confirms **`EGP 1,000.00` campaign-funded + `EGP 500.00` personal-funded** (both portions strictly **`> 0`**; never auto-created!). System validates `Campaign + Personal == Total` and `Campaign ≤ Available Custody`, records **one** `EGP 1,500.00` expense, deducts `EGP 1,000.00` from custody, and creates an `EGP 500.00` obligation (`رد المستحقات`).
- **Settlement Flow (`OQ-16`, `OQ-28`, `DEC-052`):**
  1. Settlement is allowed **only after expense review** (`Reviewed`).
  2. Authorized custodian pays from **Central Treasury** (strictly requires explicit `treasury_custodian` grant — Admin alone denied) or an **explicitly authorized member custody account** with sufficient available funds.
  3. Supports **partial**, **full**, and **multi-expense single-payment** settlements, allocating each payment to its specific expense(s) and tracking original, settled, and outstanding amounts (`المبلغ المستحق للعضو`) per expense.
  4. Blocks **overpayment** and **duplicate settlement**; Administrator alone corrects errors via documented reversal (no deletion). Campaign cash decreases and obligation decreases; total expenses **never** increase a second time (`BR-010`).

---

## Scenario E — Beneficiary Registration, Duplicate Review & Optional ID Images (`OQ-19`, `OQ-22`)
- **Primary Actors:** Team Member (Register + Upload) · Admin (Duplicate Merge + View) · Explicitly Authorized Supervisor (View) · **Modules:** `MOD-06`, `MOD-01`
- **Main Flow:**
  1. User registers **permanent beneficiary profile** (name, nickname, phone, phone owner, address, referral, family info, notes, optional national ID).
  2. Arabic/English digits normalized before matching. **Shared phone numbers allowed.** Exact normalized **national ID duplicate blocked**. Matching name/phone/address flagged for **manual Admin review**; **conflicting IDs or documents prevent automatic merge** (`OQ-31`). Authorized merge preserves aid/campaign history and document change history without keeping unnecessary sensitive copies.
  3. *Optional:* `A`, `S`, or `M` (provisional `OQ-22` baseline) captures/uploads **front** and/or **back** national ID images to private storage; upload action logged. Upload **never** grants view access.
  4. Viewing private ID images restricted strictly to **Admin** and **explicitly authorized Supervisor** (`M: No`) via short-lived authorized links; every view logged without raw image data inside logs.
- **Deferred Gate:** Retention & deletion workflow → **`OQ-06`** (mandatory before production; no real IDs in dev/test).

---

## Scenario F — Quantity-First Bag Request (No Mandatory Names)
- **Primary Actors:** Team Member → Supervisor/Admin · **Modules:** `MOD-07`
- **Main Flow:** Member requests bag quantity without mandatory names (`OQ-10`); Supervisor approves full or partial quantity; remaining unfulfilled quantity tracked continuously. Approval never increases `Prepared`, `Available`, or `Distributed` (`BR-014`).
- **State Lifecycle:** `Pending` → `Approved` | `Partially Approved` → `Partially Fulfilled` → `Fulfilled`.

---

## Scenario G — Named Final Distribution to Registered Beneficiaries
- **Primary Actors:** Coordinator (Handover) → Team Member (Delivery) · **Modules:** `MOD-08`, `MOD-06`
- **Main Flow:** Coordinator hands over prepared bags from `Available` stock to member's **Bag Custody** (distributed stays `0` — `BR-016`). Member delivers bags to registered beneficiary profiles with duplicate-delivery guard. `Named Distributed` and `Unique Registered Beneficiaries` update distinctly (`BR-019`).

---

## Scenario H — Unnamed Aggregate Distribution & Later Named Allocation (`OQ-21`)
- **Primary Actors:** Team Member → Reviewing Supervisor/Admin · **Modules:** `MOD-08`, `MOD-09`
- **Main Flow:**
  1. Member records aggregate unnamed distribution (e.g., **`20` bags**); custody drops by `20`, `Unnamed Distributed = 20`, unique registered beneficiary count unchanged.
  2. *Optional Later Linking (`OQ-21`):* User proposes allocating **`10`** bags from that specific unnamed distribution to registered beneficiaries.
  3. System enforces `linked_qty <= remaining_unnamed_qty` (`10 <= 20`), preserves campaign & source references, and routes to **Supervisor review**.
  4. Upon Supervisor approval: **`10` named + `10` unnamed = `20` total** (never `30`). Duplicate allocations prevented; corrections preserved.

---

## Scenario I — Partial Distribution, Returns, Damage & Loss (`OQ-20`)
- **Primary Actors:** Team Member (Record) · Receiving Custodian (Confirm Return) · Supervisor/Admin (Review Damage/Loss) · **Modules:** `MOD-08`
- **Example Trace (with Pending vs. Confirmed):**
  1. Member receives **`10`** bags (`Custody = 10`).
  2. Delivers **`4`** named + **`3`** unnamed (`Custody = 3`, `Distributed = 7`).
  3. Records **`1`** lost bag (**Pending Review** — not counted as confirmed loss or delivery yet) and **`2`** returned bags (**Pending Return Confirmation** — not yet back in `Available`).
  4. Supervisor/Admin reviews **`1`** lost bag → `Confirmed Damaged/Lost = 1`.
  5. Receiving custodian confirms **`2`** returned bags → `Available +2`, `Custody = 0`.
  6. Conservation check holds: `7 Distributed + 1 Confirmed Damaged/Lost + 2 Returned to Available = 10 Handed Over` (`BR-023`). **Disputed bag quantities (`OQ-32`) remain reserved from further allocation until Administrator review resolves the discrepancy.**

---

## Scenario J — Historical Excel Import, Multi-Field Duplicate Review & Reconciliation (`OQ-23`)
- **Primary Actor:** Administrator · **Modules:** `MOD-10`, `MOD-03`, `MOD-04`, `MOD-06`, `MOD-07`
- **Main Flow:**
  1. Upload spreadsheet into staging (no live data mutated).
  2. Map columns → exclude **summary/subtotal/total rows** → normalize digits & validate fields.
  3. Run **composite duplicate matching** (donations: date/amount/collector/ref; expenses: date/amount/description/member; beneficiaries: ID or name/phone/address; bag requests: campaign/member/date/qty) including overlapping imports; flag for review without silent merge/delete and preserve legitimate repeats (`OQ-34`; exact normalization/fingerprint deferred to Plan).
  4. Preserve **blank historical delivery statuses** as **`غير محدد`** (unknown — never confirmed non-delivery).
  5. Review preview & reconciliation totals (including overlap check against opening balances) → confirm atomic commit → store source refs & import history; block repeat imports.

---

## Scenario K — Campaign Closure Review, Surplus Disposition & Archival (`OQ-18`)
- **Primary Actor:** Administrator · **Modules:** `MOD-02`, `MOD-05`, `MOD-08`, `MOD-09`
- **Main Flow:**
  1. Administrator moves campaign to **`Closing / Under Review`**.
  2. Consolidated reconciliation displays: cash balances, treasury, individual custody, pending transfers, outstanding reimbursements, unreviewed/disputed expenses, remaining bags, and distribution totals.
  3. **Zero cash balance is NOT mandatory (`OQ-18`).**
  4. If any financial surplus exists, Administrator documents & authorizes disposition (`OQ-30`): either retain in the closed campaign (**not spendable**) or transfer via separate **carryover** record (not donation/expense) to another campaign subject to original donation-purpose restrictions.
  5. Campaign transitions to **`Closed`** → **`Archived`** (read-only historical access preserved). **Administrators alone may reopen a closed campaign with recorded reason and date.**
