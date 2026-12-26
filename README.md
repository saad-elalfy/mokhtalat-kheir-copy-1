# Mokhtalat Kheir — خير المختلط

> **Full Project Name:** Mokhtalat Kheir Management System (`MKMS`)  
> **Organization:** جروب الخير — El Mokhtalat, Mansoura, Dakahlia, Egypt  
> **Repository:** `mokhtalat-kheir`  
> **Database:** `mokhtalat_kheir`  
> **Initial Version:** MVP `V1.0.0`  
> **First Use Case:** Ramadan Food Bag Campaign Management (حملة شنط رمضان)  
> **Provisionally Approved Slogan:** *خيرنا في لمّتنا* (`OQ-12` — may be refined later)  
> **Logo Status:** Temporary text-based logo until official asset is provided (`OQ-13` — deferred)

---

## Current Project Phase Status

| Phase | Command | Status |
| :--- | :--- | :--- |
| **Phase 00** | `/speckit.constitution` | **Completed & Approved** (`2026-12-24`, Constitution `v1.1.0` incl. `P16` / `UX-01`) |
| **Phase 01** | `/speckit.specify` | **Approved Baseline (`2026-12-24`)** |
| **Phase 02** | `/speckit.clarify` | **Closed & Approved (`2026-12-24`, `SCOPE-01` active)** |
| **Phase 03** | `/speckit.checklist` + `UX-01` Amendment | **Approved by Owner (`2026-12-24`)** |
| **Phase 04** | `/speckit.plan` *(incl. UX/UI Architecture)* | **Approved by Owner (`2026-12-24`, `DEC-048`)** |
| **Phase 05** | `/speckit.tasks` | **Approved by Owner (`2026-12-24`, `DEC-049`)** |
| **Phase 06** | `/speckit.analyze` | **Reviewed & Approved (`2026-12-24`, `DEC-050`)** |
| **Phase 07** | `/speckit.implement` — **Increments 01–05 (`T001`–`T033`) + `DEC-052`** | **Live on `mokhtalat-kheir-dev`** *(synthetic data only)* |
| **Phase 07** | **Increment 06 — QA & Release Readiness (`T034`–`T038`)** | **QA Complete (`2026-12-25`) — Production HOLD (`OQ-06` & Human Sign-Off)** |

> **Scope & Legal Notices:**
> - **جروب الخير** is a local charitable community group in El Mokhtalat, Mansoura. Do **not** represent it as a legally registered charity, association, or foundation (`OQ-11`).
> - **Production deployment and real beneficiary/ID data import remain BLOCKED** pending written **`OQ-06`** retention/deletion policy approval, explicit `مسؤول الخزينة` assignment (`DEC-052`), real-device mobile QA (`T036`), staging backup/restore drill (`T037`), and Project Owner go-live sign-off (`Gate 05`). See [`docs/qa-report.md`](docs/qa-report.md) and [`docs/deployment-runbook.md`](docs/deployment-runbook.md).

---

## أدلة الاستخدام والاستضافة

- [دليل الاستخدام العربي للمدير والمشرف والمتطوع](docs/user-guide-ar.md)
- [دليل الاستضافة على Cloudflare Pages وVercel وحدود التشغيل المجاني](docs/hosting-guide-ar.md)

## Documentation Index

### Phase 00 — Governance & Foundation
| Document | Path | Purpose |
| :--- | :--- | :--- |
| **Project Constitution** | [`.specify/memory/constitution.md`](.specify/memory/constitution.md) | **Approved** `v1.1.0` principles (`P01`–`P16`, incl. `UX-01`), branding rules, quality gates, and governance |
| **UX/UI Principles** | [`docs/ux-ui-principles.md`](docs/ux-ui-principles.md) | **Approved** `UX-01` philosophy, screen design rules, initial usability targets & Phase 04 UX/UI Architecture scope |
| **Project Overview** | [`docs/project-overview.md`](docs/project-overview.md) | Identity, community background, approved MVP scope, non-goals, and approved stack |
| **Business Glossary** | [`docs/glossary.md`](docs/glossary.md) | Bilingual (Arabic/English) domain and governance terminology |
| **Feature Registry** | [`docs/feature-registry.md`](docs/feature-registry.md) | Modular monolith domains (`MOD-01`–`MOD-10`), spec status, and dependencies |
| **Decision Log** | [`docs/decision-log.md`](docs/decision-log.md) | Approved (`DEC-001`–`DEC-050`), provisionally approved & deferred decisions |
| **Open Questions** | [`docs/open-questions.md`](docs/open-questions.md) | Closed decisions (`OQ-14`/`OQ-34` approved), deferred gates (`OQ-06`, `OQ-13`) & provisional `OQ-12` |
| **Changelog** | [`docs/changelog.md`](docs/changelog.md) | Versioned history of constitution and specification updates |
| **Compliance Checklist** | [`docs/checklists/constitution-compliance.md`](docs/checklists/constitution-compliance.md) | Approved Phase 00 verification and sign-off record |

