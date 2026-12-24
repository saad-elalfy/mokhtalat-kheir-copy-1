# Mokhtalat Kheir (خير المختلط) — Phase 02 Closure & Phase 03 Checklist

## Execution authorization

Continue in the existing MKMS workspace. Read the approved Constitution v1.0.0, parent specification, clarifications, permission matrix, workflows, traceability matrix, decision log and open questions before editing. Preserve existing IDs and history. Use adapted GitHub Spec Kit commands as workflow instructions if native commands are unavailable.

The owner approves the final clarification decisions below and authorizes Phase 02 closure and `/speckit.checklist` only. Phase 01 and Phase 02 documentation may be marked approved after checking that it reflects these decisions; flag any material conflict instead of silently approving it. Phase 03 remains pending owner review after execution. Do not proceed to `/speckit.plan` without explicit owner approval.

## Owner-approved final clarification decisions

| ID | Approved rule |
|---|---|
| OQ-27 | Disputed financial handovers remain reserved and unavailable for spending until the administrator resolves the dispute. Record reason and outcome; preserve original history. No separate dispute-management module. |
| OQ-28 | Allow partial/full reimbursement across one or more reviewed expenses; allocate each payment to its expenses. Block overpayment. Administrator corrects errors through documented reversal, not deletion. No duplicate expense recognition. |
| OQ-29 | Expense review states: Pending Review, Reviewed, Disputed, Resolved. Administrator resolves disputes; preserve actual financial impact and history. No self-review. |
| OQ-30 | On closure, settle open operations and document surplus disposition. Retain surplus in closed campaign (not spendable) or transfer it to another campaign with administrator approval, subject to original donation-purpose restrictions. Record carryover separately from donations and expenses; preserve total funds. Administrator alone may reopen with recorded reason/date. |
| OQ-31 | Conflicting national IDs or documents prevent automatic merge. Administrator manually reviews; preserve aid history and document change history without retaining unnecessary sensitive copies. |
| OQ-32 | Reserve disputed bag quantities from further allocation until administrator review resolves the discrepancy. Confirm returns and preserve movement history. |
| OQ-33 | Apply the approved permission decisions below, together with existing approved permissions and campaign scope. Default deny for unapproved actions. |
| OQ-34 | Use composite matching to flag possible Excel duplicates for review, including overlapping imports. Do not silently merge or delete. Blank historical delivery status remains غير محدد. |
| OQ-35 | Support partial consumption of in-kind donations in bag preparation; track quantity used and remaining. Optional estimated value is reported separately from cash. No advanced warehouse module. |
| OQ-36 | Use decimal arithmetic and ROUND_HALF_UP to two decimal places for monetary totals; retain sufficient quantity/unit-price precision before rounding. Receipts optional. Receipt access follows the approved permissions below. |
| SCOPE-01 | Stop unnecessary expansion of MVP requirements and clarification questions. Keep the system simple and operationally useful. |

### OQ-33 — Approved permission decisions

A = Administrator; S = Supervisor; M = Team Member. All permissions are campaign-scoped where applicable. Explicit permission means an additional authorized grant, not a default role privilege.

| Action | A | S | M |
|---|---|---|---|
| Export personal data | Yes | Explicit permission | No |
| Export non-personal reports | Yes | Yes | No |
| Reverse financial transactions | Yes | No | No |
| Manage campaign roster | Yes | No | No |
| View campaign-wide dashboard | Yes | Yes | No |
| View own custody | Yes | Yes | Yes |
| View other members' custody | Yes | Yes | No |
| View cross-campaign aid history | Yes | Explicit permission | No |
| Propose unnamed-to-named distribution links | Yes | Yes | Yes |
| Approve distribution links | Yes | Yes | No |
| View expense receipts | Authorized | Authorized | Own transactions only |

Preserve the existing 42-action matrix and map these decisions to its relevant rows. Do not grant additional privileges by implication. National ID upload and viewing remain separate: authorized members may upload; only administrators and explicitly authorized supervisors may view. No identity document images in standard exports. Report any genuine conflicts rather than broadening permissions.

### OQ-34 — Composite matching guidance

- Donations: date, amount, collector, reference when available.
- Expenses: date, amount, description, team member.
- Beneficiaries: national ID when provided, otherwise name, phone and address as possible-match indicators; shared phone alone is not unique.
- Bag requests: campaign, member, date and quantity.

These are review indicators, not proof that two records are identical. Preserve legitimate repeated transactions. Defer exact normalization and fingerprint implementation to planning.

