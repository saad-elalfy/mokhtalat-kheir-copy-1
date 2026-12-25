# Open Questions Register — Mokhtalat Kheir (`MKMS`)

> **Status:** Active Register — **Phase 00–04 & `OQ-14` Approved (`2026-12-24`)**: Phase 05 Tasks drafted; **`OQ-06`** mandatory pre-prod gate remains open + `OQ-13` deferred / `OQ-12` provisional.  
> **Scope Control (`SCOPE-01`):** No new nonessential clarification questions.  
> **Last Updated:** 2026-12-24

---

## A. Closed / Resolved Phase 00 Decisions (Approved `2026-12-24`)

| ID | Topic | Approved Resolution | Decision Ref | Status |
| :--- | :--- | :--- | :--- | :--- |
| `OQ-01` | Central Treasury vs. Distributed Custody | Support both distributed custody and central treasury; distinguish collector, recorder, and actual custodian; transfers neutral. | `DEC-012` | **Closed — Approved** |
| `OQ-02` | Personal Purchases & Reimbursement | Allow personal-fund purchases; track expense, payer, obligation, settlements, and outstanding vs. settled; never duplicate expense. | `DEC-013` | **Closed — Approved** |
| `OQ-03` | Expense Approval | Record first, review later; preserve original entry, reviewer, timestamps, corrections & disputes; never silently delete. | `DEC-014` | **Closed — Approved** |
| `OQ-04` | Named vs. Unnamed Distribution | Support both named and aggregate unnamed distribution without double counting; never equate bags with unique beneficiaries. | `DEC-015` | **Closed — Approved** |
| `OQ-05` | National ID Access Permissions | Only authorized Admins and explicitly authorized Supervisors may view ID images; upload/view separated; private storage, temporary URLs, logs, masked IDs, excluded from standard exports/AI. | `DEC-016` | **Closed — Approved** |
| `OQ-07` | Transfer Confirmation Workflow | Recipient or authorized recipient-account custodian confirms; pending funds unavailable to both; prevent duplicate confirmation. | `DEC-018` | **Closed — Approved** |
| `OQ-08` | Historical Excel Reconciliation | Staged import after column mapping, preview, validation, duplicate detection, summary-row exclusion, reconciliation & confirmation; no auto-merge. | `DEC-019` | **Closed — Approved** |
| `OQ-09` | Opening Balances | Start at zero only when no prior custody exists; otherwise record verified opening balances distinguished from new donations. | `DEC-020` | **Closed — Approved w/ Condition** |
| `OQ-10` | Bag Requests & Allocations | Quantity-first requests without mandatory names; track requested/approved/prepared/handed-over/distributed/remaining; partial fulfillment. | `DEC-021` | **Closed — Approved** |
| `OQ-11` | Legal Status | Local charitable community group **جروب الخير**, El Mokhtalat, Mansoura, Egypt; never present as legally registered charity/foundation. | `DEC-004` | **Closed — Approved** |
| `OQ-12` | Visual Brand Identity | Slogan (`خيرنا في لمّتنا`), palette, and `Cairo`/`Inter` approved provisionally; may be refined later. | `DEC-002` | **Provisionally Approved** |

---

## B. Deferred & Partially Open Phase 00 Items

| ID | Topic | Current State | Blocking Gate | Status |
| :--- | :--- | :--- | :--- | :--- |
| `OQ-06` | **National ID Retention & Deletion Policy** | Kept open until before production deployment. Do **not** invent a retention period or use real IDs in dev/test. | **Mandatory Pre-Production Release Gate** | **Deferred** |
| `OQ-13` | **Official Logo Asset** | Owner will provide later; fallback interim emblem/name (`خير المختلط` / `Mokhtalat Kheir`) active. Dynamic upload/replace/remove now supported via System-Admin `إعدادات التطبيق` (`DEC-053`). | Pre-launch branding | **Deferred (Asset Upload Ready)** |
| `OQ-14` | **Constitution & Technology Stack** | Constitution `v1.1.0` (`P01`–`P16`) & recommended stack (React/TS/Tailwind/Lucide, Supabase PostgreSQL/Auth/Private Storage/RLS, Zod, GitHub, maintained Excel library approach) **Approved** (`DEC-006`, `DEC-048`). Exact Excel pkg/version verified in `T030`. | Gate 02 (`/speckit.plan`) — **Passed** | **Closed — Approved** |

---

## C. Phase 02 Clarification Decisions (`OQ-15`–`OQ-26` — Approved `2026-12-24`)

