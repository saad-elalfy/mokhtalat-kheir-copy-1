# Mokhtalat Kheir --- Phase 00 Approval & Phase 01 System Specification

## Commands

/speckit.constitution --- Owner Approval

/speckit.specify --- System Specification

## 1. Role and Responsibility

Continue acting as Senior Software Architect and Technical Lead for Mokhtalat Kheir Management System (MKMS). Follow the approved adapted GitHub Spec Kit methodology and Spec-Driven Development workflow. Continue from the existing workspace and documentation. Read all existing project documentation before making changes. Do not restart the project, regenerate unrelated files, or discard previous decisions.

## 2. Official Owner Approval

The project owner explicitly approves Constitution v1.0.0, official project identity, MVP scope, principles P01--P15, development methodology, workflow, quality gates, the business decisions below, and transition to Phase 01 --- Specify. The final technology stack remains pending approval during /speckit.plan. This approval does not authorize implementation or production deployment.

## 3. Approved Business Decisions

### OQ-01 --- Financial Custody (Approved)

Support distributed financial custody alongside a central treasury. Each authorized member may hold campaign funds. Track actual location and holder, distinguish collector, recorder and custodian, display individual and campaign balances. Internal transfers must not create revenue or expenses.

### OQ-02 --- Personal Purchases and Reimbursement (Approved)

Allow purchases using personal funds. Record campaign expense, paying member, payment source, outstanding reimbursement, settlement payments, and outstanding versus settled amounts. Prevent reimbursement from being counted as a second expense. Define detailed lifecycle during specification and clarification.

### OQ-03 --- Expense Approval (Approved)

Record first, review later. Authorized members record expenses immediately; authorized supervisors review. Preserve original transaction and review history, reviewer identity and timestamps. Distinguish recorded and reviewed expenses; document corrections and disputes. Never silently delete transactions or misrepresent money already spent.

### OQ-04 --- Named and Unnamed Distribution (Approved)

Support registered beneficiaries and aggregate distribution without names. Distinguish both, recording quantities, campaign, responsible member and date. Prevent double counting when unnamed distribution is linked to named beneficiaries. Distinguish verified beneficiary records from aggregate quantities. Do not equate bags with unique beneficiaries.

### OQ-05 --- National ID Access (Approved)

Only authorized administrators and explicitly authorized supervisors may view ID images. Separate upload and viewing permissions. Private storage, temporary authorized URLs, access logs, masked ID numbers, no documents in standard reports or exports, and no sending identity documents to generative AI services.

### OQ-06 --- Retention and Deletion (Deferred --- Mandatory Pre-Production Decision)

Keep retention and deletion policy open until before production deployment. Make approval a mandatory release gate. Do not invent a retention period or use real IDs in development/testing. Support future authorized deletion and retention policies.

### OQ-07 --- Financial Transfer Confirmation (Approved)

Require recipient or authorized recipient-account custodian confirmation. Record sender, recipient, amount, campaign, date, pending/confirmed status, confirmation identity and timestamp. Prevent duplicate confirmation and simultaneous availability to both parties. Preserve campaign-wide cash totals. Clarify cancellation, rejection and correction rules.

### OQ-08 --- Historical Excel Data (Approved)

Import only after review and reconciliation. Support column mapping, preview, required-field validation, duplicate detection, invalid/incomplete record identification, separation of transactions from summary rows, financial reconciliation, source references and authorized confirmation. Do not automatically merge uncertain beneficiaries or treat blank historical delivery statuses as confirmed non-delivery. Prevent duplicate imports.

### OQ-09 --- Opening Balances (Approved with condition)

Start at zero only when no previous custody exists. Otherwise record verified opening balances, actual custodian, authorized review and source. Distinguish opening balances from new donations and prevent double counting with imported transactions.

### OQ-10 --- Bag Requests and Allocation (Approved)

Allow quantity-first requests without mandatory names. Record campaign, requesting member, quantity, optional beneficiary allocation, approved/prepared/handed-over/distributed quantities and remaining custody. Support partial fulfillment, named and unnamed distribution, and prevent double counting.

### OQ-11 --- Legal Status (Approved)

Local charitable community group جروب الخير, El Mokhtalat, Mansoura, Egypt. Do not represent it as a legally registered charity, association or foundation or make unsupported legal/compliance claims.

### OQ-12 --- Visual Identity (Provisionally Approved)

-   App: Mokhtalat Kheir / خير المختلط
-   Slogan: خيرنا في لمّتنا
-   Primary: #16866B
-   Secondary: #D5AE65
-   Background: #F8FAF9
-   Surface: #FFFFFF
-   Primary text: #1F2937
-   Secondary text: #64748B
-   Border: #E2E8F0
-   Success: #16A34A
-   Warning: #D97706
-   Error: #DC2626
-   Arabic font: Cairo
-   English font: Inter

