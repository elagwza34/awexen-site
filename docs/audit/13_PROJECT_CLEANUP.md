# Project structure and dependencies

| Candidate | Evidence | Recommended disposition |
|---|---|---|
| Legacy Django and Compose | `README.md` classifies Django as retained reference, while `docker-compose.yml` and Django artifacts still exist | Mark as retained and identify bootstrap dependencies before any archival decision. |
| Wrangler and Miniflare | `frontend/package.json`, `frontend/wrangler.jsonc`, lockfile audit | Confirm whether Cloudflare previews are supported. Update required tooling or remove retired deployment assets after approval. |
| Root npm lockfile | Root `package-lock.json`, active npm project in `frontend/package.json` | Establish ownership and remove only after confirming no external automation reads it. |
| Operational diagnostics | Tracked root diagnostic PHP and locally generated frontend logs/artifacts | Verify purpose, publication scope and retention. Keep generated assets outside source control and published bundles. |
| One-off scripts | `frontend/scripts/` includes setup, seed, repair and external smoke commands | Label network and mutation behavior, and separate safe local checks from operational actions. |
| Deprecated or unused dependencies | Audit verified one affected chain | Dependency usage and Python/Deno advisory coverage remain incomplete. |

No duplicate/obsolete file was removed. Existing diagnostic files, logs and configuration values were excluded from published audit evidence.
