# Integrated QA Report — Mokhtalat Kheir (`MKMS`) MVP `V1.0.0`

> **Date:** `2026-12-25`  
> **Increment:** Increment 06 — Integrated QA, Usability & Release Readiness (`T034`–`T038`)  
> **Environment:** `mokhtalat-kheir-dev` (`yjkblpuwjnyeahniypmi`) — synthetic data only, zero real beneficiary/ID records  
> **Production Release Status:** **HOLD — Not Deployed** *(Blocked on mandatory `OQ-06` national ID retention/deletion policy approval + human sign-offs below)*

---

## 1. Summary of Executed Verification

| Layer | Method | Result | Evidence / Scope |
| :--- | :--- | :--- | :--- |
| **Unit & Contract Tests** | `npx tsx --test` (6 suites) | **PASS (`66/66`)** | `inc1`, `inc2`, `inc3`, `inc4`, `inc5`, `refactor/financial_workflows` (`0` failed, `0` skipped) |
| **TypeScript Static Check** | `tsc --noEmit` (`lint_applet`) | **PASS (`0` errors)** | Full strict check across `src/` |
| **Production Build** | `vite build` (`compile_applet` + `npm run build`) | **PASS** | Clean production bundle generated in `dist/` |
| **Live E2E Scenarios A–K** | Rollback-only PL/pgSQL transaction on `mokhtalat-kheir-dev` | **PASS (`E2E_QA_OK`)** | Tested 7 isolated synthetic users & 2 campaigns (`Camp A`, `Camp B`) covering full lifecycle; rolled back cleanly leaving live row counts identical |
| **Multi-User RLS & Grant Revocation** | Rollback-only SQL under `SET LOCAL ROLE authenticated` | **PASS (`L_rls_ok`)** | Cross-campaign isolation, deactivated user lockout, Member denials on Reports/PII/imports/direct writes, Treasurer denial on Reports, immediate effect of revoked Supervisor ID-view grant |
| **Live HTTP Negative Security** | Direct HTTP calls to `yjkblpuwjnyeahniypmi.supabase.co` | **PASS** | `anon` RPCs → `401` (`42501`), `anon` table reads → `401` (`42501`), unauth Storage public URLs → `400/404`, Edge Function `sign-beneficiary-id` no-auth/bad-JWT → `401`, CORS preflight locked to exact allowlisted dev origin |
| **Client Bundle Secret Scan** | Regex scan of `src/` and built `dist/` | **PASS** | `0` hardcoded tokens (`sbp_`, JWTs, `SUPABASE_ACCESS_TOKEN`, `@google/genai`, `GEMINI_API_KEY`). Only `service_role` / `sb_secret_` literals are fail-closed validation guards in `src/lib/env.ts` and an explanatory UI note in `TeamSection.tsx` |
| **Dependency Security Audit** | Isolated temp lockfile (`--legacy-peer-deps`) + `npm audit` | **PASS (`0` vulns)** | `342` packages audited (`0` info / low / moderate / high / critical). *Note: workspace has no `package-lock.json`, and upstream `@vitejs/plugin-react` peer resolution required `--legacy-peer-deps` in the temp audit folder.* |
| **Static Mobile & RTL Audit** | Codebase inspection across `index.html`, `src/` | **PASS (1 fix applied)** | `dir="rtl"`, `lang="ar"`, `overflow-x: hidden`, all 12 `<table>` elements wrapped in `overflow-x-auto`, `0` unsafe DOM (`dangerouslySetInnerHTML`/`innerHTML`), `0` `window.alert`/`open`/`confirm`, `0` registered-charity claims (`OQ-11`), `capture="environment"` on mobile ID upload. **Fixed:** bumped `ExcelImport.tsx` row decision `<select>` from `min-h-[34px]` → `min-h-[44px]`. |

---

## 2. Live E2E Scenarios A–K Results (Rollback-Only on `mokhtalat-kheir-dev`)

All scenarios executed against the **deployed PostgreSQL schema, triggers, and RPCs** using isolated synthetic UUID identities and rolled back at the end (`raise exception 'E2E_QA_OK:...'`):

