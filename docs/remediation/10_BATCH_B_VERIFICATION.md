# Batch B — Targeted dependency security remediation

**AWX-006 is resolved in the local manifest and lockfile.** Changes are limited to `frontend/package.json`, `frontend/package-lock.json`, this report and the remediation tracker. Batch A changes were preserved. Production resources, migration history and deployment were outside execution scope.

## Cause, exposure, and version selection

The development dependency Wrangler pins Miniflare, which pinned an affected `ws` version. GHSA-37g9-w4hg-h9qr concerns memory exhaustion in an affected WebSocket process and lists `8.23.0` as the patched floor for the 8.x line. The baseline npm audit reported three high findings across this single chain. [Advisory](https://github.com/advisories/GHSA-37g9-w4hg-h9qr)

| Dependency | Before | After |
|---|---|---|
| Wrangler, direct dev dependency | 4.168.0 | 4.168.0 |
| Miniflare, transitive dev dependency | 5.20261123.1-beta | 5.20261123.1-beta |
| ws, transitive dev dependency | 8.21.0 | 8.23.1 |

The registry's latest Wrangler at verification, `4.170.0`, still shipped `ws@8.21.0` through `miniflare@5.20261129.0-beta`. The scoped npm override applies only under `wrangler → miniflare → ws`. The lockfile changes only the `ws` version, tarball and integrity hash. Both installed versions of `ws` are on the same major, and the candidate's Node engine floor is unchanged. The exact Miniflare pin makes the override a temporary compatibility decision validated by the local Wrangler/Miniflare smoke tests.

Remove the override when a supported Wrangler release resolves a patched `ws` naturally through Miniflare. Rerun clean install, dependency-tree inspection, full and production-only audits, static preview and the WebSocket smoke before removing it.

The production-only installed dependency tree had no Wrangler, Miniflare or `ws` match. The documented Hostinger deployment uses Vite static assets, while the Supabase Edge functions use a separate Deno dependency graph. Observed exposure was in Wrangler/Miniflare development and preview processes and the CI dependency gate. The npm result covers the frontend npm dependency graph.

## Verification against Batch A

| Gate | Batch A baseline | Batch B actual |
|---|---|---|
| Clean install | Existing fixture dependencies | `npm ci` exited 0 in the isolated copy under Node 22.23.5 with npm 11.17.0. Installed 200 packages. |
| Dependency tree | Wrangler → Miniflare → ws 8.21.0 | Same parents, exactly one resolved `ws@8.23.1` override. Production-only dependency inspection showed an empty match. |
| Security audit | Three high, zero critical | Full `npm audit --audit-level=high` and production-only audit both reported **zero vulnerabilities**. No advisory exclusions or audit bypasses. |
| Unit and TypeScript | 34 tests and clean type check | 34 passed, including cached settings credential scrubbing. TypeScript exited 0. |
| Node integration/contract fixtures | 27 passed | 27 passed across calculator, backend contracts, telemetry and CRM. |
| Browser regression | 81 passed | 81 passed across Chromium, Firefox and WebKit with backend disabled. |
| Edge | 4 security + 3 calculator tests, lint and type checks | Same seven tests passed. All nine entrypoints type-checked and Deno lint checked 20 files. |
| PostgreSQL security and integration | Three isolated fixtures passed | All three passed on disposable PostgreSQL 17. Meeting roles and legacy data, instructor-write atomicity, and telemetry aggregates were verified. |
| Production-mode build | Passed, credential scan clean | Passed. Synthetic credential, retired browser field and host URL scan found no matches in output. |
| Wrangler and WebSocket | Outside Batch A verification | Local static assets and SPA fallback passed. A separate loopback Wrangler/Miniflare Worker passed WebSocket upgrade, message echo and normal close while resolving `ws@8.23.1`. |
| ESLint | No repo-owned configuration; checked retrospectively | Temporary TypeScript ESLint recommended rules checked 161 files. Both baseline and candidate returned exit 1 with the same four rule violations and zero parser failures. |

The matching ESLint findings are one unused variable in `src/lib/appUpdate.ts:258` and explicit `any` in `src/lib/lazyRetry.ts:8`, `src/pages/Initiative.tsx:782`, and `src/pages/ResetPassword.tsx:54`. These remain open outside this dependency change. npm also reported its existing install-script approval notices for esbuild and workerd. Both binaries worked in the build and local compatibility checks without changing npm settings. The first concurrent Wrangler smoke attempts shared a SQLite persistence location. Separate fixture persistence resolved the contention and both checks passed.

## Rollback and remaining gates

Revert the frontend manifest and lockfile together to their exact pre-Batch-B contents, run a clean install, and rerun the full audit before using the resulting tree. The older resolution brings back the high-severity finding, so keep the dependency gate blocking any release until a patched alternative verifies. Preserve Batch A security changes and the tracker history.

No vulnerabilities remain in the audited frontend lockfile. The baseline ESLint findings, deployed Batch A verification, and migration ledger divergence remain open. **Recommended next batch is Batch C**, migration reconciliation, after separate approval.
