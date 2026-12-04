# AWEXEN production RBAC deployment

**Production cutover completed on 4 December 2026.** GitHub main and awexen.com serve commit 0207dee9d82d4304b3e5aff160d87cd8735a9bcd. GitHub CI and deployment verification passed. The earlier Owner promotion and employee-management v4 deployment were retained.

| Area | Verification |
| --- | --- |
| Database | Migration 20261204001048 activated the remaining RBAC SQL in a single transaction using 05, 06 and 07, with checks 08 and 09. A separate live execution of read-only 09 passed after publication. All 101 registry keys, 22 sections and 17 expected Storage policies were confirmed. |
| Compensating SQL | Verified after a committed cutover in the isolated production restore. Prior policies, triggers, effective grants, functions and system grants matched the baseline, except the additive support session column and a legacy function that referenced a removed LMS routine. The replacement still uses legitimate CMS owner/admin authorization. No business rows are deleted. |
| Owner | Confirmed identity ending 08cd44a3 signed in. The Owner dashboard opened all 22 sections without a browser runtime error. |
| Employee workflows | Owner created an employee using the live dashboard email/password form. A temporary delegated administrator signed in, created an employee with a password, edited and assigned an eligible custom role, and verified Allow/Deny/Inherit behavior. The restricted employee signed in through the site and direct navigation could not display user management. |
| Authorization | All 101 keys passed positive and negative live permission-resolver checks. Direct RPC tests denied restricted directory access, self-modification and delegation outside scope. Suspension and session revocation denied previously issued tokens. A fresh login worked after reactivation. The matrix covers resolution rather than a separate live mutation at every endpoint. |
| Edge | Employee-management remains active at v4. Calculator, Knowledge PDF, AI test, and support push were brought to matching RBAC versions. GitHub verified the configured backend contracts after publication. |
| Regression and data | Clean npm install with zero reported vulnerabilities, TypeScript, 38 frontend unit checks, three employee Edge checks, CI cross-browser and database suites, calculator/CRM/telemetry regression, and production build passed. Home, portfolio, calculator, blog, jobs, quote and admin login rendered on production. Six original Auth accounts, six profiles, eight memberships, five clients, one CRM payment, 13 portfolio records and one quote remained. |
| Cleanup | Both temporary Auth identities and their test role were removed. Verified zero synthetic roles and one active Owner. Administrative audit events were retained. |

## Rollback

The tested compensating SQL is stored in the encrypted recovery directory, outside Git, at `%LOCALAPPDATA%/AWEXEN-RBAC-db-d84f2caf-4d37-46c0-91b2-a5ea864db061/rbac-compensating-rollback.sql`. SHA-256: `0669a2a4cbd4fe769320a05f26618f980fca7c941ac65dc63bce4d84261ad755`.

If needed, hold administrative traffic, verify the rollback still matches the deployed schema, and apply it through the same Supabase operator with checks and bounded locks. Republish the prior 6f0d9f1 frontend through a new main commit without force-pushing. Restore matching prior Edge sources where their database dependencies changed. The previously promoted Owner and legitimate records are preserved. Review the SQL package in the local production SQL package for earlier cutover and backup details.

## Earlier checkpoint evidence

## Latest constrained release execution

- The confirmed identity ending 08cd44a3 was promoted to active Owner. Migration 20261204000130 recorded the bootstrap. Production readback confirmed exactly one Owner and six unchanged Auth identities and profiles. The guarded Owner rollback in the local production SQL package was exercised in both directions on the restored baseline. It applies only before policy activation.
- Employee-management v4 was deployed with direct password creation. The hosted source matches the direct-create action and an unauthenticated request returned HTTP 401. The previous v3 source is archived in the local maintenance directory. Authenticated provisioning requires the remaining RPCs.
- The isolated atomic cutover rehearsal in the local production SQL package executed 05 through 09 in one transaction and rolled back to the legacy resolver state, all 101 registry keys, the same 13 Storage policies and the active Owner. This proves pre-commit rollback. It does not prove reversal after publishing the frontend or committing restrictive changes.
- Production steps 05?07 include RLS and grant changes across shared admin resources, above the isolated Owner and Edge changes. The reversible alternative is a single cutover transaction with in-transaction 08/09 checks, a coordinated admin traffic hold and a tested compensating SQL path for after commit. The legacy frontend is still 6f0d9f1. Active production employee creation, roles and permission enforcement remain unverified.

## Earlier baseline

