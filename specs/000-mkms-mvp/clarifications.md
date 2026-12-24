# Phase 02 Clarification Record — Mokhtalat Kheir (`MKMS`)

> **Document Path:** `specs/000-mkms-mvp/clarifications.md`  
> **Command:** `/speckit.clarify`  
> **Date:** `2026-12-24`  
> **Authority:** Project Owner (`elfaunder@gmail.com`) — approved twelve clarification decisions (`OQ-15`–`OQ-26`); zero rejections; no additional owner notes.  
> **Phase Status:** **Closed & Approved (`2026-12-24`)** — Final clarifications `OQ-27`–`OQ-36` and `SCOPE-01` incorporated below.  
> **Constitution Basis:** [`.specify/memory/constitution.md`](../../.specify/memory/constitution.md) (`v1.0.0` — unchanged; no conflict requiring amendment).

---

## 1. Decision-by-Decision Clarification Record (`OQ-15`–`OQ-26`)

| OQ ID | Topic | Status After Phase 02 | Decision Ref | Key Approved Rule Summary | Affected `US` / `FR` / `NFR` / `BR` / `AC` / `EC` / Workflows | Remaining Subquestions |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| `OQ-15` | **Financial Transfers** | **Resolved (Subquestion Open)** | `DEC-023` | Reserve transfer against sender available balance while pending; recipient cannot spend until confirmed; campaign total cash preserved; sender cancel only if funds not physically handed over; recipient rejection allowed; disputed physical handover flagged for reconciliation (no silent release); no automatic expiry; block > available custody & duplicate confirmation; confirmed transfers require auditable correction. | `US-013`, `US-014`, `US-015` · `FR-024`–`FR-027`, `FR-057` · `BR-005`–`BR-007`, `BR-033` · `AC-004`–`AC-006`, `AC-021`, `AC-025` · `EC-002`, `EC-003`, `EC-017` · Workflow `B` | `OQ-27` (disputed handover resolution authority & SLA) |
| `OQ-16` | **Reimbursements** | **Resolved (Subquestion Open)** | `DEC-024` | Partial & full settlement allowed **after expense review**; multi-expense single-payment settlement allowed; pay from treasury or explicitly authorized custodian with sufficient available funds; track original obligation, settled & outstanding per expense; prevent overpayment & duplicate settlement; settlement never duplicates expense. | `US-010`, `US-011`, `US-031` · `FR-019`, `FR-020`, `FR-058` · `BR-009`, `BR-010` · `AC-007`, `AC-008`, `AC-021`, `AC-024` · `EC-018` · Workflow `D` | `OQ-28` (multi-expense allocation order, partial-settlement reversal & extra approval step) |
| `OQ-17` | **Expense Review** | **Resolved (Subquestion Open)** | `DEC-025` | Preserve record-first, review-later. **No user may approve an expense they recorded themselves** — route to another authorized Supervisor/Admin. Disputed expenses preserve original record & actual cash movements; record objection reason, reviewer, timestamps & resolution history. Never erase expenses or restore cash merely due to dispute. | `US-009`, `US-012` · `FR-017`, `FR-018`, `FR-021`, `FR-059` · `BR-011`, `BR-012`, `BR-027` · `AC-009`, `AC-010`, `AC-026` · `EC-006` · Workflow `C` | `OQ-29` (dispute escalation & closure handling of disputed/unreviewed expenses) |
| `OQ-18` | **Campaign Closure** | **Resolved (Subquestion Open)** | `DEC-026` | Zero cash balance is **not** mandatory. Reconcile custody, pending transfers, outstanding reimbursements, and remaining bags before closure. Document & authorize disposition of any financial surplus; never silently carry to another campaign or count as new donations. | `US-005` · `FR-009`, `FR-011`, `FR-060` · `BR-004`, `BR-032` · `EC-015`, `EC-020` · Workflow `K` | `OQ-30` (carryover mechanics to next campaign & campaign reopening rules) |
| `OQ-19` | **Beneficiary Duplicates** | **Resolved (Subquestion Open)** | `DEC-027` | National ID unique when supplied (normalized before match). Names, phones & addresses are potential duplicate signals only (shared phones allowed). Flag uncertain matches for manual Admin review; merge only after authorization preserving campaign participation, distribution history & audit refs. Never silently merge/delete. | `US-016`, `US-019` · `FR-030`, `FR-031` · `BR-024` · `AC-018`, `AC-029` · `EC-007`, `EC-008` · Workflow `E` | `OQ-31` (conflicting national IDs / documents during manual merge) |
| `OQ-20` | **Returns, Damage & Loss** | **Resolved (Subquestion Open)** | `DEC-028` | Team members may record returned, damaged, or lost bags within authorized custody. Receiving custodian confirms returns; Supervisor/Admin reviews damage & loss. Separate pending vs. confirmed movements; prevent negative/duplicate qty; never classify as delivery. Preserve quantities & audit history. | `US-025` · `FR-044`, `FR-045`, `FR-061` · `BR-021`–`BR-023`, `BR-031` · `AC-017`, `AC-027` · `EC-010` · Workflow `I` | `OQ-32` (disputed physical bag movement resolution) |
| `OQ-21` | **Unnamed-to-Named Distribution Linking** | **Resolved** | `DEC-029` | Allow later allocation of an existing unnamed distribution to registered beneficiaries subject to **supervisor review**. Cap allocations at remaining unnamed qty of the original distribution; preserve campaign & source refs. Reclassifies existing distribution (never extra physical delivery or change to total distributed). Prevent duplicate allocations & preserve corrections. | `US-024`, `US-032` · `FR-042`, `FR-043` · `BR-017`–`BR-019` · `AC-014`, `AC-015`, `AC-023` · `EC-012` · Workflow `H` | None critical (exact review UI flow deferred to `/speckit.plan`) |
| `OQ-22` | **Role Permissions** | **Provisionally Approved** *(NOT final)* | `DEC-030` | Approved-in-principle 17-action baseline reconciled against all 42 existing actions in `permission-matrix.md`. Upload ID images (`A/S/M: Yes`) separated from View ID images (`A: Yes`, `S: Explicit`, `M: No`). Self-review ban across all roles; recipient-only transfer confirm; ID images excluded from standard exports; unapproved sensitive actions denied by default. | `US-002`, `US-018`, `US-026`, `US-027`, `US-030` · `FR-003`–`FR-005`, `FR-033`, `FR-034`, `FR-052` · `BR-025`, `BR-027` · `AC-029` · `permission-matrix.md` | `OQ-33` (detailed PII export fields, reversal scope, roster mgmt, member dashboard/history views) |
| `OQ-23` | **Historical Excel Import** | **Resolved (Subquestion Open)** | `DEC-031` | Multi-field + source-reference duplicate detection (not single field alone); review uncertain matches before import. Blank historical delivery status preserved as **unknown (`غير محدد`)**, never undelivered. Exclude summary rows; keep preview, validation, reconciliation, source refs & repeat-import protection. | `US-028`, `US-029` · `FR-050`, `FR-051`, `FR-053` · `BR-026` · `AC-019`, `AC-028` · `EC-013`, `EC-014` · Workflow `J` | `OQ-34` (exact functional duplicate matching combos & partial file overlap rules) |
| `OQ-24` | **Expense Exceeding Custody** | **Resolved** | `DEC-032` | Block campaign-funded spending above available recorded custody. Allow **explicit manual split** between campaign funds & personal funds (never auto-create personal obligation). Validate component sum == expense total & campaign part ≤ available custody. Preserve record-first review & flag physical cash discrepancies for reconciliation. | `US-009`, `US-010`, `US-031` · `FR-017`, `FR-019`, `FR-055` · `BR-008`, `BR-009`, `BR-028` · `AC-022` · `EC-004`, `EC-005` · Workflows `C`, `D` | None (split UX detailed in `/speckit.plan`) |
| `OQ-25` | **In-Kind Donations** | **Resolved (Subquestion Open)** | `DEC-033` | Record item, quantity, and unit of measure. Optional estimated value strictly separated from cash balances & cash donations. Optional linkage of donated items to bag preparation batches preventing duplicate consumption/attribution. No advanced warehouse system. | `US-007`, `US-022` · `FR-012`, `FR-014`, `FR-015`, `FR-056` · `BR-003`, `BR-030` · `AC-002` · `EC-019` · Workflow `A` | `OQ-35` (partial batch consumption, condition notes & estimated-value reporting placement) |
| `OQ-26` | **Monetary Precision & Receipts** | **Resolved (Subquestion Open)** | `DEC-034` | **Two decimal places** for `EGP` amounts; avoid inconsistent rounding & precision loss. Receipts/invoices optional for MVP; support attachment when available; missing receipt alone never blocks ordinary expense entry. Preserve expense review & audit rules. | `US-006`, `US-009`, `US-010` · `FR-012`, `FR-017` · `NFR-005`, `NFR-016` · `BR-029` · `AC-001`, `AC-021`, `AC-022` · Workflows `A`, `C`, `D` | `OQ-36` (rounding mode on qty×unit price & receipt image viewing permissions) |

