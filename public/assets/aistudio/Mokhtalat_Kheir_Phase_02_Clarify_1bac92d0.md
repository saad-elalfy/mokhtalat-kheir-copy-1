# Mokhtalat Kheir --- Phase 02: Clarification

## 1. Command and authority

`/speckit.clarify`

Act as Senior Software Architect and Technical Lead for Mokhtalat Kheir (خير المختلط), MKMS MVP V1.0.0. Continue the existing Google AI Studio workspace using the adapted GitHub Spec Kit workflow. Read the existing Constitution, parent specification, decision log, open questions, permission matrix, workflows and traceability matrix before editing. Preserve existing identifiers, history, approved scope and Arabic-first, RTL, EGP, Africa/Cairo requirements.

The owner authorizes Phase 02 and approves the following twelve clarification decisions. No decisions were rejected and no additional owner notes were supplied. Phase 01 is accepted as the working baseline for clarification, not as an unconditional certification of every requirement. Final specification approval remains a separate gate.

## 2. Approved clarification decisions

### OQ-15 --- Financial transfers

-   Reserve the transfer amount against the sender's available balance while pending; the recipient cannot spend it until confirmation.
-   Preserve campaign-wide cash totals, distinguish reserved/in-transit funds from spendable funds, and prevent double spending.
-   Allow sender cancellation while pending only if funds have not actually been handed over; allow recipient rejection. Where physical handover is disputed, flag for reconciliation rather than silently releasing funds.
-   No automatic expiry. Prevent transfers exceeding available custody and duplicate confirmation.
-   Record sender, recipient, campaign, amount, status, timestamps and relevant reasons. Confirmed transfers require an auditable correction rather than cancellation.

### OQ-16 --- Reimbursements

-   Allow partial and full settlement after expense review, including settlement of multiple expenses in one payment.
-   Permit payment from the treasury or an explicitly authorized custodian with sufficient available funds.
-   Track each expense's original obligation, settled amount and outstanding amount; prevent overpayment and duplicate settlement.
-   A personal-funded expense is recorded once; reimbursement reduces cash and the obligation, not expense totals a second time.
-   Identify any unresolved allocation or approval details for owner clarification.

### OQ-17 --- Expense review

-   Preserve record-first, review-later workflow. No user may approve an expense they recorded themselves; route it to another authorized supervisor or administrator.
-   Preserve disputed expenses and actual cash movements; record objection reason, reviewer, timestamps and resolution history.
-   Do not erase expenses or restore cash merely because a review is disputed. Document unresolved correction and escalation details.

### OQ-18 --- Campaign closure

-   A zero cash balance is not mandatory. Reconcile custody, pending transfers, outstanding reimbursements and remaining bags before closure.
-   Document and authorize the disposition of any financial surplus; do not silently carry funds to another campaign or count them as new donations.
-   Define closure validation and identify any remaining carryover or reopening rules for approval.

### OQ-19 --- Beneficiary duplicates

-   National ID is unique when supplied; normalize relevant input before matching.
-   Names, phone numbers and addresses are potential duplicate signals, not automatic proof. Shared phone numbers are allowed.
-   Flag uncertain matches for manual administrator review and merge only after authorization; preserve campaign participation, distribution history and audit references.
-   Never silently merge or delete records. Document conflicting ID/document handling as a clarification if unresolved.

### OQ-20 --- Returns, damage and loss

-   Team members may record returned, damaged or lost bags within their authorized custody.
-   The receiving custodian confirms returns. Authorized supervisors or administrators review damage and loss.
-   Track pending and confirmed movements separately, prevent negative or duplicate quantities, and do not classify returns, damage or loss as beneficiary delivery.
-   Preserve quantities and audit history; clarify disputed physical movements rather than inventing rules.

### OQ-21 --- Unnamed-to-named distribution linking

-   Allow later allocation of an existing unnamed distribution to registered beneficiaries, subject to supervisor review.
-   Limit allocations to the remaining unnamed quantity of the original distribution; preserve campaign and source references.
-   Linking reclassifies existing distribution, never creates additional physical delivery or changes total distributed quantity.
-   Example: 20 bags distributed unnamed, 10 later linked to named beneficiaries = 10 named + 10 unnamed = 20 total, not 30.
-   Do not equate bag quantities with unique beneficiary counts. Prevent duplicate allocations and preserve corrections.

