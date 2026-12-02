# RBAC continuation evidence

## Identity and revocation boundary

Supabase Auth supplies the common subject, `auth.users.id`. The CMS staff source is `public.profiles`. LMS authorization uses `private.lms_auth_identity` to map the subject to `public.accounts_user`, followed by active organization membership or a platform role. CMS offboarding leaves Auth sessions and refresh tokens intact to preserve legitimate learner access where one Auth subject serves both domains. Migration `202612020010` stops identity synchronization from automatically reactivating existing LMS memberships. Initial LMS membership creation keeps its existing behavior.

Migration `202612020008` requires a current Auth session with a matching subject for protected staff operations. The staff revocation cutoff applies to the session creation time, including sessions that refresh their JWT. Suspension and reactivation each advance the cutoff. Reactivation requires a deliberate role selection through the existing mutation and a new session. An authenticated owner or eligible administrator can advance the cutoff explicitly through the existing Users panel. The RPC applies the same owner/hierarchy limits as profile management and records the change. No employee-facing session history has been added.

Shared CMS authorization, the profile mutation, support RPC helper, six CMS/portfolio policies, four Edge entry points and both AI settings SQL RPCs now use the current staff boundary. Legacy contact/newsletter policies from the standalone SQL and deployed-only policy drift require separate verification. LMS staff grants, independently governed by organization membership, and previously issued proof links require separate enforcement and verification.

## Granular access

Migration `202612020009` creates a private registry of 124 keys across 26 modules, protected system bindings, custom roles, role bindings and employee overrides. The resolver requires current staff access, evaluates employee allow/deny before grants, and defaults to denial. Monitoring GET is the sole operation migrated to the resolver. Its system defaults preserve owner/admin access. Neither a monitoring read grant nor an employee override grants any LMS access.

The browser directory has an explicit administration-session revocation button. Employee provisioning/reset, custom-role administration, full audit UI, assignment and delegation APIs, remaining route and policy integration, and bilingual granular editor remain open. The registry is present for implementation, and only Monitoring view is wired to enforcement.

## Verification and rollout

- Supabase CLI reported that both Docker and Podman are unavailable. Managed Auth refresh, real PostgREST/Storage/Edge and authenticated browser verification require a representative isolated Supabase stack. The established migration ledger discrepancies remain a preflight condition.
- PostgreSQL 17 tested privilege boundaries, old staff session denial after suspension and reactivation, new session acceptance, explicit staff revocation, exact module/action grants and employee deny precedence. The migration for the LMS sync and AI settings guards compiled. The LMS fixture verified initial learner membership creation and preservation of an explicitly suspended membership during synchronization. The fixtures use synthetic rows and session claims only.
- Frontend unit tests (34), public Chromium tests (35), TypeScript and production build passed. Chromium ran with the backend disabled. Four existing LMS Edge security tests passed. Modified Edge Functions passed Deno type checks.
- Verified readiness remains **31/100**. Production received no changes.

Apply the four local RBAC migrations in order to a reconciled staging database. Confirm profile ownership, Auth session schema, client API grants, operator role mapping, policy names and the installed LMS sync function. Release the Edge Functions after all migrations, followed by the dashboard. Run real owner, restricted staff, shared staff/learner and org-isolation journeys first.

To replay the local database evidence, use a new disposable PostgreSQL 17 instance with `psql -X -v ON_ERROR_STOP=1`. Run `supabase/tests/fixtures/rbac-local/bootstrap.sql`, the existing AI settings migration `202611240003`, then the four RBAC migrations in order. Run `supabase/tests/rbac_critical_boundaries.sql`, `supabase/tests/rbac_staff_sessions.sql` and the `sessions.sql`, `permissions.sql` and `lms-identity.sql` fixtures from the disposable fixture directory.

If staging rollout needs reversal, stop the granular Monitoring release first and restore the session-aware role check on that endpoint. Retain and export any grants, history and session cutoffs before removing tables. Restore previous routine definitions and policy predicates only after evaluating the effect on previously revoked sessions. Keep session cutoffs enforced while remediating affected paths. A partial migration failure rolls back transactionally. Production rollout or rollback requires separate approval.
