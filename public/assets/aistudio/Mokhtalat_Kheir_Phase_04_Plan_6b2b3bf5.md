# Mokhtalat Kheir — Phase 04 /speckit.plan

## 1. Owner authorization and scope

The owner explicitly approves Phase 03, Constitution v1.1.0, P16 / UX-01, and entry into Phase 04. Record these approvals in the existing decision log and changelog. Mark Phase 03 approved. Execute only the planning phase of the adapted Spec Kit workflow; do not assume native CLI commands are available.

Project: Mokhtalat Kheir (خير المختلط), MKMS MVP V1.0.0, an informal local charity group in Mansoura, Egypt. The objective is to replace cumbersome spreadsheets with a simple mobile-friendly tool for daily charity operations. Enforce SCOPE-01 and UX-01: **One Page, One Primary Goal**. Do not expand the MVP or reopen approved decisions unless a material financial, security or data-integrity conflict is discovered.

## 2. Read the existing baseline first

Inspect the actual workspace documents before planning:

- `.specify/memory/constitution.md` (v1.1.0, P01–P16)
- `docs/ux-ui-principles.md`, decision-log.md, open-questions.md, feature-registry.md, changelog.md and project-overview.md
- `specs/000-mkms-mvp/spec.md`, clarifications.md, workflows.md, permission-matrix.md, traceability-matrix.md, summary.md
- `specs/000-mkms-mvp/checklists/requirements.md`

Preserve existing IDs, history and approved decisions. Expected baseline: 32 US, 61 FR, 17 NFR, 33 BR, 29 AC, 20 EC, 10 SC, 36 OQ, 46 DEC, 42 permission rows and 43 checklist items (38 Pass, 5 Deferred). Verify rather than assume these counts. Report discrepancies; do not silently rewrite requirements.

## 3. Technical architecture and stack decision

Evaluate the proposed stack against the actual Google AI Studio environment, deployment compatibility, simplicity, maintainability, cost, Arabic RTL and security:

- React + TypeScript, Tailwind CSS, Lucide; optionally shadcn/ui if compatible and useful.
- Supabase PostgreSQL, Auth, private Storage and Row Level Security.
- Zod validation, SheetJS or a suitable Excel library, GitHub version control.

Prefer the smallest viable stack. Reuse compatible existing tooling. Compare alternatives only where a material tradeoff exists. Identify hosting, authentication and server-side trusted execution boundaries; never expose privileged credentials to the browser. Explain any environment limitations, external setup, expected cost categories and dependencies. Do not invent verified prices or capabilities. Recommend one stack with reasons and record DEC-006 / OQ-14 as proposed pending owner approval, not finally approved. Do not install or configure anything.

## 4. Logical data and operational design

Produce a concise logical data model (entities, relationships, key constraints and ownership), not executable SQL or migrations. Cover the existing modules only: users/team, campaigns, donations (cash and in-kind), expenses, financial custody/transfers, beneficiaries/documents, bag requests, preparation/distribution, reports and Excel import/export.

Preserve these approved invariants:

- Distributed custody plus central treasury; distinguish collector, actual custodian and recording user. Derive balances from auditable operations; never use editable totals as the source of truth.
- Internal transfers are not income or expenses. Pending transfers reserve sender funds; receiver confirms; disputed handovers remain reserved until authorized resolution. No automatic expiry.
- Personal purchases create obligations; mixed funding is explicitly allocated. Reimbursements may be partial or cover multiple expenses, with allocation per expense after review. Prevent duplicate expenses, overpayment and overspending. Only Admin may reverse financial operations with documented reason.
- No self-review of expenses; preserve actual financial effects during disputes. Use EGP decimal arithmetic and ROUND_HALF_UP to two decimal places; optional receipts.
- Campaign closure reconciles open operations; surplus may be retained or transferred with authorization and donor-purpose restrictions. Carryover is not new revenue or expense. Admin-only reopening with audit history.
- Beneficiary profiles are separate from campaign participation. Shared phones are allowed; national ID is unique when supplied; conflicting identities require manual review. Preserve history during merges.
- Bag requests may be quantity-first without names. Distinguish preparation, custody handover, final distribution, returns, damage and loss. Reserve disputed quantities; confirm returns; prevent double counting and negative quantities. Later named linking must not increase distribution totals.
- In-kind quantities support partial consumption; estimated values remain separate from cash.
- Plan atomic transactions, concurrency protection, idempotency and audit trails for critical operations without overengineering. Define trusted operation boundaries and failure recovery at a high level, not detailed API contracts.

For Excel, resolve the planning portion of OQ-34: propose normalization and candidate matching by approved field combinations, source-row tracking, repeat-import protection, partial overlap handling, preview and manual review. Never silently merge or discard legitimate repeated transactions. Blank delivery status remains غير محدد. Exclude summary rows and reconcile totals. No actual import now.

## 5. Security and privacy

Use the approved 42-row permission matrix as the authoritative baseline. Enforce campaign scope, least privilege and default deny in backend authorization as well as UI. Admin-only financial reversals; supervisor access to sensitive data only when explicitly authorized. Members see their own relevant operations, not unrestricted campaign or cross-campaign personal data.

Plan private ID image storage, authorized upload/view separation, short-lived access, audit logs, masked identifiers and restricted exports. No real IDs in development/test or generative AI services. Plan secure backup, restore and deletion capabilities without inventing a retention period. OQ-06 / DEC-017 remains a mandatory pre-production gate; do not deploy until owner approves the retention/deletion policy. Keep official logo and final visual identity deferred/provisional as previously approved.

