# Requirements Traceability Matrix — Mokhtalat Kheir (`MKMS`)

> **Document Path:** `specs/000-mkms-mvp/traceability-matrix.md`  
> **Parent Spec:** [`spec.md`](spec.md) · **Clarifications:** [`clarifications.md`](clarifications.md)  
> **Constitution Basis:** [`.specify/memory/constitution.md`](../../.specify/memory/constitution.md) (`v1.1.0` — Approved, incl. `P16` / `UX-01`)  
> **Status:** Updated for Phase 04 Approval (`DEC-048`) & Phase 05 `/speckit.tasks` Draft (`tasks.md`) — `2026-12-24`

---

## 1. Constitution Principles (`P01`–`P16`) → Requirements Traceability

| Principle | Title | Covered Domains | Linked User Stories | Linked `FR` / `NFR` / `BR` | Verification `AC` / `SC` |
| :--- | :--- | :--- | :--- | :--- | :--- |
| `P01` | MVP First | All (`MOD-01`–`MOD-10`) | `US-001`–`US-032` | `NFR-013`, §4.2 Non-Goals | `SC-007` |
| `P02` | Specification Before Implementation | All | All | `OQ-27`–`OQ-36` flagged cleanly | `SC-010` |
| `P03` | Mobile First | `MOD-03`, `MOD-04`, `MOD-06`–`MOD-08` | `US-006`, `US-009`, `US-016`, `US-017`, `US-020`, `US-023`, `US-031` | `NFR-003`, `NFR-004`, `NFR-013` | `AC-020`, `SC-007` |
| `P04` | Financial Integrity | `MOD-02`–`MOD-05`, `MOD-09` | `US-004`, `US-006`–`US-015`, `US-026`, `US-031` | `FR-008`, `FR-010`, `FR-015`–`FR-028`, `FR-055`, `FR-057`–`FR-060`, `BR-001`–`BR-013`, `BR-027`–`BR-029`, `BR-032`, `BR-033`, `NFR-005`, `NFR-016` | `AC-001`–`AC-010`, `AC-021`, `AC-022`, `AC-024`–`AC-026`, `SC-001`–`SC-003` |
| `P05` | Data Integrity | `MOD-03`, `MOD-06`, `MOD-08`, `MOD-10` | `US-008`, `US-016`, `US-023`, `US-028`, `US-029`, `US-032` | `FR-016`, `FR-030`, `FR-031`, `FR-045`, `FR-051`, `FR-056`, `BR-024`, `BR-026`, `BR-030`, `NFR-002`, `NFR-009` | `AC-018`–`AC-020`, `AC-028`, `AC-029`, `SC-008` |
| `P06` | Privacy by Design | `MOD-01`, `MOD-06`, `MOD-09`, `MOD-10` | `US-002`, `US-017`, `US-018`, `US-027`, `US-030` | `FR-005`, `FR-033`–`FR-035`, `FR-048`, `FR-052`, `BR-025`, `NFR-006`, `NFR-015` | `AC-018`, `AC-029`, `SC-005`, `SC-006` |
| `P07` | Single Source of Truth | `MOD-09`, `MOD-10` | `US-026`–`US-029` | `FR-046`–`FR-051`, `BR-013`, `BR-026` | `AC-019`, `AC-028`, `SC-001`, `SC-008` |
| `P08` | Auditability | All | `US-008`, `US-012`, `US-014`, `US-018`, `US-029`, `US-032` | `FR-016`, `FR-018`, `FR-021`, `FR-025`, `FR-034`, `FR-045`, `FR-053`, `FR-054`, `FR-059`, `BR-012`, `NFR-008` | `AC-010`, `AC-018`, `AC-026`, `SC-009` |
| `P09` | Modular Architecture | `MOD-01`–`MOD-10` | All | All module sections (`§5` & `§6`) | `SC-010` |
| `P10` | Security First | `MOD-01`, `MOD-05`, `MOD-06`, `MOD-10` | `US-001`, `US-002`, `US-014`, `US-018`, `US-030` | `FR-001`–`FR-006`, `FR-027`, `FR-034`, `FR-052`, `FR-059`, `NFR-006`, `NFR-007` | `AC-006`, `AC-018`, `AC-026`, `AC-029`, `SC-005` |
| `P11` | Testing & Verification | All | All (independent scenarios per US) | `AC-001`–`AC-029`, `EC-001`–`EC-020` | `SC-001`–`SC-010` |
| `P12` | No Regression | All | `US-005`, `US-008`, `US-019` | `NFR-012`, preserved IDs | `SC-009` |
| `P13` | Arabic First | All | `US-006`, `US-016`, `US-027`, `US-030` | `NFR-001`, `NFR-002`, `NFR-010`, `NFR-011`, `NFR-016` | `AC-020`, `AC-028` |
| `P14` | Human Approval | Governance | — | `OQ-06`, `OQ-14`, `OQ-22` *(provisional)*, `OQ-27`–`OQ-36` | `SC-010` |
| `P15` | Documentation First | Governance | — | Phase 00–03 artifact suite + `docs/ux-ui-principles.md` | `SC-010` |
| `P16` | Simplicity & Task-Focused UX (`UX-01`) | All (`MOD-01`–`MOD-10`) | All daily workflow stories (`US-006`, `US-009`, `US-013`, `US-016`, `US-020`, `US-023`, `US-024`, `US-031`) | `NFR-001`–`NFR-004`, `NFR-010`, `NFR-011`, `NFR-013`, `NFR-017`; [`docs/ux-ui-principles.md`](../../docs/ux-ui-principles.md) | `AC-020`, `SC-007`, `CHK-034`–`CHK-043` |