**Status: NO-GO.** Production remained on 6f0d9f1. The recovery gate is open. This report records the 4 December 2026 preflight and the concrete conditions required to resume.

## Production preflight

| Check | Result |
| --- | --- |
| Repository and release | origin/main and live version match 6f0d9f1. The local reconciled candidate is b815b66. No release push was made. |
| Database | The production project uses PostgreSQL 17.6. Six Auth identities, one eligible confirmed admin, zero owners, 15 ledger entries, 101 registered permissions across 22 modules, and 13 existing Storage policies. Latest ledger version is 20261203181836. The dashboard resolver remains absent and LMS tables remain absent. |
| Backup integrity | Database archive and roles export both match the encrypted manifest. All 39 active Storage objects remain EFS-encrypted and match their SHA-256 values. Timestamp checks found zero later changes in Auth identities, profiles, clients, CRM payments, quotes and Storage objects. These checks do not cover deletes, untracked writes or every relation. |
| Edge | Existing employee-management v3 is active. Unauthenticated create returns HTTP 401. Source comparison found the deployed handler uses invitations. The candidate uses direct passwords. None of the Edge Functions changed in this preflight. |
| Supabase configuration | Required Edge secret names exist. Their values and the Auth redirect allowlist were not established through the available read interfaces. |
| Hostinger | Latest build completed. Git auto-deployment watches main. Node 22, root frontend, build script build, output dist. Candidate Vite URL and public key match the production project's live public configuration. |
| Website | Chromium verified the home page, dashboard login form, portfolio and calculator. The retired courses route displayed 404. Authenticated owner and employee acceptance remain pending. |
| Candidate verification | TypeScript, 38 frontend unit tests, three Edge tests, production build and Git diff checks passed. No dump, PFX, pgpass or maintenance environment file was tracked. |

## Recovery decision

The targeted Windows restore recovered application, Auth, Storage metadata, RBAC and migration objects. The previous synthetic Hostinger test loaded the matching pg_cron, pg_net and supabase_vault versions and exercised the Supabase Storage policy grant. The archived cron and Vault records were restored separately. A single native restore of the complete archive remains unverified.

The Windows host has an active pagefile and EncryptPagingFile=0. The current shell cannot verify BitLocker because manage-bde -status C: returns access denied. WSL status returned exit 50, no registered distro was found, and no available VM runtime was identified. The Windows shell lacks administrator rights. Hostinger has active swap with unverified encryption. The repository's GitHub-hosted runners are used for CI. No runner has been verified and designated to hold production recovery data.

Both checked EFS locations report no recovery certificate. The current profile can decrypt the backups. Recovery without that profile has not been demonstrated.

## Resume conditions

1. Provide an approved Linux recovery runner with an encrypted writable volume and disabled or verified encrypted swap. On that runner, identify the recovery mount using \`findmnt --target /path/to/recovery\` and \`lsblk -o NAME,TYPE,FSTYPE,MOUNTPOINTS\`, and verify swap with \`swapon --show\`. Keep the database directory, logs, temporary files and transfer staging on the verified volume. Use the tested Supabase portable runtime, a private Unix socket, and disabled cron launch.
2. In an interactive shell under the current Windows profile, export the EFS recovery material with \`cipher /x:<encrypted-file> <offline-recovery-path>\` for the database and Storage backup certificates. If both files use the same certificate, export it once. Enter the PFX password in the native prompt, store it separately from the recovery package, and verify import and SHA-256 decryption from a separate authorized recovery profile. Never place the PFX, password or backup files in the repository.
3. Restore the complete archive, compare the release baseline, and rehearse rollback and the guarded cutover. Refresh the archive if the pre-cutover comparison shows newer relevant writes. Use 02 ? 05 ? 06 ? 07 ? 08, publish the matching Edge and frontend versions under the cutover hold, then execute 09 and live acceptance. Check the canonical reset URL in Supabase Auth and the Edge redirect configuration before testing recovery.

## Acceptance and rollback

No production migration, owner promotion, Edge update, GitHub push or Hostinger publication was performed in this checkpoint. The existing invitation handler and admin login screen are baseline observations only. Live employee creation, roles, delegated management and permission enforcement were not verified. Hosted coverage is **0/101 permissions and 0/22 dashboard sections verified for this release**. The baseline readiness assessment remains **31/100**.

Use the SQL package and recovery procedures in the local production SQL package. The prior production artifact is 6f0d9f1. After restrictive SQL is committed, the prior frontend requires the compatible database routines and policies to be restored before traffic is reopened. Preserve intervening business writes during recovery.
