# Logical Data & Operational Model — Mokhtalat Kheir (`MKMS`)

> **Document Path:** `specs/000-mkms-mvp/data-model.md`  
> **Supporting Artifact for:** [`plan.md`](plan.md) (Phase 04 — `/speckit.plan`)  
> **Status:** **Approved by Project Owner (`DEC-048`, `2026-12-24`)** *(Logical design reference — Inc 1 foundation migrations written under `supabase/migrations/`)*  
> **Scope Notice:** Covers approved domains `MOD-01`–`MOD-10` and `XCT-02`/`XCT-03` only (`SCOPE-01`). Every identifier uses UUID conceptually; every monetary amount uses exact fixed-precision decimal (`EGP`, `ROUND_HALF_UP` to 2 decimals); timestamps store UTC and display `Africa/Cairo`.

---

## 1. Logical Entities & Ownership (`MOD-01`–`MOD-10`)

| Domain | Logical Entity | Purpose / Core Relationships | Key Constraints & Rules |
| :--- | :--- | :--- | :--- |
| `MOD-01` | **User Profile** | Individual team member account linked to Auth identity; `status` (`Active`/`Deactivated`). | Never hard-deleted when deactivated; preserves historical attribution (`FR-006`). |
| `MOD-01` | **Campaign Membership & Role** | Maps `User` × `Campaign` → role (`Administrator`, `Supervisor`, `Team Member`) + explicit grants (`id_view`, `treasury_custodian`, `reimburse_payer`, `bag_prep`, `cross_campaign_aid_history`, `pii_export`). | Unique `(user, campaign)`; default Deny (`OQ-33`). Upload ID ≠ View ID (`FR-005`). **`DEC-052`:** `treasury_custodian` is assignable to any active role incl. `Team Member` (cumulative explicit role; Admin alone ≠ Treasurer; non-system-admin self-escalation blocked). |
| `MOD-02` | **Campaign** | Charitable initiative (Ramadan first, not restricted to Ramadan) with dates, objectives, lifecycle (`Draft`, `Active`, `Closing / Under Review`, `Closed`, `Archived`). | Closure reconciles open ops (`BR-032`). Admin-only reopen requires reason & timestamp. |
| `MOD-02` | **Opening Balance** | Verified starting cash for a campaign linked to a **Custody Account**, source reference, and approving Admin. | Zero allowed only if no prior custody exists (`OQ-09`). Never counted as donation revenue (`BR-004`). |
| `MOD-02`/`05` | **Campaign Carryover** | Links closed campaign surplus → receiving campaign custody account under Admin approval & donor-purpose restriction tag. | Distinct from donations & expenses (`BR-032`). Closed-campaign retained surplus is non-spendable. |
| `MOD-05` | **Cash Custody Account** | Logical holder of campaign cash: either `Central Treasury` (1+ per campaign) or `Member Custody` (1 per active member/campaign). | Derived balances only (`BR-013`): **Available**, **Reserved Outgoing**, **Pending Incoming**, **Total**. Never stores an editable balance as SSOT. |
| `MOD-03` | **Donation** | Cash or In-Kind donation (`campaign`, `type`, `date`, `collector`, `recorder`, `custodian`, optional `donor_name`/`phone`, `anonymous_flag`, `purpose_tag`, `source_ref`, `reversal_of`). | **`DEC-052`:** All new non-reversal donations enter `collector`'s member custody (`custodian_kind = 'member'`, `custodian_user_id = collector_user_id`), enforced by RPC + DB trigger `enforce_donation_initial_custodian`. Cash: `amount_egp > 0` (`ROUND_HALF_UP` 2 dec). In-Kind: `item_name`, `qty > 0`, `unit`, optional `estimated_value_egp` (strictly non-cash — `BR-003`). Idempotency key. |
| `MOD-03`/`08` | **In-Kind Consumption Link** | Links partial or full quantity of an In-Kind `Donation` to a `Bag Preparation Batch`. | `SUM(linked_qty) <= donation.qty`; tracks remaining per donation (`OQ-35`, `BR-030`). No warehouse bin/SKU system. |
| `MOD-04` | **Expense** | Campaign expense (`campaign`, `category`, `description`, `date`, `purchaser`, `recorder`, optional `qty`/`unit_price`/`supplier`/`notes`/optional `receipt_ref`, `campaign_funded_egp`, `personal_funded_egp`, `total_egp`, `review_status`, `source_ref`). | Record-first (`Pending Review`, `Reviewed`, `Disputed`, `Resolved` — `OQ-29`). `campaign_funded_egp + personal_funded_egp == total_egp`; **`DEC-052`:** mixed (`دفع مختلط`) requires **both** portions strictly `> 0`; personal-only clears stale custody fields; treasury spend requires explicit `treasury_custodian`. `campaign_funded_egp <= available_custody` (`BR-028`). Retain `qty × unit_price` precision before `ROUND_HALF_UP` 2 dec (`OQ-36`). |
| `MOD-04` | **Expense Review Event** | Append-only review/dispute/resolution history (`expense`, `reviewer`, `from_status`, `to_status`, `reason`, `timestamp`). | **Self-review prohibited (`reviewer != expense.recorder`)** (`BR-027`). Only Admin sets `Disputed → Resolved`. Preserves original expense & cash effect (`BR-011`). |
| `MOD-04` | **Reimbursement Obligation** | Derived/tracked obligation for `personal_funded_egp > 0` on an Expense (`paying_member`, `original_amount_egp`). | Created once per expense only when personal portion explicitly confirmed (`BR-009`, `BR-028`). |
| `MOD-04` | **Reimbursement Settlement & Allocation** | One payment (`paying_custody`, `recipient_member`, `total_paid_egp`, `date`, `recorder`, `reversal_of`) + 1..N **Allocation** rows linking payment → reviewed `Reimbursement Obligation(s)`. | Allowed only when expense is `Reviewed` (`OQ-16`, `OQ-28`). `SUM(allocations) == total_paid_egp`; per-obligation settled ≤ original (blocks overpayment & duplicates). Never creates a second expense (`BR-010`). Admin-only reversal. |
| `MOD-05` | **Internal Transfer** | Custody movement (`campaign`, `from_custody`, `to_custody`, `amount_egp`, `initiator`, `status`, `handover_claimed_flag`, `confirmed_by`, `confirmed_at`, `resolution_reason`, `reversal_of`). | Statuses: `Pending Confirmation`, `Confirmed`, `Cancelled` (no handover only), `Rejected`, `Disputed / Reserved` → Admin resolved (`OQ-27`). **No auto-expiry.** Zero revenue/expense effect (`BR-005`). Reserved on sender until resolved (`BR-006`). Confirmed immutable; Admin-only reversal. |
| `MOD-06` | **Beneficiary** | Permanent profile across campaigns (`full_name`, optional `nickname`, `phone`, `phone_owner`, `address`, `referral`, `family_info`, `notes`, optional `national_id_normalized`, `merged_into_id`). | **Phone NOT unique.** Normalized `national_id` **unique when present** (`BR-024`). Conflicting IDs/docs block auto-merge; Admin manual merge redirects future references while preserving historical campaign & doc history (`OQ-31`). |
| `MOD-06` | **Campaign Beneficiary Allocation** | Links permanent `Beneficiary` to `Campaign` participation (`status`, `notes`, `source_ref`). | Keeps permanent identity separate from seasonal aid history. Cross-campaign history view: `A: Yes`, `S: Explicit`, `M: No` (`OQ-33`). |
| `MOD-06` | **Beneficiary Identity Document** | Private metadata for `front` / `back` national ID image (`beneficiary`, `side`, `private_storage_key`, `uploaded_by`, `replaced_by_id`, `retention_tag`). | Never stores public URL or raw image bytes in DB/logs (`BR-025`). Upload (`A/S/M`) separated from view (`A` / Explicit `S`). Deletion disabled/deferred pending `OQ-06`. |
| `MOD-07` | **Bag Request** | Quantity-first request (`campaign`, `requester`, `requested_qty`, `approved_qty`, `status`, `date`, `notes`) + optional named beneficiary hints. | `Requested` / `Approved` never change `Prepared` or `Distributed` (`BR-014`). Supports partial approval & fulfillment (`BR-020`). |
| `MOD-08` | **Bag Preparation Batch** | Prepared bag stock (`campaign`, `qty_prepared`, `responsible_member`, `date`, `batch_ref`). | Increases `Prepared` & `Available` only (`BR-015`). May consume partial/full In-Kind Donations via `In-Kind Consumption Link`. |
| `MOD-08` | **Bag Handover (Bag Custody)** | Movement from `Available` prepared stock → member's bag custody (optional link to `Bag Request`). | Distinct from final delivery (`BR-016`). Cannot exceed `Available`. |
| `MOD-08` | **Bag Distribution** | Final delivery (`campaign`, `type`: `Named` \| `Unnamed`, `beneficiary` nullable for unnamed, `qty`, `member`, `date`, `area`/`notes`, `source_unnamed_id` for reclassifications). | Prevents duplicate delivery unless explicitly flagged additional delivery w/ reason. `Named` + `Unnamed` never double-count; **bags ≠ unique beneficiaries** (`BR-019`). |
| `MOD-08` | **Unnamed→Named Link Proposal** | Reclassification request moving qty `L` from an existing `Unnamed` distribution to `Named` beneficiary profile(s) (`proposed_by`, `approved_by`, `status`). | `A/S/M` propose; `A/S` approve (`OQ-33`). `SUM(approved_L) <= original unnamed qty`. Reclassifies only; total distributed unchanged (`BR-018`). |
| `MOD-08` | **Bag Return / Damage / Loss** | Movement reducing member custody or available stock (`kind`: `Return` \| `Damage` \| `Loss`, `qty`, `status`: `Pending` \| `Confirmed` \| `Disputed` \| `Resolved`, `recorded_by`, `reviewed_by`, `reason`). | Receiving custodian confirms returns (`→ Available`); `S/A` reviews damage/loss (`BR-031`). **Disputed quantities remain reserved from further allocation until Admin resolves (`OQ-32`).** Never counted as delivery. |
| `MOD-10` | **Import Batch & Staged Row** | Tracks uploaded Excel import (`campaign`, `domain`, `file_name`, `file_hash`, `column_mapping`, `status`, `importer`, `confirmed_by`, counts & reconciliation totals) + staged rows (`sheet`, `row_number`, `row_type`: `Data`/`Summary`/`Invalid`, `match_key`, `duplicate_status`, `reviewer_decision`). | Never mutates live records before confirmation (`BR-026`). Repeat confirmed batch upload blocked. Summary rows excluded. |
| `XCT-02` | **Audit Log & Sensitive Access Log** | Append-only operational log (`actor`, `action`, `entity_type`, `entity_id`, `campaign_id`, `before_summary`, `after_summary`, `reason`, `timestamp_utc`) + dedicated ID-image access log. | Strictly immutable (`permission-matrix.md` rows 41–42). Zero raw ID image bytes or unmasked sensitive secrets inside log payloads. |
| `XCT-02` | **Reversal Link (`reversal_of`)** | Pattern applied across confirmed Donations, Expenses, Reimbursement Settlements, and Confirmed Transfers. | Original entry preserved permanently; reversal creates compensating auditable entry (`Admin` only, reason required — `OQ-33`, `BR-012`). |

