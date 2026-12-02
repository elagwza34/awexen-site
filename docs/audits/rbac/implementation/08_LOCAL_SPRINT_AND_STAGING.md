# Local RBAC sprint and staging verification

## Local coverage

Delegated administration checkpoint coverage is **81 implemented, 20 partial, zero missing, and 14 of 22 sections complete**. Initiative and Newsletter now expose permission-gated status controls using the existing RLS paths. Calculator structural controls enforce the same create/delete checks as draft save. The verified production score stays **31/100**.

The owner configures each administrator's delegation scope independently of that administrator's own permissions. Delegation applies to managed viewer accounts and excludes the Users module. Custom roles created by a delegate can be edited or deleted while unassigned. To change an assigned role, create a replacement and explicitly reassign eligible members. Existing inherited grants and overrides are checked before a delegate can modify a target, and role, override, and scope writes share transaction locks. The disposable two-session fixture confirmed that an assignment waiting on scope revocation denies the stale grant after the revocation commits.

Verification passed 13 PostgreSQL fixtures plus the two-session concurrency fixture, 38 frontend unit tests, 8 Django tests, 9 Deno tests, TypeScript, Deno lint, CRM regression, and the production build. Public Playwright passed 123 tests across Chromium, Firefox and WebKit with no concurrent build writing to the preview output. The prior WebKit timeouts did not recur, though the cause of each prior timeout was not established. The dependency audit reported zero vulnerabilities.

Stage migrations `202612030012` through `202612030014` with the matching frontend and employee Edge artifacts. Verify the hosted profile and CRM policies before rollout. For rollback, export delegation scopes, role ownership metadata, and audit records. Restore the previous versioned RPC definitions, remove the profile read policy and CRM assignment RPC when restoring the old frontend, then remove delegation-only database objects. Preserve accrued employee assignments and session cutoffs. No hosted resources were changed.

The registry reconciliation checkpoint records **70 of 101 applicable permissions implemented locally, 22 partial, 9 unimplemented, and 12 of 22 sections complete**. The figures below describe checkpoint `8776efd`. Verified production readiness remains **31/100**.

### Analytics and registry reconciliation

- Analytics navigation and direct-route rendering now require `analytics.view`. Migration `202612030009` grants it to owner and admin by default. The report loader remains disconnected, with no reporting API or data to protect.
- Migration `202612030010` retires five unused keys. Analytics has no export control or provider endpoint. Monitoring refresh calls its read-only GET again. Messages has no edit control or update policy. The Calculator administration panel has no export action and the separate customer quotation remains token-scoped. Pricing has deliberately public installment terms and no distinct private financial projection.
- Retirement removes only matching permission definitions and their bindings. The editor reads the registry dynamically. PostgreSQL 17 applied both migrations and passed positive and negative analytics checks using synthetic sessions. The active registry matched the 101-key CSV after excluding 18 historical LMS keys retained by the pre-retirement fixture. All 38 frontend unit tests, TypeScript and the production build passed.
- For rollback, export those five permission rows and any matching system, role and employee bindings from staging immediately before applying the migration. Restore registry rows before bindings in a single compensating transaction. To roll back Analytics, restore the prior frontend artifact and remove the two default system grants inserted by `202612030009`. Keep existing employee assignments, session cutoffs and LMS retirement intact.

### Delegated employee invitations

- An active owner or admin with `users.create` can submit the shared invitation form. The Edge handler derives the inviter and invitee from the verified Auth session and invitation response. Only the service role can register the resulting viewer profile. Registration rechecks the inviter's role and grant, changes no permission bindings and leaves protected profiles intact.
- PostgreSQL fixtures verified authorized admin registration, denial without the create grant, browser denial of the registration RPC, protection of the owner profile and absence of staff grants for a new invitee. Existing employee session and permission fixtures passed. Deno tests verified both denied and permitted Edge requests using synthetic Auth responses and ensured caller-supplied IDs cannot select the inviter or target.
- Real invitations, default profile bootstrap, mail delivery, password setup, token refresh and managed Storage remain staging-dependent. The pending `users.create` tracker row retains partial status. Permission assignment, password recovery and other delegation paths still need independent verification or implementation.
- Stage `202612030011` before its Edge and frontend artifacts. To roll back, restore the prior artifacts first and then drop `public.awexen_register_invited_employee(uuid,uuid,text)` in a compensating migration. Preserve accounts already invited and their audit records. Confirm in staging that failed post-invite registration can be reconciled without sending duplicate invitations.

### Checkpoint regression evidence

