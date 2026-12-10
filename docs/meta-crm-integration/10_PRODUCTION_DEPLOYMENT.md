# Production deployment

The production frontend baseline is `c003eb1`. A read-only catalog query found neither the Meta intake table nor migration record `202612100001`. Recheck production immediately before release. The existing RBAC release record documents encrypted December 4 artifacts and unresolved independent recovery. Verify fresh, recoverable backup evidence before starting this rollout.

1. Run [preflight.sql](preflight.sql) against `rlppzlcdkwrxsuekszcm`. Verify the baseline CRM and active RBAC resolver and capture non-sensitive counts.
2. Apply the following files manually in Supabase SQL Editor, in order. Stop at the first error. Each file is transactional.
   - `202612100001_meta_lead_intake.sql`
   - `202612100002_meta_conversion_outbox.sql`
   - `202612100003_crm_assignment_scope.sql`
   - `202612100004_crm_qualification_and_pipeline.sql`
   - `202612100005_meta_operations.sql`
   - `202612100006_crm_marketing_analytics.sql`
3. Run [postflight.sql](postflight.sql). Verify table-level RLS, scoped role grants, worker-only operations, default-off conversion and sync flags, and preserved client/deal counts with allowance for concurrent business writes. Exercise staff permissions in a controlled session.
4. Release through the existing GitHub main branch and Hostinger publishing workflow only after manual SQL verification. Leave integration feature flags off until credentials, privacy, approved GTM configuration, and Meta event testing are ready.
5. Attest the two deployed Edge Functions and check the production frontend commit via `/version.json`. Then follow the [owner configuration guide](11_OWNER_CONFIGURATION_GUIDE.md).

The workflow's production migration job is out of scope for this release. Cron/Vault SQL is separate and optional when equivalent authenticated scheduling already exists. No production data or schema was changed during local development.