### Phase 01–05 — Specification, Plan & Tasks (`specs/000-mkms-mvp/`)
| Document | Path | Purpose |
| :--- | :--- | :--- |
| **Parent System Spec** | [`specs/000-mkms-mvp/spec.md`](specs/000-mkms-mvp/spec.md) | Approved MVP functional specification (`US-001`–`US-032`, `FR-001`–`FR-061`, `NFR-001`–`NFR-017`, `BR-001`–`BR-033`, `AC-001`–`AC-029`) |
| **Phase 02 Clarifications** | [`specs/000-mkms-mvp/clarifications.md`](specs/000-mkms-mvp/clarifications.md) | Dated clarification record (`OQ-15`–`OQ-36` + `SCOPE-01`) |
| **Permission Matrix** | [`specs/000-mkms-mvp/permission-matrix.md`](specs/000-mkms-mvp/permission-matrix.md) | Approved 42-action matrix reconciled with `OQ-22` + `OQ-33` |
| **Business Workflows** | [`specs/000-mkms-mvp/workflows.md`](specs/000-mkms-mvp/workflows.md) | End-to-end Scenarios **A–K** |
| **Traceability Matrix** | [`specs/000-mkms-mvp/traceability-matrix.md`](specs/000-mkms-mvp/traceability-matrix.md) | Traceability from `P01`–`P16` & `DEC-001`–`DEC-048` through `US`/`FR`/`NFR`/`BR`/`AC` |
| **Requirements Checklist** | [`specs/000-mkms-mvp/checklists/requirements.md`](specs/000-mkms-mvp/checklists/requirements.md) | Phase 03 checklist **Approved** (`CHK-001`–`CHK-043`: `40 Pass / 0 Fail / 3 Deferred`) |
| **Phase 04 Integrated Plan** | [`specs/000-mkms-mvp/plan.md`](specs/000-mkms-mvp/plan.md) | Architecture, approved stack (`OQ-14`), security, increments & QA **Approved (`DEC-048`)** |
| **Logical Data Model** | [`specs/000-mkms-mvp/data-model.md`](specs/000-mkms-mvp/data-model.md) | Logical entities, invariants, concurrency & approved `OQ-34` rules **Approved (`DEC-048`)** |
| **UX/UI Architecture Plan** | [`specs/000-mkms-mvp/ux-plan.md`](specs/000-mkms-mvp/ux-plan.md) | 10-area `UX-01` architecture, screen table, low-fi sketches & targets **Approved (`DEC-048`)** |
| **Phase 05 Task List** | [`specs/000-mkms-mvp/tasks.md`](specs/000-mkms-mvp/tasks.md) | Single executable task list (`T001`–`T038`, **Approved `DEC-049`**; Inc 01 authorized) |
| **Specification Summary** | [`specs/000-mkms-mvp/summary.md`](specs/000-mkms-mvp/summary.md) | Audited counts, inventory & readiness summary |

---

## Operational Defaults

- **Primary Language:** Arabic (`ar`) · **Direction:** RTL (`dir="rtl"`)
- **Currency:** `EGP` (`ج.م`) · **Timezone:** `Africa/Cairo`
- **Architecture:** Modular Monolith (10 independent business domains)
- **Approved Stack (`OQ-14` / `DEC-006`):** React, TypeScript, Tailwind CSS, Lucide Icons, Supabase (PostgreSQL, Auth, Private Storage, RLS), Zod, GitHub, maintained Excel library approach *(exact Excel pkg/version verified in `T030`; no `shadcn/ui` or heavy charting by default)*
