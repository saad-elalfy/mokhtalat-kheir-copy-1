# Functional Permission Matrix — Mokhtalat Kheir (`MKMS`)

> **Document Path:** `specs/000-mkms-mvp/permission-matrix.md`  
> **Status:** **Approved Baseline (`OQ-22` + `OQ-33` + `DEC-052` Admin/Treasurer Separation — `2026-12-25`)**  
> **Scope Rule (`P10`):** No role receives unrestricted cross-campaign access. Every campaign-scoped action requires explicit membership in that campaign. **All unapproved actions default to Deny.**  
> **Tightening Conflict Noted (`OQ-22` vs. `OQ-33` / `DEC-052`):** `OQ-33` restricts **financial transaction reversals** to `A: Yes, S: No, M: No` and restricts **cross-campaign aid history** to `S: Explicit permission`. **`DEC-052`** further separates **Central Treasury** custody (`treasury_custodian`) from the `Administrator` role — Admin alone does NOT authorize treasury spending, outgoing treasury transfers, treasury receipt confirmation, or settling reimbursements from treasury. Resolved strictly toward **least privilege**.

**Legend:**
- `✅` Permitted (within assigned campaign(s))
- `✅ (Own)` Permitted only for own custody / own transactions / own operations / designated recipient role
- `⚠️ Explicit` Permitted **only** when explicitly granted per user (additional grant, not default role privilege)
- `❌` Denied

---

## Detailed 42-Action Functional Permission Matrix *(Preserved & Reconciled with `OQ-33`)*