---

## 2. Decisions (`DEC-001`–`DEC-048` / `OQ-01`–`OQ-36`, `SCOPE-01`, `UX-01`)

| Decision / OQ | Summary | Status | Domain(s) | Stories | `FR` / `NFR` | `BR` | `AC` |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| `DEC-001`–`DEC-011` | Identity, Provisional Brand, Deferred Logo, Legal Status, Architecture, Stack *(pending)*, SSOT, UUID/Decimal, Privacy, RTL, Spec Kit | Mixed *(unchanged)* | All | — | `NFR-001`, `NFR-005`, `NFR-006`, `NFR-010`, `NFR-014` | `BR-025` | `SC-010` |
| `DEC-012` / `OQ-01` | Distributed Custody + Central Treasury | Approved | `MOD-03`, `MOD-05`, `MOD-09` | `US-006`, `US-013`, `US-015`, `US-026` | `FR-014`, `FR-022`, `FR-023`, `FR-028`, `FR-046` | `BR-002`, `BR-005`, `BR-013` | `AC-001`, `AC-004`, `AC-021` |
| `DEC-013` / `OQ-02` | Personal Purchases & Reimbursement | Approved | `MOD-04`, `MOD-05`, `MOD-09` | `US-010`, `US-011`, `US-026`, `US-031` | `FR-017`, `FR-019`, `FR-020`, `FR-055`, `FR-058` | `BR-009`, `BR-010`, `BR-028` | `AC-007`, `AC-008`, `AC-021`, `AC-022`, `AC-024` |
| `DEC-014` / `OQ-03` | Record-First, Review-Later Expenses | Approved | `MOD-04`, `MOD-09` | `US-009`, `US-012`, `US-026` | `FR-017`, `FR-018`, `FR-021`, `FR-059` | `BR-008`, `BR-011`, `BR-012`, `BR-027` | `AC-009`, `AC-010`, `AC-026` |
| `DEC-015` / `OQ-04` | Named & Unnamed Distribution | Approved | `MOD-06`, `MOD-08`, `MOD-09` | `US-023`, `US-024`, `US-032` | `FR-041`–`FR-043`, `FR-047` | `BR-017`–`BR-019` | `AC-014`, `AC-015`, `AC-023` |
| `DEC-016` / `OQ-05` | National ID View Restriction & Upload Split | Approved | `MOD-01`, `MOD-06`, `MOD-09`, `MOD-10` | `US-002`, `US-017`, `US-018`, `US-030` | `FR-005`, `FR-033`–`FR-035`, `FR-052` | `BR-025` | `AC-018`, `AC-029` |
| `DEC-017` / `OQ-06` | Retention & Deletion Policy | **Deferred (Pre-Prod Gate)** | `MOD-06`, `XCT-05` | `US-018` | `FR-035`, `NFR-015` | `BR-025` | `SC-006` |
| `DEC-018` / `OQ-07` | Recipient-Confirmed Transfers | Approved | `MOD-05`, `MOD-09` | `US-013`, `US-014`, `US-015` | `FR-024`–`FR-027`, `FR-057` | `BR-005`–`BR-007`, `BR-033` | `AC-004`–`AC-006`, `AC-025` |
| `DEC-019` / `OQ-08` | Reviewed & Reconciled Historical Excel Imports | Approved | `MOD-10` | `US-028`, `US-029` | `FR-050`, `FR-051`, `FR-053` | `BR-026` | `AC-019`, `AC-028` |
| `DEC-020` / `OQ-09` | Conditional Opening Balances | Approved w/ Condition | `MOD-02`, `MOD-05`, `MOD-10` | `US-004`, `US-028` | `FR-010`, `FR-028`, `FR-046` | `BR-004` | `AC-003` |
| `DEC-021` / `OQ-10` | Quantity-First Bag Requests | Approved | `MOD-07`, `MOD-08` | `US-020`, `US-021`, `US-022` | `FR-036`–`FR-040` | `BR-014`, `BR-020` | `AC-011`, `AC-016` |
| `DEC-022` / `OQ-14` | Constitution Approved *(Stack Open)* | Approved / Partial | Governance | — | — | — | `SC-010` |
| `DEC-023` / `OQ-15` | Transfer Reserve, Cancel/Reject, No Auto-Expiry | Resolved *(subq `OQ-27`)* | `MOD-05` | `US-013`–`US-015` | `FR-024`–`FR-026`, `FR-057` | `BR-006`, `BR-033` | `AC-025` |
| `DEC-024` / `OQ-16` | Partial & Multi-Expense Reimbursements Post-Review | Resolved *(subq `OQ-28`)* | `MOD-04`, `MOD-05` | `US-010`, `US-011`, `US-031` | `FR-020`, `FR-058` | `BR-010` | `AC-021`, `AC-024` |
| `DEC-025` / `OQ-17` | No Self-Review & Disputed Expense Preservation | Resolved *(subq `OQ-29`)* | `MOD-04`, `MOD-01` | `US-009`, `US-012` | `FR-018`, `FR-021`, `FR-059` | `BR-011`, `BR-027` | `AC-026` |
| `DEC-026` / `OQ-18` | Non-Zero Closure & Surplus Disposition | Resolved *(subq `OQ-30`)* | `MOD-02`, `MOD-05` | `US-005` | `FR-011`, `FR-060` | `BR-032` | — *(closure scenario K)* |
| `DEC-027` / `OQ-19` | Beneficiary Duplicate Review & Authorized Merge | Resolved *(subq `OQ-31`)* | `MOD-06` | `US-016`, `US-019` | `FR-030`, `FR-031` | `BR-024` | `AC-018`, `AC-029` |
| `DEC-028` / `OQ-20` | Return Confirmation & Damage/Loss Review | Resolved *(subq `OQ-32`)* | `MOD-08` | `US-025` | `FR-044`, `FR-061` | `BR-021`–`BR-023`, `BR-031` | `AC-017`, `AC-027` |
| `DEC-029` / `OQ-21` | Supervisor-Reviewed Unnamed→Named Linking | **Resolved** | `MOD-08`, `MOD-09` | `US-024`, `US-032` | `FR-042`, `FR-043` | `BR-017`–`BR-019` | `AC-014`, `AC-023` |
| `DEC-030` / `OQ-22` | 17-Action Baseline Reconciled vs. 42 Actions *(refined by `OQ-33`)* | Approved *(ref. `DEC-041`)* | `MOD-01`, `MOD-06`, `MOD-09`, `MOD-10` | `US-002`, `US-018`, `US-027`, `US-030` | `FR-003`–`FR-005`, `FR-033`, `FR-034`, `FR-052` | `BR-025`, `BR-027` | `AC-029` |
| `DEC-031` / `OQ-23` | Composite Duplicate Check & Blank = `غير محدد` | Closed (`DEC-042`) | `MOD-10` | `US-028`, `US-029` | `FR-050`, `FR-051` | `BR-026` | `AC-019`, `AC-028` |
| `DEC-032` / `OQ-24` | Block > Custody; Explicit Manual Mixed Split | Approved | `MOD-04`, `MOD-05` | `US-009`, `US-010`, `US-031` | `FR-017`, `FR-019`, `FR-055` | `BR-028` | `AC-022` |
| `DEC-033` / `OQ-25` | In-Kind Item/Unit, Separated Est. Value & Partial Batch Link | Closed (`DEC-043`) | `MOD-03`, `MOD-08` | `US-007`, `US-022` | `FR-012`, `FR-015`, `FR-056` | `BR-003`, `BR-030` | `AC-002` |
| `DEC-034` / `OQ-26` | 2-Decimal `EGP` (`ROUND_HALF_UP`) & Optional Receipts | Closed (`DEC-044`) | `MOD-03`, `MOD-04`, `MOD-05` | `US-006`, `US-009`, `US-010` | `FR-012`, `FR-017`, `NFR-016` | `BR-029` | `AC-001`, `AC-021`, `AC-022` |
| `DEC-035`–`DEC-044` / `OQ-27`–`OQ-36` | Final Clarification Approvals (Disputes, Reimbursements, Closure, Merge, Disputed Bags, `OQ-33` Permissions, Matching, Partial In-Kind, `ROUND_HALF_UP`) | **Approved (`2026-12-24`)** | All affected `MOD-01`–`MOD-10` | `US-005`–`US-032` | `FR-011`, `FR-012`, `FR-017`–`FR-021`, `FR-031`, `FR-032`, `FR-043`, `FR-050`–`FR-052`, `FR-056`–`FR-061`, `NFR-016` | `BR-018`, `BR-024`–`BR-026`, `BR-029`–`BR-033` | `AC-021`–`AC-029` |
| `DEC-045` / `SCOPE-01` | Scope Control — Keep MVP Simple, Stop Expansion | **Approved (`2026-12-24`)** | Governance | All | §16 Constraints | — | `SC-007`, `SC-010` |
| `DEC-046` / `UX-01` | Simplicity & Task-Focused Experience (*One Page, One Primary Goal*) | **Approved (`2026-12-24`)** | All (`MOD-01`–`MOD-10`) | All | `NFR-003`, `NFR-004`, `NFR-010`, `NFR-011`, `NFR-013`, `NFR-017` | — | `AC-020`, `SC-007`, `CHK-034`–`CHK-043` *(usability targets untested)* |
| `DEC-047` | Phase 03 Closure, Constitution `v1.1.0` & Phase 04 Entry | **Approved (`2026-12-24`)** | Governance | — | [`plan.md`](plan.md), [`data-model.md`](data-model.md), [`ux-plan.md`](ux-plan.md) | — | `SC-010` |
| `DEC-048` | Phase 04 Plan, Stack (`OQ-14`), `OQ-34` Rules, 6 Increments & Phase 05 Entry | **Approved (`2026-12-24`)** | Governance / All | `US-001`–`US-032` | [`tasks.md`](tasks.md) (`T001`–`T038`) | — | `SC-001`–`SC-010` *(Tasks pending review)* |