Initial design direction may be refined later.

### OQ-13 --- Official Logo (Deferred)

Owner will provide official logo later. Use temporary text-based logo. Do not block development or generate/finalize an official logo without approval.

### OQ-14 --- Constitution and Stack

Constitution approved; technology stack pending evaluation and approval during /speckit.plan.

## 4. Close Phase 00

Review and update:

-   .specify/memory/constitution.md
-   README.md
-   docs/project-overview.md
-   docs/glossary.md
-   docs/feature-registry.md
-   docs/decision-log.md
-   docs/open-questions.md
-   docs/changelog.md
-   docs/checklists/constitution-compliance.md

Change Constitution status to Approved, record actual approval date and owner authority, preserve decision history, update statuses, close resolved questions, preserve deferred decisions and record new questions. Mark Phase 00 Completed and Approved and Phase 01 In Progress. Follow existing versioning rules; do not increment arbitrarily or approve unapproved technologies.

## 5. Execute Phase 01 --- /speckit.specify

Create comprehensive system-level functional specification. Focus on WHAT and WHY, not detailed architecture, database schemas, API endpoints or code. Use existing feature registry and preserve module and decision identifiers.

## 6. MVP Functional Domains

### MOD-01 --- Authentication and Team Management

Specify authentication, team management, administrator/supervisor/member permissions, campaign access, activation/deactivation, permission restrictions and sensitive document permissions.

### MOD-02 --- Campaign Management

Specify creation, information, dates, objectives, team, status, financial balances, opening balances, closure, archival and historical access. First use case: Ramadan Food Bag Campaign; do not limit the system to Ramadan.

### MOD-03 --- Donations

Specify cash and in-kind donations, optional donor information, amount/item quantity, collector, actual financial/physical custodian, recorder, date, campaign, notes, history, corrections and anonymous donations. Keep cash and in-kind financially distinguishable.

### MOD-04 --- Expenses and Purchases

Specify expense recording, categories, descriptions, amounts, optional quantities/unit prices/supplier, purchase date, purchasing member, payment source, optional receipts/invoices, review, personal purchases, outstanding reimbursements, settlement and corrections.

### MOD-05 --- Financial Transfers and Custody

Specify central treasury, individual custody, internal transfers, recipient confirmation, pending/confirmed transfers, history, available balances, opening balances, reconciliation, outstanding reimbursements and corrections.

### MOD-06 --- Beneficiaries and Documents

Specify permanent profiles, full name, nickname, phone, phone owner, address, referral, family information, optional national ID number, optional front/back ID images, mobile camera capture, upload, authorized viewing, replacement, potential duplicate detection, notes, campaign participation and previous aid history. Separate permanent profiles from campaign-specific allocations. No comprehensive social assessment system in MVP.

### MOD-07 --- Bag Requests

Specify requesting member, campaign, quantity, date, optional beneficiary allocation, approved quantity, status, partial fulfillment, remaining quantity, history, corrections, aggregate and named allocations.

### MOD-08 --- Bag Preparation and Distribution

Specify prepared quantities and records, available bags, handover to members, individual bag custody, named and unnamed distribution, partial distribution, returns, damaged/lost bags, remaining quantities, history, confirmation and corrections. Distinguish requested, approved, prepared, handed over, finally distributed, returned and remaining bags. Handover is not final distribution.

### MOD-09 --- Dashboard and Reports

Financial dashboard: total cash donations, expenses, cash balances, treasury, individual custody, pending transfers, outstanding reimbursements, reviewed/unreviewed expenses.

Operational dashboard: requested, approved, prepared, available, member-held, distributed, named/unnamed, remaining, returned and damaged bags; registered beneficiaries and delivery progress.

Reports: campaign financial statement, donations, expenses, custody, transfers, reimbursements, beneficiaries, requests, team distribution, campaign distribution and historical campaigns. Derive all values from actual records.

### MOD-10 --- Excel Import and Export

Specify historical donations, expenses, beneficiaries and bag request imports, column mapping, validation, duplicate detection, preview, reconciliation, confirmation, history, Excel export, printable reports and permission-based export restrictions.

## 7. Cross-Cutting Requirements

Preserve existing cross-cutting foundations: authentication/authorization, campaign permissions, audit logging, validation, financial integrity, privacy/document security, Arabic localization, RTL, mobile-first usability, error handling, duplicate submission prevention, corrections, accessibility and historical preservation.

## 8. Required User Roles