| ID | Topic | Resolution Summary | Decision Ref | Status |
| :--- | :--- | :--- | :--- | :--- |
| `OQ-15` | Financial Transfers | Reserve pending vs. sender available; recipient cannot spend until confirm; no auto-expiry; cancel only if not handed over; reject allowed; disputed handover flagged for reconciliation; confirmed requires auditable correction. | `DEC-023` | **Resolved** *(subq `OQ-27`)* |
| `OQ-16` | Reimbursements | Partial/full & multi-expense settlements **after expense review**; treasury or explicitly authorized custodian; track original/settled/outstanding; block overpayment & duplicates. | `DEC-024` | **Resolved** *(subq `OQ-28`)* |
| `OQ-17` | Expense Review | No self-review across all roles; disputed preserves original expense & cash movement with objection reason, reviewer, timestamps & history. | `DEC-025` | **Resolved** *(subq `OQ-29`)* |
| `OQ-18` | Campaign Closure | Zero cash not mandatory; reconcile custody/pending/reimbursements/bags; authorize surplus disposition without silent carryover or donation inflation. | `DEC-026` | **Resolved** *(subq `OQ-30`)* |
| `OQ-19` | Beneficiary Duplicates | Unique normalized national ID when provided; names/phones/addresses are signals (shared phones allowed); manual Admin review & authorized merge preserving history. | `DEC-027` | **Resolved** *(subq `OQ-31`)* |
| `OQ-20` | Returns, Damage & Loss | Members record within custody; receiving custodian confirms returns; Supervisor/Admin reviews damage/loss; separate pending vs. confirmed; never delivery. | `DEC-028` | **Resolved** *(subq `OQ-32`)* |
| `OQ-21` | Unnamed→Named Linking | Allowed later subject to Supervisor review; capped at remaining unnamed qty; reclassifies without increasing total distributed. | `DEC-029` | **Resolved** |
| `OQ-22` | Permissions Matrix | Reconciled 17-action baseline across all 42 rows (`permission-matrix.md`). Upload ID = A/S/M; View ID = A / Explicit S / No M; unapproved sensitive actions default Deny. | `DEC-030` | **Provisionally Approved** *(NOT final; `OQ-33`)* |
| `OQ-23` | Historical Excel Import | Multi-field + source-ref duplicate detection; blank delivery status = **`غير محدد`**; summary rows excluded. | `DEC-031` | **Resolved** *(subq `OQ-34`)* |
| `OQ-24` | Expense Exceeding Custody | Block campaign spend > available custody; explicit manual mixed split only (`Campaign + Personal == Total`); never auto-create reimbursement. | `DEC-032` | **Resolved** |
| `OQ-25` | In-Kind Donations | Item, qty, unit; optional est. value strictly separated from cash; optional preparation-batch link preventing duplicate consumption. | `DEC-033` | **Resolved** *(subq `OQ-35`)* |
| `OQ-26` | Precision & Receipts | Two decimal places for `EGP`; optional receipts/invoices never block ordinary expense recording. | `DEC-034` | **Resolved** *(subq `OQ-36`)* |

---

## D. Phase 02 Final Clarification Resolutions (`OQ-27`–`OQ-36` — Closed `2026-12-24`)

| ID | Parent | Approved Final Resolution | Decision Ref | Status |
| :--- | :--- | :--- | :--- | :--- |
| `OQ-27` | `OQ-15` | Disputed financial handovers remain reserved & unspendable until **Admin** resolves with reason & outcome; history preserved. No separate dispute module. | `DEC-035` | **Closed — Approved** |
| `OQ-28` | `OQ-16` | Partial/full reimbursement across one or more reviewed expenses; allocate payment to expenses; block overpayment; **Admin-only** documented reversal. | `DEC-036` | **Closed — Approved** |
| `OQ-29` | `OQ-17` | Expense states: `Pending Review`, `Reviewed`, `Disputed`, `Resolved`. **Admin** resolves disputes; preserve cash impact & history; no self-review. | `DEC-037` | **Closed — Approved** |
| `OQ-30` | `OQ-18` | Settle open ops & document surplus: retain in closed campaign (not spendable) or transfer via separate carryover w/ Admin approval & donation-purpose restriction. **Admin-only** reopen w/ reason/date. | `DEC-038` | **Closed — Approved** |
| `OQ-31` | `OQ-19` | Conflicting national IDs/docs block auto-merge; manual Admin review preserving aid & doc change history without keeping unnecessary sensitive copies. | `DEC-039` | **Closed — Approved** |
| `OQ-32` | `OQ-20` | Disputed bag quantities remain reserved from further allocation until Admin resolves; confirm returns & preserve movement history. | `DEC-040` | **Closed — Approved** |
| `OQ-33` | `OQ-22` | Final 11-row permission decisions applied across 42-action matrix; default Deny. Financial reversals tightened to `A: Yes, S: No, M: No`. | `DEC-041` | **Closed — Approved** |
| `OQ-34` | `OQ-23` | Composite matching flags possible Excel duplicates (incl. overlapping imports) for review; preserve legitimate repeats; blank delivery = `غير محدد`. Planning-level normalization/matching rules (`data-model.md` §4) **Approved (`DEC-048`)**; runtime implementation/testing pending Inc 5–6 (`T031`, `T032`). | `DEC-042`, `DEC-048` | **Closed — Approved** |
| `OQ-35` | `OQ-25` | Partial consumption of in-kind donations in bag preparation (used/remaining); optional est. value separate from cash. No advanced warehouse module. | `DEC-043` | **Closed — Approved** |
| `OQ-36` | `OQ-26` | Decimal arithmetic + `ROUND_HALF_UP` to 2 decimals; retain sufficient qty/unit-price precision before rounding; receipts optional; viewing follows `OQ-33`. | `DEC-044` | **Closed — Approved** |

*Approved Scope Control: **`SCOPE-01` (`DEC-045`)** — Stop unnecessary expansion of MVP requirements and clarification questions.*
