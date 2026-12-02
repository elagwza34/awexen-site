# LMS removal evidence and rollout

The LMS is removed from the local application, including the course catalog, checkout, student and teacher portals, lessons, enrollment and payment-proof workflows. RBAC implementation remains paused. This work did not change or deploy production.

## Source inventory

- Removed public routes: `/courses`, `/courses/:slug`, `/checkout/:slug`, `/learn`, `/learn/login`, nested lesson and enrollment routes, and `/instructor`. The removed roots remain reserved in the shared offer slug validator so old URLs do not resolve to unrelated offers. `/login` now sends staff to `/awexen`.
- Removed dashboard sections: Courses, LMS content, Approvals, and Enrollments. Removed their notification counts, editors, proof viewer, public CMS course definitions, translations, flags, sitemap entries, and seed/setup scripts.
- Removed Edge entry points `lms-api` and `lms-public`, Django learning/commerce/course routes, and the retired Django application services. Historical Django and Supabase migrations remain. The Django account endpoint continues to validate Auth and synchronize its retained account record without granting organization memberships.
- Staff access now uses the active CMS profile, verified Supabase session, and existing granular dashboard grants. Browser-provided role claims and LMS memberships no longer participate in staff access.
- Retained Supabase Auth, staff and customer identities, account and organization records referenced by audit rows, shared audit protection, public contact and quote submissions, CRM and financial data, portfolio and shared media, pricing, offers, calculator, support, notifications and analytics.
- The complete tracked file deletion list is in [removed-files.txt](removed-files.txt). Historical audit and hardening documents retain contemporaneous LMS references.

## Schema and permissions

The forward migration [202612020019](../../../supabase/migrations/202612020019_remove_learning_platform.sql) removes the legacy public catalog and enrollment tables, teaching and course/version/lesson tables, enrollment entitlements and progress/events, bookings, LMS Auth mapping, membership and department relations, catalog view, lesson meeting records, legacy provider columns, and the enumerated routines. Table-owned indexes, triggers, constraints and policies follow their tables. No shared PostgreSQL roles are removed. Quote and portfolio rules now depend on active CMS roles. The retained historical audit table stays append-only without the removed trigger routine.

The active registry has **106 permissions across 22 sections**, down from 124 across 26. The migration deletes the 18 retired keys, their system/custom-role grants and employee overrides, while preserving unrelated bindings. The [active coverage tracker](../rbac/implementation/05_PERMISSION_ENFORCEMENT.csv) has 25 implemented, 23 partial and 58 unimplemented keys. Those counts are local implementation status. No new non-LMS permission enforcement was introduced.

The 22 dashboard sections are Overview, Analytics, Monitoring, Messages, Support, Quotes, Calculator, Offers, Initiative, Newsletter, Clients, Portfolio, Blog, Trusted Logos, Jobs, Applications, AI, Knowledge, Inquiries, Pricing, Users, and Settings.

## Production inventory and dependency review

The migration is the repository-derived allowlist. Production object presence and row counts are unverified. Before approval, use [preflight.sql](preflight.sql) with a read-only production connection to record the exact tables, dependent objects and bucket counts. Compare the complete production migration history with the checked-in ledger and resolve the existing drift before applying the removal. Review shared schema dependencies, actual definitions of retained policies and trigger names, functions outside the allowlist, published content/pages linking to retired routes, and shared content references to retired buckets. The migration uses `RESTRICT` to abort on unexpected tracked dependencies. PL/pgSQL and external consumers require a separate source and catalog review.

Source defines a shared telemetry retention job and no LMS-specific scheduled database job. Check production `cron.job`, external schedules, LMS-only SMTP templates/webhooks and live-meeting provider credentials or callbacks separately. Keep shared SMTP, form notifications, Auth keys, and support credentials.

## Backup and restoration

1. Freeze retired data writes for the approved backup window. Record the source revision, migration versions, database backup identifier, expected row counts, and the Auth, audit, LMS booking and payment-proof relationships. Take a consistent database backup using the supported Supabase method and store it in an encrypted access-controlled destination. Export a restricted finance retention archive for education bookings, amounts and payment proof references with reconciliation totals. Retain it under the applicable data-retention policy.
2. Export actual object bytes from the two retired buckets using supported Storage or S3 access. Record bucket settings, object paths, hashes, sizes and versions, and cross-check receipt paths against the finance archive. Database backups contain Storage metadata and cannot restore deleted object bytes. [Supabase database backups](https://supabase.com/docs/guides/platform/backups)
3. Restore the database into a separate disposable project or PostgreSQL instance. Restore object bytes into isolated buckets via the Storage API. Compare counts, finance totals and representative hashes. Test owner access, an existing customer identity, audit integrity and verification of the archived receipt paths before approving deletion.
4. The local drill successfully restored a PostgreSQL custom-format backup with `pg_restore --exit-on-error`. It verified the original synthetic booking amount and confirmed that an outside dependent view rolls back the removal transaction. A production-like Storage restore and production backup acceptance are pending. Any post-commit recovery must preserve new shared writes. Restore in isolation, then reconcile and import the required data under approval rather than overwriting a live database from an older backup.

## Approved release sequence

1. After backup acceptance and explicit production approval, quiesce writes through old app and Edge deployments. Keep a controlled staging copy of the old revision for recovery testing.
2. Deploy the compatible business frontend and shared Edge changes, decommission the retired Edge slugs, and apply the reviewed removal migration using the reconciled ledger. Verify the ordering during staging and keep release artifacts ready. Smoke-test staff sign-in, role management, CRM payments, quote workflow, projects, calculator, shared uploads, support and audit.
3. Preserve any genuinely shared files found in the retired buckets by migrating their references to the correct shared bucket first. Archive and remove confirmed exclusive objects in `payment-proofs` and `course-images` using Supabase Storage. Empty and delete only approved buckets. The SQL migration removes browser Storage privileges but does not remove objects or public CDN URLs. [Supabase Storage deletion](https://supabase.com/docs/guides/storage/management/delete-objects)
4. Remove confirmed LMS-only provider secrets, integrations and schedules after recovery artifacts are verified. Check previously issued links and CDN responses. Never directly delete `storage.objects` or `storage.buckets` records.

## Local verification and remaining gates

- PostgreSQL 17 removal, shared data, RLS fixture, telemetry, backup/restore and unexpected-dependency rollback passed. The updated CMS and quote SQL bootstraps also ran successfully with a disposable Auth schema.
- 37 frontend unit tests, 123 public browser tests across Chromium, Firefox and WebKit, 8 Django tests, and CRM, calculator, backend contract and telemetry integrations passed. Browser tests verify replacement 404s and staff sign-in routing with Supabase disabled.
- TypeScript, Vite production build, Deno checks and lint across all remaining Edge Functions, and 5 remaining Deno security/contract tests passed.
- A representative Supabase project is still required to verify managed Auth, PostgREST and actual Storage behavior. The hosted ledger, production data inventory, backups, Storage deletion and provider cleanup remain unverified and unexecuted.
