# AWEXEN backend

Django provides the business API, chat routes and the authenticated current-account endpoint. Supabase Auth identities and legacy account and audit records are retained.

Use the settings in `.env.example`. Run Django checks and tests against a disposable database. Apply the AWEXEN Supabase migration ledger separately to a reconciled database. See the [removal and recovery plan](../docs/audits/lms-removal/README.md) for historical schema dependencies.
