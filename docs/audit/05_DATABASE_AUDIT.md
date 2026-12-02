# Database audit

The 39 migration files build on an existing schema. `202611120002_live_meetings_and_integrations.sql:3–7` alters a pre-existing CMS relation, and the initial LMS transaction files reference legacy entities. `backend/sql/awexen_cms_schema.sql` and retained Django migrations provide additional baseline context. A migrations-only clean bootstrap was not demonstrated.

| Area | Evidence | Implication |
|---|---|---|
| Public CMS vs credentials | `backend/sql/awexen_cms_schema.sql:433–435,520`, meeting migration lines 3–7 | Row policy and table-wide grant cover new columns (AWX-001). |
| CRM | `20261105185619_crm_workspace.sql:57–145,182–209` | Composite foreign keys, monetary bounds, invoice state checks, payment locking and indexes appear in SQL. |
| LMS | `202608280002_lms_transactions.sql:324–344,736–743,863,1135–1148`; `202611270001` | Service-role RPCs and per-entity write locks protect selected workflows. Draft clone remains outside one transaction. |
| Calculator | `202611260005_project_calculator.sql:1–66` and associated RPC definitions | Drafts, versions, live state, quotations, leads, events and rate limits are persisted. Repeated submission and concurrency require DB execution. |
| Telemetry | `202611270002_telemetry_hourly_aggregates.sql:1–28` | Hourly aggregates and rate-limit records have RLS. Actual scheduler results and retention were not observed in this audit. |
| Migration history | `docs/production-hardening/08_BACKEND_DEPLOYMENT.md:49–53` | Working deployment notes describe one combined entry for two source files (AWX-010). Current ledger remains unverified. |

Live orphans, duplicates, indexes, deployed policies, DB version, connection pooling, plans, PITR and backup restorability remain unverified. Use the checked-in role decisions as review inputs and confirm effective grants and policies in a disposable staging replica. [Supabase RLS guidance](https://supabase.com/docs/guides/database/postgres/row-level-security)
