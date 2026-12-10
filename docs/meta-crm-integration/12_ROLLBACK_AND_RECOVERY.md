# Rollback and recovery

Disable Meta intake with `META_LEADS_ENABLED=false` and switch off website CAPI, CRM feedback, reconciliation and insights in the Owner panel. Unschedule the corresponding Cron jobs or pause the external scheduler. Leave the original CRM data and the queue/outbox intact.

Revert the frontend and Edge Functions through the existing release workflow if required. Retain additive schema while restoring the previous release. The previous CRM UI does not present assigned-only users, so confirm scope with representatives of those roles before switching back. If migrating forward again, test the scope, qualification and attribution records against the restored deployment.

The database owner can run [rollback-disable.sql](rollback-disable.sql) to disable integration switches and remove intake, sync and CAPI worker execution. It preserves business records and public inquiry submission. Restore the RPC grants from the reviewed ordered migrations only after verifying worker credentials.

After correcting mappings, permissions or credentials, retry through the Owner panel. Website event retries require a matching payload and a timestamp within 48 hours. CRM events expire after seven days. Withdrawn or ineligible events remain cancelled. Replay webhooks safely by Meta ID. Rerun failed historical or insights jobs for the same dates. Completed Insights snapshots continue to serve reports while a replacement job runs.
