# Verification

- Deno ran 15 local tests for webhook verification, signatures, allowlists, ID precision, Graph failure classes, reconciliation cursors, spend validation, CAPI matching data, shared event IDs and byte-exact CRM lead IDs. Both Edge Function entry points passed type checking and changed runtime files passed Deno lint.
- PostgreSQL 17 replayed the six migrations on the production-shaped disposable fixture. Eight transaction-rolled-back SQL suites passed for signed intake persistence, website CAPI, owner integration, scoring, scoped notifications and marketing reports, existing CRM, assignment boundaries and quote intake. The operations suite tests denied form changes, out-of-scope bulk actions, job retries, spend coverage and redacted settings.
- Chromium public regression ran 47 tests, including Arabic/English layout, core pages, and consent rejection, acceptance and withdrawal with the release gate closed. The separately configured CRM Chromium suite uses a mocked API and fixture identities to exercise scoped workflows. Neither test suite writes to production.
- Frontend TypeScript, unit tests, CRM model regression, production Vite build and npm audit ran locally. The repository does not define a separate frontend lint script.

## Reproduction

- Edge tests: `deno test supabase/functions/meta-leads-webhook supabase/functions/meta-conversions-api`
- Frontend: `npm run test:unit`, `npm run test:crm`, `npm exec tsc -- --noEmit`, `npm run build`, and `npm audit` in `frontend/`.
- Chromium: `npm run test:e2e -- --project=chromium --workers=2` and `npm exec playwright test -- --config=playwright.crm.config.ts` in `frontend/`.
- Isolated SQL: Initialize a disposable PostgreSQL 17 cluster with UTF-8 encoding. Apply `supabase/tests/fixtures/rbac-local/meta-crm-bootstrap.sql`, then migrations `202612100001`–`202612100006` in order. Run `meta_lead_intake.sql`, `meta_conversion_outbox.sql`, `meta_operations.sql`, `crm_lead_scoring.sql`, `crm_workspace.sql` and the `rbac-local/crm-permissions.sql`, `crm-assignment-scope.sql`, and `crm-print-intake.sql` fixtures with `psql -X -v ON_ERROR_STOP=1`.

Live callback verification, Page subscription, credential verification, current form access, real Pixel/CAPI delivery, Meta-reported deduplication, spend sync and live staff acceptance remain outstanding.