---

## 2. Preserved Deferred Decisions (Unchanged)

| ID | Topic | Status | Gate / Constraint |
| :--- | :--- | :--- | :--- |
| `OQ-06` | National ID retention & deletion policy | **Deferred** | **Mandatory pre-production release gate.** Do not invent a retention period or use real IDs in dev/test. |
| `OQ-12` | Visual brand identity | **Provisionally Approved** | Initial direction may be refined later. |
| `OQ-13` | Official logo asset | **Deferred** | Owner will provide later; keep interim text-based logo. |
| `OQ-14` | Technology stack (`DEC-006`) | **Pending `/speckit.plan`** | Constitution `v1.0.0` is approved; stack remains unapproved. |

---

## 3. Functional Duplicate Fingerprint Proposal (`OQ-23` — Functional Level Only)

No technical hashing algorithm is chosen here. Functionally, historical Excel import review evaluates potential duplicates using **combinations of attributes + source references**:
- **Donations:** `(campaign, donation_date, normalized_amount_or_item_qty, normalized_donor_name_or_anonymous_flag, collector)` + `(source_file_name, source_sheet, source_row_number)`.
- **Expenses:** `(campaign, purchase_date, normalized_amount, normalized_description_or_category, purchasing_member)` + `(source_file_name, source_sheet, source_row_number)`.
- **Beneficiaries:** Exact match on normalized `national_id` (when supplied) = **definite duplicate block**; match on combinations of `(normalized_name, phone, address)` = **potential duplicate review flag** (never auto-merged).
- **Bag Requests:** `(campaign, request_date, requesting_member, requested_quantity)` + `(source_file_name, source_sheet, source_row_number)`.
- **Final confirmation rule:** Exact row/file re-import is blocked; probable multi-field matches require explicit reviewer decision (`Skip` / `Keep Separate` / `Update Reference`) prior to commit. Detailed threshold tuning remains open in **`OQ-34`**.