---

## 2. Derived Balance & Conservation Formulas (Single Source of Truth)

No summary balance column is manually editable. Derived views compute live totals per campaign:

- **Custody Available Cash** = `Opening Balance + Confirmed Cash Donations (custodian) + Confirmed Incoming Transfers − Confirmed Outgoing Transfers − Pending/Disputed Outgoing Transfers (reserved) − Campaign-Funded Expense Components (custodian) − Reimbursement Settlements Paid (custodian) + Carryover In − Carryover Out ± Admin Reversals`
- **Campaign Total Cash (incl. reserved)** = `Opening Balance + Confirmed Cash Donations − Campaign-Funded Expenses − Reimbursement Settlements Paid + Carryover In − Carryover Out ± Admin Reversals` *(transfers cancel to `0.00 EGP`)*
- **In-Kind Balance** = Tracked strictly by item/unit (`Received − SUM(In-Kind Consumption Links)`); optional estimated value displayed separately, **never** added to cash.
- **Bag Conservation (`BR-023`)**: `Total Prepared == Available + Sum(Member Bag Custody, incl. pending/disputed reserved) + Final Distributed (Named + Unnamed) + Confirmed Damaged/Lost` *(non-negative constraint on every bucket).*

---

## 3. Atomic Transactions, Concurrency, Idempotency & Failure Recovery

