# Project Overview — Mokhtalat Kheir (خير المختلط)

> **Project Code:** `MKMS`  
> **Full Project Name:** Mokhtalat Kheir Management System  
> **Phase Status:** Phase 00–06 **Completed & Approved (`2026-12-24`, `DEC-048`–`DEC-050`)** · Phase 07 **Increment 01 (`T001`–`T007`) Authorized**  
> **Last Updated:** 2026-12-24

---

## 1. Official Identity & Community Background

| Field | Value | Status |
| :--- | :--- | :--- |
| **App Name (English)** | Mokhtalat Kheir | Approved |
| **App Name (Arabic)** | خير المختلط | Approved |
| **Organization / Group** | جروب الخير | Approved |
| **Location** | El Mokhtalat, Mansoura, Dakahlia, Egypt | Approved |
| **Repository Name** | `mokhtalat-kheir` | Approved |
| **Database Name** | `mokhtalat_kheir` | Approved |
| **Target Release** | MVP `V1.0.0` | Approved |
| **First Campaign Use Case** | Ramadan Food Bag Campaign (حملة شنط رمضان) — extensible to future campaigns | Approved |
| **Primary Language / Direction** | Arabic (`ar`) / RTL | Approved |
| **Currency / Timezone** | `EGP` (ج.م) / `Africa/Cairo` | Approved |
| **Platform** | Mobile-first Responsive Web Application | Approved |

**Mokhtalat Kheir (خير المختلط)** is a digital management platform created for **جروب الخير**, a local charitable community group operating in El Mokhtalat, Mansoura, Dakahlia, Egypt.

> **Legal Status Constraint (`OQ-11`, Confirmed):** Do **not** represent **جروب الخير** as a legally registered charity, association, or foundation, and do not make unsupported legal or regulatory compliance claims.

---

## 2. Problem Statement & Mission

Seasonal campaigns managed via disconnected Excel spreadsheets create risk of unclear cash custody, duplicate entries, lost history when cells are overwritten, unsafe sharing of sensitive beneficiary records and national ID images, and manual reconciliation errors between bag requests, preparations, and field deliveries.

**Mission:** Replace the Excel-based campaign workflow with a simple, secure, centralized web application backed by a single authoritative database (`mokhtalat_kheir`), enabling **جروب الخير** to manage donations, custody, transfers, expenses, personal-purchase reimbursements, permanent beneficiary profiles, sensitive documents, food bag logistics, reconciled historical imports, and accurate reporting — while keeping field data entry fast on mobile devices.

---

## 3. Approved MVP V1.0.0 Objectives (In Scope)

1. **Authentication & Team Management (`MOD-01`):** Role-based and campaign-scoped access (Administrator, Supervisor, Team Member) with separated upload and viewing permissions for sensitive national ID documents.
2. **Campaign Management (`MOD-02`):** Multi-campaign lifecycle from creation and opening balances through closure, archival, and historical read-only access (Ramadan Food Bag Campaign first; not restricted to Ramadan).
3. **Donations (`MOD-03`):** Cash, in-kind, and anonymous donations tracking collector, recorder, and actual financial/physical custodian.
4. **Expenses & Purchases (`MOD-04`):** Record-first, review-later expenses, campaign-funded and personal-fund purchases with reimbursement obligation tracking and non-duplicating settlements.
5. **Financial Transfers & Custody (`MOD-05`):** Central treasury alongside distributed member custody, recipient-confirmed internal transfers (zero revenue/expense impact), opening balances, and reconciliation.
6. **Beneficiaries & Documents (`MOD-06`):** Permanent beneficiary profiles separated from campaign allocations, duplicate detection without auto-merge, masked national IDs, and optional private front/back ID images via camera/upload with short-lived signed URLs and access logging.
7. **Bag Requests (`MOD-07`):** Quantity-first requests without mandatory beneficiary names, supporting optional named allocations, partial fulfillment, and remaining quantities.
8. **Bag Preparation & Distribution (`MOD-08`):** Distinct tracking for requested, approved, prepared, available, handed-over (bag custody), finally distributed (named & unnamed), returned, damaged/lost, and remaining bags.
9. **Dashboard & Reports (`MOD-09`):** Transaction-derived financial and operational dashboards plus comprehensive campaign and historical reports (excluding sensitive identity documents).
10. **Excel Import & Export (`MOD-10`):** Reviewed and reconciled historical imports (column mapping, validation, duplicate detection, preview, summary/transaction separation, confirmation) plus permission-scoped Excel/printable exports.

---

## 4. Explicit MVP Non-Goals (Out of Scope)

Unless separately approved by the Project Owner, the following are excluded from MVP `V1.0.0` and recorded only as potential future enhancements:

- Public donation website
- Online payment gateway
- Full accounting ERP
- Public beneficiary directory
- Comprehensive social assessment system
- Automated eligibility scoring
- AI-based beneficiary classification (and no sending beneficiary/ID data to generative AI)
- Native mobile apps (iOS/Android)
- Advanced warehouse management (WMS)
- Automated WhatsApp integration
- Multi-organization SaaS platform
- Public donor portal
- Automated fundraising campaigns

---

## 5. Brand Identity Status

| Element | Value | Status |
| :--- | :--- | :--- |
| **Brand Name** | Mokhtalat Kheir / خير المختلط | **Approved** |
| **Slogan** | خيرنا في لمّتنا | **Provisionally Approved** (`OQ-12` — may be refined later) |
| **Logo** | Temporary text-based logo (`خير المختلط` / `Mokhtalat Kheir`) | **Deferred** (`OQ-13` — owner will provide official logo later) |
| **Palette** | Primary `#16866B`, Secondary `#D5AE65`, Background `#F8FAF9`, Surface `#FFFFFF`, Text `#1F2937` / `#64748B`, Border `#E2E8F0`, Success `#16A34A`, Warning `#D97706`, Error `#DC2626` | **Provisionally Approved** (`OQ-12`) |
| **Typography** | Arabic: `Cairo` · English: `Inter` | **Provisionally Approved** (`OQ-12`) |

---

## 6. Architecture Overview & Approved Technology Stack

MKMS follows a **modular monolith** architecture organized into 10 clearly bounded business domains (`MOD-01`–`MOD-10`).

> **Approved Technology Stack (`OQ-14` / `DEC-006` / `DEC-048` — `2026-12-24`):**  
> React, TypeScript, Tailwind CSS, Lucide Icons, Supabase (PostgreSQL `mokhtalat_kheir`, Auth, Private Storage, RLS), Zod, GitHub, and maintained Excel library selection approach *(exact Excel pkg/version verified during `T030`; no `shadcn/ui` or heavy charting by default)*.

---

## 7. Governance & Next Gate

- **Phase 00–04 (`/speckit.constitution` → `/speckit.plan`):** Completed & Approved (`2026-12-24`, Constitution `v1.1.0` incl. `P16` / `UX-01`, `DEC-048`).
- **Phase 05–06 (`/speckit.tasks` → `/speckit.analyze`):** Approved (`2026-12-24`, `DEC-049` / `DEC-050`).
- **Phase 07 — Increment 01 (`T001`–`T007`):** Authorized; Increments 02–06 remain blocked pending Increment 01 verification & owner approval.
- **Mandatory Pre-Production Gate:** Retention and deletion policy for sensitive national ID documents (`OQ-06`) must be approved and verified before production deployment.
