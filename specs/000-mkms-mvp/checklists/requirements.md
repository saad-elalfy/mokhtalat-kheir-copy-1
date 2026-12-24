# Requirements Quality Checklist — Mokhtalat Kheir (`MKMS`) MVP `V1.0.0`

> **Document Path:** `specs/000-mkms-mvp/checklists/requirements.md`  
> **Phase:** Phase 03 — `/speckit.checklist` *(incl. **`UX-01` UX/UI Amendment** — Specification Quality Review, **NOT** Runtime or Usability Testing)*  
> **Date:** `2026-12-24`  
> **Status:** **Approved by Project Owner (`2026-12-24`)** — `CHK-030` (`OQ-14`) & `CHK-033` (`OQ-34` planning rules) closed via `DEC-048`; runtime/usability testing not executed.

---

## 1. Scope & Simplicity (`SCOPE-01`)

| ID | Check Item | Status | Evidence / Ref |
| :--- | :--- | :---: | :--- |
| `CHK-001` | All 10 approved modular monolith domains (`MOD-01`–`MOD-10`) covered | **Pass** | `spec.md` §5–§6; `docs/feature-registry.md` |
| `CHK-002` | MVP boundaries & 13 explicit non-goals preserved (no ERP/CRM/WMS/dispute module) | **Pass** | `spec.md` §4.2; `DEC-045` (`SCOPE-01`) |
| `CHK-003` | No unnecessary modules, user stories, or bloated workflows added in Phase 03 | **Pass** | Counts unchanged (`US: 32`, `FR: 61`, `BR: 33`) |

## 2. Completeness & Clarity

| ID | Check Item | Status | Evidence / Ref |
| :--- | :--- | :---: | :--- |
| `CHK-004` | All owner-approved decisions (`OQ-01`–`OQ-05`, `OQ-07`–`OQ-11`, `OQ-15`–`OQ-36`) reflected | **Pass** | `clarifications.md` §1 & §5; `docs/decision-log.md` (`DEC-012`–`DEC-045`) |
| `CHK-005` | Roles, states, inputs, outcomes & business rules clear across all Scenarios A–K | **Pass** | `workflows.md` (Scenarios A–K); `spec.md` §6 & §8 |
| `CHK-006` | `OQ-22` vs. `OQ-33` reversal tightening reconciled without broadening privileges | **Pass** | `permission-matrix.md` rows 9, 13 (`S: No`), row 22 (`S: Explicit`) |
| `CHK-007` | No unapproved business rules invented; no separate dispute-management subsystem | **Pass** | `FR-057`, `FR-059`, `FR-061` |

## 3. Financial Integrity

| ID | Check Item | Status | Evidence / Ref |
| :--- | :--- | :---: | :--- |
| `CHK-008` | Donations, central treasury, distributed custody & collector/recorder/custodian distinct | **Pass** | `FR-012`–`FR-015`, `FR-022`–`FR-023`, `AC-001` |
| `CHK-009` | Pending & disputed transfers reserved (unspendable by both sides); total cash preserved | **Pass** | `FR-024`–`FR-026`, `FR-057`, `BR-005`, `BR-006`, `BR-033`, `AC-004`, `AC-005`, `AC-025` |
| `CHK-010` | Record-first expenses w/ 4 review states, no self-review & preserved dispute impact | **Pass** | `FR-017`–`FR-021`, `FR-059`, `BR-011`, `BR-027`, `AC-009`, `AC-026` |
| `CHK-011` | Mixed payment split blocked > custody; explicit manual split only; no auto reimbursement | **Pass** | `FR-055`, `BR-028`, `US-031`, `AC-022` |
| `CHK-012` | Partial/multi-expense reimbursement post-review; no duplicate expense; Admin-only reversal | **Pass** | `FR-020`, `FR-058`, `BR-009`, `BR-010`, `AC-021`, `AC-024` |
| `CHK-013` | Opening balances & closure carryover separated from donations/expenses; Admin-only reopen | **Pass** | `FR-010`, `FR-011`, `FR-060`, `BR-004`, `BR-032`, `AC-003` |
| `CHK-014` | Decimal arithmetic & `ROUND_HALF_UP` to 2 decimals; receipts optional w/ scoped viewing | **Pass** | `NFR-016`, `FR-017`, `BR-029`, `permission-matrix.md` row 10 |

