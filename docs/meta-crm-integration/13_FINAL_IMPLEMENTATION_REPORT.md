# Implementation status

- **IMPLEMENTED AND VERIFIED** — Local webhook validation, Graph error mapping, queue persistence, retry, idempotency and atomic client creation on a PostgreSQL fixture.
- **IMPLEMENTED — EXTERNAL CONFIGURATION REQUIRED** — Meta callback, Page subscription, Graph lead intake, browser PageView, successful contact/quote Lead WhatsAppClick and calculator events. Owner must apply SQL, configure verified form mapping and credentials, and complete live testing.
- **BLOCKED** — Production release, Meta testing, verified form keys and account-specific permissions. Dependencies are owner-applied SQL, backup evidence and access to Meta assets.
- **NOT IMPLEMENTED** — Full CRM expansion, assigned-only RBAC, scoring, automated notifications, historical reconciliation, live advertising analytics, remaining event triggers, CAPI and CRM feedback, automated retention, and complete browser/production acceptance.

Change set includes `supabase/config.toml`, `supabase/functions/meta-leads-webhook/`, `supabase/migrations/202612100001_meta_lead_intake.sql`, `supabase/tests/meta_lead_intake.sql`, `frontend/src/lib/analytics.ts`, `frontend/src/lib/metaPixel.ts`, `frontend/src/pages/Contact.tsx`, `frontend/src/pages/Quote.tsx` the calculator page, Pixel unit tests, and this documentation directory.