## Scope control — mandatory execution instruction

The owner explicitly requests no excessive detail. This is a simple internal charity campaign MVP replacing spreadsheets, not an ERP, full CRM, warehouse platform or dispute-management system.

- Do not create new modules, user stories or requirements unless necessary to correct a material gap in an already approved requirement.
- Do not expand the above decisions into elaborate workflows, approval chains, configurations or new subsystems.
- Resolve only critical ambiguities affecting financial integrity, security, privacy, data loss or feasibility of the approved MVP. Never invent owner decisions.
- Defer technical details to Plan, noncritical edge cases to feature-level specifications, and optional enhancements to backlog. Record deferred items concisely in existing documentation.
- Keep existing approved functionality and acceptance criteria; do not remove essential safeguards in the name of simplicity.
- Avoid new documents except the checklist and any minimal summary required by the existing workflow. Update existing files in place.

## Close Phase 02

Update the existing parent spec suite, decision log, open questions, feature registry, changelog and README as applicable. Record the owner-approved decisions with actual approval date and stable IDs; close OQ-27–OQ-36 only where the approved rules resolve them. Preserve all previous decisions, including OQ-01–OQ-26. Record SCOPE-01 as an approved scope-control decision. Do not amend Constitution v1.0.0 unless a genuine conflict requires owner approval. Keep the official logo deferred, visual identity provisional, and final technology stack pending Plan. OQ-06 (ID retention/deletion) remains a mandatory pre-production gate; do not invent a retention period.

## Execute Phase 03 — /speckit.checklist

Create one concise requirements-quality checklist at `specs/000-mkms-mvp/checklists/requirements.md` (or the existing equivalent path). This is a review of specification quality, not runtime testing or technical design.

Check the existing requirements against:

1. Scope: all ten approved domains covered; MVP boundaries and non-goals preserved; no unnecessary features.
2. Completeness and clarity: approved owner decisions represented; roles, inputs, outcomes, states and business rules understandable; no contradictory or ambiguous critical requirements.
3. Financial integrity: donations, custody, reserved transfers, expense review, split payments, reimbursements, opening balances and carryover reconcile without double counting; disputed operations preserve history.
4. Operational integrity: requested, approved, prepared, handed-over and distributed bags distinguished; partial delivery, returns, damage, disputed quantities and named/unnamed linking reconcile; in-kind consumption remains separate from cash.
5. Beneficiary privacy and permissions: optional private ID documents, separate upload/view, campaign access, least privilege, restricted exports, auditability, deferred retention gate.
6. Historical imports: preview, review, duplicate detection, reconciliation, unknown delivery status and authorized commit.
7. Usability: Arabic RTL, mobile-first, minimal required fields, fast data entry, accessible and clear errors.
8. Verifiability and traceability: measurable acceptance criteria, stable unique IDs, links to approved decisions and Constitution, consistent terminology, no unsupported claims.
9. Readiness: identify only genuine planning blockers; explicitly separate deferred pre-production decisions from planning blockers and technical decisions to be evaluated during Plan.

Use checklist IDs and cite actual requirement IDs or document sections. Mark each item Pass, Fail, or Deferred with a short evidence reference. Correct minor documentation inconsistencies within approved scope; report material conflicts for owner decision. Do not mark items passed without evidence. Run lightweight document checks for IDs, links and arithmetic where possible. Do not create runtime tests or claim runtime validation. No need to increase requirement counts merely to satisfy the checklist.

## Execution restrictions

Do not execute `/speckit.plan`, `/speckit.tasks`, `/speckit.analyze`, or `/speckit.implement`. Do not write application code, UI screens, database schemas, migrations, API contracts, configure Supabase, install dependencies or deploy services. Do not approve the candidate technology stack on behalf of the owner. Do not restart the workspace.

## Final report (concise)

Return:
- Phase 02 closure and Phase 03 checklist status.
- Created/updated files and recorded decisions.
- Checklist totals: Pass / Fail / Deferred, with evidence for any failure.
- Material changes to requirement counts, if any, and justification.
- Actual document verification results, clearly separate from runtime tests (not executed).
- Remaining critical blockers, deferred items and assumptions. If none, say so based on actual review.
- Readiness recommendation for Plan, not authorization to begin it.

STOP. Wait for explicit owner approval before proceeding to `/speckit.plan`. Keep the report short and avoid another round of nonessential clarification questions.