## 6. UX/UI Architecture — mandatory

Use `docs/ux-ui-principles.md` as the binding design reference. Plan all ten areas below concisely, prioritizing mobile daily workflows rather than administrative complexity.

1. **Information Architecture:** group existing functions by user intent and role.
2. **Sitemap:** a compact screen map, distinguishing daily tasks from occasional administration. Avoid creating a screen for every database entity.
3. **User Flows:** show short paths for recording donations/expenses, confirming transfers, registering beneficiaries, requesting bags and recording distribution. Include only necessary review and error paths.
4. **Screen Objectives:** for each proposed screen identify target role, one primary goal and essential information.
5. **Primary Actions:** one dominant action per task screen; secondary actions remain visually subordinate. Dashboards may contain related shortcuts with a clear overall purpose.
6. **Navigation Structure:** predictable Arabic labels, role-based visibility, easy return to home and primary workflows within two navigation interactions where feasible.
7. **Design System:** lightweight shared tokens/components, provisional brand colors, Arabic typography, readable contrast, accessible touch targets, consistent forms and feedback. Avoid decorative clutter and unnecessary cards or charts.
8. **Low-fidelity Wireframes:** provide compact text/Markdown sketches for the main daily screens only; no rendered UI, HTML, React, high-fidelity mockups or implementation. Reuse layouts for similar screens.
9. **Responsive Behavior:** mobile-first RTL, comfortable one-handed input, desktop adaptation, no unnecessary horizontal scrolling, clear keyboard and focus behavior.
10. **Usability Acceptance Criteria:** define future test scenarios and how to measure them with representative users. Targets: simple donation ≤15 seconds, simple expense ≤30 seconds, primary workflows ≤2 navigation interactions from home, one primary action per task screen, minimal/no training for routine tasks. These are targets, not measured results.

### Screen planning rules

Use a single compact screen inventory table: screen / role / goal / primary action / essential fields or information / secondary actions. Start from the existing workflows, not a new feature list. Suggested Arabic labels: الرئيسية، التبرعات، المصروفات، عهدتي، التحويلات، المستحقون، طلبات الشنط، التوزيع، التقارير. These are illustrative, not mandatory separate screens.

The home screen should prioritize the user's daily tasks and relevant pending actions. Do not show every module or every KPI to every member. Use smart defaults for known campaign, date and member; keep optional details collapsed; require only fields needed for integrity. Preserve entered data on recoverable errors. Show clear Arabic success, error, empty and loading states. Confirm sensitive actions and prevent duplicate submission. Never bypass permissions, required review or financial safeguards for speed. Keep Arabic labels understandable to non-technical volunteers.

## 7. Implementation and verification strategy (planning only)

Propose a small number of dependency-ordered implementation increments: foundation/auth and campaigns; financial workflows; beneficiaries and private documents; bag requests and distribution; reports and Excel; integrated QA and release readiness. Adjust order if actual dependencies require it. Do not create task IDs, task lists, tickets, code or estimates presented as commitments.

Map planned components and verification scenarios to existing requirements and acceptance IDs. Include financial arithmetic, transfer reservations, mixed funding, reimbursement allocation, role isolation, duplicate imports, bag conservation, mobile RTL and usability tests. Distinguish document consistency checks from future runtime tests. Identify production gates and practical backup/recovery verification. No runtime success claims.

## 8. Deliverables and scope control

Create `specs/000-mkms-mvp/plan.md` as the main integrated plan. Include the logical data model and UX/UI architecture within it, or use at most two supporting Markdown files (`data-model.md`, `ux-plan.md`) only if necessary for readability. Update existing decision log, open questions, traceability, summary, checklist, changelog and README only where affected. Preserve approved constitution and specifications; do not regenerate them. Keep the plan concise and actionable.

Do not add modules, advanced ERP/accounting, public donation portals, payment gateways, advanced warehouse management, AI scoring, native apps, multi-organization SaaS or full offline synchronization. Defer noncritical refinements to the relevant feature or backlog. If a genuinely critical unresolved issue prevents a safe plan, state it clearly with a recommended resolution; do not invent owner approval or open a broad new clarification round.

## 9. Hard execution boundary

Phase 04 is documentation and design planning only. Do NOT start `/speckit.tasks`, `/speckit.analyze`, `/speckit.implement`, application code, UI screens, database schemas/migrations, API implementation, Supabase configuration, dependency installation, deployment or production services. Do not approve the recommended stack on behalf of the owner. Do not treat workspace build/typecheck as application or usability verification.

## 10. Completion report and approval gate

Return a concise report with:

- Phase 03 closure and Phase 04 status: Drafted / Pending Owner Review, or Blocked if genuinely necessary.
- Actual created/updated files and baseline discrepancies, if any.
- Recommended stack, rationale, environment constraints and explicit owner decision needed for OQ-14.
- Logical architecture and data integrity summary.
- Screen inventory, navigation and primary user flows summary; how UX-01 is enforced.
- Implementation increments and verification strategy.
- Actual document checks performed, remaining risks, deferrals and blockers (including OQ-06); distinguish unexecuted runtime/usability tests.
- Any unapproved proposals or assumptions, and readiness for the next phase.

STOP. Wait for explicit owner approval of the plan and technology stack before Phase 05 /speckit.tasks or any implementation work.
