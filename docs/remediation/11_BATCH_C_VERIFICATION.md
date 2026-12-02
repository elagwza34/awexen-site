# Batch C — Migration reconciliation verification

**AWX-010 remains open. Production execution is blocked pending the prerequisites below.** Production was inspected read-only. No schema, ledger, deployment or data changes were made. Batch A and Batch B remain intact.

## Inventory and decisions

The [matrix](12_MIGRATION_RECONCILIATION_MATRIX.csv) has 44 rows, covering all 40 repository SQL files and the four additional ledger-only IDs. There are 39 audit-era files plus the Batch A forward file. Production has 12 ledger entries, eight direct matches and four alternate versions. The current working tree therefore has 32 IDs without direct ledger matches, 31 of which were in the audit baseline.

| Classification | Rows |
|---|---:|
| Fully applied and matching, within sampled scope | 8 |
| Applied under a different version | 6 |
| Partially applied | 1 |
| Not applied | 4 |
| Superseded | 1 |
| Unverifiable | 20 |
| Missing source file for the exact deployed ID | 4 |

Five ledger entries had matching whitespace-normalized SQL fingerprints after mapping, including two direct CRM entries and three alternate IDs. The fourth alias groups instructor and telemetry. Its routine bodies, tested grants and active retention matched even though the full concatenation fingerprint differed. Git history did not contain same-version files for the four alternate IDs. No file or ledger history was fabricated.

Confirmed drift includes the missing live-meeting table, broad settings grants, the older payment-proof RPC and lack of WebP in Storage, partial catalog backfill, and the missing course-duration/module-count columns. See [schema drift](13_SCHEMA_DRIFT_REPORT.md) for evidence details.

## Isolated migration and recovery checks

| Check | Result |
|---|---|
| Raw PostgreSQL 17 bootstrap | Blocked at the first LMS migration by missing platform roles. Transaction rolled back. |
| PostgreSQL with platform role names | Blocked by missing `auth` schema. Transaction rolled back. |
| PostgreSQL with platform roles and synthetic `auth.users` | Blocked by missing retained `public.accounts_user` baseline. Both temporary schemas rolled back. |
| Fresh Batch A migration slice | Passed on a synthetic legacy settings/lesson baseline. Revised meeting creation followed by the forward grant migration introduced no legacy credential columns. |
| Existing-state upgrade | Passed. Legacy fields and settings data survived, authorized settings upsert and server meeting access worked, legacy provider fields were denied, and browser roles were denied raw meetings. |
| Unexpected inherited grant | Expected hard failure at the security guard. In a single transaction, subsequent metadata checks showed no residue from the synthetic relation or role changes. |
| Existing instructor and telemetry fixtures | Passed. Both rolled back their synthetic changes. |

The disposable Windows PostgreSQL cluster lacks full Supabase Auth, Storage, gateway, managed extensions/cron semantics, and the complete legacy database baseline. The telemetry fixture supplies a cron stand-in. Data preservation is established for synthetic fixtures only. A full clean install and production-equivalent upgrade, restore, RLS/JWT/API integration and historical seed validation remain unverified.

## Regression evidence

Reused the isolated Batch B dependency installation after byte-comparing current application/test/SQL and package files to the fixture copy. Frontend used Node 22.23.5. Backend was disabled for browser and build tests.

- 34 frontend unit, 27 Node integration/script checks, 81 Chromium/Firefox/WebKit cases, and 7 Edge tests passed. Three existing SQL fixtures passed. The separate chronological migration and rollback cases are shown above.
- TypeScript, Deno lint and Edge type checks passed. Production-mode build passed. Bundle scan found no synthetic provider value or retired provider/host field names.
- Full and production-only npm audits found zero vulnerabilities.
- ESLint reported the same four baseline violations and exited 1. They are one unused variable in `appUpdate.ts:258` and explicit `any` in `lazyRetry.ts:8`, `Initiative.tsx:782`, and `ResetPassword.tsx:54`. None were changed.

## Required next decisions

Repository changes in Batch C are limited to these documents and the tracker. Preserve existing migrations and original alternate ledger IDs. The two Batch A SQL candidates already exist. Before production, complete a managed staging restore, prove remaining schema/data equivalence, review separate corrective forward SQL for LMS proof/catalog drift, and produce an exact supported apply plan. Run schema and ledger operations in separate approved windows. Broad apply remains blocked. See the [production runbook](14_PRODUCTION_MIGRATION_RUNBOOK.md) and [recovery plan](15_DATABASE_ROLLBACK_PLAN.md).
