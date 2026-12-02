# Post-removal RBAC continuation

## Current baseline

The [permission tracker](05_PERMISSION_ENFORCEMENT.csv) matches the historical registry seed after the removal migration excludes 18 LMS keys and their bindings. The active scope is 106 keys and 22 dashboard sections. Local coverage is **49 implemented, 33 partial, 24 unimplemented**. Seven sections have all registered keys implemented locally: Overview, Quotes, Offers, Blog, Jobs, Applications, and Settings. Verified production readiness remains **31/100**. No production operations were performed.

## Implementation and evidence

| Area | Local evidence | Open work |
|---|---|---|
| CRM | Scoped client, contact, task, ledger and audit access. Column ACL and invoker directory keep historical finance totals out of ordinary browser reads. Transactional audit and derived follow-ups work with granular grants. CSV uses guarded RPCs. The fixture verified directory reads, finance denial, archive denial and permitted archive and export. | Invoice print and intake cross-module actions require more granular integration and validation. Check actual hosted column grants before rollout. |
| Quotes | Matching read prerequisites across navigation and RLS. Edit and PDF revalidation use distinct actions. The existing deletion RPC archives financially retained quotes and deletes eligible new requests. | Verify hosted PostgREST and authorized browser print. |
| Settings | Public site projection retained. Administrative read/edit RPCs isolate tracking fields and require management permission for sensitive changes. Browser write grants are revoked. Fixture verified public reads and denied direct privileges. | Verify deployed projections and dashboard update behavior on staging. |
| Support | Separate staff reads, replies, status changes and push management. Visitors retain the token-based public workflow. Recipient selection is service-only and rechecks current permissions and the staff-session cutoff. | Verify notification delivery through the hosted transport. Existing unbound subscriptions require an authorized resubscription, which the inbox attempts on load. |
| Portfolio and trusted logos | Independent CRUD and portfolio publication rules. Category writes and owned media writes use management grants. Fixtures verified the shared CMS media path remains available and dedicated upload paths require the expected grants. | Verify real Storage, historical object paths and shared references. Logos remain intentionally public. |
| Employees and roles | Existing owner-authorized directory, invitations, reset requests, custom roles, overrides, suspension, staff-session revocation and activity features retained. | Secure invitations and password setup/reset delivery, real token refresh and all authenticated journeys require staging. Finer administrative delegation remains local implementation work. |

Other remaining local work includes Knowledge and its PDF/Storage paths, unintegrated inbox operations, Calculator structural create/delete, additional employee and role permissions, and analytics reporting. The tracker distinguishes operations missing an implementation from registered keys without a separate operation, including Monitoring manage, disconnected Analytics export, and a private Pricing financial projection.

## Regression checks

- Disposable PostgreSQL fixtures passed for CRM, Quotes, Settings, Support, Portfolio and Trusted Logos. The preexisting LMS removal fixture independently verified retired bindings and preservation of shared user and financial rows. Database fixtures use synthetic data and sessions.
- TypeScript, Vite production build, 37 frontend unit tests, CRM calculations, and 8 Django tests passed.
- Five Deno security/contract tests and lint across the remaining Edge Functions passed. The Support push Edge entry point type-checked. The frontend does not provide a tracked ESLint configuration.
- The final local Chromium run passed all 41 public browser tests, including retired-route tests, with Supabase disabled. Authenticated browser, SMTP, push transport, actual Storage and production verification remain separate.

## Release prerequisites and rollback

1. Reconcile the hosted migration ledger before staging. Confirm legacy CMS and CRM relation and policy names, column grants, previous RBAC migrations, Auth session shape and Storage object ownership. Take an encrypted database backup and separate verified Storage backup. Rehearse both restores and preserve retired financial records as described in the [removal plan](../../lms-removal/README.md).
2. In isolated staging, apply the reviewed RBAC foundation and historical prerequisites in order through `202612020018`, apply the LMS removal migration `202612020019`, then apply the CRM, Quote, Settings, Support, Portfolio and logo changes through `202612030003`. Coordinate the database change with the compatible frontend and Support Edge Function. Verify retired endpoints stay unavailable and shared customer, quote, Settings, support, and media flows work.
3. Validate all remaining local permissions and authenticated staging contracts before production approval. The retired buckets have a separate Storage cleanup sequence, and production storage deletion requires explicit approval.
4. For a staging rollback, pause affected administrative writes and restore the previous matching frontend/Edge and only required SQL definitions using the captured pre-change schema. Preserve data, grants, overrides, financial retention, deletion audit, session cutoff and owner protections. Rehearse recovery from destructive removal by restoring to an isolated instance and reconciling shared writes before any approved recovery. Never restore an old copy over shared production data as a routine rollback.
