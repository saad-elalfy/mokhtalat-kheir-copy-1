# Mokhtalat Kheir --- Phase 05 /speckit.tasks

## 1. Owner authorization

The owner explicitly approves Phase 04 Technical & UX/UI Plan, its logical data model and Excel import rules, UX architecture, six implementation increments, and the following stack: React, TypeScript, Tailwind CSS, Lucide, Supabase PostgreSQL, Auth, Private Storage and RLS. Retain Zod, GitHub and the approved plan's maintained Excel library selection approach. Do not add shadcn/ui or heavy charting by default. Exact Excel package/version remains subject to compatibility and security verification; do not invent an approved version.

Execute Phase 05 only, using the project's existing Spec Kit-inspired workflow. If native slash commands are unavailable, perform the equivalent documentation workflow; do not install tooling to simulate them.

## 2. Baseline and approval records

Read the actual existing constitution v1.1.0, spec.md, plan.md, data-model.md, ux-plan.md, permission-matrix.md, workflows.md, clarifications.md, traceability-matrix.md, requirements checklist, UX principles, decision log and open questions. Treat them as authoritative; preserve all approved business rules and stable IDs. Record the owner approval with the next available decision ID, update DEC-006 and OQ-14 to approved, and record approval of the planning-level OQ-34 rules without pretending the implementation has been tested. Close Phase 04 and record Phase 05 as authorized. Sync stale project-overview.md status without rewriting it. If actual files contradict the reported baseline, identify the discrepancy rather than silently overwriting decisions.

Reported baseline: 32 US, 61 FR, 17 NFR, 33 BR, 29 AC, 20 EC, 10 SC, 36 OQ, 42 permission rows, 43 checklist items (38 pass, 5 deferred before plan approval), DEC-047 latest reported decision. Reconcile actual counts; do not force them. Update only affected checklist statuses with evidence. Preserve OQ-06 ID retention/deletion as a mandatory pre-production gate, OQ-13 official logo deferred and OQ-12 provisional identity. No real personal data in development or generative AI services.

## 3. Deliverable: one executable task list

Create `specs/000-mkms-mvp/tasks.md` only as the new task artifact. Use concise Markdown checkboxes and stable unique task IDs (T001 onward). Group by the six approved increments. Each task must specify a concrete outcome, affected module/story/requirement or acceptance IDs, dependencies, intended file/component or area, and a concise verification condition. Use proposed paths when actual implementation files do not yet exist. Mark \[P\] only for genuinely independent tasks. Keep all tasks unchecked. Do not invent estimates, tickets, owners or completed work.

Example format (illustrative only):

-   [ ] T001 --- Establish approved app foundation (MOD-01; relevant actual FR/NFR IDs). Area: app shell/config. Depends: none. Done when: documented build and RTL shell checks pass.

Prefer cohesive, testable vertical slices over separate microtasks for every field, button or document. No arbitrary task-count target. Every approved requirement must map to a task or an explicit release gate; reuse existing traceability rather than duplicating specifications.

## 4. Six implementation increments

### Increment 1 --- Foundation, authentication and campaigns

Plan tasks for environment configuration, GitHub/version control, app shell and reusable minimal RTL components, Supabase schema/migration foundation, authentication, profiles and campaign membership, role/campaign isolation and default-deny RLS, campaign lifecycle and authorized access. Include secure initial admin provisioning, no privileged secrets in client bundles, synthetic test data, and negative authorization tests. Provide a working authenticated campaign flow as the increment outcome.

### Increment 2 --- Financial workflows

Plan tasks for cash/in-kind donations, expense recording/review, central treasury and member custody, transfers and recipient confirmation, disputes, personal purchases and reimbursements, reversals and surplus handling. Preserve approved distinctions between cash, expenses, liabilities, reserved amounts and available custody. Require trusted atomic database transactions, concurrency protection, idempotency and append-only audit history; UI visibility is not authorization. Include decimal precision, ROUND_HALF_UP, mixed-payment splits, no self-review, partial/multi-expense settlement, insufficient balance and duplicate submission tests. Verify the approved AC numerical examples, including internal transfers not affecting aggregate cash or revenue/expense, and reimbursements not double-counting expenses.

### Increment 3 --- Beneficiaries and private ID documents

Plan permanent beneficiary profiles, campaign-specific records, optional identity documents, normalized unique national ID when supplied, shared phones, manual duplicate review/merge, and private uploads with restricted viewing. Separate upload from view permissions, enforce campaign/role scope and short-lived authorized access, mask identifiers in lists and exclude ID images from exports. Test unauthorized direct access, conflicting identities and shared phones using synthetic data. Include the production retention/deletion gate without inventing a retention period.

