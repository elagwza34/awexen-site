# Verification coverage recovery

All checks below are planned. The 144 audit passes are baseline evidence for their specific snapshot.

| Previously blocked or skipped | Environment and prerequisites | Procedure and required evidence |
|---|---|---|
| Five SQL fixtures | Disposable PostgreSQL 17 plus required Supabase-compatible Auth, Storage, extensions and legacy tables | Run instructor atomicity, telemetry, CRM, calculator and admin deletion SQL. Use `psql -v ON_ERROR_STOP=1` against fixture DB only. Store exit codes and sanitized assertions. |
| Legacy Django suite | Isolated Python supported by the pinned dependencies, network fakes, test settings and disposable SQLite/Postgres as required | Collect and run authentication, booking, workflow, permissions, progress and chat tests. Record commands and distinguish retained-stack failures from active-stack impact. |
| Authenticated workflows | Disposable Supabase project, synthetic learners, instructors, support, HR, editors and two orgs | Exercise signup/reset, checkout, proof, approval, enrollment, progress, CMS, CRM and support. Record expected/actual, IDs redacted, and verify persistence/reload. |
| Production access | Catalog access and service owner | Rerun read-only GRANT/RLS/routine/view inventory. Use staging sessions for positive/negative API tests. Do not request sensitive production response fields. |
| Provider failures | Local stubs and separately approved sandbox calendars, inboxes and push endpoints | Simulate timeout, expiry, quota, out-of-order completion, duplicate retry, delivery loss and reconciliation. Verify sanitized logs and visible state. |
| Operational write scripts | Tool-specific fixture endpoints, outbound controls, explicit synthetic identities | Run only rehearsed fixture commands. Seed, upload, checkout, deletion and intake exercise isolated service credentials and verify side effects. |
| Backup and recovery | Approved backup metadata, isolated restore target, documented RPO/RTO | Restore without connecting outbound providers. Measure recovery time and recovery point. Verify sample record counts, constraints, privileges, Storage, and authorized app access. |
| Concurrency | Disposable multi-session DB with repeatable seed | Run parallel clone, invoice/payment, booking/approval, CMS moves and idempotent quote scenarios. Verify uniqueness, atomicity, deterministic outcomes and audit rows. |
| Capacity | Staging, representative synthetic volumes, established budgets | Record p50/p95/p99, error rates, active connections, queue depth, memory, CPU and transfer. Compare CRM and LMS before/after at identical loads. |
| Release and rollback | Staging promotion control and versioned artifact pair | Demonstrate failed CI blocks promotion, compatible deployment, rollback, alert routing, and post-recovery health. |

Each batch records commit, dependency tree, environment class, expected and actual results, transcript pointers, failures and disposition. Failed gates stay failing. Blocked gates require named dependencies, owners and follow-up evidence.