---

## 3. Genuine Remaining Blockers & Deferrals *(Post-Phase 04 Approval)*

| Category | Description | ID | Target Gate |
| :--- | :--- | :--- | :--- |
| **Pre-Production Blocker** | National ID document retention & deletion policy (no retention period invented; no real IDs in dev/test) | `OQ-06` / `DEC-017` | **Mandatory Pre-Production Release Gate (`T038`)** |
| **Deferred (Non-Blocking)** | Official logo asset (interim text logo in use) | `OQ-13` / `DEC-003` | Pre-launch branding (`T037`) |
| **Provisional (Non-Blocking)** | Visual brand identity palette/fonts/slogan | `OQ-12` / `DEC-002` | May refine later |
| **Implementation Check** | Exact maintained Excel library package/version verified before install; exact allowed PII export fields enforced | `DEC-006`, `OQ-33` | `T030`, `T032` |
| **Tightening Note (`OQ-22` vs. `OQ-33`)** | Financial transaction reversals explicitly restricted to **`A: Yes, S: No, M: No`** (tighter than `OQ-22` provisional `Financial corrections: S Explicit`); cross-campaign aid history narrowed to **`S: Explicit`**. Resolved strictly toward least privilege. | `OQ-33` / `DEC-041` | Documented in `permission-matrix.md` (`T014`, `T035`) |
| **UX/UI Testing Gate** | Approved 10-area **UX/UI Architecture** ([`ux-plan.md`](ux-plan.md)); usability targets (≤15s donation, ≤30s expense, ≤2 taps) remain **untested**. | `UX-01` / `DEC-046` | **`T036`** (volunteer usability tests) |
