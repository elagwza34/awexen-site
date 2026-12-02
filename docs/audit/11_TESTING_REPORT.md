# Testing report

Audit ran on a disposable file copy with Node 24.19.0, Deno 2.9.6 and existing dependencies. Browser tests used a loopback preview and backend-disabled configuration. Backend readiness tests used fake responses. No production data, real provider action or schema mutation was needed for these runs.

**Final totals: 144 test cases passed, 0 failed, 0 runner-skipped.** Five SQL fixtures and one Django suite were blocked from execution. Three network-dependent verification groups were deliberately skipped. Four additional build/static checks passed and one dependency gate failed.

| Check | Module | Expected | Actual and status |
|---|---|---|---|
| `npm.cmd run test:unit` | Frontend | All fixture assertions pass | 33 passed across 5 files |
| `npm.cmd run test:e2e` | Public UI | 27 pass on each of three browsers | 81 passed, zero retries in corrected run |
| `node --experimental-strip-types scripts/test-calculator.mjs` | Calculator | 21 deterministic cases pass | 21 passed |
| `node --test scripts/test-production-backend.mjs` | Backend health/contract fixtures | Valid fixture accepted and regressions rejected | 3 passed |
| `node --experimental-strip-types --test scripts/test-telemetry-contract.mjs` | Telemetry | Reject out-of-contract dimensions | 2 passed |
| `npm.cmd run test:crm` | CRM | Calculations, labels, allocation and follow-up assertions pass | 1 script passed |
| `deno test --cached-only supabase/functions/project-calculator/public-config_test.ts` | Calculator Edge | Projection, canonical serialization and UTF-8 assertions pass | 3 passed |
| `node node_modules/typescript/bin/tsc --noEmit` | Frontend | Zero type errors | Passed, exit 0 |
| `deno check --cached-only` with all nine Edge entrypoints | Edge | All entrypoints type-check | Passed, exit 0 |
| `deno lint supabase/functions` | Edge | Zero lint errors | Passed across 18 files |
| `npm.cmd run build -- --outDir audit-build` | Frontend | Production-mode bundle and version output generated | Passed, exit 0. See performance report |
| `npm.cmd audit --package-lock-only --audit-level=high --json` | Frontend packages | No high or critical advisory | Failed threshold. 3 high, 0 critical, one tooling chain. AWX-006 |

An initial copy excluded nested dependency `dist` folders. Correcting the file copy resolved its import errors without installing anything. The first executable browser run had 78 passes and 3 failures because the audit supplied a nonhexadecimal build ID. The full rerun used the repository SHA and passed all 81. These initial harness outcomes are excluded from final product case counts.

## Blocked or skipped

| Check | Module | Expected | Actual and reason |
|---|---|---|---|
| `lms_instructor_atomicity.sql` | LMS SQL | Scoped writes, synchronization and rollback assertions pass | Blocked. Requires a writable disposable PostgreSQL fixture schema |
| `telemetry_aggregates.sql` | Telemetry SQL | Role, limit, aggregation and retention-fixture assertions pass | Blocked. Requires a writable disposable PostgreSQL fixture schema |
| `crm_workspace.sql` | CRM SQL | CRM validation, permissions and lifecycle assertions pass | Blocked. Requires populated isolated schema and transactional writes |
| `project_calculator.sql` | Calculator SQL | Persisted pricing, access and idempotency assertions pass | Blocked. Requires populated isolated schema and transactional writes |
| `admin_deletion_system.sql` | Deletion SQL | Denials and deletion outcomes match policy | Blocked. Requires destructive fixture actions on a provisioned isolated schema |
| `python -m pytest --collect-only -q -p no:cacheprovider` | Legacy Django | Collect authentication, permissions, commerce, progress, state and chat tests | Blocked. Host Python lacked pytest and Django, and dependency installation was excluded |
| Provider-facing smoke scripts | SMTP, AI, Zoom, push, analytics | Exercise provider response and recovery | Skipped. Requires controlled providers and synthetic secrets |
| Write-oriented operational scripts | Seed, upload, checkout, API and intake scripts | Confirm persisted data and retry behavior | Skipped. No approved disposable integrated tenant or write targets |
| Live operations rehearsal | Deployed role checks, backup restore, runtime capacity and release | Demonstrate expected authorization, recovery and deployment outcomes | Skipped. Requires approved staging scope and operations evidence |

