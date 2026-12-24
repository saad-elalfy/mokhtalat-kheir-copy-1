# Feature Registry — Mokhtalat Kheir (`MKMS`)

> **Phase 00 (`/speckit.constitution`):** **Completed & Approved** (`2026-12-24`)  
> **Phase 01 (`/speckit.specify`) & Phase 02 (`/speckit.clarify`):** **Closed & Approved (`2026-12-24`)** — `SCOPE-01` active  
> **Phase 03–06:** **Approved (`2026-12-24`, `DEC-047`–`DEC-050`)** · **Phase 07 Inc 01 (`T001`–`T007`) Authorized**  
> **Last Updated:** 2026-12-24

Each row maps to one of the **10 Modular Monolith Business Domains** (`P09`). Child feature specs (`specs/<slug>/`) will be created only after `/speckit.checklist` review and explicit `/speckit.plan` authorization.

---

## Domain & Feature Registry

| ID | Domain / Module | Arabic Name | Core MVP Scope Summary | Priority | Dependencies | Closed / Approved OQs | Deferred Items | Spec Status |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| `MOD-01` | **Authentication & Team Management** | المصادقة وإدارة الفريق | Auth, activation/deactivation, A/S/M roles, campaign scope, Admin-only roster & reversals, separated ID upload (`A/S/M`) vs. view (`A` / Explicit `S`). | P0 | Foundation | `OQ-03`, `OQ-05`, `OQ-07`, `OQ-17`, `OQ-22`, `OQ-33` | None | Approved Baseline |
| `MOD-02` | **Campaign Management** | إدارة الحملات | Multi-campaign lifecycle (Ramadan first), opening balances, closure reconciliation, surplus retention/carryover, Admin-only reopen. | P0 | `MOD-01` | `OQ-09`, `OQ-11`, `OQ-18`, `OQ-30` | None | Approved Baseline |
| `MOD-03` | **Donations (Cash & In-Kind)** | التبرعات النقدية والعينية | Cash (`EGP` `ROUND_HALF_UP`), in-kind (item/qty/unit + separated est. value + partial batch consumption), anonymous, collector/recorder/custodian. | P0 | `MOD-01`, `MOD-02`, `MOD-05` | `OQ-01`, `OQ-08`, `OQ-09`, `OQ-25`, `OQ-26`, `OQ-35`, `OQ-36` | None | Approved Baseline |
| `MOD-04` | **Expenses & Purchases** | المصروفات والمشتريات | Record-first/no-self-review, states (`Pending`/`Reviewed`/`Disputed`/`Resolved`), optional receipts (`A/S` view, `M` own), mixed split, partial/multi-expense settlements, Admin reversal. | P0 | `MOD-01`, `MOD-02`, `MOD-05` | `OQ-01`–`OQ-03`, `OQ-16`, `OQ-17`, `OQ-24`, `OQ-26`, `OQ-28`, `OQ-29`, `OQ-36` | None | Approved Baseline |
| `MOD-05` | **Financial Transfers & Custody** | التحويلات المالية والعهد | Treasury + distributed custody, pending/disputed reservation, no auto-expiry, Admin resolves disputed handovers, confirmed immutable. | P0 | `MOD-01`, `MOD-02` | `OQ-01`, `OQ-02`, `OQ-07`, `OQ-09`, `OQ-15`, `OQ-18`, `OQ-24`, `OQ-27`, `OQ-30` | None | Approved Baseline |
| `MOD-06` | **Beneficiaries & Documents** | المستفيدون والمستندات | Permanent profiles, shared phones allowed, unique normalized ID, conflicting IDs/docs block auto-merge, private ID images (`A/S/M` upload; `A` / Explicit `S` view), cross-campaign history (`S: Explicit`). | P0 | `MOD-01`, `MOD-02` | `OQ-04`, `OQ-05`, `OQ-19`, `OQ-22`, `OQ-31`, `OQ-33` | **`OQ-06`** *(pre-prod gate)* | Approved Baseline |
| `MOD-07` | **Bag Requests** | طلبات الشنط | Quantity-first requests without mandatory names, partial approvals, remaining quantities & history. | P0 | `MOD-01`, `MOD-02`, `MOD-06` | `OQ-04`, `OQ-10` | None | Approved Baseline |
| `MOD-08` | **Bag Preparation & Distribution** | تجهيز وتوزيع الشنط | Prepared batches (partial in-kind link), handover custody, named/unnamed delivery, `A/S/M` propose / `A/S` approve links, confirmed returns & reserved disputed bags. | P0 | `MOD-01`, `MOD-02`, `MOD-06`, `MOD-07` | `OQ-04`, `OQ-10`, `OQ-20`, `OQ-21`, `OQ-25`, `OQ-32`, `OQ-33`, `OQ-35` | None | Approved Baseline |
| `MOD-09` | **Dashboard & Reports** | لوحة التحكم والتقارير | Campaign-wide dashboards (`A/S`; `M` own ops), 11 reports, reserved/disputed & separated in-kind/carryover, no ID images. | P1 | `MOD-02`–`MOD-08` | `OQ-01`–`OQ-05`, `OQ-08`–`OQ-10`, `OQ-15`–`OQ-36` | None | Approved Baseline |
| `MOD-10` | **Excel Import & Export** | استيراد وتصدير إكسل | Staged import, composite duplicate matching (incl. overlapping imports), blank status = `غير محدد`, non-PII (`A/S`) & PII (`A` / Explicit `S`) exports w/o ID images. | P1 | `MOD-02`–`MOD-09` | `OQ-08`, `OQ-09`, `OQ-22`, `OQ-23`, `OQ-33`, `OQ-34` | `T030` Excel pkg verify *(Plan rules approved `DEC-048`)* | Approved Baseline |

---

## Cross-Cutting Foundations (`XCT-01`–`XCT-05`)

| ID | Capability | Status |
| :--- | :--- | :--- |
| `XCT-01` | Centralized Design System & Branding Tokens (RTL, Cairo/Inter, interim text logo) | Provisional (`OQ-12`); Logo Deferred (`OQ-13`) |
| `XCT-02` | Immutable Audit Logging (w/o raw ID bytes) | Approved Baseline |
| `XCT-03` | Arabic/English Digit Normalization, `EGP` `ROUND_HALF_UP` (2 dec), `Africa/Cairo`, No Zero-Init | Approved Baseline |
| `XCT-04` | Automated Verification Suite (`P11`) | Planned for later phases |
| `XCT-05` | National ID Retention & Deletion Controls | **Deferred — Mandatory Pre-Production Gate (`OQ-06`)** |