## 4. Operational Integrity

| ID | Check Item | Status | Evidence / Ref |
| :--- | :--- | :---: | :--- |
| `CHK-015` | Requested, approved, prepared, handed-over & distributed bags strictly distinct | **Pass** | `BR-014`–`BR-016`, `AC-011`–`AC-013` |
| `CHK-016` | Partial delivery, confirmed returns, damage/loss & reserved disputed bags reconcile | **Pass** | `FR-044`, `FR-061`, `BR-020`–`BR-023`, `BR-031`, `AC-017`, `AC-027` |
| `CHK-017` | Named vs. unnamed linking (`A/S/M` propose, `A/S` approve) avoids double counting | **Pass** | `FR-042`, `FR-043`, `BR-017`–`BR-019`, `US-032`, `AC-014`, `AC-015`, `AC-023` |
| `CHK-018` | In-kind partial consumption tracks used/remaining; est. value separated from cash | **Pass** | `FR-015`, `FR-056`, `BR-003`, `BR-030`, `AC-002` |

## 5. Beneficiary Privacy & Permissions

| ID | Check Item | Status | Evidence / Ref |
| :--- | :--- | :---: | :--- |
| `CHK-019` | National ID images optional, private, masked in lists, excluded from standard exports/AI | **Pass** | `FR-033`–`FR-035`, `BR-025`, `NFR-006`, `AC-018` |
| `CHK-020` | Separate ID upload (`A/S/M`) vs. view (`A` / Explicit `S` / `M: No`) + access audit log | **Pass** | `permission-matrix.md` rows 23–24, `AC-029` |
| `CHK-021` | Permanent profiles, shared phones allowed, unique normalized ID, conflicting IDs block auto-merge | **Pass** | `FR-029`–`FR-031`, `BR-024`, `AC-029` |
| `CHK-022` | Campaign-scoped access, least privilege, default Deny, immutable audit logs & all 42 matrix rows | **Pass** | `permission-matrix.md` (42 rows), `FR-004`, `FR-054`, `NFR-007`, `NFR-008` |
| `CHK-023` | National ID retention & deletion policy (`OQ-06`) — mandatory pre-production gate | **Deferred** | `docs/open-questions.md` §B (`OQ-06`); no retention invented |

## 6. Historical Imports

| ID | Check Item | Status | Evidence / Ref |
| :--- | :--- | :---: | :--- |
| `CHK-024` | Staged preview, summary-row exclusion, composite duplicate flagging, reconciliation & commit | **Pass** | `FR-050`, `FR-051`, `FR-053`, `BR-026`, `AC-019`, `AC-028` |
| `CHK-025` | Blank historical delivery status preserved as `غير محدد`; legitimate repeats preserved | **Pass** | `FR-051`, `BR-026`, `AC-028` |

## 7. Usability & Legal Accuracy

| ID | Check Item | Status | Evidence / Ref |
| :--- | :--- | :---: | :--- |
| `CHK-026` | Arabic-first RTL, digit normalization, `EGP`, `Africa/Cairo`, mobile-first, no zero-init inputs | **Pass** | `NFR-001`–`NFR-004`, `NFR-011`, `NFR-013`, `AC-020` |
| `CHK-027` | Accurate legal status (**جروب الخير** community group — no registered-charity claims) | **Pass** | `spec.md` §1, `NFR-014`, `OQ-11` |

## 8. Verifiability & Traceability

| ID | Check Item | Status | Evidence / Ref |
| :--- | :--- | :---: | :--- |
| `CHK-028` | Unique stable IDs (`US`/`FR`/`NFR`/`BR`/`AC`/`EC`/`SC`/`OQ`/`DEC`), zero broken links, math valid | **Pass** | Automated doc check output (zero duplicates, zero broken links) |
| `CHK-029` | Full traceability linking `P01`–`P15` & `DEC-001`–`DEC-045` to requirements & measurable `AC` | **Pass** | `traceability-matrix.md` §1–§2 |

