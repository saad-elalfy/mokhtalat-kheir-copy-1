# Mokhtalat Kheir — Phase 07 /speckit.implement
## Increment 01 — Foundation, Authentication & Campaigns (T001–T007 only)

### 1. Owner authorization
The owner approves Phase 06, the 38-task baseline, findings F-01–F-05 and their minimal resolutions below, and authorizes implementation of Increment 01 only. Constitution v1.1.0, UX-01, SCOPE-01, all approved requirements, permission matrix and stack remain binding. Project: Mokhtalat Kheir (خير المختلط), MKMS MVP v1.0.0, an informal local community group, not a registered charity.

Treat `/speckit.implement` as the workflow label if native Spec Kit commands are unavailable. Do not install Spec Kit merely to run this phase.

### 2. Read baseline and record approval
Read the actual workspace files before editing: `.specify/memory/constitution.md`, all documents under `specs/000-mkms-mvp/` including `tasks.md`, `plan.md`, `data-model.md`, `ux-plan.md`, `permission-matrix.md`, `workflows.md`, `clarifications.md`, `traceability-matrix.md`, `summary.md`, `checklists/requirements.md`, and relevant `docs/` and README. Inspect existing source, package manifest, lockfile and environment configuration. Verify T001–T007 exact wording, dependencies, Done when clauses and referenced requirements. Do not infer task descriptions from this prompt. If baseline is missing or materially inconsistent, stop and report.

Record DEC-049 (Phase 05 approval and Phase 06 entry) and the next available decision ID for Phase 06 approval and Increment 01 authorization, checking existing IDs first. Use actual dates; preserve historical dates. Synchronize stale approval/status headers (F-02/F-03) only; retain historical decisions and mark superseded labels rather than erase history. No substantive changes to approved requirements or architecture. Record approved findings resolutions in the decision log and affected task notes only:

- F-01: private receipt bucket and its access policies belong to T010; signed ID URL issuance uses Supabase Edge Functions in T019, not a separate Express server. Verify caller identity, campaign scope and explicit permissions server-side before issuing short-lived URLs and auditing access. These are future tasks, not authorized now.
- F-02/F-03: minimal status synchronization, no wholesale rewrites.
- F-04: if T016 UI changes affect T015, rerun affected checks. T030 must verify Excel package provenance/version before installation. Neither task is authorized now.
- F-05: SC-010 remains a human release approval gate in T038, not an automated test.

### 3. Environment preflight and owner setup
Use existing React + TypeScript + Tailwind CSS + Lucide template, Supabase PostgreSQL/Auth/RLS, Zod and GitHub. Avoid shadcn/ui, heavy charting, unrelated dependencies, Express server and generative AI processing. Do not install Excel libraries yet. Respect existing runtime configuration (including port 3000/HMR constraints where applicable). Use package manager matching the lockfile; verify compatible dependencies and preserve reproducibility.

Check whether the owner-controlled private GitHub repository `mokhtalat-kheir` and a non-production Supabase project (suggested `mokhtalat-kheir-dev`) already exist and are connected. Never assume access or create duplicate resources. If missing, provide exact manual setup steps and identify the owner action required:

1. GitHub: create or connect private repository at https://github.com/new; verify owner and remote, preserve existing history, avoid force push. If no connector or permission, report and provide safe local handoff instructions. Do not publish publicly.
2. Supabase: at https://supabase.com/dashboard create or select a development project only; owner chooses region, password and plan. Verify project reference and that it is not production before applying anything. Keep production separate and defer its provisioning. Use a single dev environment now unless approved plan requires otherwise.
3. Configure environment through supported secure settings. Use `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY` (or compatible publishable key as supported by the client). Provide `.env.example` with placeholders, ignore actual `.env` files and secrets, never log or commit keys/passwords. Service-role/secret keys are server-only and must never appear in VITE variables, browser bundles or chat. Do not request secrets pasted into the conversation. No service-role key needed client-side.
4. Configure dev Auth redirect URLs and site URL to the actual authorized preview origin; avoid broad wildcard redirects. Use approved invite/admin provisioning flow, no public self-assignment of roles. Owner bootstrap must be trusted, documented and not based on a hardcoded email/password or client-supplied role. Use synthetic test accounts only.
5. Verify actual connectivity with non-sensitive checks. Apply versioned migrations only to the confirmed dev target, using supported tooling and permissions; do not claim a migration ran if it did not. If CLI or network access is unavailable, provide migration files and exact owner-run instructions, mark affected tasks blocked and wait for evidence. No destructive reset or production operations.

If external services are unavailable, implement only independent authorized tasks whose prerequisites are satisfied. Do not substitute mock authentication, localStorage authorization or fake data persistence for Supabase. Stop before dependent tasks and clearly distinguish local work from live integration. No spending or external provisioning without owner action/authorization.

### 4. Execute only T001–T007
Use the exact approved task list as the source of truth. Follow dependency order and only use [P] where genuinely independent. Keep all T008–T038 unchecked and unimplemented. Do not add new task IDs or modules. Implement the minimum working foundation specified by these seven tasks, including only the applicable portions of:

