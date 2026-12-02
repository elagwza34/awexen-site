# Functional and operational fix plan

## AWX-002 — Atomic LMS draft copy

`supabase/functions/lms-api/index.ts:1129–1202,1286` first returns any existing draft. Otherwise it invokes version creation and issues separate child and audit writes. `202608280002_lms_transactions.sql:324–344` locks version creation only. A late failure can strand a partial draft.

- [ ] Add a service-role-only clone RPC with an actor/org check, consistent course lock, source-version validation, deterministic child-ID mapping, request signature, and transactional audit. Use explicit copied columns. Preserve intentional drafts and current content ownership.
- [ ] Distinguish a replay of the same successful clone from a different-source or pre-existing manual draft. Preserve manual content and return a documented status for ambiguous drafts. Inventory existing possible partial drafts with metadata and counts, then review remediation individually.
- [ ] Check whether linked meetings should carry forward under the existing feature contract. Default to copying lesson content only, preserving the current copy selection and avoiding duplicated meeting credentials.
- [ ] Test late fault rollback, simultaneous retries, different-source conflicts, cross-org denial, and copy parity above Data API paging caps. Stop on child mismatch. Revert routing only to an atomic-compatible or disabled copy path and keep data intact.

## AWX-004 — CMS section order

`frontend/src/lib/cms.ts:367–398` uses ascending order for lower ranks and descending for higher ranks, selecting the farthest candidate. Repository-wide search found only the function declaration. Active editor reachability from the baseline audit is unconfirmed.

- [ ] Confirm whether the exported helper is a supported contract. If unused and unsupported, remove it with owner approval or leave it out of the active defect queue. Preserve existing numeric order editing.
- [ ] If supported, use an authorization-aware transaction that locks the page, establishes a stable order by rank and id, and swaps only adjacent positions. Handle tied ranks with a documented, transaction-local normalization policy. Refresh caches only after success.
- [ ] Verify middle movement, boundaries, ties, two simultaneous moves, roles and denied writes. Preserve a before-image for any planned rank normalization. Revert to the previous safe reader while keeping valid ordering.

## AWX-003 and AWX-005 — Live meetings

`lms-api/index.ts:295–301` always returns null for Google Meet. The admin and instructor editors expose the option. Create/update save the lesson, suppress provider exceptions and may return no meeting status. Zoom creation precedes local persistence. Production lacks the meeting table, so the local implementation and deployed schema need alignment first.

- [ ] After AWX-001 and AWX-010, gate provider choices by a non-secret server capability. Preserve existing records and manual workflows. Google Meet defaults unavailable until delegated Workspace identity, calendar permissions, conference support and test tenant are confirmed.
- [ ] For approved automation, use a managed server-side identity and Google Calendar event creation with `conferenceDataVersion=1`, stable event and conference request IDs, and a pending-to-ready state. Poll/reconcile asynchronous conference creation with bounded backoff. Verify provider permissions and time-zone rules. [Google Calendar Events insert](https://developers.google.com/workspace/calendar/api/v3/reference/events/insert)
- [ ] Use a durable per-lesson operation key and persist pending/ready/failed status with a sanitized reason. Separate lesson save success from provisioning success. Validate time range, required provider and UTC conversion. Use explicit request timeouts and bounded retries. After ambiguous Zoom failure, reconcile provider state before retrying creation. Preserve last known valid participant link during replacement failures.
- [ ] Restrict raw meeting rows and ensure learner DTOs exclude host URLs and provider secrets. Check enrollment on participant reads and verify instructor/org authority for administrative actions. Preserve existing meeting join links. Roll back with provider capability off and retain linkage for reconciliation.

## AWX-007 — CRM request scaling

`frontend/src/admin/crm/api.ts:4–22` loops over full sets in 500-row chunks. `CrmWorkspace.tsx:23,40–66` fetches before local filtering. Measure first with synthetic small and large workspaces. Serve the active page and filtered aggregates using existing role semantics. Preserve totals, allocation, stable tie-breaks and exports. Release behind a reversible read switch after comparing identical fixtures and latency budgets.

## AWX-008 — Frontend promotion gate

`.github/workflows/deploy.yml:206–231` watches deployed version after publication. `docs/production-hardening/08_BACKEND_DEPLOYMENT.md:26–34` identifies an independent Hostinger path. Current webhook linkage is unverified. Obtain read-only confirmation and move publication behind one CI-tested artifact promotion. Verify a red check cannot change the served fixture version and a good frontend remains compatible during upgrade and rollback. Restore the last verified artifact via the same gate if needed.

## AWX-009 — Confirmation dialog focus

`frontend/src/components/ConfirmDialog.tsx:23–66` autofocuses confirmation, handles Escape and omits focus containment/restoration. Reuse the native dialog convention, focus Cancel for destructive actions and restore focus to the opener or a safe fallback when it no longer exists. Verify Tab, Shift+Tab, Escape, backdrop, live labels and exactly one promise resolution in RTL/LTR. Roll back the component revision independently if keyboard or workflow behavior regresses.
