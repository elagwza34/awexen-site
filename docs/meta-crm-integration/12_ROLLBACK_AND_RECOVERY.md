# Rollback and recovery

Disable `META_LEADS_ENABLED` and stop scheduler invocations. Revert the release using the existing GitHub/Hostinger workflow if needed. Keep the private queue and imported clients during recovery. The migration is additive.

After correcting a verified mapping or credential problem, a database owner can requeue a specific dead-letter event by ID in the SQL Editor. Set `status='pending'`, `attempts=0`, `lease_id=null`, `failure=null` and `available_at=now()`, with both `lead_id` and `status='dead'` in the WHERE clause. Review counts by status and failure without exporting lead data.

`rollback-disable.sql` revokes worker access while preserving records. Re-grant the migration's three service-role EXECUTE grants when restoring service.
