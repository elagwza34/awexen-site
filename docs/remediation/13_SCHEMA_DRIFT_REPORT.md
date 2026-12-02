# Batch C schema drift report

Read-only production metadata collected 2 December 2026. Compared 40 working-tree migration files (39 audit baseline plus Batch A forward migration) with 12 deployed ledger entries. Eight IDs match, 31 baseline IDs plus the new local ID have no direct ledger match, and four deployed IDs lack same-version source in available Git history. No duplicate IDs were found.

## Strong matches and confirmed drift

| Surface | Repository expectation | Deployed evidence and effect |
|---|---|---|
| Credential boundary | Hardened `202611120002` creates `courses_livemeeting` with RLS and server-only access. `202612020001` limits `site_settings` column privileges. | Relation absent. Settings has 22 columns, none of the five retired credential fields. `anon` and `authenticated` retain table-wide SELECT and an unrestricted read policy. No credential value was queried. AWX-001 remains open. |
| Payment proofs | `202609270001` accepts WebP through bucket and RPC changes. | Bucket is private and limited to 5 MiB, with JPEG, PNG and PDF only. RPC body exactly matches `202608280002`, and not the later version. A forward change requires coordinated Storage and RPC validation. |
| LMS catalog backfill | `202609270002` updates catalog sync plus ensure/mirror routines. | Ensure and mirror routine bodies match after whitespace normalization. The mirror trigger is enabled. Catalog sync body exactly matches `202608280002`. Historical backfill effects remain open. |
| Course duration and unit count | `202611120003` adds nullable integer `duration_months`, `modules_count`, two checks and an updated catalog routine. | No matching columns. The later catalog routine implementation is absent. Do not infer the instructor relation is missing. `courses_courseinstructor` exists with two FKs and unique course-version/instructor pair. |
| Initiative optional fields | `202611050001` relaxes optional inputs. | Whitespace-normalized ledger statement matches alternate ID `20261105171306`. Twelve inspected optional columns are nullable. Intake policy exists. |
| Offers | Base and price changes under `202611260002/003`, translation under `202611260004`. | Normalized combined/aligned ledger SQL matched alternate IDs. Pricing and translation columns and checks exist, slug unique index exists, and the final translated RPC body matched. |
| Instructor and telemetry | `202611270001/002` define atomic instructor writes and hourly telemetry. | Combined history entry exists. The two routine bodies match byte-for-byte, service-only execution is effective, telemetry tables have RLS, and retention job is active. The whole stored statement did not match the naive concatenation fingerprint. Surrounding DDL and ledger provenance remain open. |
| Other domains | CRM, CMS, portfolio, support, deletion, AI settings, calculators, email | Sampled tables, indexes, triggers, RLS and multiple normalized routine bodies exist. Some files also change rows, provider behavior or policy details. See individual matrix rows for unverified effects. |

## Metadata checks and limits

- Sampled column types, nullable markers and default presence. Examples include settings singleton `smallint`, optional `tiktok text`, offer `pricing/translation jsonb`, calculator-live version FK, and telemetry unique key/index structure. Default-expression fingerprints were collected for selected columns. No full default-expression parity claim.
- Catalog included two public LMS views and PostgreSQL extensions including `pg_cron`, `pg_net`, `pgcrypto` and `supabase_vault`. Exact view definitions and dependency topology beyond credential preflight remain unverified.
- Compared function signatures, security-definer flags and effective EXECUTE on key routines. Private catalog sync and payment-phone helper have EXECUTE grants via role inheritance in samples. Inspect private schema USAGE and any callable wrappers before drawing access conclusions.
- Catalog showed enabled LMS, CRM and notification triggers. Historical trigger side effects and provider delivery need synthetic integration tests.
- Body comparisons used exact MD5 and, when needed, whitespace-normalized MD5. Normalization can collapse meaningful whitespace in literals. Treat it as corroboration. Ledger fingerprint mismatches for segmented historical entries may reflect formatting, comments or statement boundaries.
- Production inspection selected catalogs, sanitized fingerprints and non-sensitive Storage configuration. Full schema equivalence, data transformations, backup coverage and restore performance remain unproven.
- No historical file was reconstructed. Restore only an authentic file recovered from verified Git or controlled migration execution provenance. Use the [matrix](12_MIGRATION_RECONCILIATION_MATRIX.csv) to hold each unresolved decision.