| Critical Operation | Trusted Boundary | Concurrency & Atomicity Safeguard | Idempotency & Recovery |
| :--- | :--- | :--- | :--- |
| Record Donation / Expense (incl. mixed split) | Trusted DB transaction / backend function | Check available custody inside same transaction before commit; validate `campaign + personal == total`. | Client-generated request idempotency key blocks double-taps/retries; recoverable validation errors preserve user input on client. |
| Transfer Confirm / Cancel / Reject / Dispute Resolve | Trusted DB transaction | Conditional state-transition lock (`WHERE status = 'Pending Confirmation'` or `'Disputed / Reserved'`); prevents simultaneous spend or double confirmation. | Second confirm returns safe "already confirmed" notice with zero balance change. |
| Reimbursement Settlement & Multi-Expense Allocation | Trusted DB transaction | Lock payer custody & referenced obligation rows; verify all expenses are `Reviewed` and no overpayment before committing payment + allocations together. | Unique idempotency key per settlement attempt; all-or-nothing rollback on failure. |
| Admin Financial Reversal | Trusted DB transaction (`Admin` only) | Verify role + non-reversed target; write compensating entry + audit log atomically. | Reversing an already-reversed entry is blocked. |
| Bag Handover / Return Confirm / Unnamed→Named Link | Trusted DB transaction | Lock source stock / member custody / unnamed distribution row; verify non-negative balance & remaining qty cap. | Unique submission key; failed check aborts atomically leaving counts unchanged. |
| Campaign Closure / Carryover / Reopen | Trusted DB transaction (`Admin` only) | Snapshot reconciliation summary; lock campaign state transition; enforce purpose-restriction check on carryover. | Safe rollback leaves campaign in `Closing / Under Review` if any check fails. |
| Historical Excel Import Commit | Trusted batch transaction | Re-validate confirmed staged rows & batch hash before inserting live rows + source refs + import log atomically. | Failed commit rolls back the whole batch cleanly without partial live pollution; staged rows remain reviewable. |
| Private ID Upload / View | Trusted server/Storage signed-URL flow | Verify campaign membership + separate upload/view permission before issuing short-lived URL; log view event. | Never return permanent public URL; upload failure deletes orphan metadata cleanly. |