| # | Module | Action / Capability | Administrator (`A`) | Supervisor (`S`) | Team Member (`M`) | Final Approved Rule / Ref |
| :---: | :--- | :--- | :---: | :---: | :---: | :--- |
| 1 | **`MOD-01`** | Sign in & manage own session | `✅` | `✅` | `✅` | Individual accounts required |
| 2 | **`MOD-01`** | Create / edit / activate / deactivate team members | `✅` | `❌` | `❌` | `OQ-22`: Manage users = `A` only |
| 3 | **`MOD-01`** | Assign roles & campaign memberships (manage roster) | `✅` | `❌` | `❌` | **`OQ-33`**: Manage campaign roster = `A/S/M: Yes/No/No` |
| 4 | **`MOD-01`** | Grant / revoke explicit ID-view permission | `✅` | `❌` | `❌` | `OQ-05`, `OQ-33` |
| 5 | **`MOD-02`** | Create / edit / close / reopen / archive campaigns | `✅` | `❌` | `❌` | `OQ-22`, **`OQ-30`** (Admin-only reopen w/ reason & date) |
| 6 | **`MOD-02`** | Record verified opening balances | `✅` | `❌` | `❌` | `OQ-09` review & source required |
| 7 | **`MOD-02`** | View assigned active & archived campaigns | `✅` | `✅` | `✅` | Strictly campaign-scoped |
| 8 | **`MOD-03`** | Record cash / in-kind / anonymous donations | `✅` | `✅` | `✅` | `OQ-22` |
| 9 | **`MOD-03`** | Reverse / correct confirmed donation | `✅` | `❌` | `❌` | **`OQ-33`**: Reverse financial transactions = `A: Yes, S: No, M: No` |
| 10 | **`MOD-04`** | Record campaign-funded or personal-fund expense | `✅` | `✅` | `✅` | `OQ-22`, `OQ-24`. *Expense receipt viewing (`OQ-33`/`OQ-36`): `A/S` authorized, `M` own transactions only.* |
| 11 | **`MOD-04`** | Review expense (`Pending Review`/`Reviewed`/`Disputed`/`Resolved`) | `✅` | `✅` | `❌` | `OQ-17`, **`OQ-29`**: No self-review; **Admin resolves disputes** |
| 12 | **`MOD-04`** | Settle personal-purchase reimbursement (`رد المستحقات`) | `⚠️ Explicit` (treasury) / `✅` (own) | `⚠️ Explicit` | `⚠️ Explicit` | `OQ-16`, `OQ-28`, **`DEC-052`**: Treasury payout requires explicit `treasury_custodian` grant (Admin alone denied); member custody requires `reimburse_payer` or Admin; **Admin-only reversal** |
| 13 | **`MOD-04`** | Reverse / correct recorded expense | `✅` | `❌` | `❌` | **`OQ-33`**: Reverse financial transactions = `A: Yes, S: No, M: No` |
| 14 | **`MOD-05`** | View own custody & own pending transfers | `✅` | `✅` | `✅ (Own)` | **`OQ-33`**: View own custody = `Yes/Yes/Yes` |
| 15 | **`MOD-05`** | View other members' custody & campaign treasury | `✅` | `✅` | `⚠️ Treasury` | **`OQ-33` / `DEC-052`**: `A/S` view all; pure `Member + treasury_custodian` sees Central Treasury + **own** member row only |
| 16 | **`MOD-05`** | Initiate internal transfer from own custody | `✅` | `✅ (Own)` | `✅ (Own)` | `OQ-15`, `OQ-22` (`Admin` may initiate on behalf of a member) |
| 17 | **`MOD-05`** | Initiate internal transfer / spend from Central Treasury | `⚠️ Explicit` | `⚠️ Explicit` | `⚠️ Explicit` | **`DEC-052`**: Strictly requires explicit `treasury_custodian` grant (supports `Member + Treasurer` & `Admin + Treasurer`) |
| 18 | **`MOD-05`** | Confirm incoming transfer | `✅ (Own)` / `⚠️ Treasury` | `✅ (Own)` / `⚠️ Treasury` | `✅ (Own)` / `⚠️ Treasury` | **`DEC-052`**: Strictly recipient member OR explicit `treasury_custodian` for treasury; Admin cannot confirm another member's receipt |
| 19 | **`MOD-05`** | Cancel / reject pending transfer | `✅ (Own)` | `✅ (Own)` | `✅ (Own)` | `OQ-15`, **`OQ-27`**, **`DEC-052`**: Treasury side requires `treasury_custodian`; disputed stays reserved until **Admin resolves** |
| 20 | **`MOD-06`** | Register permanent beneficiary profile | `✅` | `✅` | `✅` | `OQ-22`; ID images optional |
| 21 | **`MOD-06`** | View beneficiary list (masked national ID) | `✅` | `✅` | `✅` | Masked IDs; no images in list |
| 22 | **`MOD-06`** | View beneficiary cross-campaign aid history | `✅` | `⚠️ Explicit` | `❌` | **`OQ-33`**: `A: Yes, S: Explicit permission, M: No` |
| 23 | **`MOD-06`** | **Upload / replace** national ID images (front/back) | `✅` | `✅` | `✅` | `OQ-22`/`OQ-33`. **Never implies viewing rights.** |
| 24 | **`MOD-06`** | **View / access** private national ID images | `✅` | `⚠️ Explicit` | `❌` | `OQ-05`/`OQ-33`; audit-logged; private storage |
| 25 | **`MOD-06`** | Delete national ID images | `❌ (Deferred)` | `❌` | `❌` | Blocked pending mandatory pre-prod gate (`OQ-06`) |
| 26 | **`MOD-06`** | Manually merge confirmed duplicate beneficiaries | `✅` | `❌` | `❌` | `OQ-19`, **`OQ-31`**: Conflicting IDs/docs block auto-merge |
| 27 | **`MOD-07`** | Submit quantity-first bag request | `✅` | `✅` | `✅` | `OQ-10`, `OQ-22` |
| 28 | **`MOD-07`** | Approve / partially approve bag request | `✅` | `✅` | `❌` | Approval ≠ prepared/delivered |
| 29 | **`MOD-08`** | Record prepared bag batches | `✅` | `✅` | `⚠️ Explicit` | Optional partial in-kind consumption (`OQ-35`) |
| 30 | **`MOD-08`** | Hand over bags to member custody | `✅` | `✅` | `❌` | Handover ≠ final delivery |
| 31 | **`MOD-08`** | Record named final distribution | `✅` | `✅` | `✅ (Own)` | `OQ-22` (from own bag custody) |
| 32 | **`MOD-08`** | Record unnamed aggregate distribution | `✅` | `✅` | `✅ (Own)` | `OQ-04`, `OQ-22` |
| 33 | **`MOD-08`** | Unnamed→named distribution links *(propose / approve)* | `✅ / ✅` | `✅ / ✅` | `✅ / ❌` | **`OQ-33`**: Propose = `A/S/M`; Approve = `A/S` (`OQ-21`) |
| 34 | **`MOD-08`** | Return undistributed bags to available stock | `✅` | `✅` | `✅ (Own)` | `OQ-20`, **`OQ-32`**: Receiving custodian confirms |
| 35 | **`MOD-08`** | Record / review damaged or lost bags | `✅` | `✅ (Review)` | `✅ (Record Own)` | `OQ-20`, **`OQ-32`**: Disputed bags reserved until **Admin resolves** |
| 36 | **`MOD-09`** | View campaign-wide Financial & Operational Dashboards | `✅` | `✅` | `❌` | **`OQ-33`**: View campaign-wide dashboard = `Yes/Yes/No` (`M` sees own ops) |
| 37 | **`MOD-09`** | View standard reports (11 reports, no ID images) | `✅` | `✅` | `❌` | `OQ-22` |
| 38 | **`MOD-10`** | Import & confirm historical Excel batches | `✅` | `❌` | `❌` | `OQ-08`, `OQ-23`, `OQ-34` |
| 39 | **`MOD-10`** | Export non-personal reports (Excel / printable) | `✅` | `✅` | `❌` | **`OQ-33`**: Export non-personal reports = `Yes/Yes/No` |
| 40 | **`MOD-10`** | Export personal / beneficiary data | `✅` | `⚠️ Explicit` | `❌` | **`OQ-33`**: Export personal data = `Yes/Explicit/No`; ID images **excluded** |
| 41 | **`XCT-02`** | View append-only Audit & Sensitive Doc Access Logs | `✅` | `❌` | `❌` | No raw ID image bytes in logs |
| 42 | **`XCT-02`** | Modify or delete Audit Log records | `❌` | `❌` | `❌` | Strictly immutable (`P08`) |

