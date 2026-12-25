# Production Deployment & Backup Runbook — Mokhtalat Kheir (`MKMS`)

> **Status:** **READY FOR REVIEW — DO NOT DEPLOY YET**  
> **Hard Release Gate (`OQ-06`):** Production deployment and real beneficiary/ID imports are **strictly blocked** until the Project Owner approves the written national ID retention & deletion policy and deletion behavior is verified on synthetic data.

---

## 1. Mandatory Pre-Go-Live Human Gates

Before provisioning or deploying production:
1. **`OQ-06` (HARD BLOCK):** Approve written national ID image retention & deletion policy, implement the approved deletion rule (no invented period), and verify it on synthetic records.
2. **Owner Go-Live Authorization (`Gate 05` / `SC-010`):** Explicit written approval from Project Owner (`elfaunder@gmail.com`).
3. **Dedicated Production Supabase Project:** Provision a **separate** production project (`mokhtalat-kheir-prod`). Never reuse `mokhtalat-kheir-dev` or copy dev test records/accounts.
4. **Explicit Treasury Role Assignment (`DEC-052`):** Assign at least one designated human **`مسؤول الخزينة`** (`grant_treasury_custodian = true`) inside the active campaign before attempting treasury expenses, settlements, or transfers. Admin is **not** automatically a treasury custodian.
5. **Real-Device Usability Sign-Off (`T036`):** Complete representative volunteer testing on physical mobile devices (Arabic RTL, touch targets, camera upload, timed donation/expense flows).
6. **Optional Branding (`OQ-13` / `OQ-12`):** Confirm official logo asset (interim text logo *خير المختلط* is safe if deferred). Keep all copy accurate: **جروب الخير** is an informal local charitable community group, never a legally registered charity (`OQ-11`).

---

## 2. Environment Variable & Secret Hygiene

| Variable | Location | Rule |
| :--- | :--- | :--- |
| `VITE_SUPABASE_URL` | Frontend build env | Public Supabase project URL only |
| `VITE_SUPABASE_ANON_KEY` | Frontend build env | Public `anon` key only (`env.ts` rejects `sb_secret_` and `service_role` JWTs) |
| `APP_ORIGIN` | Edge Function runtime secret | Exact allowed production web origin(s) for CORS (never `*`) |
| `SUPABASE_SERVICE_ROLE_KEY` | Edge Function runtime (managed by Supabase) | Server-side only; **never** exposed to browser or Git |
| `SUPABASE_ACCESS_TOKEN` | CI/CD or operator machine only | Short-lived/scoped; **never** committed or prefixed with `VITE_` |

Verify after production build:
- Confirm `dist/` contains zero tokens (`sbp_`, `sb_secret_` values, `service_role` JWTs, or `SUPABASE_ACCESS_TOKEN`).
- Confirm no `@google/genai` calls exist for beneficiary or financial data.

---

## 3. Forward-Only Database Migration Sequence

Apply in exact chronological order to the **empty** production project (`mokhtalat_kheir`) — never reset or drop tables after real data exists:

1. `supabase/migrations/20261224000100_inc1_foundation.sql`
2. `supabase/migrations/20261224000200_inc1_rpcs.sql`
3. `supabase/migrations/20261224000300_inc2_financial_schema.sql`
4. `supabase/migrations/20261224000400_inc2_financial_rpcs.sql`
5. `supabase/migrations/20261224000500_inc3_beneficiaries_schema.sql`
6. `supabase/migrations/20261224000600_inc3_beneficiaries_rpcs.sql`
7. `supabase/migrations/20261224000700_inc4_bags_schema.sql`
8. `supabase/migrations/20261224000800_inc4_bags_rpcs.sql`
9. `supabase/migrations/20261225000100_financial_workflows_refactor.sql` (`DEC-052`)
10. `supabase/migrations/20261225000200_inc5_reports_imports.sql`
11. `supabase/migrations/20261225000300_prelaunch_app_branding.sql` (`DEC-053`)
12. `supabase/migrations/20261225000400_fix_branding_url_regex.sql`
13. Reload PostgREST schema cache: `NOTIFY pgrst, 'reload schema';`

Post-migration checks (run before onboarding real users):
- `32/32` public tables have `rowsecurity = true`.
- `anon` has **`0`** `EXECUTE` grants on `public.*` routines.
- Storage buckets `expense-receipts` and `beneficiary-ids` both have `public = false`.
- Dedicated branding bucket `app-branding` has `public = true`, `file_size_limit = 2097152`, `allowed_mime_types = ['image/png','image/jpeg','image/webp']`, and zero direct client write policies.
- Run initial Admin bootstrap strictly once using the owner's Auth UUID (no hardcoded credentials).

---

## 4. Edge Function Deployment

Deploy `supabase/functions/sign-beneficiary-id` **and** `supabase/functions/manage-branding-logo` with:
- `--verify-jwt` enabled (`verify_jwt: true`).
- `APP_ORIGIN` secret configured to the exact production frontend URL(s).
- Smoke check:
  - `POST` without `Authorization` header → `401`
  - `POST` with invalid JWT → `401`
  - `OPTIONS` preflight returns `204` with exact allowed origin (never `*`)

---

## 5. Backup, Restore Drill & Reconciliation Procedure (`T037`)

### Automated Backups
- Enable **Supabase Daily Backups** (and Point-in-Time Recovery if available on the selected plan) on production.
- Schedule encrypted off-platform exports of:
  1. PostgreSQL schema + data (`pg_dump --format=custom --no-owner`).
  2. Private Storage buckets (`expense-receipts`, `beneficiary-ids`) using scoped server-side credentials — store encrypted off-device with restricted Admin-only access. Never send ID backups to AI services or personal messaging apps.

### Mandatory Staging Restore Drill (Before Real Data Cutover)
1. Provision a temporary isolated staging project (`mokhtalat-kheir-restore-drill`).
2. Restore the latest `pg_dump` archive into the staging DB and sync both private Storage buckets.
3. Verify row counts match source for core ledgers (`campaigns`, `donations`, `expenses`, `internal_transfers`, `reimbursement_settlements`, `beneficiaries`, `beneficiary_id_documents`, `bag_operations`, `import_batches`, `audit_log`).
4. Run `get_campaign_financial_summary()` and `get_bag_conservation_summary()` (`conservation_delta = 0`) and compare totals to source.
5. Verify a sample signed URL lookup via `sign-beneficiary-id` resolves cleanly for an authorized test Admin and denies an unauthorized user.
6. Securely delete the temporary restore-drill project once reconciliation passes.

---

## 6. Rollback & Incident Protocol

- **Database changes are forward-only:** Never `DROP TABLE` or truncate ledgers in production. To fix a defective migration, issue a new timestamped compensating migration.
- **Financial entry errors:** Use Admin-only `reverse_financial_entry()` with a documented reason (preserves immutable originals & audit log).
- **Frontend rollback:** Redeploy the previous tagged GitHub release commit to the static host.
- **Suspected unauthorized access / leaked token:** Immediately rotate Supabase access tokens, deactivate affected user accounts (`user_profiles.status = 'deactivated'` blocks access instantly while preserving history), revoke explicit grants (`grant_id_view`, `grant_treasury_custodian`, `grant_pii_export`), and inspect `audit_log` + `sensitive_access_logs`.
- **Edge Function incident:** Disable or redeploy prior version of `sign-beneficiary-id` (ID image viewing fails closed safely while daily donations/expenses/distribution continue uninterrupted).