## Per-case evidence

Names summarize the expected assertion. Each listed case returned passed. The browser table consolidates the three identical expectations by engine.

| Browser test / expected | Evidence | Chromium | Firefox | WebKit |
|---|---|---|---|---|
| renders / without a blank screen | `frontend/tests/e2e/public.spec.ts:27` | passed | passed | passed |
| renders /services without a blank screen | `frontend/tests/e2e/public.spec.ts:27` | passed | passed | passed |
| renders /services/wordpress without a blank screen | `frontend/tests/e2e/public.spec.ts:27` | passed | passed | passed |
| renders /portfolio without a blank screen | `frontend/tests/e2e/public.spec.ts:27` | passed | passed | passed |
| renders /pms without a blank screen | `frontend/tests/e2e/public.spec.ts:27` | passed | passed | passed |
| renders /about without a blank screen | `frontend/tests/e2e/public.spec.ts:27` | passed | passed | passed |
| renders /contact without a blank screen | `frontend/tests/e2e/public.spec.ts:27` | passed | passed | passed |
| renders /quote without a blank screen | `frontend/tests/e2e/public.spec.ts:27` | passed | passed | passed |
| renders /project-calculator without a blank screen | `frontend/tests/e2e/public.spec.ts:27` | passed | passed | passed |
| renders /initiative without a blank screen | `frontend/tests/e2e/public.spec.ts:27` | passed | passed | passed |
| renders /blog without a blank screen | `frontend/tests/e2e/public.spec.ts:27` | passed | passed | passed |
| renders /jobs without a blank screen | `frontend/tests/e2e/public.spec.ts:27` | passed | passed | passed |
| renders /courses without a blank screen | `frontend/tests/e2e/public.spec.ts:27` | passed | passed | passed |
| renders /privacy without a blank screen | `frontend/tests/e2e/public.spec.ts:27` | passed | passed | passed |
| renders /terms without a blank screen | `frontend/tests/e2e/public.spec.ts:27` | passed | passed | passed |
| unknown route shows the not-found page instead of crashing | `frontend/tests/e2e/public.spec.ts:42` | passed | passed | passed |
| an unavailable offer slug degrades to a readable page | `frontend/tests/e2e/public.spec.ts:48` | passed | passed | passed |
| version, service worker, robots, and sitemap are served | `frontend/tests/e2e/public.spec.ts:55` | passed | passed | passed |
| a failed entry script shows the recovery screen with retry and cache reset | `frontend/tests/e2e/recovery.spec.ts:8` | passed | passed | passed |
| an outdated browser gets the compatibility screen | `frontend/tests/e2e/recovery.spec.ts:18` | passed | passed | passed |
| no service worker or cache is touched during a normal visit | `frontend/tests/e2e/recovery.spec.ts:32` | passed | passed | passed |
| home metadata, canonical URL, and structured data are present | `frontend/tests/e2e/seo-language.spec.ts:3` | passed | passed | passed |
| switching to English survives navigation and keeps LTR | `frontend/tests/e2e/seo-language.spec.ts:15` | passed | passed | passed |
| internal pages are noindex and have no canonical structured data | `frontend/tests/e2e/seo-language.spec.ts:38` | passed | passed | passed |
| calculator and PMS pages are indexable and listed in the sitemap | `frontend/tests/e2e/seo-language.spec.ts:48` | passed | passed | passed |
| serves the static terms document and hands off to React | `frontend/tests/e2e/static-legal.spec.ts:4` | passed | passed | passed |
| serves the static privacy document and hands off to React | `frontend/tests/e2e/static-legal.spec.ts:4` | passed | passed | passed |

