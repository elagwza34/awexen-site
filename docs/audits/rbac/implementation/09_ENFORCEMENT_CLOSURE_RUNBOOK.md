# RBAC enforcement closure

The [permission tracker](05_PERMISSION_ENFORCEMENT.csv) records local evidence for 101 keys across 22 sections. Hosted verification remains a separate release gate. Verified production readiness remains 31/100.

The closure queue contained Support manage; Calculator view, create, edit, delete, publish, manage, view_sensitive and view_financial; CRM edit, delete, manage and view_financial; Portfolio manage; Trusted Logos view and manage; Knowledge manage; and Employees create and reset_password. The tracker describes the applicable boundary and fixture for each action. Invitation and recovery tests use synthetic Auth transport and PostgreSQL session claims.

## Local verification

- All 30 PostgreSQL suites passed against the disposable PostgreSQL 17 fixture, including concurrent scope revocation, inherited grants with explicit denies, and direct browser-role access checks. The fixture was supplemented with the historical Calculator, Offer, AI, Overview, CRM follow-up and deletion-audit objects. Its 101 active keys matched the tracker exactly.
- Passed 38 frontend unit tests, 123 public browser tests across Chromium, Firefox and WebKit, 11 Django tests, 12 Deno tests, CRM regression, frontend and Edge type checks, Deno lint, and the production build. Playwright disables hosted Supabase. The previous WebKit timeouts did not recur.
- Root and frontend npm audits reported zero vulnerabilities. Deno's audit of all Edge entry points reported 22 advisories against the existing form-notify Nodemailer 6.10.1 pin, including five high severity. Track the dependency fix and a clean re-audit as a release prerequisite separate from permission coverage.
- The Python audit of the tested environment reported 96 vulnerability entries across five existing packages, including Django, Django REST Framework and PyJWT. The report also included development-only pytest. Treat Python and Edge dependency remediation and clean re-audits as release gates. These checks did not pass.

## Staging prerequisites

Use a separate Supabase project, application origin, email sink, browser push device, Storage buckets and synthetic staff and customer identities. Configure Django with the staging Supabase URL and publishable key. Configure Edge with the staging project keys, employee password redirect, matching Auth allowlist and test provider credentials.

Compare the repository with the hosted migration ledger and installed schema. Resolve duplicates, missing versions and drift by inspecting the objects and migration bodies. Confirm the sequence includes LMS retirement 202612020019, unused-key retirement 202612030010, delegated administration 202612030011–014, and closure migration 202612030015. Verify grants, RLS, RPC execute privileges, Auth session shape, and all 101 active registry entries. Inventory legacy Portfolio image links against bucket keys, including any percent-encoded or externally hosted paths. Inspect shared CMS and logo media ownership.

Run actual sign-in and token refresh for owner, delegated administrator, ungranted administrator, employee and customer. Exercise email invitation, recovery and expired links. Verify explicit denies, suspension, revocation, reactivation and old-token denial against direct API calls. Test private PDF signing and public media uploads, reads, renames and deletes against hosted Storage. Verify Support delivery and recipient exclusion after revocation. Confirm that no LMS route, permission, Edge function or bucket remains active.

## Backup and rollout order

1. Obtain separate approval after accepting staging evidence. Record the deployed commit, ledger, function definitions, grants, RLS policies, Auth settings, Edge versions, and frontend and Django artifacts. Export role grants, overrides, scopes, cutoffs and audit records to encrypted storage.
2. Take a restorable database snapshot or preserve a tested point-in-time recovery position. Back up Storage objects separately with paths, hashes and bucket configuration. Rehearse both restores in isolation and compare the data and authorization results. Use the dedicated LMS retirement restoration runbook if archived LMS data needs recovery.
3. Apply only reconciled migrations in version order. Independently check the registry, RPC permissions and policies. Confirm an employee cannot replace another employee's Support endpoint subscription.
4. Release the frontend bundle that sends the Calculator records selector before releasing the Calculator Edge handler. The old handler accepts the extra field. Cached old clients must refresh before using the new handler. Release the admin logo frontend after migration 202612030015.
5. Release the Knowledge Edge and Django artifacts with the matching project configuration. Verify caller authorization before testing PDFs. Smoke-test public pages, CRM finance, scoped employee access and the public logo listing.

## Rollback and restoration

Stop rollout if migration, privilege, Auth or Storage checks fail. Restore the previous Calculator Edge contract before restoring the old frontend. Restore matching artifacts or disable a failing endpoint while investigating. Keep the Django PDF authorization boundary in place.

Use a versioned compensating migration if database rollback is necessary. Restore prior dashboard and Support routines only after reviewing the security impact. Remove only the new logo RPC and Portfolio reference policies and helper if rollback requires it. Preserve employee assignments, scopes, cutoffs and audit records. Restore database and Storage backups to an isolated target first if corruption requires recovery. Reconcile post-backup changes and verify authorization before returning traffic.
