# Proposed permission registry and coverage

Each listed action is a proposed key in the form `module.action`. This inventory maps planned enforcement to the dashboard audit. The current worktree retains fixed roles and the narrow boundary changes noted below. The registry has no runtime grants.

| Module | Proposed actions | Implementation status |
|---|---|---|
| overview | view | Legacy widget and table guards |
| analytics | view, export | Legacy section guard |
| monitoring | view, manage | Client diagnostics checks current active profile |
| messages | view, edit, delete, view_sensitive | Global deletion checks current site authority |
| support | view, create, edit, manage, view_sensitive | Legacy support RPCs |
| quotes | view, edit, delete, export, view_sensitive, view_financial | Global deletion checks current site authority |
| calculator | view, create, edit, delete, publish, export, manage, view_sensitive, view_financial | Calculator admin Edge checks current active profile |
| offers | view, create, edit, delete, publish, view_financial | Legacy Data API policies |
| initiative | view, edit, delete, view_sensitive | Global deletion checks current site authority |
| newsletter | view, edit, delete, view_sensitive | Global deletion checks current site authority |
| clients | view, create, edit, delete, export, manage, view_sensitive, view_financial | Legacy CRM policies and client-side exports |
| portfolio | view, create, edit, delete, publish, manage | Legacy Data API and Storage policies |
| blog | view, create, edit, delete, publish | Legacy Data API policies |
| trusted_logos | view, create, edit, delete, manage | Legacy Data API and Storage policies |
| jobs | view, create, edit, delete, publish | Legacy Data API policies |
| applications | view, edit, delete, view_sensitive | Global deletion checks current site authority |
| courses | view, edit, manage | Legacy LMS authorization and catalog view |
| lms | view, create, edit, delete, publish, manage | Legacy LMS target-scoped operations |
| approvals | view, approve, reject, publish | Legacy LMS target-scoped operations |
| enrollments | view, approve, reject, view_sensitive, view_financial | Payment proof reuses booking-scoped authority |
| ai | view, edit, manage | Legacy settings and test permissions |
| knowledge | view, create, edit, delete, manage | Legacy Data API, Storage and extraction |
| inquiries | view, edit, delete, view_sensitive | Global deletion checks current site authority |
| pricing | view, edit, view_financial | Legacy public price settings and fixed write role |
| users | view, create, edit, manage, view_sensitive, assign_role, assign_permission, suspend, reset_password, revoke_sessions, view_audit | Profile writes restricted, target hierarchy checked and access mutation audit added |
| settings | view, edit, manage, view_sensitive | Legacy policies and separate Batch A protections |

Adjacent paths to account for include dashboard redirects and direct section URLs, instructor and learner routes, reset-password, public export, visual CMS preview, internal webhooks, Storage and retained Django endpoints. See the baseline matrix for each entry point. The enforcement mapping is incomplete for all granular keys pending role, scope and per-operation policy integration.
