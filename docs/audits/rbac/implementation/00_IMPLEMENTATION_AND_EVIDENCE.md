# Employee management and RBAC implementation

## Status

Phase 1 is partially implemented in the isolated local worktree. Published audit readiness remains **31/100**. The disposable database and regression results do not change the deployed baseline. The 95/100 target has not been reached.

The production migration ledger differs from the repository baseline. The retained CMS bootstrap defines authorization objects outside the chronological Supabase migrations. A representative, reconciled Supabase Auth, PostgREST, Storage, Edge and application baseline is required before replacing every legacy authorization policy or proving session revocation. CMS profiles and LMS identities can also represent the same person with different IDs and independent active states. Offboarding across both domains requires an explicit linked-account lifecycle, including treatment of employee accounts that retain separate learner entitlements.

## Implemented boundaries

- **RBAC-01 and RBAC-03.** Browser profile writes and anonymous RPC execution are revoked. The employee RPC checks current active actor and target profiles, locks them in consistent user-ID order, rejects self-changes and owner changes, and limits administrators to non-privileged employees and roles. Existing owners can manage administrator accounts. The owner role is outside this RPC's assignment path. Profile and Auth metadata remain transactionally updated.
- **RBAC-02.** Shared CMS authorization helpers, calculator admin access and client diagnostics read active profiles. This closes stale-claim reliance on those paths. Other claim readers, LMS access, existing sessions and signed URLs remain outside this change. Offboarding and refresh-session revocation are open.
- **RBAC-04.** Global deletion and its audit-read policy depend on active site owners and site administrators. LMS role and membership no longer confer that site authority. Target-specific LMS operations retain their own authorization.
- **RBAC-05.** The Edge Function authorizes the booking owner or a reviewer for the booking's organization before consulting its proof metadata or signing. The existing active LMS platform super-admin scope is preserved. The learner-owned direct Storage read rule remains for compatibility. The browser proof viewer now uses the authorized Edge endpoint for both learners and staff. Previously issued links expire on their original schedule.
- **RBAC-09.** The employee mutation appends an owner-readable audit event with the actor, target, old and new role and active flag, in the same transaction. Browser roles have no audit write grants. Provisioning, denied attempts, custom permission changes and session revocation audit events remain open.
- **RBAC-06, RBAC-07, RBAC-08 and RBAC-10** remain open. See the registry and coverage document. The local changes do not introduce custom role assignment or a granular permission editor.

## Required architecture for the remaining phases

Keep protected system roles separate from scoped custom roles. Use the existing authentication subject as actor and resolve tenant membership on the server. Model registry keys as module and action pairs, role permissions as explicit grants, and employee overrides as explicit allows or denies tied to scope. Evaluate active employee and target scope before overrides. Deny takes precedence over allow for the same action and scope, then evaluate role grants and default to deny. A delegate must possess both delegation authority and every authority they grant, within the target scope. Protected-role transitions require a distinct owner-controlled pathway.

Use database enforcement on direct query surfaces, explicit authorization before service-role operations, and isolated permission projections for finance and PII. An export permission must control the server-side dataset and export operation. The permission editor should expose inherited versus overridden decisions, show effective access by scope, and provide a searchable bilingual action matrix. Provisioning and password reset need sanctioned server-side Auth invitations/recovery and a retryable lifecycle with audited outcomes.

## Verification

- PostgreSQL 17 disposable fixture. Baseline privilege assertion failed as expected. Forward migration and updated grant/policy assertions passed. Synthetic owner suspension produced an owner-visible audit event. The suspended actor lost the tested shared CMS authorization and audit visibility without changing the fixture identity.
- Deno type checks passed for LMS, calculator and client-events. Four existing meeting-credential security tests passed.
- Frontend clean install, TypeScript check and production build passed. Vitest 34 passed. Chromium 35 passed with the backend disabled. Those browser tests cover public regression only.
- The repository provides no frontend ESLint script or tracked configuration. Full Supabase integration, authenticated browser flows, concurrent mutations, sign-out/revocation, payment-proof runtime authorization and deployed parity remain unverified. No production resources were changed.
