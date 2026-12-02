# Security audit

## Hostinger dependency findings

The Hostinger connector reported six React Router advisories against the last scanned `awexen.com` build. That build used `react-router@7.18.2`, installed by `react-router-dom@7.18.2`. The repository's independent npm audit reported no findings at the time, so the Hostinger advisories and patched versions were checked separately.

| Advisory | Issue | Hostinger patched version |
| --- | --- | --- |
| GHSA-2rq8-3rm6-2w8f | Server-side route discovery denial of service | 7.18.5 |
| GHSA-qhgm-jj2j-75wj | Prototype pollution in framework deserialization | 7.18.5 |
| GHSA-mjj8-rxh9-q8f5 | Cross-site scripting in unstable RSC redirects | 7.18.4 |
| GHSA-x8j4-g9rr-8j87 | Route matching denial of service | 7.18.3 |
| GHSA-8wpx-2pj4-ggvx | CSRF bypass in server-side actions | 7.18.3 |
| GHSA-7m2v-44vx-v55w | Open redirect in loaders and actions | 7.18.3 |

The patch pins `react-router-dom` to 7.18.5. The lockfile resolves `react-router` to 7.18.5. Installed dependency verification and the post-patch npm audit passed. The Offers, Calculator, and CRM regression scripts passed.

After explicit approval, dependency-only commit `0786808` triggered Hostinger Git deployment. Hostinger marked build `01a21a1e-8838-73cf-a75f-b229e0b467e4` complete. The production version endpoint returned `0786808`, and the Hostinger vulnerability API returned an empty list for `awexen.com`. GitHub Actions created no runs for this commit, so its database and Edge Function deployment jobs did not run.

The calculator's broader authentication, API and database pre-production review remains open.