### OQ-22 --- Permissions (provisional approval)

Use the following approved-in-principle matrix as a baseline. A = administrator, S = supervisor, M = team member. All actions remain subject to campaign scope, least privilege, and applicable ownership restrictions.

  Action                       A     S                     M
  ---------------------------- ----- --------------------- -----
  Manage users                 Yes   No                    No
  Create campaigns             Yes   No                    No
  Record donations             Yes   Yes                   Yes
  Record expenses              Yes   Yes                   Yes
  Review expenses              Yes   Yes                   No
  Initiate transfers           Yes   Yes                   Yes
  Confirm received transfers   Yes   Yes                   Yes
  Register beneficiaries       Yes   Yes                   Yes
  Upload ID images             Yes   Yes                   Yes
  View ID images               Yes   Explicit permission   No
  Request bags                 Yes   Yes                   Yes
  Record distribution          Yes   Yes                   Yes
  View general reports         Yes   Yes                   No
  View own operations          Yes   Yes                   Yes
  Export beneficiary data      Yes   Explicit permission   No
  Financial corrections        Yes   Explicit permission   No
  Close campaigns              Yes   No                    No

-   Reconcile this baseline against all 42 existing permission actions; preserve existing action identifiers. Do not replace the detailed matrix with this shorter table.
-   Confirmation applies only to the authorized recipient; self-review prohibition applies to all roles. Upload does not imply document viewing rights. ID images remain excluded from standard exports.
-   Explicitly flag any unresolved PII export fields, reversals, roster management, member dashboard visibility, or other detailed permissions. Deny unapproved sensitive actions by default. Do not mark the entire matrix finally approved.

### OQ-23 --- Historical Excel import

-   Detect possible duplicates using combinations of relevant fields and source references, not a single field alone. Require review of uncertain matches before import.
-   Preserve blank historical delivery status as unknown (غير محدد), not undelivered.
-   Maintain preview, validation, reconciliation, source references and repeat-import protection. Do not import spreadsheet summary rows as transactions.
-   Propose a duplicate fingerprint approach at the functional level; flag unresolved matching rules for approval rather than choosing a technical algorithm now.

### OQ-24 --- Expense exceeding custody

-   Prevent campaign-funded spending above available recorded custody.
-   Allow explicit manual splitting of a purchase between campaign funds and personal funds; never automatically create a personal reimbursement obligation.
-   Example: EGP 1,500 purchase with EGP 1,000 available custody: user explicitly confirms EGP 1,000 campaign-funded and EGP 500 personal-funded. Record one EGP 1,500 expense, reduce cash by EGP 1,000 and create an EGP 500 reimbursement obligation.
-   Validate that payment components equal the expense total and that campaign-funded components do not exceed available custody. Preserve record-first review and flag discrepancies with actual physical cash for reconciliation.

### OQ-25 --- In-kind donations

-   Record item, quantity and unit of measure. Estimated value is optional and must remain separate from cash balances and cash donations.
-   Allow optional linkage of donated items to bag preparation batches; prevent duplicate consumption or attribution.
-   Do not treat estimated value as a cash transaction. Clarify any remaining inventory or valuation rules without expanding into an advanced warehouse system.

### OQ-26 --- Monetary precision and receipts

-   Use two decimal places for EGP amounts; avoid inconsistent rounding and loss of precision.
-   Receipts and invoices are optional for the MVP; support attachment where available. Missing receipts alone must not block ordinary expense recording.
-   Preserve expense review and audit requirements. Flag unresolved rounding or attachment permission details for clarification.

## 3. Preserve deferred decisions and constraints

-   OQ-06: National ID retention/deletion policy remains deferred and is a mandatory pre-production release gate. Do not invent a retention period or use real ID documents in development/testing.
-   OQ-13: Official logo will be supplied later; retain interim text logo.
-   OQ-14: Constitution v1.0.0 is approved; technology stack remains unapproved pending a separately authorized planning phase.
-   OQ-12: Visual identity remains provisionally approved.
-   Preserve all previously approved OQ-01--OQ-14 decisions, Constitution principles P01--P15 and MVP non-goals. Do not reopen resolved decisions without a documented conflict.

