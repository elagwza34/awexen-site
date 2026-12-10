# Existing system audit

Production `/version.json` reported `c003eb1`, the same commit as the fetched `origin/main`. Hostinger publishes the Vite/React frontend from main. GitHub Actions deploys and attests configured Supabase Edge Functions. Supabase project `rlppzlcdkwrxsuekszcm` already has CRM workspace and December 4 RBAC cutover migrations recorded. The production `clients` columns and constraints were checked with read-only catalog queries.

The existing Clients section has contacts, deals, tasks, follow-ups, timeline, invoices, payments, CSV exports and website intake. Quotes and calculator use existing AWEXEN workflows. The CRM boundary migration provides operation-specific permissions and masked client fields. Assigned-lead-only scope requires further CRM policy work.

The frontend has a dormant consent-gated Meta loader and GTM container `GTM-M7SLX84R`. A shared release switch is disabled. The public landing HTML had no Pixel loader marker. The GTM workspace and live consented browser network traffic still require verification.

Rollout order is database preflight, manual SQL, data verification, application release, secret setup, Meta callback and Page subscription, then controlled live acceptance. Pixel release has a separate GTM and privacy review dependency.