---

## 4. Functional Consistency Audit Summary

1. **Financial Custody & Transfers (`MOD-03`, `MOD-04`, `MOD-05`):** Consistent across cash donations, central treasury + member custody, pending transfer reservation (`BR-006`, `BR-033`), no auto-expiry, disputed handover flagging (`OQ-27`), and surplus disposition (`BR-032`).
2. **Expenses, Reimbursements & Mixed Payments (`MOD-04`, `MOD-05`):** Resolved the previous Phase 01 tension (`OQ-24`)! Campaign-funded spending above available custody is blocked; explicit manual split (`BR-028`) records one expense, deducts only the campaign-funded portion, and creates a reimbursement obligation for the personal portion. Self-review is barred across all roles (`BR-027`). Partial & multi-expense settlements require prior expense review (`OQ-16`).
3. **Privacy & Permissions (`MOD-01`, `MOD-06`, `MOD-10`):** Updated `permission-matrix.md` across all 42 rows to reflect `OQ-22` provisional baseline — notably `Upload ID images` is `Yes` for A/S/M while `View ID images` stays `A: Yes`, `S: Explicit`, `M: No`. Unapproved sensitive actions default to **Deny**.
4. **Beneficiary & Distribution Integrity (`MOD-06`, `MOD-07`, `MOD-08`):** Aligned `MOD-08` returns/damage/loss (`OQ-20`) so Team Members can record within custody, receiving custodian confirms returns, and Supervisor/Admin reviews damage/loss. Unnamed-to-named linking (`OQ-21`) requires supervisor review and preserves total distributed counts (`20 unnamed → 10 named + 10 unnamed = 20`).
5. **In-Kind & Imports (`MOD-03`, `MOD-10`):** In-kind optional estimated value remains strictly separated from cash; optional preparation-batch link guards against duplicate consumption (`BR-030`). Blank historical delivery statuses stay **`غير محدد`** (`BR-026`).
6. **Precision & Receipts (`MOD-03`, `MOD-04`, `MOD-05`):** Exact 2-decimal `EGP` precision (`NFR-016`, `BR-029`); optional receipts never block ordinary expense recording.