---

## Expense Receipt Viewing Rule (`OQ-33` / `OQ-36`)
- **Administrators & Supervisors:** Authorized *(within assigned campaign)*.
- **Team Members:** **Own transactions only** *(broader than national IDs; receipts remain optional for MVP)*.

## Non-Negotiable Access Invariants
1. **Separated Upload vs. View (`OQ-05`, `OQ-33`):** Uploading an ID image (`A/S/M: Yes`) never grants viewing rights (`A: Yes`, `S: Explicit`, `M: No`).
2. **Self-Review Prohibition (`OQ-17`, `OQ-29`):** No user may approve an expense they recorded themselves.
3. **Admin-Only Financial Reversals & Campaign Reopening (`OQ-30`, `OQ-33`):** Neither Supervisors nor Team Members may reverse financial transactions or reopen closed campaigns.
4. **No ID Images in Standard Exports (`P06`, `OQ-33`):** Excluded from all standard reports, printable views, Excel exports, and audit logs.
5. **Default Deny:** Any unapproved privilege remains denied.
6. **Admin ≠ Treasurer (`DEC-052`):** Central Treasury spending, outgoing transfers, incoming confirmation, and reimbursement payout from treasury require the explicit `treasury_custodian` grant (assignable to any active role including `Team Member`, no non-system-admin self-escalation).

