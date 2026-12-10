# Database schema

| Migration | Data and interfaces |
| --- | --- |
| `001_meta_lead_intake` | Private form maps, webhook and attribution tables, intake enqueue/claim/finish |
| `002_meta_conversion_outbox` | Private conversion outbox, consent receipts and withdrawal records, CRM eligibility, per-stream state, website submit/withdraw RPCs |
| `003_crm_assignment_scope` | Existing permission registry extensions, scope-aware policies and scoped export paths |
| `004_crm_qualification_and_pipeline` | Lead profiles, versioned scoring rules, stage history and pipeline settings on the existing CRM |
| `005_meta_operations` | Private sync jobs, spend snapshots and notification records, owner and worker RPCs |
| `006_crm_marketing_analytics` | Permission-checked CRM reporting RPC with scoped cohorts |

The ordered date-prefixed files are listed in the [production runbook](10_PRODUCTION_DEPLOYMENT.md). Private tables have RLS and explicit revocations. Browser access uses narrow, role-checked RPCs. The migration package does not repurpose existing client/deal IDs or replace prior migration history.

Queued website matching fields are redacted after delivery, withdrawal, permanent validation failure or expiry. The website worker prunes redacted website outbox metadata after 30 days. Intake lead IDs retain a replay marker and attribution remains associated with business records. Retention for durable intake, CRM feedback and notification metadata needs a defined business schedule before production acceptance.
