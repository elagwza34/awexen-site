# Local enforcement integration

## Coverage

The [permission register](05_PERMISSION_ENFORCEMENT.csv) is the per-key tracker. Local coverage is **25 implemented, 23 partial and 58 unimplemented out of 106**. Five of 22 sections have all registered keys wired locally. Production readiness remains **31/100**, the last verified production baseline. No changes were deployed.

| Section | Evidence or remaining work |
|---|---|
| Overview | Permission-gated route and security-invoker aggregate RPC. Source checks and RLS limit counts. Tested matching and unrelated source permissions. |
| Analytics | Existing loader reports a disconnected service. No export operation was found in the panel. |
| Monitoring | GET uses `monitoring.view`. Refresh repeats the same GET. No independent management operation was found. |
| Messages | Dashboard, sensitive read policy and deletion RPC now check the matching keys. The panel has no edit action. Dedicated table/action fixtures are pending. |
| Support | Visitor conversation tokens, support agent RPCs and push subscriptions still need distinct action policies. |
| Quotes | Quote Inbox and CRM intake share records. Financial/PII reads, export, edits and archived deletion need a compatible contract. |
| Calculator | Navigation, action controls and Edge checks now use the same read and write prerequisites. Structural additions and removals are still part of the bulk draft save and need a dedicated operation contract. Export association and positive authenticated Edge execution remain open. |
| Offers | Direct Data API policies separate CRUD and require sensitive financial read permission for full payloads. Publication trigger covers the public state. The existing published-link RPC remains available by exact slug. Fixture tested the separate gates. |
| Initiative | Sensitive-read and deletion gates are wired. Existing Data API edit is permission-gated, and the dashboard panel has no corresponding edit control. |
| Newsletter | Sensitive-read and deletion gates are wired. Existing Data API update is permission-gated, and the panel has no edit control. |
| Clients | CRM aggregate data, financial fields, exports and conversion need dedicated permissions. Intake continues to rely on source permissions for migrated inbox tables. |
| Portfolio | Existing role-based project, category and media rules remain. |
| Blog | Dashboard create/edit/delete/publication controls and Data API policies. Fixture exercised independent actions and public reads. |
| Trusted Logos | Existing role-based CRUD, ordering and media rules remain. |
| Jobs | Dashboard create/edit/delete/publication controls and Data API policies. HR defaults preserved and per-employee grant denial tested. |
| Applications | Restrictive sensitive-read/edit policies and scoped deletion RPC. Existing accepted-application retention rule remains and was fixture-tested. |
| AI | Settings read and save RPCs and the dashboard now use action keys. Provider-test endpoint checks the manage grant. A positive provider call is still unverified. |
| Knowledge | Existing resource, PDF extraction and Storage authorization remains. |
| Inquiries | Sensitive-read, edit and deletion gates are wired. Dedicated action fixtures remain. |
| Pricing | Edit has a guarded RPC and controls. Dashboard view is permission-gated. Public installment terms lack a separate private financial projection. |
| Users | Existing owner-only management behavior and protected account checks remain. Individual administrative delegation is not migrated. |
| Settings | Existing site settings and meeting credential isolation remain. Public fields and server-only credential data require separate management contracts. |

## Verification

- PostgreSQL 17 disposable fixtures passed for editorial CRUD and publication, HR defaults and employee denial, AI settings and Offers, protected application deletion, inbox-sensitive checks and filtered Overview counts. Earlier session, permission resolution, LMS identity and role-management fixtures also passed.
- Frontend unit tests passed, including independent navigation prerequisites and direct URL fallback. The production build passed. Public Chromium runs disable Supabase.
- Six Deno regression tests passed. Modified AI and Calculator Edge code passed Deno type checking and lint. The frontend has no tracked ESLint configuration.
- A representative Supabase environment is still needed for authenticated browser and Edge behavior, PostgREST role mapping, service-role and signed URL parity, and multi-organization workflows.

## Compatibility, deployment and rollback

Deploy nothing until the remaining keys are reviewed and local and staging checks pass. The new migrations are `202612020014` through `202612020018`. They depend on the preceding RBAC migrations, the CMS bootstrap, client offers, AI settings and the existing deletion schema. Confirm relation and policy names, role grants, RLS status, existing data shapes, and the active CMS/tenant identity mappings in isolated staging. Exercise public Blog/Jobs reads, offer links, public submissions, authenticated CRUD and LMS tenant boundaries.

Release the corresponding frontend and Edge Functions with their database contracts. For a staging rollback, stop affected writes while switching releases, preserve assignments and audit rows, and reverse only the affected routine, policy, trigger or grant definitions from captured schema. Keep session cutoffs, owner safeguards and LMS organization checks enforced. Reverify public and staff paths before restoring traffic.
