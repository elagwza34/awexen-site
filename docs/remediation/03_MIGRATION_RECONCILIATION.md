# AWX-010 — Migration reconciliation

Read-only production comparison on 2 December 2026 queried `supabase_migrations.schema_migrations` for `version,name`. Repository has 39 files. Production has 12 ledger entries. Eight version IDs match, 31 repository IDs are missing from the ledger, and four deployed IDs have no same-version file. No duplicate version IDs were observed in either inventory. A missing ledger ID establishes a history difference.

## Known equivalences and gaps

| Deployed-only entry | Candidate repository equivalent | Confidence |
|---|---|---|
| 20261105171306 initiative_optional_fields | 202611050001 | Name correspondence only. Compare field defaults, nullability and constraints. |
| 20261126170411 client_offers_and_pricing | 202611260002 + 202611260003 | Name plus table presence. Verify price constraints and final RPC projection. |
| 20261126171811 client_offer_translation | 202611260004 | Name correspondence only. Verify translated fields and exposed output. |
| 20261127030152 approved_202611270001_202611270002_lms_and_telemetry | 202611270001 + 202611270002 | Combined record confirmed. Role-restricted instructor RPC, instructor relation, hourly/limits tables, telemetry RPC, pg_cron and active retention match sampled intent. Full body, signatures, jobs and constraints need semantic diff. |

`202611120002` has no record and its five columns and live-meeting relation are absent. This is positive evidence of a missing target schema. Its checked-in form conflicts with AWX-001. Other objects, including calculator, support, CMS, notification and quote tables, exist without corresponding per-file ledger entries. Their full migration effects are unverified. The reported divergence is genuine.

## Repository IDs missing from the production ledger

- `202609010001_portfolio_case_studies.sql`
- `202609270001_lms_payment_proof_types.sql`
- `202609270002_lms_catalog_backfill.sql`
- `202610010001_quote_requests.sql`
- `202610020001_portfolio_categories.sql`
- `202610030001_cms_sections.sql`
- `202610180002_trusted_logos.sql`
- `202611010001_initiative_applications.sql`
- `202611050001_initiative_optional_fields.sql`
- `202611120001_add_tiktok_to_site_settings.sql`
- `202611120002_live_meetings_and_integrations.sql`
- `202611120003_course_instructors_and_counters.sql`
- `202611240001_admin_deletion_system.sql`
- `202611240002_portfolio_categories_canonical.sql`
- `202611240003_ai_chat_settings.sql`
- `202611240004_support_chat.sql`
- `202611240005_support_chat_fix_ambiguous_columns.sql`
- `202611240006_support_push.sql`
- `202611240007_support_presence_seen.sql`
- `202611250001_support_push_safe_delete.sql`
- `202611260001_client_email_notifications.sql`
- `202611260002_client_offers.sql`
- `202611260003_client_offer_pricing.sql`
- `202611260004_client_offer_translation.sql`
- `202611260005_project_calculator.sql`
- `202611260006_calculator_initial_catalog.sql`
- `202611260007_calculator_conditional_steps.sql`
- `202611260008_calculator_starter_prices.sql`
- `202611260009_calculator_reduce_starter_prices.sql`
- `202611270001_lms_atomic_instructor_assignment.sql`
- `202611270002_telemetry_hourly_aggregates.sql`

## Procedure

1. Freeze broad migration pushes. Record source SHA, ledger snapshot, dependency order and a restorable recovery point.
2. Build a per-file manifest classifying each difference as applied-equivalent, partly applied, superseded, or missing. Compare schema-only catalog metadata, grants/RLS, routine signatures, constraints, indexes, schedules and targeted safe assertions for seed/backfill effects. Emit sanitized fingerprints and booleans. Keep historical migration statements and any sensitive literals out of evidence.
3. Restore or bootstrap a disposable replica with supported legacy baseline and matching Postgres/extensions. Rehearse fresh and existing-state paths. Keep deployed records and existing source migrations intact while mapping them.
4. Prefer narrowly scoped forward migrations for missing safe effects. For genuinely equivalent entries, propose ledger reconciliation only after reviewed semantic proof. Obtain separate approval for any ledger change. The migration owner must compare the exact linked dry-run plan to the reviewed list before production action.
5. Require clean reference bootstrap, compatible active-tenant upgrade, identical required privileges/schema and an explicit explanation of each unmatched ID. Preserve the pre-change ledger and roll forward with audited compensating changes if needed.

Recheck with `SELECT version,name FROM supabase_migrations.schema_migrations ORDER BY version`. The repository's exact-plan gate is in `.github/workflows/deploy.yml:332–349`. See [rollback](07_ROLLBACK_STRATEGY.md).
