# Production deployment

Baseline is `c003eb1`. Confirm it again via production `/version.json` and the latest GitHub main commit. Verify recoverable database backup evidence before rollout.

1. Run `preflight.sql` in the production SQL Editor. Confirm the project reference, schema dependencies, existing CRM policies and migration history.
2. Apply `supabase/migrations/202612100001_meta_lead_intake.sql` manually in the SQL Editor.
3. Run `postflight.sql`. Confirm three tables, RLS enabled and the expected RPC grants. Check that existing CRM functionality and client counts are consistent with concurrent business writes.
4. After owner verification, release through the existing main-branch Hostinger/GitHub workflow. Keep the Meta flags disabled during release. Use the owner setup and controlled acceptance steps before enabling the live subscription.

Do not select the workflow's automated migration job for this integration.