- **A — Opening Balances, Donations & Idempotency (`PASS`):** Treasury + member opening balances; collector-as-initial-custodian enforced (`DEC-052`); wrong custodian rejected; duplicate idempotency key returned existing record; in-kind donation separated from cash.
- **B — Internal Transfers & Disputes (`PASS`):** Pending transfer reserves sender balance (`400` available / `300` reserved); Admin-only without `grant_treasury_custodian` rejected confirming treasury transfer; pure Treasurer confirmed; duplicate confirm blocked; reject w/o handover released reserve; post-handover cancel blocked; reject after handover created `disputed_reserved` without inflating treasury balance; Admin `resolve_release` resolved cleanly.
- **C — Expenses, Review & Separation of Duties (`PASS`):** Overspend beyond available custody blocked; self-review blocked (`42501`); Admin-only blocked from treasury spend; Admin+Treasurer allowed on treasury spend; Supervisor dispute preserved expense; Admin resolved.
- **D — Personal/Mixed Purchases, Reimbursements & Reversals (`PASS`):** Personal-only & mixed (`دفع مختلط`) expenses tracked cleanly; pre-review reimbursement blocked; Admin-only blocked from treasury settlement; overpayment blocked; partial + multi-expense settlement succeeded without creating an extra expense (`expenses = 4`); Supervisor reversal blocked; Admin reversal succeeded.
- **E — Beneficiaries & Private ID Documents (`PASS`):** Arabic/English digit normalization; shared phone allowed; duplicate normalized national ID blocked; path traversal (`..`) in storage key blocked; uploader Member denied viewing own uploaded ID; explicit Supervisor authorized & audit-logged; conflicting-ID merge blocked; clean duplicate merge succeeded (`3 → 2` active beneficiaries).
- **F–I — Bags Conservation (`PASS`, `delta = 0`):** Request + partial approval did not affect prepared/distributed totals; in-kind over-consumption blocked; prep (`20`), handover (`15` → `5` stock / `15` custody / `0` distributed); named delivery (`5`) + duplicate guard; unnamed delivery (`8`) + unnamed→named link (`3`) → final `named: 8`, `unnamed: 5`; damaged bag (`1`) disputed + Admin resolved `confirmed_loss_damage`; **`conservation_delta: 0`**.
- **J — Staged Excel Import, Reports & Dashboard (`PASS`):** Summary row excluded; `DEC-052` collector-as-initial-custody applied; repeat confirmed file hash blocked; `get_campaign_dashboard_stats`, `get_campaign_reports_data`, and `get_beneficiaries_pii_export` (`2` active rows) succeeded.
- **K — Campaign Closure, Carryover, Archive Lock & Reopen (`PASS`):** Closing + `500.00 EGP` carryover into `Camp B` recorded without inflating `Camp B` cash donations (`0.00 EGP`); `Camp A` final cash reconciled exactly at **`1200.00 EGP`** (`1000+200+500+250-100-50-100-500`); write on archived campaign blocked; Supervisor reopen blocked; Admin reopen succeeded; `DELETE` on `audit_log` blocked (`audit_immutable: true`).

---

## 3. Database & Security Hygiene Post-QA

Live state verified **immediately after** rollback-only QA suite:
- `user_profiles`: `1` · `campaigns`: `1` · `donations`: `0` · `expenses`: `0` · `internal_transfers`: `0` · `beneficiaries`: `0` · `bag_requests`: `0` · `import_batches`: `0` · `audit_log`: `3` *(zero synthetic pollution)*
- `tables_without_rls`: `0` (`31/31` protected)
- `anon_exec_count`: `0`
- `active_treasurers`: `0` *(intentionally unassigned — Admin must explicitly assign a human `مسؤول الخزينة`)*
- Private Storage buckets: `expense-receipts` (`public: false`), `beneficiary-ids` (`public: false`)
- Edge Function `sign-beneficiary-id` v2: `ACTIVE` (`verify_jwt: true`, exact-origin CORS)

---

## 4. Defects Found & Fixed in Increment 06

1. **Mobile Touch Target (`ExcelImport.tsx`):** Row review `<select>` used `min-h-[34px]`. Updated to `min-h-[44px]` to meet `UX-01` mobile touch-target guidelines. Verified via rebuild, `tsc --noEmit`, and `66/66` tests.

---

## 5. Checks NOT Executed Here (Require Human / Real Device / Staging)

These items are **explicitly NOT claimed as passed**:
1. **Real-Device Mobile RTL Usability & Timed Targets (`T036`):** Representative volunteer sessions on physical Android/iOS smartphones measuring donation (`≤15s` target), expense (`≤30s` target), ≤2-tap reachability, and rear-camera ID photo upload (`capture="environment"`).
2. **Interactive Multi-Session Browser QA:** End-to-end signed-in browser sessions across real email/password accounts for Member, Supervisor, Admin, Treasurer, and Admin+Treasurer (not executed automatically to avoid polluting immutable `audit_log` in `mokhtalat-kheir-dev`).
3. **Backup & Restore Drill (`T037`):** Full PostgreSQL + private Storage bucket export, restore into a separate isolated staging project, and row/file reconciliation.
4. **Upstream Peer Dependency Warning:** `package.json` has no lockfile and `@vitejs/plugin-react` triggered a peer-resolution warning under strict `npm install --package-lock-only` (resolved with `--legacy-peer-deps` in the temp audit folder; pin/verify lockfile before CI/CD automation).
5. **Mandatory Pre-Production Gate (`OQ-06` / `T038`):** Owner approval and technical verification of national ID retention & deletion policy. **Production deployment and real beneficiary data import remain strictly blocked until approved in writing.**
