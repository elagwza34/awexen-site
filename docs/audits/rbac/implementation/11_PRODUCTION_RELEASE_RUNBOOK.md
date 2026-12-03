# Production release runbook

Evidence collected on December 3, 2026 from checkpoint `52c5c16`. Production access was read-only. Release remains blocked pending the gates below.

## New execution evidence

| Check | Result |
| --- | --- |
| Linux container | `docker build -t awexen-backend:52c5c16 backend` failed with PowerShell `CommandNotFoundException`. Docker was absent from PATH and the default engine pipe was unavailable. |
| Hosted staging discovery | Supabase project enumeration found the AWEXEN production project and no dedicated AWEXEN staging project. `supabase branches list --project-ref rlppzlcdkwrxsuekszcm` returned an empty list. Other projects were left alone. |
| Local staging runtime | `supabase start` failed with `DockerLifecycleInspectError`. Docker and Podman were both missing. No Supabase Auth, Storage or Edge runtime started. |
| Production ledger | Supabase migration list and an independent read-only count both returned 12 applied rows. Of 71 repository versions, eight matched exactly and 63 had no same-version ledger row. The ledger contained four alternate IDs. Matching IDs alone do not verify migration bodies. |
| Production catalog | The delegation-scope relation and RBAC directory RPC were absent. A metadata query found three public tables with legacy learning names. |
| Database restore rehearsal | PostgreSQL 17 `pg_dump -Fc` and `pg_restore --exit-on-error -1` restored the disposable database into `awexen_restore_8228`. Source and restore matched all 101 registry keys by checksum and all 170 policy rows by count. The delegated-management fixture passed on the restored database. Source Storage metadata had zero objects. |
| Storage byte restore rehearsal | Archived two synthetic objects with bucket-relative keys and a separate manifest. Both restored files matched the recorded SHA-256 and byte counts. Hosted Storage export, ownership and signed URL behavior remain unverified. |

Read-only Storage metadata inventory recorded 45 objects across five buckets. `client-logos` and `portfolio-media` each held 18 public objects. `course-images` held one public object. Private `knowledge-files` held three objects and private `payment-proofs` held five. Inventory counts are a timestamped sample and can change.

## Release gates and handoff

1. Provide Docker Desktop or an approved Linux runner with Docker. On the isolated runner, execute `docker build --platform linux/amd64 -t awexen-backend:52c5c16 backend`. Inspect the image OS, architecture, configured user and digest. Run it with a staging-only env file and loopback binding, then verify Gunicorn starts and `/api/health` returns 200. Record output and image digest. Validate the required production settings with staging values, including `DJANGO_SECRET_KEY`, `DATABASE_URL`, `SUPABASE_URL` and the Supabase publishable key.
2. Provide an existing isolated Supabase project ref or confirm the organization and region for a dedicated new project. Confirm any quoted charge before provisioning. Use synthetic accounts, a staging HTTPS URL, a disposable SMTP inbox, staging-only secrets, separate buckets and an isolated Web Push subscription. Configure invite and recovery redirects to the staging origin.
3. Run hosted employee management and RBAC end-to-end once the staging project is ready. Verify owner bootstrap, delegated invite, role assignment, overrides, sensitive reads, owner protection, suspension, session revocation, old and refreshed token behavior, and recovery. Capture sanitized test outcomes and timestamps. Verify SMTP on the configured TLS mode, received invite and recovery messages, allowed and denied Storage operations, private signed URLs, and push delivery before revocation with recipient exclusion afterward.

## Ledger reconciliation

Exact matches are `202608280001`–`202608280004`, `202608290001`–`202608290002`, `20261105185619` and `20261105185954`. Remote-only IDs are `20261105171306`, `20261126170411`, `20261126171811` and `20261127030152`.

Use the [historical reconciliation matrix](../../../remediation/12_MIGRATION_RECONCILIATION_MATRIX.csv) to map alternate and combined versions. Refresh it from a schema-only snapshot and catalog definitions before certifying equivalent effects. For each of the 63 local-only versions, record whether its objects already exist, whether a later migration supersedes it, or whether a forward migration is genuinely pending. Rehearse the exact reconciled set in isolation. Do not infer that all 63 files need execution or mark versions applied based on filenames alone. Keep the production ledger and deployed objects untouched until separately approved.

## Backup and restoration

Before an authorized release, take and verify a production database snapshot or usable PITR position. Record project, timestamp, recovery point, schema/ledger versions and operator. Export a separate Storage manifest with bucket name, visibility and policy, object key, content type, byte size, checksum and required metadata, then back up the actual object bytes into encrypted storage. Reconcile a second inventory before release. Database backups retain Storage metadata but omit object bytes. [Supabase database backup documentation](https://supabase.com/docs/guides/platform/backups)

Restore the database into a different isolated project. Recreate bucket settings and upload the saved bytes through the Storage service. Compare SQL row counts, bucket counts, SHA-256 hashes, access rules, signed URLs and account behavior. Record elapsed time against recovery objectives and retain the restore evidence. Keep archived learning data private and verify recoverability of its five payment-proof objects and course image before approving LMS retirement.

## Authorized production sequence

1. Obtain release approval after all gates pass. Record validated commit, artifact digests, backup evidence, approved migration filenames, smoke tests and rollback owners.
2. Coordinate production publication controls before merging. A push to `main` can publish the frontend through Hostinger and deploy Edge Functions through GitHub Actions. Hold automatic publication until the compatible database schema is in place, then use the approved order for each artifact. Audit the exact migration dry run. The existing migration workflow requires a manual dispatch on `main`, `apply_migrations=true`, and the exact `reviewed_migrations` list. Its backend release job and database job are separate.
3. After applying the reviewed migration set, independently verify the ledger, catalog and permissions. Publish the Calculator frontend selector before its stricter Edge handler, and publish the admin logo frontend after its RPC exists. Release and smoke-test the verified Django image and the other Edge artifacts in their approved order.
4. Confirm health, public pages, employee lifecycle, finance and Storage. On failure stop publication and restore the last approved compatible frontend, Edge and Django artifacts. Use a reviewed compensating migration for schema rollback, preserving employee assignments, scopes, cutoffs and audit records. For data loss, restore database and Storage into isolation, validate them, reconcile writes since the recovery point and obtain approval before returning traffic.