| Unit test / expected | Evidence | Actual |
|---|---|---|
| calculator engine prices base + included quantity + selected options | `frontend/tests/unit/calculator-engine.test.ts` | passed |
| calculator engine bills monthly options for twelve months in the first year | `frontend/tests/unit/calculator-engine.test.ts` | passed |
| calculator engine applies a percentage discount but never more than the configured cap | `frontend/tests/unit/calculator-engine.test.ts` | passed |
| calculator engine caps a discount at discountLimitBps of the billed subtotal | `frontend/tests/unit/calculator-engine.test.ts` | passed |
| calculator engine enforces the minimum project price | `frontend/tests/unit/calculator-engine.test.ts` | passed |
| calculator engine throws for missing required answers in strict mode | `frontend/tests/unit/calculator-engine.test.ts` | passed |
| calculator engine does not trust disabled projects | `frontend/tests/unit/calculator-engine.test.ts` | passed |
| calculator engine validates configuration before publishing | `frontend/tests/unit/calculator-engine.test.ts` | passed |
| CMS field readers normalizes localized values from strings and objects | `frontend/tests/unit/cms-readers.test.ts` | passed |
| CMS field readers reads images defensively | `frontend/tests/unit/cms-readers.test.ts` | passed |
| CMS field readers only returns arrays of button/link objects | `frontend/tests/unit/cms-readers.test.ts` | passed |
| CMS field readers keeps only repeatable items that have a string id | `frontend/tests/unit/cms-readers.test.ts` | passed |
| CMS field readers does not confuse style objects with localized text or images | `frontend/tests/unit/cms-readers.test.ts` | passed |
| CMS field readers falls back to the default copy when the CMS has no text | `frontend/tests/unit/cms-readers.test.ts` | passed |
| clampMetric clamps numbers into the metric range | `frontend/tests/unit/cms-style.test.ts` | passed |
| clampMetric returns null for values that are not finite numbers | `frontend/tests/unit/cms-style.test.ts` | passed |
| CSS value safety accepts known colour formats and rejects CSS injection attempts | `frontend/tests/unit/cms-style.test.ts` | passed |
| CSS value safety rejects text that can break out of markup or style blocks | `frontend/tests/unit/cms-style.test.ts` | passed |
| buildElementStyle drops unsafe values but keeps safe ones | `frontend/tests/unit/cms-style.test.ts` | passed |
| buildElementStyle emits scoped CSS variables for responsive metrics | `frontend/tests/unit/cms-style.test.ts` | passed |
| buildElementStyle drops a metric outside its allowed range | `frontend/tests/unit/cms-style.test.ts` | passed |
| offer totals uses selected options as defaults | `frontend/tests/unit/offers.test.ts` | passed |
| offer totals adds only the selected options to the base price | `frontend/tests/unit/offers.test.ts` | passed |
| parseOfferAmount parses pounds and piastres into minor units | `frontend/tests/unit/offers.test.ts` | passed |
| parseOfferAmount rejects malformed or unsafe input | `frontend/tests/unit/offers.test.ts` | passed |
| offer slugs creates safe slugs and keeps Arabic letters | `frontend/tests/unit/offers.test.ts` | passed |
| offer slugs rejects reserved roots and invalid paths | `frontend/tests/unit/offers.test.ts` | passed |
| offer slugs encodes slugs into paths | `frontend/tests/unit/offers.test.ts` | passed |
| offer slugs converts Arabic-Indic digits | `frontend/tests/unit/offers.test.ts` | passed |
| analytics page policy allows only known public pages and collapses detail routes | `frontend/tests/unit/tracking-policy.test.ts` | passed |
| analytics page policy never forwards arbitrary campaign values | `frontend/tests/unit/tracking-policy.test.ts` | passed |
| analytics page policy limits admin analytics to ready owners and admins | `frontend/tests/unit/tracking-policy.test.ts` | passed |
| analytics page policy keeps only approved external referrer hosts | `frontend/tests/unit/tracking-policy.test.ts` | passed |

