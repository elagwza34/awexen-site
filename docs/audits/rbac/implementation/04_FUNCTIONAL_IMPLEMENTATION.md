# Functional RBAC implementation

## Delivered locally

- **Employee management.** Active CMS owners can invite personnel through the Auth Admin API, update stored display names, assign custom roles and overrides, request password reset, suspend/reactivate staff access and revoke staff sessions. Existing system-role assignment remains in the Users panel. New invitations start with viewer privileges. The account email is controlled by Auth. A successfully sent invitation followed by a failed directory-registration write is reported as a partial failure and requires an owner to complete registration manually. SMTP delivery and invite/reset completion need staging.
- **Role management.** Owners can create, edit, duplicate and delete unused custom roles. A database foreign key prevents deleting an assigned role. The management RPC rejects reserved system role names, unknown permission keys and owner profile edits. System defaults are managed by versioned SQL. Permission delegation is deliberately owner-only. Additional authorized administrator delegation rules remain pending.
- **Permission interface.** The responsive Arabic/English editor reads all 124 keys from the database. It supports section grouping, action checkboxes, group bulk changes, search, Allow/Deny/Inherit overrides, assignment preview, save/cancel, unsaved draft confirmation and activity history. The preview reflects stored access once the employee has a current staff session. Keys awaiting integration remain editable and are listed separately in the coverage file.
- **Enforcement.** Monitoring read and Pricing edit implement the active staff permission boundary on both client and server. Pricing navigation has its own view permission. The installment policy itself remains publicly readable, as required by the existing pricing flow. Calculator Edge endpoints check distinct actions and require combined permission sets on responses containing financial or personal data. Some Calculator UI controls still rely on Edge denial. LMS organization authorization remains independent.

## Coverage and readiness

The [per-key coverage register](05_PERMISSION_ENFORCEMENT.csv) tracks all 124 keys. Two have all applicable dashboard/backend checks implemented locally, seven are partially integrated, and 115 lack granular enforcement. Zero of 26 sections have every registered action integrated. The existing published readiness score stays **31/100**. Authenticated staging evidence and full enforcement are prerequisites to reassessment.

## Verification

- Disposable PostgreSQL 17 replayed the local RBAC migrations and exercised role create/duplicate/delete, assigned-role deletion protection, owner-only directory access, distinct Calculator actions, employee overrides, session revocation and the Pricing mutation boundary. The earlier CMS and LMS identity fixture suites also passed.
- 34 frontend unit tests and 35 public Chromium tests passed. Browser tests disable Supabase. TypeScript and Vite production build passed.
- Six Deno tests passed, covering unauthenticated employee requests, a method rejection and existing LMS meeting security. Modified Edge entry points passed type checking. Deno lint passed for employee management and the shared staff access helper. Frontend has no ESLint script or tracked configuration.
- Authenticated invitation delivery, password setup/reset, session refresh behavior, real user navigation, Storage/RLS parity, and multi-organization authorization across deployed-like data remain unverified. No test used production.

## Staging and deployment prerequisites

1. Use a representative isolated Supabase stack or approved sandbox. Reconcile the existing migration ledger and verify CMS bootstrap objects, privileges, Auth session columns and LMS identity mapping. Docker and Podman are unavailable locally. The disposable PostgreSQL fixtures cover SQL contracts.
2. Apply RBAC migrations `202612020007` through `202612020013` in order. The first RBAC draft was renumbered locally because its ID collided with the existing, tracked meeting-credential migration.
3. Configure SMTP and allowlist the password callback URL. Set `AWEXEN_EMPLOYEE_PASSWORD_REDIRECT` to the staging app URL before testing email flows. Use synthetic recipients.
4. Release the employee and modified Edge functions after the migrations. Release the compatible frontend together with the Pricing RPC change. Retain rollback artifacts for the DB routines and older bundles. Verify the same owner, restricted staff, learner and organization cases before considering production approval.
5. Complete the remaining per-key integrations and prove legacy compatibility before enabling broader default-deny checks in production.

## Rollback

A failed forward SQL transaction rolls back. For a staging release that has committed, retain the RBAC tables and audit history and stop the invitation endpoint before reverting the management UI. Roll Pricing and Calculator UI and Edge code back together with their API/database contract. Keep session cutoffs and owner hierarchy enforced. A reviewed corrective migration may restore the previous session-aware Calculator role gates. If Pricing direct writes need to be restored, restore only the audited grants and predicates together. Reverify the rollback with synthetic actors before further rollout.
