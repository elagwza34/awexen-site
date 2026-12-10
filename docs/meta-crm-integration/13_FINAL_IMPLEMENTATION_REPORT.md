# Acceptance matrix

Implementation is on `meta-crm-integration`, continuing the signed-intake baseline `0de228c`. Production still serves `c003eb1`. The read-only production catalog returned no intake table and no recorded migration `202612100001`. No production schema, website deployment, Meta configuration, campaign or advertising asset was changed.

| Area | Status and local evidence | Production dependency |
| --- | --- | --- |
| Signed Instant Form intake | Implemented and verified locally. Deno validates challenge, HMAC, allowlists, body bounds and large IDs. PostgreSQL checks retry, leases, replay and atomic import. | Manual SQL, app and Page permissions, signed webhook callback, approved form mappings, secrets, scheduler and a live test lead. |
| Website Pixel | Implemented for consent-gated PageView, successful Contact/Quote Lead, WhatsAppClick and calculator start/completion. Unit and Chromium consent tests passed under the default disabled release gate. | Verify current GTM and browser requests, then approve the tracking gate and configure the official Pixel. Additional registered website event triggers remain open. |
| Website CAPI | Implemented and verified with local payload and SQL fixtures. Trusted inquiry writes, UUID deduplication, hashed matching data, explicit consent withdrawal, retries, dead letters, health and Test Events support. | Website access token, worker configuration, the marketing release gate, and a real Events Manager deduplication test. |
| CRM conversion feedback | Implemented locally for InitialLead, QualifiedLead and ConvertedLead. SQL tests verify source milestones, original Meta identifiers, eligibility and deduplication. | CRM dataset and token, configured event-stage mapping in Events Manager, documented sharing eligibility and successful live event tests. |
| CRM workspace | Implemented in Clients. Overview, lead inbox, customer profiles, assignments, notes, follow-ups, linked quote intake, scoped CSV and Excel-compatible XML export, saved filters, bulk assignment/archive, and configurable nine-stage Kanban with audited validation. | Manual SQL and deployed UI. Full live staff workflow acceptance remains pending. |
| Lead scoring | Implemented and verified locally. Configurable 100-point rules, four classifications, visible per-factor breakdown, missing values and stored versions. | Confirm exact Instant Form options and configure scoring rules. |
| RBAC | Implemented and verified locally. Assigned-only and all-lead grants, assignment, deal and export restrictions, analytics/scoring/admin boundaries, suspended and revoked sessions, and negative tests. | Reconcile live custom role grants and verify assigned-only accounts after manual SQL. |
| Notifications | Implemented and verified locally. Authenticated in-app notifications for new/hot leads, assignment, due/overdue tasks, and webhook, CAPI, sync and credential failures. | Manual SQL and deployed UI. Uses 30-second authorized polling. External alert delivery and realtime subscriptions remain open. |
| Historical reconciliation | Implemented and verified locally with owner authorization, Graph paging, 90-day request limit, backoff, deduplication, redacted logs and a scheduled worker. | Page access, actual recoverable form history, approved mapping and worker schedule. |
| Marketing analytics | Implemented and verified locally. Scoped leads by source/campaign, qualification, sales conversion, collected won revenue, CPL, qualified CPL, CAC and ROAS. Read-only Insights sync, a Cairo timezone check and completed-snapshot coverage prevent incomparable or fabricated costs. | Account-scoped `ads_read` credential, a verified account sync and manual comparison to Meta. |
| Integration settings | Implemented and verified locally for Owner-only access, field mappings, feature switches, diagnostics, Page connection checks, failed event inspection and retry. | Secrets and actual Meta connection need external validation. |
| Production deployment | Blocked by the documented release gates. Release and rollback SQL checked on a disposable PostgreSQL fixture. | Fresh recoverable backup evidence, owner-applied SQL, approved configuration and production verification. |

## Original-scope items still open

- Customer duplicate merging and permanent deletion UI. The workspace supports originating-record deduplication and archive/restore.
- Dedicated sales targets and lead-management notifications outside the in-app inbox.
- Remaining website event triggers for detail views, meeting scheduling, eligible registrations and settled purchases. Their registry entries have no active trigger unless a verified business operation exists.
- Automated retention rules for durable lead attribution, CRM feedback markers and historical notification metadata, plus full live privacy and browser acceptance.

## Changed areas

- `frontend/src/admin/crm/`, `frontend/src/admin/meta/`, existing permission and dashboard modules, website forms, consent and privacy.
- `supabase/functions/meta-leads-webhook/`, `supabase/functions/meta-conversions-api/` and callback configuration.
- Migrations `202612100001`–`202612100006` and SQL, Deno, Vitest and Playwright fixtures.
- This directory contains preflight, postflight, scheduler SQL, deployment, rollback and the [consolidated owner checklist](11_OWNER_CONFIGURATION_GUIDE.md).