---

## 4. `OQ-34` Planning-Level Excel Normalization & Duplicate Matching Proposal

*(Resolves the planning portion of `OQ-34`; **no actual import is executed in Phase 04**.)*

1. **Normalization Rules (Applied Before Matching — Original Raw Cell Preserved for Audit):**
   - **Digits:** Convert Arabic-Indic (`٠-٩`) and Eastern-Arabic digits to Western (`0-9`); strip formatting spaces/hyphens on phones & national IDs.
   - **Text (Arabic/English):** Trim/collapse whitespace, remove tatweel (`ـ`), unify alef forms (`أ إ آ → ا`), `ة → ه` and `ى → ي` *for match keys only* (display preserves original spelling), strip diacritics, lowercase Latin text.
   - **Dates:** Parse Excel serials & common `DD/MM/YYYY` / `YYYY-MM-DD` strings into `Africa/Cairo` ISO date; flag ambiguous/invalid dates for review.
   - **Amounts & Quantities:** Strip currency labels (`ج.م`, `EGP`, commas), parse as exact decimal (`ROUND_HALF_UP` to 2 dec for money); preserve negative/zero warnings for review.
   - **Delivery Status:** Any blank/whitespace cell maps strictly to **`غير محدد`** (unknown — never confirmed non-delivery).
   - **Summary Row Exclusion:** Flag & exclude rows whose text matches subtotal/total keywords (`الإجمالي`, `المجموع`, `Total`, `Subtotal`) or contain cross-row formula totals unless explicitly overridden by Admin during preview.

2. **Composite Candidate Matching (Exact Key + Review Flag — Never Silent Merge):**
   - **Batch-Level Repeat Guard:** Compute a file content hash + `(campaign, domain)` check; block re-confirming an identical already-confirmed batch.
   - **Source-Row Tracking:** Store `(source_file_name, file_hash, sheet_name, source_row_number)` on every imported live row to catch overlapping exports containing the same rows.
   - **Donations:** Candidate key = `(campaign, date, normalized_amount_or_qty, normalized_collector, normalized_donor_or_anon, source_ref)`.
   - **Expenses:** Candidate key = `(campaign, date, normalized_amount, normalized_description_or_category, normalized_purchaser, source_ref)`.
   - **Beneficiaries:** Normalized `national_id` (when supplied) = **hard duplicate block** (manual Admin review, no auto-merge). Without ID: candidate flag on `(normalized_name + phone)` OR `(normalized_name + normalized_address)` — shared phones alone stay allowed.
   - **Bag Requests:** Candidate key = `(campaign, normalized_member, date, normalized_qty, source_ref)`.
   - **Legitimate Repeats & Partial Overlap Handling:** Two identical transactions appearing **inside the same source file on different rows** (e.g., two cash donations of `500.00 EGP` to the same collector on the same day) are flagged **`Possible Repeat — Keep/Skip`**, **never** silently collapsed. Rows matching an **existing live record or prior import batch** are flagged **`Potential Overlap Duplicate`** requiring explicit Admin choice (`Skip` / `Keep as Separate` / `Update Source Ref`).

3. **Preview & Reconciliation Gate:**
   - Preview displays: valid new rows, excluded summary rows, invalid rows, hard duplicates, potential overlap duplicates, legitimate same-file repeats, and financial totals vs. Excel footer totals (plus opening-balance overlap warning per `EC-014`). Admin confirms commit only after resolving flagged items.