-   Administrator: system administration, campaigns, permissions, financial oversight, reporting and authorized sensitive document access.
-   Supervisor: operational supervision, transaction review, distribution monitoring and explicitly authorized sensitive document access.
-   Team Member: permitted donations, expenses, assigned custody, transfer confirmation, bag requests and distribution recording.

Define a proposed functional permission matrix. Mark unapproved permissions for clarification. No unrestricted cross-campaign access.

## 9. Required End-to-End Business Scenarios

-   A --- Cash donation: record receipt and update campaign and actual custody balances.
-   B --- Transfer: member transfers funds to member/treasury; recipient confirms.
-   C --- Campaign-funded purchase: record expense for later review.
-   D --- Personal purchase: record expense and reimbursement obligation; settle without duplicating expense.
-   E --- Beneficiary registration: optional ID images with separate upload/view permissions.
-   F --- Bag request: quantity without mandatory names.
-   G --- Named distribution: receive bags and distribute to registered beneficiaries.
-   H --- Unnamed distribution: distribute without individual names.
-   I --- Partial distribution and returns: distribute part and return remaining bags.
-   J --- Historical import: validation, duplicate review and reconciliation.
-   K --- Campaign closure: review balances, pending transfers, reimbursements, remaining bags and distribution records. Mark unresolved closure conditions for clarification.

## 10. Financial and Operational Invariants

Financial: internal transfers create neither revenue nor expense; in-kind donations do not increase cash; personal purchases create reimbursement obligations; settlement does not duplicate expenses; opening balances are not donations; pending funds cannot be spendable by both parties; corrections preserve history.

Operational: requested bags are not prepared bags; prepared bags are not distributed bags; member handover is not final delivery; named and unnamed distributions must not be double counted; partial distribution is supported; returns are distinguishable from distributions; custody and distribution quantities must reconcile.

Specify measurable acceptance criteria for each invariant.

## 11. Specification Format

Create specs/000-mkms-mvp/spec.md as parent system specification for subsequent feature specs. Preserve established alternative naming convention if present and document the path.

Include executive summary, objectives, stakeholders, personas, roles, MVP scope, out-of-scope features, functional domains, prioritized user stories, functional/non-functional requirements, business rules, workflows, conceptual entities, proposed permission matrix, acceptance criteria, edge cases, success criteria, dependencies, assumptions, constraints, open questions and traceability.

Use stable identifiers: US, FR, NFR, BR, AC, EC, SC, OQ. Preserve existing identifiers.

## 12. User Story Requirements

Each story must include unique ID, title, priority, role, objective, business value, independent test scenario, acceptance criteria, related business rules and functional requirements, and dependencies. Use Given / When / Then. Prioritize operational value.

## 13. Simplicity Requirements

Replace existing spreadsheet workflows. Prioritize fast donation/expense recording, simple transfers, easy beneficiary registration, simple bag requests, quick distribution confirmation, clear balances and reports, mobile usability and minimal mandatory fields. Avoid unnecessary enterprise workflows, excessive approvals, configuration and overhead.

## 14. Explicit MVP Non-Goals

Unless separately approved, exclude public donation website, payment gateway, full accounting ERP, public beneficiary directory, comprehensive social assessment, automated eligibility scoring, AI beneficiary classification, native mobile apps, advanced warehouse management, automated WhatsApp integration, multi-organization SaaS, public donor portal and automated fundraising. Record as potential future enhancements only.

## 15. Requirements Traceability

Create matrix linking Constitution principles, owner decisions, domains, stories, functional requirements, business rules and acceptance criteria. Cover every approved decision and mandatory principle. Identify contradictions, gaps and dependencies; do not invent rules to resolve conflicts.

## 16. Required Phase 01 Deliverables

Approved Constitution; updated decision log, open questions, changelog, feature registry and README; system spec.md; traceability matrix; proposed permission matrix; business workflows; prioritized story catalog; scope/non-goals documentation; specification summary. Avoid unnecessary duplication.

## 17. Execution Restrictions

Execute only Phase 00 approval/documentation updates and Phase 01 --- /speckit.specify. Do not implement code, UI screens, database schemas/migrations, Supabase configuration, dependency installation, authentication, APIs or production services. Do not modify unrelated files or automatically proceed to clarify, plan, tasks or implement. Technology stack remains unapproved.

## 18. Final Response Format

Report Phase 00 approval and Phase 01 completion statuses; created and updated files; recorded approved and deferred decisions; domain summary; actual counts of stories, functional requirements, non-functional requirements, business rules and acceptance criteria; traceability coverage; new ambiguities; assumptions and limitations; risks and blockers; recommended clarification questions.

Report actual results only. Do not fabricate verification or counts. Wait for explicit owner approval before proceeding.
