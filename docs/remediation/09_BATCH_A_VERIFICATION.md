# Batch A — Local credential-boundary implementation

**AWX-001 remains open for production.** Batch A was implemented in the existing checkout. Tests used a private loopback PostgreSQL 17 cluster, synthetic provider responses and a separate frontend file copy without environment files. Production resources, provider accounts, package manifests and original audit evidence were untouched.

## Root cause and scope

The pending meeting migration added credential columns to a settings table with table-wide browser access. The settings panel sent and received the credential fields, and its generic browser storage could persist them. LMS provisioning accepted fallback credentials from a wildcard settings read and could log upstream response contents. Raw meeting objects also included host links.

| Files or objects | Implemented boundary |
|---|---|
| `frontend/src/admin/SettingsPanels.tsx`, `frontend/src/lib/admin.ts` | Explicit settings projection and upsert. Provider fields removed from form state. Existing local browser settings are filtered against the safe field list on read and write. |
| `frontend/src/lib/lms.ts`, `frontend/src/admin/LmsManager.tsx` | Removed the host URL from frontend types. Existing participant URLs and metadata remain supported. |
| `supabase/functions/lms-api/index.ts`, `meeting-security.ts` | Zoom uses managed Edge secrets with existing env aliases, after the existing lesson and organization authorization checks. The provider HTTP client returns fixed errors. Logs do not contain underlying provider exceptions. Explicit meeting projections exclude raw host URLs. Google Meet remains pending. Existing SMTP fallback reads an explicit server-only SMTP projection. |
| `202611120002_live_meetings_and_integrations.sql` | The previously absent production migration candidate creates only the meeting relation, its RLS boundary, and service-role access. It no longer introduces provider settings columns or a browser policy. |
| `202612020001_meeting_credential_boundary.sql` | Explicit grants for branding and authenticated settings operations under existing RLS. Removes broad and legacy column grants, checks inherited access, and removes the legacy meeting browser policy. Keeps historical values and rows intact. Legacy provider columns are quarantined from API roles, including the service API role. Optional existing SMTP columns remain readable by the service role. |
| `supabase/tests/meeting_credential_boundary.sql`, `meeting-security_test.ts`, `frontend/tests/unit/admin-settings.test.ts`, `.github/workflows/ci.yml` | Fixture coverage for grants, provider output, provider errors, browser storage and CI execution. |

## Verification evidence

| Check | Outcome |
|---|---|
| PostgreSQL 17 fixture | Passed, with transaction rollback. Fresh/staged schema introduced no settings columns. Legacy case removed public and explicit column grants. Anon and authenticated branding remained readable. Unauthorized settings write affected zero rows under RLS. Admin settings upsert passed while legacy secrets remained denied. Service role could write/read raw meetings and use legacy SMTP but could not read retired provider credentials. Owner check confirmed fixture data preservation. |
| Deno security tests | 4 passed. Verified injected synthetic OAuth credentials and token to controlled fetch stubs, no provider call when secrets are absent, upstream failure redaction and safe participant projection. Existing calculator Edge tests also passed, 3 cases. |
| PostgreSQL regression | Existing instructor atomicity and telemetry aggregate fixtures passed on the same disposable cluster and rolled back. |
| Frontend unit and type checks | 34 passed. TypeScript exited 0. The browser-storage case initially failed on the old unrestricted localStorage read, then passed after filtering. |
| Browser regression | 81 passed across Chromium, Firefox and WebKit. Tests used a backend-disabled loopback build. |
| Node regression scripts | 27 passed across calculator, backend contract, telemetry contract and CRM. |
| Frontend production-mode build | Built with the backend disabled and synthetic Zoom/Google env sentinels. Scan of generated files found no sentinels, retired credential field names or host URL keys. |
| Edge lint and type checks | Lint ran across 20 files. All nine Edge entrypoints type-checked. |

The SQL fixture uses synthetic role claims to model administrative RLS and does not exercise a deployed Supabase JWT, Data API gateway, or provider. Reviewed repository callers use explicit setting or meeting projections. The previous read-only production inventory found no dependent settings views or routines explicitly referencing provider fields. Repeat that review after authorized deployment, including transitive views, security-definer RPCs, role membership, API DTOs and sanitized logs. Local role tests and mock provider requests do not establish production runtime parity.

## Cutover and rollback

1. Before any separately authorized production work, compare the exact migration ledger and confirm that the earlier file is pending. Environments that already ran the old file use the forward hardening migration without replaying their historical entry. Confirm schema, dependent views/RPCs, grants and supported provider configuration using metadata. Rehearse the exact sequence on staging.
2. If providers were previously configured only in legacy fields, have their owners configure fresh managed secrets before switching to the hardened Edge release. Historical browser caches and exposures require separate owner review. Rotate affected keys where prior exposure cannot be ruled out.
3. Use a credential-safe frontend that supports explicit projections and a compatible Edge artifact. An uncommitted migration can be rolled back transactionally. After commit, retain restrictive grants and any legacy data. Suspend provider automation if needed and roll forward with a corrected safe allowlist or revert to a compatible credential-safe artifact. Do not restore wildcard grants or previous secret-bearing browser behavior.
4. Close AWX-001 only after independent deployed metadata verification, safe public branding and admin settings smoke checks, and authorized provider acceptance. AWX-003/005 and migration reconciliation remain separate.

Recommended next batch after separate approval is Batch B, the scoped dependency gate repair. The existing failing advisory gate was not changed or bypassed.
