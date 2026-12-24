# Mokhtalat Kheir — Phase 06 /speckit.analyze

**Project:** MKMS MVP V1.0.0 | **Constitution:** V1.1.0 | **Mode:** Read-only consistency audit

## 1. Owner authorization

The project owner explicitly approves Phase 05, all 38 tasks (T001–T038), the six implementation increments, and entry into Phase 06. This does not authorize implementation or automatic correction of approved documents. Treat this prompt as the authorization record; propose the corresponding decision-log entry in the report, but do not write it into existing files during this audit.

Execute only the Spec Kit Analyze stage. If native `/speckit.analyze` is unavailable, follow this equivalent workflow manually in the existing Google AI Studio workspace. Do not install tooling to run it.

## 2. Read the actual baseline

Inspect the complete current files, not merely earlier completion reports:

- `.specify/memory/constitution.md`
- `specs/000-mkms-mvp/{spec,clarifications,workflows,permission-matrix,traceability-matrix,summary,plan,data-model,ux-plan,tasks}.md`
- `specs/000-mkms-mvp/checklists/requirements.md`
- `docs/{ux-ui-principles,decision-log,open-questions,feature-registry,project-overview,changelog}.md` and `README.md`

If a file is missing or unreadable, report it explicitly. Do not reconstruct it from assumptions. The preceding Phase 05 report was truncated; verify the complete tasks file independently.

Expected baseline (verify, do not force): 32 US, 61 FR, 17 NFR, 33 BR, 29 AC, 20 EC, 10 SC, 36 OQ, 48 DEC, 42 permission rows, 16 constitution principles, 43 checklist items (40 Pass, 0 Fail, 3 Deferred), 38 unchecked tasks. Approved stack: React, TypeScript, Tailwind CSS, Lucide, Supabase PostgreSQL/Auth/Private Storage/RLS, Zod, GitHub and a maintained Excel library subject to package verification. No default shadcn/ui or heavy charting.

## 3. Audit scope

Apply SCOPE-01 and UX-01. Identify material issues only; do not reopen approved decisions merely to improve wording. Check:

1. Constitution compliance: P01–P16 and approved decisions are reflected in requirements, plans and tasks.
2. Consistency: requirements, workflows, permission matrix, data model, UX plan and tasks agree; identify contradictions, ambiguities and duplicated responsibilities.
3. Coverage: map each US/FR/NFR/BR/AC/EC/SC and permission row to relevant implementation and verification tasks. A reference alone is not proof of substantive coverage. Distinguish deferred gates from missing coverage.
4. Task quality: unique IDs, clear outcomes, prerequisites, acceptance criteria, testability, realistic granularity and no scope creep. Verify all dependencies exist, no cycles, and parallel tasks genuinely avoid conflicting work.
5. Readiness: verify external provisioning, environment configuration, secure secrets handling, test data, migration ordering and verification prerequisites are represented as future tasks, not claimed complete.

Expected increments:

| Increment | Tasks | Focus |
|---|---|---|
| 1 | T001–T007 | Foundation, authentication, campaigns |
| 2 | T008–T016 | Financial workflows |
| 3 | T017–T021 | Beneficiaries and private IDs |
| 4 | T022–T027 | Bag requests, preparation, distribution |
| 5 | T028–T033 | Home, reports, Excel |
| 6 | T034–T038 | Integrated QA, usability, release readiness |

## 4. High-risk invariants

Verify that the actual task acceptance criteria and planned tests cover:

- Derived balances, EGP decimal precision and ROUND_HALF_UP, atomic trusted database transactions, concurrency and idempotency; no negative available custody or double posting.
- Internal transfers reserve pending/disputed amounts, require recipient confirmation, have no automatic expiry, and do not change campaign revenue or expense.
- Explicit mixed funding, personal reimbursement after review, partial/multi-expense allocations, no double expense or overpayment, no self-review, Admin-only reversals with audit history.
- Campaign closure/reopening and surplus disposition preserve financial history and donor restrictions.
- Permanent beneficiary records, shared phones, unique normalized ID when supplied, manual duplicate resolution, no automatic merge of conflicting IDs.
- Private ID storage, least privilege, campaign isolation, authorized short-lived access, no public URLs or sensitive exports by default; no real IDs in development/testing or generative AI. Verify RLS and storage policies are planned and tested independently of UI restrictions; privileged credentials never reach the browser.
- Bag conservation, pending/disputed reservations, confirmed returns, reviewed damage/loss, named/unnamed reconciliation without double counting, in-kind valuation separate from cash.
- Excel preview, normalization, duplicate and partial-overlap detection, repeat-import protection, source traceability, summary exclusion, blank status = غير محدد. T030 must verify the maintained package/version and supply-chain safety; T031–T032 must implement and test the approved rules.
- Append-only audit history, backup/restore verification, and safe recovery from interrupted mobile requests.