## 9. Readiness & Gate Separation

| ID | Check Item | Status | Evidence / Ref |
| :--- | :--- | :---: | :--- |
| `CHK-030` | Technology stack evaluation & approval (`OQ-14` / `DEC-006`) — **Planning Gate** | **Pass** | Approved via `DEC-006` / `DEC-048` (`2026-12-24`); exact Excel pkg/version verified in `T030` |
| `CHK-031` | Official logo asset (`OQ-13` / `DEC-003`) — non-blocking pre-launch branding | **Deferred** | Interim text logo active |
| `CHK-032` | Visual identity final polish (`OQ-12` / `DEC-002`) — provisional, non-blocking | **Deferred** | May refine during design/UI phase |
| `CHK-033` | Exact Excel normalization & fingerprint approach (`OQ-34`) — **Plan Rule** | **Pass** | Approved in `data-model.md` §4 via `DEC-048`; runtime impl/tests pending `T031`–`T032` |

---

## 10. UX/UI Quality (`UX-01` — `P16`)

> *Requirements-quality checks only — verifies that UX expectations are defined in specs, **not** that usability targets have been achieved in a built application.*

| ID | Check Item | Status | Evidence / Ref |
| :--- | :--- | :---: | :--- |
| `CHK-034` | Clear screen objectives (*One Page, One Primary Goal*) & target user defined | **Pass** | `docs/ux-ui-principles.md` §1 & §3; `NFR-017` |
| `CHK-035` | Simple daily user journeys & task-focus expectations specified (≤ 2 nav taps target) | **Pass** | `docs/ux-ui-principles.md` §2 & §4; `NFR-013`, `NFR-017` |
| `CHK-036` | Minimal mandatory data entry, progressive disclosure & smart defaults defined | **Pass** | `docs/ux-ui-principles.md` §2; `NFR-003`, `NFR-017` |
| `CHK-037` | Mobile-first usability specified (small screens, touch ergonomics, no zero-init inputs) | **Pass** | `P03`, `NFR-003`, `NFR-004`, `AC-020` |
| `CHK-038` | Arabic-first RTL experience & clear glossary-aligned terminology defined | **Pass** | `P13`, `NFR-001`, `NFR-002`, `docs/ux-ui-principles.md` §2 |
| `CHK-039` | Role-based interface visibility defined (UI clarity backed by server authorization) | **Pass** | `docs/ux-ui-principles.md` §2; `NFR-007`, `NFR-017` |
| `CHK-040` | Clear states (success/error/loading/empty), error prevention, input preservation & confirmations | **Pass** | `NFR-009`, `NFR-011`, `NFR-017`; `docs/ux-ui-principles.md` §2 |
| `CHK-041` | Accessible interaction (typography, color contrast, mobile touch targets) specified | **Pass** | `NFR-010`, `NFR-017`; `docs/ux-ui-principles.md` §2 |
| `CHK-042` | Measurable usability targets recorded distinctly for future testing *(not claimed achieved)* | **Pass** | `docs/ux-ui-principles.md` §4; `NFR-017` (≤15s donation, ≤30s expense, ≤2 taps) |
| `CHK-043` | Financial integrity, privacy & sensitive data protection never sacrificed for convenience | **Pass** | `P16` (`UX-01`), `NFR-005`–`NFR-007`, `NFR-017` |

---

## Totals
- **Pass:** **40** *(38 prior + `CHK-030` & `CHK-033` closed via `DEC-048`)*
- **Fail:** **0**
- **Deferred:** **3** (`CHK-023` mandatory `OQ-06` pre-production gate; `CHK-031` official logo; `CHK-032` provisional visual identity)
- **Runtime Application & Usability Tests:** **Not executed** (specification quality review only; `UX-01` usability targets remain untested until representative user testing in `T036`).