### Increment 4 --- Bag requests, preparation and distribution

Plan quantity-first requests with optional names, preparation/batches, member custody and confirmation, named/unnamed distribution, returns, damage/loss and disputed movements. Enforce quantity conservation, no negative inventory, no double counting and later named linking within the original quantity. Include partial delivery, return confirmation and dispute reservation tests. Keep in-kind consumption simple; no advanced warehouse system.

### Increment 5 --- Home, reports and Excel

Plan role-filtered home quick actions and personal custody, authorized campaign summaries and reports, Excel import preview/mapping/validation/reconciliation, repeat-file and overlapping-row detection, manual duplicate review, source references, blank delivery status غير محدد, and authorized exports/printing. Verify maintained Excel library provenance, version and compatibility before installation in implementation. Protect PII and neutralize spreadsheet formula injection in exports; validate untrusted imports. No heavy charting by default. Home must prioritize daily tasks, not decorative statistics. Do not introduce notifications or other functionality merely because an illustrative mockup showed it.

### Increment 6 --- Integrated QA, usability and release readiness

Plan end-to-end regression tests across the approved scenarios, financial reconciliation and concurrent operations, RLS/storage negative tests, audit integrity, mobile RTL/accessibility, slow or interrupted network and safe retries, Excel overlap/reimport, backup/restore drill and volunteer usability testing. Require actual evidence before claiming pass. Include deployment readiness, environment/secret checks and owner approval gates; production release remains blocked by OQ-06 until the owner approves a retention/deletion policy and its implementation is verified. Do not deploy in this phase.

## 5. UX-01 is a task acceptance constraint

Use the approved ux-plan.md and its ten screens; do not redesign or add screens unnecessarily. Every task touching UI must preserve one primary goal per screen and one primary action per task-focused screen, mobile-first Arabic RTL, role-filtered navigation, minimal mandatory fields, safe smart defaults, progressive disclosure, accessible touch targets, clear feedback and recoverable form state. Preserve security and financial integrity. Use simple Arabic labels and shared components. Home is task-oriented, with daily workflows reachable in at most two navigation interactions as a future test target. Test simple donation ≤15 seconds and simple expense ≤30 seconds with representative volunteers; these are unverified targets, not completed results. Avoid extra dashboards, complex menus and decorative UI. Keep the existing provisional visual identity and text logo.

## 6. Dependencies and quality gates

For each increment, state prerequisites, runnable outcome, essential acceptance checks and a stop/review checkpoint. Tests should be planned before or alongside the corresponding implementation, not postponed entirely to final QA. Explicitly cover all 42 permission actions through relevant positive/negative checks, using the approved matrix rather than inventing roles. Map all 29 acceptance criteria and 10 success criteria to tasks or future verification gates. Ensure P01--P16 and SCOPE-01 remain covered. Identify critical external prerequisites (Supabase project, GitHub access, environment variables, test environment, owner release decisions) without provisioning anything. No real secrets or credentials in docs. No full offline sync, new modules or additional architecture layers unless already approved. If a genuine critical conflict exists, flag the affected tasks and stop for owner decision; defer noncritical details to the relevant implementation task.

## 7. Minimal documentation updates

Update in place only affected sections of decision-log.md, open-questions.md, traceability-matrix.md, summary.md, requirements checklist, project-overview.md, changelog.md and README.md as needed. Preserve constitution, specification, workflows, permissions and approved plan content unless a material conflict requires explicit owner approval. Do not regenerate documents or add separate task files, tickets, or a new clarification round. Use the existing file locations in the workspace.

## 8. Verification and completion report

Run documentation-only checks for unique task IDs, valid dependency references, no dependency cycles, valid relative links, coverage of approved requirements/acceptance criteria, preserved IDs and permission rows, and consistent approval/deferred statuses. Report only checks actually executed. Do not present template build/typecheck as application testing. No need to run unrelated builds solely for this documentation phase.

Return a concise report: Phase 04 approval and Phase 05 status (Drafted --- Pending Owner Review or Blocked); files created/updated; decision IDs and OQ statuses; task totals by increment, dependency/parallelism summary, coverage and gaps; planned quality gates; actual document checks; remaining blockers and deferrals; readiness for Phase 06. Clearly distinguish planned tests from executed checks.

## 9. Hard stop

Execute only `/speckit.tasks`. Do not start `/speckit.analyze`, `/speckit.implement`, application code, UI screens, executable SQL/migrations, dependency installs, Supabase/GitHub provisioning, API implementation or deployment. Do not mark tasks complete. STOP and wait for explicit owner approval before Phase 06 Analyze or any implementation.
