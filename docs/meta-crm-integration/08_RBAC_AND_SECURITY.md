# RBAC and security

New permissions in the existing `clients` namespace are `view_all`, `view_assigned`, `assign`, `manage_deals`, `view_analytics`, `manage_integration`, and `manage_scoring`. Existing base, sensitive-data, finance, editing, deletion and export permissions still apply. Existing explicit grants are mirrored where necessary to preserve access. Assigned-only roles require `view_assigned` and the base CRM access without effective `view_all`. Remove or deny inherited all-lead access for those roles.

Existing staff session and permission resolution protect clients, deals, activities, tasks, reporting, assignments and exports. Operations and eligibility settings additionally require actual owner status. Staff cannot execute worker RPCs, read private queue tables or see account-level spend through assigned scope. Context-bound website inserts retain the prior schema and public form RLS. No public caller can supply a revenue or CRM outcome event.

Local SQL tests checked revoked and suspended staff, cross-assignment visibility and mutation, prevention of forged system notes, scoped reporting, redacted failure inspection and worker-only grants. Deno tests covered exact large IDs, allowlists and bounded signed requests. Graph responses and secret values stay out of integration status responses. Campaign synchronization uses GET requests.

Production still requires evidence for Vault/Cron access, advertised origins, published GTM scope, real Meta credential permissions, and the owner-approved privacy and retention settings.
