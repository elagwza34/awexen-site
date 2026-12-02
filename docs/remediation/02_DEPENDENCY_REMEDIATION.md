# AWX-006 — Dependency remediation

Fresh read-only lockfile audit on 2 December 2026 returned 3 high and 0 critical entries. `npm ls` shows direct dev dependency `wrangler@4.168.0` → `miniflare@5.20261123.1-beta` → `ws@8.21.0`. The advisory affects the WebSocket process. Source and CI inspection found Vite static builds for Hostinger and no runtime imports of this chain. `frontend/wrangler.jsonc` describes optional tooling. Hosted browser and Edge runtime exposure was not established. Any Wrangler preview process and the CI release gate remain in scope. [Advisory](https://github.com/advisories/GHSA-37g9-w4hg-h9qr)

| Candidate | Evidence and decision |
|---|---|
| `ws@8.23.0` | First patched 8.x, present in npm and supports Node >=10.0.0. |
| `ws@8.23.1` | Published patch candidate, same major and engine floor. Preferred scoped test candidate. |
| `wrangler@4.170.0` | Published, needs Node >=22.12.0. Its exact Miniflare dependency `5.20261129.0-beta` still pins vulnerable `ws@8.21.0`. An upgrade to this Wrangler alone fails the goal. |

After approval, prefer an upstream native resolution once registry metadata shows a patched transitive pin. Until then, test a narrowly scoped npm override under Wrangler/Miniflare with `ws@8.23.1` in an isolated worktree. The same-major API and engine range are compatible on paper. The parent pins an exact version, so preview compatibility remains test-gated. If the tooling owner confirms Cloudflare preview is retired, removal can be a separate reviewed alternative.

- [ ] Update only `frontend/package.json` and its lockfile. Inspect diff for unrelated churn.
- [ ] Run clean Node 22 CI-equivalent install, dependency tree inspection, full and production-only audit. Full high-level gate must pass.
- [ ] Run type check, unit, build, Chromium/Firefox/WebKit and any supported Wrangler local preview with a benign WebSocket smoke. Verify output has no unexpected runtime dependency.
- [ ] Revert package manifest and lockfile together if preview regresses. Keep the failed gate visible until an alternative passes.