---

## 5. Final Approved Subquestion Resolutions (`OQ-27`–`OQ-36` & `SCOPE-01`, `2026-12-24`)

| ID | Decision Ref | Approved Final Rule | Note |
| :--- | :--- | :--- | :--- |
| `OQ-27` | `DEC-035` | Disputed financial handovers stay **reserved & unspendable** until **Administrator** resolves with reason & outcome; history preserved. | No separate dispute-management module. |
| `OQ-28` | `DEC-036` | Partial/full reimbursement across one or more reviewed expenses; allocate each payment to its expenses; block overpayment; **Admin-only** documented reversal; no duplicate expense. | Closed. |
| `OQ-29` | `DEC-037` | Expense review states: `Pending Review`, `Reviewed`, `Disputed`, `Resolved`. **Administrator** resolves disputes; preserve actual financial impact & history; no self-review. | Closed. |
| `OQ-30` | `DEC-038` | On closure, settle open ops & document surplus disposition: retain in closed campaign (**not spendable**) or transfer to another campaign w/ Admin approval & original donation-purpose restrictions. Carryover separate from donations/expenses. **Admin-only** reopen w/ reason & date. | Closed. |
| `OQ-31` | `DEC-039` | Conflicting national IDs or documents prevent auto-merge; Admin reviews manually preserving aid & doc change history without keeping unnecessary sensitive copies. | Closed. |
| `OQ-32` | `DEC-040` | Disputed bag quantities stay **reserved from further allocation** until Admin resolves discrepancy; confirm returns & preserve movement history. | Closed. |
| `OQ-33` | `DEC-041` | Final 11-row permission decisions applied to 42-action matrix (`permission-matrix.md`); default Deny for unapproved actions. **Tightening noted:** financial transaction reversals set to `A: Yes, S: No, M: No` (narrower than `OQ-22` provisional `Financial corrections` for `S`), and cross-campaign aid history narrowed to `S: Explicit`. | Closed. |
| `OQ-34` | `DEC-042` | Composite matching flags possible Excel duplicates (incl. overlapping imports) for review; preserve legitimate repeats; blank historical delivery status = **`غير محدد`**. Exact normalization & fingerprint deferred to Plan. | Closed. |
| `OQ-35` | `DEC-043` | Partial consumption of in-kind donations in bag preparation tracking used & remaining; optional est. value separate from cash. No advanced warehouse module. | Closed. |
| `OQ-36` | `DEC-044` | Decimal arithmetic + **`ROUND_HALF_UP`** to 2 decimals for monetary totals; retain sufficient qty/unit-price precision before rounding; receipts optional; receipt view follows `OQ-33` (`A/S` authorized, `M` own only). | Closed. |
| `SCOPE-01` | `DEC-045` | **Stop unnecessary expansion** of MVP requirements and clarification questions. Keep MKMS simple and operationally useful. | Active constraint. |

---

## 6. Verification Note

All numerical examples (`AC-021`–`AC-029`) are **specification acceptance examples** reviewed during documentation phases. **They are NOT executed application runtime tests.**