- Project structure, environment validation, shared RTL/mobile-first shell and minimal reusable UI components.
- Versioned foundation migrations for approved identity/team, campaign and membership entities; constraints, foreign keys and RLS as specified. Do not create later financial, beneficiary, bag or Excel schemas prematurely unless explicitly required by T001–T007; flag any conflict instead of expanding scope.
- Real Supabase authentication, session lifecycle, sign-out, protected routes, safe initial admin provisioning and approved team/role management. Enforce permissions at database/server level, not only UI. Never trust editable user metadata for authorization. Deny anonymous and unauthorized access by default.
- Campaign creation/selection and membership workflows within approved scope; role-filtered navigation and campaign isolation. Do not implement financial closure/carryover logic or other later workflows early. If an action depends on future increments, disable it clearly rather than simulate success.
- Minimal Arabic RTL login, home/shell and administration/campaign surfaces required by the tasks. Future module navigation must not imply working functionality; hide or clearly mark unavailable items. No extra screens, decorative dashboards or fake statistics.
- Foundation verification T007 and any task-specific checks required by the actual task list.

For each task: read its dependencies and acceptance criteria; implement narrowly; run relevant checks; record evidence; mark `[x]` only when every Done when condition is met. Otherwise leave unchecked with reason. Do not alter acceptance criteria to make a task pass. Keep existing approved documents intact except authorized status notes, task checkboxes and concise implementation evidence. Use one compact report, not additional documentation unless necessary for setup or task acceptance.

### 5. UX-01 and security requirements
Arabic-first, RTL, mobile-first, one primary action per task-focused screen, minimal required inputs, predictable navigation, accessible contrast and touch targets at least 44×44px, clear loading/empty/error/success states, preserve input on recoverable errors. Use provisional branding and interim text logo. No unnecessary UI library or new screens. The final donation/expense timing and two-tap targets are future usability targets, not claims for this increment.

Enforce least privilege for Admin, Supervisor and Member exactly as the 42-row matrix specifies for implemented actions. Test campaign isolation and role escalation denial directly against the data layer, including direct requests that bypass UI. Avoid recursive RLS policies and insecure privileged functions; if trusted functions are required, restrict execution, validate caller and use safe search paths. Never expose raw secrets or sensitive logs. Use synthetic data only; no real beneficiary records, IDs or photos. OQ-06/DEC-017 remains a mandatory pre-production gate; ID deletion remains denied until approved and verified. No ID feature implementation in this increment.

### 6. Verification gate
Run the actual task-defined tests and, where applicable, the following minimum checks. Report command, environment, expected/actual result and pass/fail/blocked status. Do not invent results.

- Clean dependency install if required, typecheck, lint where configured, production build and actual preview smoke test.
- Apply foundation migrations to confirmed dev database; verify schema constraints, RLS enabled and expected policies. Verify reproducible migration sequence using a safe disposable environment if available; never reset shared data.
- Real authentication: valid login, invalid credentials, session restoration, sign-out, anonymous protected route/data denial; test only flows in approved spec.
- Role tests using separate synthetic Admin, Supervisor and Member accounts: permitted actions succeed; unauthorized team/role changes, direct API access and privilege escalation fail. Verify cross-campaign reads/writes denied and allowed membership-scoped operations succeed. Include negative tests against actual RLS, not just hidden buttons.
- Campaign creation/selection and membership workflow checks against approved requirements; persistence after refresh; invalid/duplicate input handling where specified.
- Arabic RTL mobile layout, keyboard navigation, touch targets, loading/error states and simple home navigation. Check desktop responsive layout too. Do not claim volunteer usability targets achieved without actual testing.
- Secret scan of tracked files and browser build/config; confirm no real PII, no public sensitive storage, no production target, no later task changes. Review diff and run regression checks after fixes.

Use existing test tooling where possible; add only necessary lightweight testing dependencies if justified by approved tasks. Distinguish automated tests, manual observations, document checks and unexecuted tests. If live Supabase, browser, credentials or test accounts are unavailable, mark the corresponding verification blocked; a template build is not evidence of working authentication or RLS. Fix failures within current scope and rerun affected checks. Never bypass security to get a green build.

### 7. Completion report and hard stop
Return a concise report with:

1. Phase 06 closure/decision IDs and Increment 01 status: Verified — Pending Owner Approval, Partially Implemented, or Blocked, as evidence warrants.
2. Environment readiness: GitHub, dev Supabase, auth configuration, migrations, environment variables (names only), remaining owner actions; no secrets.
3. T001–T007 table: exact task title, status, files changed, acceptance evidence, blockers. Count checked/7 and total checked/38. Confirm T008–T038 remain untouched.
4. Created/modified files, migrations and dependencies with rationale; approved status-only documentation updates; commit/branch reference if actually created and available. No claim of push without confirmation.
5. Implemented user-visible workflows, role permissions and preview instructions; explicitly identify unavailable future features.
6. Verification table with actual commands/results, live RLS/auth tests, UI checks, failures and retests, unexecuted checks and reasons. Provide sanitized evidence only.
7. Risks, deviations, unresolved prerequisites and OQ-06 release gate; any decisions needing owner approval. Confirm F-01 future work remains deferred to T010/T019.
8. Readiness verdict for Increment 02: recommend only if all seven tasks and required checks pass; otherwise list minimal remediation. Owner approval remains mandatory even if ready.

STOP after Increment 01. Do not execute T008–T038, Increment 02, integrated release QA or deployment. Do not provision production, import legacy data, or expand MVP. Wait for explicit owner approval before continuing.
