# Batch C database recovery plan

## Backup and restore verification

Before any separately approved production change, record backup/PITR eligibility, latest restorable timestamp, RPO/RTO and owners. Request backup and restore on a controlled isolated target through the provider, with outbound mail, push and job execution disabled before application access. Restrict access to backup contents. Use sanitized or synthetic copies for developer fixtures. Include Storage object recovery considerations because database recovery alone does not verify object contents.

Rehearse point-in-time and backup restoration. Verify ledger versions, extension and Auth/Storage prerequisites, relation/column/constraint fingerprints, expected RLS/ACLs, accepted record-count ranges, referential integrity and authenticated application behavior. Log elapsed recovery time and the recovered point. Stop if the required time/point is unattainable, the platform cannot restore the required data, or credential segregation cannot be guaranteed. Batch C did not access a production backup or perform a managed restore.

## Failure and corrective recovery

| Failure | Recovery |
|---|---|
| Preflight mismatch or unverified ledger map | Stop before writes. Preserve both inventories. Obtain DB owner review and exact replacement plan. |
| Error inside schema transaction | Abort the transaction. Recheck catalog, ledger, role grants and sanitized data integrity. Demonstrated locally with a synthetic inherited privilege failure. |
| Committed change causes compatibility failure | Freeze release and disable automation if necessary. Retain restrictive grants and valid application rows. Use a compatible credential-safe artifact and corrective forward SQL after rehearsal. |
| Ledger-only operation records incorrect metadata | Keep schema frozen. Compare pre/post ledger and schema fingerprints, then authorize a separate corrective metadata change. Ledger repair does not reverse SQL or data writes. |
| Data loss or operational recovery beyond corrective SQL | Obtain approval for managed restore. Reconcile writes after the chosen recovery point and avoid provider/notification replay. Reopen only after role and data checks pass. |

Never restore permissive settings grants, old credential-bearing configuration, or disallowed provider secrets. Stop and escalate on failed integrity/security smoke or interrupted release. Any corrective maintenance is an independently approved operation.

[Supabase backup and restore guidance](https://supabase.com/docs/guides/platform/backups)