## 4. Execute clarification and consistency review

Update the existing parent specification at `specs/000-mkms-mvp/spec.md` and related documents in place. Add a dated clarification record linking each decision to affected user stories, functional/non-functional requirements, business rules, acceptance criteria, edge cases and workflows. Preserve existing IDs; allocate new IDs only when necessary and avoid collisions.

Review all ten modules and cross-cutting foundations for consistency. Explicitly check financial custody, pending transfers, reimbursements, expense review, mixed payment sources, campaign closure, beneficiary privacy, duplicate handling, bag custody, named/unnamed allocation, Excel imports and reporting. Define functional states and allowed transitions where approved; do not invent missing transition rules. Use Given/When/Then acceptance scenarios for positive, negative, partial, duplicate, unauthorized and correction cases as relevant.

Required numerical acceptance examples: - EGP 10,000 cash donations; internal transfer EGP 3,000; campaign-funded expense EGP 2,000; personal-funded expense EGP 500; reimbursement EGP 500. Final cash EGP 7,500, total expenses EGP 2,500, outstanding reimbursement zero. Transfer does not affect total campaign cash. - Pending transfer: reserved funds are unavailable to both parties for spending until confirmation or valid resolution; total campaign cash remains unchanged. - Mixed payment: EGP 1,500 expense with EGP 1,000 campaign funds and EGP 500 personal funds follows OQ-24. - Distribution: 20 unnamed bags with 10 later named allocations remains 20 total. - Verify partial reimbursement, return confirmation, self-review denial, shared phone numbers, blank imported delivery status and restricted ID access.

These are specification acceptance examples, not executed application tests. Report document checks separately from runtime tests.

## 5. Required documentation updates

Review and update as applicable: - `specs/000-mkms-mvp/spec.md` - `specs/000-mkms-mvp/permission-matrix.md` - `specs/000-mkms-mvp/workflows.md` - `specs/000-mkms-mvp/traceability-matrix.md` - `specs/000-mkms-mvp/summary.md` - `docs/decision-log.md` - `docs/open-questions.md` - `docs/feature-registry.md` - `docs/changelog.md` - `README.md`

Create `specs/000-mkms-mvp/clarifications.md` if no equivalent record exists; otherwise use the existing convention. Update other documents only where affected. Do not amend the approved Constitution unless a genuine conflict requires a separately proposed owner-approved amendment.

Mark OQ-15--OQ-26 resolved only to the extent supported by the owner's approval. Keep OQ-22 provisional and retain any genuinely unresolved subquestions, with priority, impact, proposed options and affected requirements. Record actual approval and update dates; preserve decision history. Do not claim that every question is closed merely because twelve decisions were approved.

## 6. Phase boundary and quality gate

Execute Phase 02 only. Mark it Drafted / Pending Owner Review when clarification documents are complete, or Blocked if unresolved issues prevent completion. Do not mark final specification approval or checklist completion automatically.

Do not execute `/speckit.checklist`, `/speckit.plan`, `/speckit.tasks`, `/speckit.analyze` or `/speckit.implement`. Do not create application code, UI screens, database schemas/migrations, API contracts, production services or Supabase configuration. Do not install dependencies or finalize the technology stack. Do not modify unrelated workspace files.

## 7. Final report

Return: 1. Actual Phase 02 status and created/updated file paths. 2. OQ-15--OQ-26 decision-by-decision status and affected requirement IDs. 3. Remaining deferred and unresolved questions, including detailed permission gaps. 4. Updated actual requirement, user story, business rule and acceptance criterion counts; traceability coverage and any gaps. 5. Financial and operational consistency findings, including the numerical examples above. 6. Assumptions, risks, blockers, conflicts and any proposed decisions not approved by the owner. 7. Actual documentation verification results, clearly distinguished from unexecuted application tests. 8. Recommended next steps for owner review and the subsequent checklist gate.

STOP. Wait for explicit owner approval before advancing to any subsequent phase, especially `/speckit.plan`.