- Passed 11 PostgreSQL fixtures, 38 frontend unit tests, 8 Django tests and 9 Deno tests. CRM regression, Deno lint and type checking, frontend TypeScript and the production build passed. Frontend `npm audit --audit-level=low` reported zero vulnerabilities. No frontend ESLint script or config was present.
- The public Playwright run passed 121 of 123 tests, including all 41 Chromium tests. Two public SEO tests timed out in WebKit while a separate build was writing to the same output directory. The isolated sequential WebKit SEO rerun passed all four tests. The Playwright suite disables Supabase by design.

The [per-permission tracker](05_PERMISSION_ENFORCEMENT.csv) retains 106 registered keys across 22 sections. There are **69 implemented locally, 22 partial, 10 unimplemented, and 5 non-applicable**. Eleven sections have every applicable key implemented locally: Applications, Blog, Inquiries, Jobs, Messages, Monitoring, Offers, Overview, Pricing, Quotes, and Settings. Verified production readiness remains **31/100**.

The five non-applicable keys are recorded individually. Analytics has no export endpoint or control. Monitoring refresh repeats the read operation. Messages does not offer status editing. Public installment terms have no private financial projection. The Calculator admin workspace has no export operation, and its separate public quotation flow uses customer authorization.

## Evidence

- Knowledge uses separate dashboard, record, PDF extraction and private Storage guards. PostgreSQL fixtures cover public published reads, staff draft reads, independent actions, and the PDF upload and deletion policy. Managed Storage and real extraction remain pending.
- CRM invoice printing now fetches its payload through a permission-checked RPC. Intake checks permission and existence of the linked source at the write boundary. Fixtures exercised accepted and rejected cases.
- Calculator save and restore compare draft structure against the expected revision. Separate grants cover additions, removals, archiving and restoration. Pure Deno tests cover nested fields and edit/reorder behavior. Per-item UI controls and a real authenticated Edge request remain unverified.
- Fixtures verified separate inbox permission checks and the pricing administration projection. Public pricing reads remained available.
- The employee fixture covered assignment of a custom role, inherited read access, denied and allowed overrides, live permission changes, protection of the owner role, and denial of a pre-suspension session after reactivation. The Edge endpoint requires a current owner session and an explicit create or reset grant. Actual Auth account creation and mail delivery were not exercised by the fixtures.
- Disposable PostgreSQL fixtures, 37 frontend unit tests, 41 public Chromium tests, 8 Django tests and 8 Deno tests passed. CRM regression, TypeScript, Deno lint and the production build passed. The browser suite runs with Supabase disabled and includes retired LMS route checks.

Remaining local implementation includes granular employee delegation outside the owner-only pathways, further Calculator UI integration, and remaining CRM, analytics, inbox and file actions listed in the tracker. Neither a complete local permission set nor a production readiness change is claimed.

## Staging acceptance plan

Use a separate Supabase project with disposable identities and mail recipients. Check the exact migration IDs and installed policy definitions before importing any synthetic data. Rehearse database and separate Storage recovery using the [LMS removal runbook](../../lms-removal/README.md).

1. **Provisioning and recovery.** Invite a new employee, verify email delivery and one-time password setup, and check that invitation use never assigns an elevated role. Exercise duplicate invitations, reset-email denial for an unauthorized admin, an expired link, and reset delivery for an authorized owner without exposing credentials.
2. **Authenticated navigation and writes.** Use owner, administrator, scoped custom-role and read-only accounts. Check every visible section, deep-link to a hidden section, and verify that unauthorized direct RPC/Edge requests and table writes fail. Verify Owner protection and activity history.
3. **Role changes and stale sessions.** Set Allow, Deny and Inherit while an employee stays signed in. Repeat authorized reads and mutations, refresh the real access token, suspend the employee and try the old token, then reactivate and verify a new sign-in is required.
4. **Storage and delivery.** Upload, sign, download and delete synthetic PDFs and shared media under the proper grants, and repeat with a denied account, expired session and unrelated path. Subscribe a test push device; revoke its session and confirm subsequent messages are not delivered. Preserve ordinary support conversations and published public content.
5. **Legacy and ledger parity.** Verify a legacy owner, a shared customer identity, retained finance and audit data, existing policies and independently inspected grants. Confirm retired routes, Edge slugs and privilege bindings do not exist. Record real migration-history differences and reconcile before release.

No rollout has been authorized. Stage the known baseline and retirement migration first, followed by the prior RBAC checkpoints and sprint migrations `202612030004` through `202612030008`. Coordinate the frontend and Edge contracts with the SQL changes. Any production rollout requires reconciled history, accepted staging evidence, verified backups and separate authorization. Retain artifacts and restore only the affected versioned policy or routine on a staged rollback. Preserve staff cutoff and owner safeguards, and use the separate database and Storage restoration rehearsal for destructive retirement recovery.