Use the approved numerical acceptance examples as document-level checks, including 10,000 donations minus 2,000 campaign expense minus 500 reimbursement = 7,500 cash; 2,500 expenses; zero liability. Internal transfer of 3,000 has no aggregate cash/revenue/expense impact. Mixed purchase 1,500 = 1,000 custody + 500 personal. Linking 10 of 20 unnamed bags preserves total 20. Do not claim runtime verification.

## 5. UX/UI audit

Verify all ten approved screens and daily workflows are covered without adding screens or features. Check mobile-first Arabic RTL, one primary goal/action per task screen, role-filtered navigation, minimal required fields, progressive disclosure, useful defaults, accessible touch targets and contrast, feedback/error prevention, and preserved form input on recoverable errors. Home must prioritize daily actions rather than unnecessary statistics.

Confirm future representative-user tests measure donation ≤15 seconds, expense ≤30 seconds, daily workflows ≤2 navigation interactions from home, one primary action, and minimal/no training. These are untested targets, not achieved results. Security and financial integrity take precedence over speed.

## 6. Gates and severity

Preserve OQ-06 / DEC-017 and CHK-023 as a mandatory pre-production national ID retention/deletion gate (including PM row 25 and T038). Do not invent a retention period. No real sensitive data before appropriate privacy/security controls and owner authorization. OQ-12 provisional branding and OQ-13 official logo are non-blocking deferrals. OQ-14 and planning-level OQ-34 were approved; runtime verification remains pending.

Classify findings as Critical (constitutional, financial, security/privacy or implementation-blocking conflict), High (material coverage/dependency or acceptance gap), Medium (meaningful but non-blocking issue), or Low (minor documentation issue). Provide evidence with exact file/section and IDs, impact, minimal proposed correction, and whether it blocks implementation or only release. Do not manufacture findings or require extra clarification rounds for minor issues.

## 7. Read-only execution restrictions

- Do not modify, regenerate, rename or delete any existing document, task, checklist, decision log or source file. Do not mark tasks complete.
- Do not write application code, SQL, migrations, UI, APIs, tests, dependencies or configuration; do not provision Supabase/GitHub or deploy.
- Read-only document checks and dependency/coverage analysis are allowed. Any temporary analysis scripts must remain outside the project and not alter its files.
- Return the report in chat. No new persistent documentation is required. Propose corrections separately for owner approval; never apply them automatically.
- Do not execute `/speckit.implement` or begin any implementation increment.

## 8. Completion report

Provide a concise, evidence-based report:

1. Phase 06 status: Reviewed — Pending Owner Approval, or Blocked — Pending Resolution.
2. Files actually inspected, missing files, and confirmation that existing files remain unchanged (verify if possible).
3. Baseline counts and discrepancies; task dependency and parallelism results.
4. Coverage table with actual covered/total counts, distinguishing substantive coverage from references and deferred gates.
5. Findings table: ID, severity, evidence, impact, minimal proposed fix, blocking status. State explicitly if no findings in a category.
6. Financial, security/privacy, UX and scope audit conclusions; document checks performed versus runtime/security/usability tests not executed.
7. Remaining gates and external prerequisites; proposed decision-log entry for Phase 05 approval and Phase 06 entry (use next available ID only after checking existing IDs).
8. Readiness verdict: READY FOR OWNER APPROVAL, or BLOCKED, with reasons. If ready, recommend starting only Increment 1 (T001–T007) after explicit approval, with its verification gate before Increment 2. If blocked, propose the smallest necessary corrections and targeted re-audit.

**STOP. Wait for explicit project owner approval before any correction or implementation. No automatic progression.**
