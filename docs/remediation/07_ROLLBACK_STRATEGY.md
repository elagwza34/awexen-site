# Rollback strategy

Preconditions for execution include a documented rollback trigger, reviewed recovery destination, current test output and owner authorization. Track the exact application commit, DB-ledger metadata, approved configuration identifiers and last-known-safe artifacts.

| Findings | Trigger | Safe rollback |
|---|---|---|
| AWX-001 | Branding or settings regression, provider unavailable, role verification failure | Abort uncommitted SQL. Restore a previously verified safe allowlist or roll forward, and use a safe client artifact. Pause provisioning if needed. Never restore public credential access or revoked secrets. |
| AWX-006 | Clean install, build or supported preview failure | Revert manifest and lockfile together. Keep release blocked until the dependency gate passes. |
| AWX-010 | Planned list or object fingerprints differ | Abort before ledger action. Preserve snapshot. After an authorized change, prefer compensating forward migration. A ledger correction is a distinct reviewed operation and does not reverse SQL. |
| AWX-002 | Partial, duplicate or wrongly owned copy | Pause copy if old path is unsafe. Preserve new rows and reconcile synthetic or affected records with owner approval. Retain compatible database objects. |
| AWX-004 | Rank drift or UI compatibility failure | Disable move action if exposed, keep normal reads and restore only an approved before-image for impacted page rankings. |
| AWX-003/005 | Duplicate meeting or provider outage | Disable automation, retain valid join links and provider IDs, reconcile in sandbox before resuming. Roll back only to credential-safe artifacts. |
| AWX-007 | CRM totals, filters or paging diverge | Restore previous read path and keep stored data. Preserve reports from both calculations for comparison. |
| AWX-008 | Publication ordering or health regresses | Re-promote the prior verified compatible artifact, keep approval gate intact and confirm published version and backend readiness. |
| AWX-009 | Focus lost, confirmation misfires | Restore the prior reviewed component revision after reviewing the shared consumers. |

A backup restoration is separately authorized and rehearsed in isolation. Check RPO/RTO and reconcile effects of post-backup writes before considering it as a production recovery action.
