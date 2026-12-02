# Defensive security audit

**P0 source-level finding AWX-001.** The CMS baseline grants table-wide public-role SELECT on `site_settings` and allows all rows. The live-meetings migration adds provider secret columns while the dashboard reads and writes them. The normal branding query selects a limited list, but the SQL grant governs effective access. This is a verified repository policy conflict. Deployment, populated values and actual access history remain unverified. Review deployed privilege metadata and rotate credentials if exposure cannot be ruled out. [Supabase RLS guidance](https://supabase.com/docs/guides/database/postgres/row-level-security)

| Control | Evidence and boundary |
|---|---|
| Auth and tenant isolation | `lms-api/index.ts:63–87,143–171` resolves the actor and organization scope. The instructor RPC migration locks and scopes the write. Cross-role and cross-organization runtime coverage remains open. |
| Exposed tables and RPCs | `20261105185619_crm_workspace.sql:118–144,190–209` and `202608280002_lms_transactions.sql:1135–1148` show explicit grants and checked roles on sampled paths. Effective live ACLs and Storage rules remain unverified. |
| Secrets and client configuration | `.gitignore:7–11` excludes most dotenv files and permits the production frontend env file. The frontend SDK requires a publishable key. The SQL design flaw above needs separation and inventory-based verification. |
| Injection and request handling | Shared LMS HTTP handling uses defined CORS origins and typed parsing. CMS style tests cover rejection of unsafe CSS/text. Broader upload, XSS, SQL injection, CSRF, SSRF and session testing were outside the executed suite. |
| Dependency gate | Lockfile scan found three high-severity entries attributable to one development tooling chain (AWX-006). Hosted runtime reachability remains unverified. [Advisory](https://github.com/advisories/GHSA-37g9-w4hg-h9qr) |

Security coverage used source inspection and advisory metadata. It did not include secret retrieval, attack execution, production access tests, full-history secret scanning, or independent Django/Edge dependency advisory scans. Classification follows [OWASP Top 10](https://top10.owasp.org/).