| Script and Edge test / expected | Evidence | Actual |
|---|---|---|
| published config strips disabled options, prices, notes and private metadata | `supabase/functions/project-calculator/public-config_test.ts:8` | passed |
| idempotency serialization does not depend on object key order | `supabase/functions/project-calculator/public-config_test.ts:28` | passed |
| request body rejects malformed UTF-8 instead of replacing characters | `supabase/functions/project-calculator/public-config_test.ts:33` | passed |
| accepts only closed event fields, including supported vital ratings | `frontend/scripts/test-telemetry-contract.mjs:7` | passed |
| reduces route and user agent to coarse categories without identifiers | `frontend/scripts/test-telemetry-contract.mjs:17` | passed |
| accepts all three backend contracts | `frontend/scripts/test-production-backend.mjs:21` | passed |
| rejects static fallback HTML, liveness-only JSON, and missing DB readiness | `frontend/scripts/test-production-backend.mjs:25` | passed |
| rejects unauthorized access regressions and broken calculator payloads | `frontend/scripts/test-production-backend.mjs:35` | passed |
| computes base, fixed, units, graduated tiers, volume rate and included allowance | `frontend/scripts/test-calculator.mjs:19` | passed |
| applies modifiers, minimum, maximum, limited discount and rounded taxes | `frontend/scripts/test-calculator.mjs:32` | passed |
| discounts read the post-modifier subtotal and never drive a billing total negative | `frontend/scripts/test-calculator.mjs:47` | passed |
| updates separate billing periods and applies the configured first year billing term | `frontend/scripts/test-calculator.mjs:67` | passed |
| applies a maximum to a named minimum adjustment | `frontend/scripts/test-calculator.mjs:76` | passed |
| deduplicates equivalent charges within a billing period | `frontend/scripts/test-calculator.mjs:85` | passed |
| ignores hidden answers and rejects unavailable selections | `frontend/scripts/test-calculator.mjs:95` | passed |
| distinguishes free, included, manual and unconfigured charges | `frontend/scripts/test-calculator.mjs:118` | passed |
| rejects broken references, dependency cycles, invalid bounds and tier overlaps | `frontend/scripts/test-calculator.mjs:129` | passed |
| revalidates repeatable objects and charges per retained item | `frontend/scripts/test-calculator.mjs:141` | passed |
| enforces same-question prerequisites and mutual exclusions | `frontend/scripts/test-calculator.mjs:150` | passed |
| rejects cyclic prerequisites between options in the same question | `frontend/scripts/test-calculator.mjs:168` | passed |
| rejects a required question gated by a prerequisite unavailable in its project | `frontend/scripts/test-calculator.mjs:181` | passed |
| rejects contradictory nested visibility conditions and uncovered quantity ranges | `frontend/scripts/test-calculator.mjs:189` | passed |
| rejects an unreachable required question behind an unavailable ancestor | `frontend/scripts/test-calculator.mjs:207` | passed |
| uses integer intermediate arithmetic and fails closed outside the public numeric range | `frontend/scripts/test-calculator.mjs:216` | passed |
| rejects configuration fields that could expose metadata or create hidden charges | `frontend/scripts/test-calculator.mjs:222` | passed |
| gates whole steps on answers from earlier steps | `frontend/scripts/test-calculator.mjs:235` | passed |
| keeps platform steps behind a scope answer while other project types keep them | `frontend/scripts/test-calculator.mjs:263` | passed |
| requires step conditions to reference earlier steps only | `frontend/scripts/test-calculator.mjs:310` | passed |
| flags required questions in steps that can never appear for a project | `frontend/scripts/test-calculator.mjs:336` | passed |
| CRM calculations, stage labels, payment allocation and follow-up boundaries | `frontend/scripts/test-crm.mjs` | passed |

Open regression coverage includes organization/tenant permissions, paid checkout and proof ownership, concurrent course cloning, actual credential ACLs, provider retries, role-aware accessibility, and backup recovery.
