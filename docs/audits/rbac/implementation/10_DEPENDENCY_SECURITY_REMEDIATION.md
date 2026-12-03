# Pre-release dependency security remediation

## Security gate

The dependency gate passed locally against the resolved artifacts. There were zero unresolved applicable findings in the scans below. Hosted verification remains open and verified production readiness stays at 31/100.

Baseline checkpoint `5fc7002`. Dependency and regression changes are checkpointed in `fa9d8a2`, followed by this evidence report.

| Audit | Before | After |
| --- | --- | --- |
| Edge runtime, all eight entries | 22 Nodemailer advisories, 5 high, 16 moderate, 1 low | 0 across 28 packages |
| Python installed-environment inventory | 96 vulnerability entries across five packages, 57 unique advisories after grouping by CVE or GHSA | 0 across 41 runtime packages and 47 test-environment packages, with zero skipped |
| Frontend npm | 0 | 0 after clean lockfile install |
| Repository root npm | 0 | 0. The root lock contains no packages and has no manifest or installable project. |

The 39 surplus Python rows are duplicate scanner entries. Alias IDs for the same CVE or GHSA are grouped below. No audit exclusions or severity suppressions were used. The Python audits consumed a complete installed inventory for each environment, including transitives.

## Dependency decisions

| Direct dependency | Before → after | Use and compatibility |
| --- | --- | --- |
| Nodemailer | 6.10.1 → 10.6.2 | Runtime SMTP client for form notifications. No dependency in the other Edge entry points and no Nodemailer transitives. This upgrade crosses major versions because fixes reach the 10.x series. A clean Deno 2.9.6 cache and type check passed, and a loopback SMTP fixture exercised the existing transport interface. |
| Django | 5.2.5 → 5.2.20 | Runtime routing, request/upload handling, ORM and middleware. Remains on the 5.2 LTS line. [Django 5.2.20 security release](https://www.djangoproject.com/weblog/2026/dec/02/security-releases/) |
| Django REST Framework | 3.16.1 → 3.18.3 | Runtime authenticated account endpoint and schema integration. 3.18.3 includes security fixes from 3.18.2 and restores compatibility for an unintended API change. [DRF release notes](https://www.django-rest-framework.org/community/release-notes/) |
| PyJWT with crypto extra | 2.10.1 → 2.15.1 | Runtime Supabase JWT and JWKS verification. Retains algorithm, issuer and audience checks. Synthetic HS256, ES256 and RS256 flows passed. [Maintainer security advisories](https://github.com/jpadilla/pyjwt/security/advisories) |
| python-dotenv | 1.1.1 → 1.2.4 | Runtime environment loading. AWEXEN uses `load_dotenv`; it has no path calling the vulnerable config rewrite functions. [Maintainer advisory](https://github.com/theskumar/python-dotenv/security/advisories/GHSA-mf9w-mj56-hr94) |
| pytest | 8.4.1 → 9.2.0 | Test-only. The reported temporary-directory issue is fixed from 9.0.3. Existing pytest-django 4.11.1 passed with the new version. [pytest changelog](https://docs.pytest.org/en/stable/changelog.html) |

Removed pytest and pytest-django from the runtime image. Both remain in the development requirements. No non-LMS runtime dependency was dropped. Celery and Redis remain configured for the backend and cache. DRF, Django filters, schema generation, PostgreSQL drivers and PDF parsing still serve active backend functions.

The Edge lock resolves four direct packages and 28 packages total. Comparing it to the baseline lock changed only Nodemailer. The upstream npm metadata declares Node 20 or later for the selected release; the existing APIs worked through Deno's npm compatibility layer. Hosted Edge compatibility still requires staging. Version 10.6.3 was newer than Deno's default dependency-age policy allowed during the run. 10.6.2 already cleared the audited graph with the policy intact. [Nodemailer releases](https://github.com/nodemailer/nodemailer/releases)

Python runtime and development hash locks target Python 3.13, matching Docker. Install the runtime with `pip install --require-hashes -r requirements.lock` and tests with `pip install --require-hashes -r requirements-dev.lock` from `backend/`. Both installed in new Python 3.13.18 environments and passed dependency consistency checks. A Linux x86-64 binary-only dry run resolved all runtime packages. Docker was unavailable locally, so the Linux image build remains a staging step.

## Regression evidence

- 30 PostgreSQL suites passed on the disposable cluster. All 101 database registry keys matched the tracker across 22 sections. Delegation, owner protection, role overrides, concurrent scope revocation, session revocation, CRM and finance checks passed. No RBAC or migration code changed.
- 38 frontend unit tests, CRM regression, and 123 public browser tests across Chromium, Firefox and WebKit passed. The browser suite disables hosted Supabase and covers retired LMS routes. TypeScript and the production build passed.
- 13 Django tests passed, including valid asymmetric JWTs and wrong-audience denial. 13 Deno tests, Deno lint and type checks for all eight Edge entry points passed. The form-notify test sent synthetic content over loopback SMTP and verified API fallback and rejection of an incorrect trigger secret. Employee invitation and password recovery tests use synthetic Auth transport and remain separate from Nodemailer.
- A fresh Deno cache resolved and checked all eight entry points using the frozen Edge lock. Frontend npm installed from its unchanged lockfile. The root audit has no package graph.

## Staging and rollback

In the isolated staging project, package the exact Edge and Python locks and verify hosted Deno resolution. Test SMTP STARTTLS on 587 and implicit TLS on 465 if both are configured, as well as credential failures, fallback delivery and recipient routing through a disposable mailbox. Verify the separate hosted Auth invitation, recovery, token refresh and required Storage and push workflows. Build the production Linux image from its hashed lock, repeat scans against the release artifacts and complete the [closure runbook](09_ENFORCEMENT_CLOSURE_RUNBOOK.md) gates before seeking release approval.

Keep the last verified artifacts, manifests and locks. If compatibility fails, stop promotion, restore matching approved artifacts and re-run the security gate. Exercise the older vulnerable pins only in an isolated diagnostic environment. No database migration rollback is required for this change.

## Per-advisory classification

Exposure below is based on the repository call paths. Where configurations matter, the applicable hosted settings still need verification. A remediated row means the affected dependency version was replaced and the corresponding post-upgrade dependency scan passed. Repeated entries and aliases do not require distinct fixes.

### Edge baseline (Nodemailer 6.10.1)

All 22 rows are remediated by 10.6.2. The recipient list is limited to five configured strings, with sender and SMTP host drawn from trusted configuration. The only visitor-derived inputs to mail composition are bounded plain text and subject; the handler does not accept raw messages, attachment descriptors, or recipient objects.

| Advisory | Severity | Affected range | AWEXEN exposure |
| --- | --- | --- | --- |
| [GHSA-268h-hp4c-crq3](https://github.com/advisories/GHSA-268h-hp4c-crq3) | moderate | `<=8.0.8` | List headers absent |
| [GHSA-2x7j-588g-ccc2](https://github.com/advisories/GHSA-2x7j-588g-ccc2) | high | `<9.1.0` | Recipient parsing in use for configured addresses; public forms cannot choose recipients |
| [GHSA-39m8-27wv-hr27](https://github.com/advisories/GHSA-39m8-27wv-hr27) | moderate | `>=3.0.0 <=10.0.9` | No DKIM signer configured by this Edge handler |
| [GHSA-4ffr-jq9g-5ffx](https://github.com/advisories/GHSA-4ffr-jq9g-5ffx) | moderate | `>=3.0.0 <=10.0.12` | SMTP transport in use; reachability depends on relay replies or TLS settings |
| [GHSA-4g23-2xm8-66gc](https://github.com/advisories/GHSA-4g23-2xm8-66gc) | moderate | `>=3.0.0 <=10.0.9` | SMTP transport in use; reachability depends on relay replies or TLS settings |
| [GHSA-6vj9-mwq6-2f5v](https://github.com/advisories/GHSA-6vj9-mwq6-2f5v) | moderate | `>=5.0.0 <10.0.2` | SMTP transport in use; reachability depends on relay replies or TLS settings |
| [GHSA-85x2-q946-cp5h](https://github.com/advisories/GHSA-85x2-q946-cp5h) | moderate | `>=3.0.0 <10.1.4` | Recipient parsing in use for configured addresses; public forms cannot choose recipients |
| [GHSA-8c8m-p3m8-cjg8](https://github.com/advisories/GHSA-8c8m-p3m8-cjg8) | moderate | `>=3.0.0 <10.1.4` | Recipient parsing in use for configured addresses; public forms cannot choose recipients |
| [GHSA-8m3c-c648-2xjj](https://github.com/advisories/GHSA-8m3c-c648-2xjj) | moderate | `<=9.1.0` | Legacy content resolver absent |
| [GHSA-8vvx-rff5-p5rq](https://github.com/advisories/GHSA-8vvx-rff5-p5rq) | moderate | `<10.0.2` | Nested recipient objects absent |
| [GHSA-c7w3-x93f-qmm8](https://github.com/advisories/GHSA-c7w3-x93f-qmm8) | low | `<8.0.4` | No caller-supplied envelope size |
| [GHSA-cc9r-2j5m-2m83](https://github.com/advisories/GHSA-cc9r-2j5m-2m83) | moderate | `>=6.9.16 <9.1.0` | Recipient parsing in use for configured addresses; public forms cannot choose recipients |
| [GHSA-g73g-hqqh-jr95](https://github.com/advisories/GHSA-g73g-hqqh-jr95) | moderate | `>=3.0.0 <=10.0.12` | Recipient parsing in use for configured addresses; public forms cannot choose recipients |
| [GHSA-m943-m63m-w62w](https://github.com/advisories/GHSA-m943-m63m-w62w) | moderate | `>=3.0.0 <10.1.4` | Recipient parsing in use for configured addresses; public forms cannot choose recipients |
| [GHSA-mm7p-fcc7-pg87](https://github.com/advisories/GHSA-mm7p-fcc7-pg87) | moderate | `<7.0.7` | Recipient parsing in use for configured addresses; public forms cannot choose recipients |
| [GHSA-p6gq-j5cr-w38f](https://github.com/advisories/GHSA-p6gq-j5cr-w38f) | high | `<=9.0.0` | Raw MIME input absent |
| [GHSA-r7g4-qg5f-qqm2](https://github.com/advisories/GHSA-r7g4-qg5f-qqm2) | high | `<=8.0.7` | SMTP password authentication only |
| [GHSA-rcmh-qjqh-p98v](https://github.com/advisories/GHSA-rcmh-qjqh-p98v) | high | `>=3.0.0 <=7.0.10` | Recipient parsing in use for configured addresses; public forms cannot choose recipients |
| [GHSA-v53p-9fqp-m79j](https://github.com/advisories/GHSA-v53p-9fqp-m79j) | high | `<=10.0.5` | Recipient parsing in use for configured addresses; public forms cannot choose recipients |
| [GHSA-vvjj-xcjg-gr5g](https://github.com/advisories/GHSA-vvjj-xcjg-gr5g) | moderate | `<=8.0.4` | Caller cannot set SMTP greeting name |
| [GHSA-wmmp-3585-3rmp](https://github.com/advisories/GHSA-wmmp-3585-3rmp) | moderate | `<9.1.0` | Recipient parsing in use for configured addresses; public forms cannot choose recipients |
| [GHSA-wqvq-jvpq-h66f](https://github.com/advisories/GHSA-wqvq-jvpq-h66f) | moderate | `<=8.0.8` | JSON transport absent |

### Python baseline

Each affected package was a direct requirement. All rows are runtime except pytest. The fix column lists an upstream fixed version on the selected line where available; the installed versions are in the change table above.

| Package and old version | Advisory | Severity | Entries | Fixed from | AWEXEN exposure | Decision |
| --- | --- | --- | ---: | --- | --- | --- |
| django 5.2.5 | CVE-2025-13372 / [GHSA-rqw2-ghq9-44m7](https://github.com/advisories/GHSA-rqw2-ghq9-44m7) | moderate | 2 | 5.2.9 | Caller-controlled ORM aliases absent | Remediated |
| django 5.2.5 | CVE-2025-13473 / [GHSA-2mcm-79hx-8fxw](https://github.com/advisories/GHSA-2mcm-79hx-8fxw) | low | 2 | 5.2.11 | Gunicorn WSGI image uses no mod_wsgi login | Remediated |
| django 5.2.5 | CVE-2025-14550 / [GHSA-33mw-q7rj-mjwj](https://github.com/advisories/GHSA-33mw-q7rj-mjwj) | low | 2 | 5.2.11 | ASGI request handling outside default Gunicorn WSGI path | Remediated |
| django 5.2.5 | CVE-2025-57833 / [GHSA-6w2r-r2m5-xq5w](https://github.com/advisories/GHSA-6w2r-r2m5-xq5w) | high | 2 | 5.2.6 | Caller-controlled ORM aliases absent | Remediated |
| django 5.2.5 | CVE-2025-59681 / [GHSA-hpr9-3m2g-3j9p](https://github.com/advisories/GHSA-hpr9-3m2g-3j9p) | high | 2 | 5.2.7 | Caller-controlled ORM aliases absent | Remediated |
| django 5.2.5 | CVE-2025-59682 / [GHSA-q95w-c7qg-hrff](https://github.com/advisories/GHSA-q95w-c7qg-hrff) | low | 2 | 5.2.7 | Archive-based Django project generation absent at runtime | Remediated |
| django 5.2.5 | CVE-2025-64458 / [GHSA-qw25-v68c-qjf3](https://github.com/advisories/GHSA-qw25-v68c-qjf3) | high | 2 | 5.2.8 | Windows-specific redirect behavior outside Linux image | Remediated |
| django 5.2.5 | CVE-2025-64459 / [GHSA-frmv-pr5f-9mcr](https://github.com/advisories/GHSA-frmv-pr5f-9mcr) | critical | 2 | 5.2.8 | External names are not expanded into ORM filters | Remediated |
| django 5.2.5 | CVE-2025-64460 / [GHSA-vrcr-9hj9-jcg6](https://github.com/advisories/GHSA-vrcr-9hj9-jcg6) | moderate | 2 | 5.2.9 | XML deserialization route absent | Remediated |
| django 5.2.5 | CVE-2026-1207 / [GHSA-mwm9-4648-f68q](https://github.com/advisories/GHSA-mwm9-4648-f68q) | high | 2 | 5.2.11 | No GeoDjango raster models or PostGIS lookups | Remediated |
| django 5.2.5 | CVE-2026-1285 / [GHSA-4rrr-2h4v-f3j9](https://github.com/advisories/GHSA-4rrr-2h4v-f3j9) | low | 2 | 5.2.11 | HTML truncation filters absent from app templates | Remediated |
| django 5.2.5 | CVE-2026-1287 / [GHSA-gvg8-93h5-g6qq](https://github.com/advisories/GHSA-gvg8-93h5-g6qq) | high | 2 | 5.2.11 | No caller-controlled FilteredRelation aliases | Remediated |
| django 5.2.5 | CVE-2026-1312 / [GHSA-6426-9fv3-65x8](https://github.com/advisories/GHSA-6426-9fv3-65x8) | moderate | 2 | 5.2.11 | No caller-controlled annotation aliases | Remediated |
| django 5.2.5 | CVE-2026-15307 / [GHSA-wvqv-fj8w-qmhm](https://github.com/advisories/GHSA-wvqv-fj8w-qmhm) | high | 1 | 5.2.17 | No GeoDjango spatial lookup path | Remediated |
| django 5.2.5 | CVE-2026-15830 / [GHSA-q238-5cxm-5c9h](https://github.com/advisories/GHSA-q238-5cxm-5c9h) | moderate | 2 | 5.2.17 | No GeoDjango geometry ingestion | Remediated |
| django 5.2.5 | CVE-2026-25673 / [GHSA-8p8v-wh79-9r56](https://github.com/advisories/GHSA-8p8v-wh79-9r56) | high | 2 | 5.2.12 | Windows-specific URL field behavior outside Linux image | Remediated |
| django 5.2.5 | CVE-2026-25674 / [GHSA-mjgh-79qc-68w3](https://github.com/advisories/GHSA-mjgh-79qc-68w3) | low | 2 | 5.2.12 | No file cache configured; review filesystem behavior if using alternate storage | Remediated |
| django 5.2.5 | CVE-2026-33033 / [GHSA-5mf9-h53q-7mhq](https://github.com/advisories/GHSA-5mf9-h53q-7mhq) | moderate | 2 | 5.2.13 | Multipart parser used by protected Django PDF endpoint | Remediated |
| django 5.2.5 | CVE-2026-33034 / [GHSA-933h-hp56-hf7m](https://github.com/advisories/GHSA-933h-hp56-hf7m) | high | 2 | 5.2.13 | ASGI body handling outside default Gunicorn WSGI path | Remediated |
| django 5.2.5 | CVE-2026-35192 / [GHSA-7h2m-m8vj-598h](https://github.com/advisories/GHSA-7h2m-m8vj-598h) | low | 2 | 5.2.14 | No session save-every-request or Django response-cache middleware configured | Remediated |
| django 5.2.5 | CVE-2026-35193 / [GHSA-qpc8-7fxc-cm4p](https://github.com/advisories/GHSA-qpc8-7fxc-cm4p) | low | 2 | 5.2.15 | No Django response-cache middleware configured | Remediated |
| django 5.2.5 | CVE-2026-3902 / [GHSA-mvfq-ggxm-9mc5](https://github.com/advisories/GHSA-mvfq-ggxm-9mc5) | high | 2 | 5.2.13 | ASGI request handling outside default Gunicorn WSGI path | Remediated |
| django 5.2.5 | CVE-2026-4277 / [GHSA-pwjp-ccjc-ghwg](https://github.com/advisories/GHSA-pwjp-ccjc-ghwg) | low | 2 | 5.2.13 | Django admin routes absent | Remediated |
| django 5.2.5 | CVE-2026-4292 / [GHSA-mmwr-2jhp-mc7j](https://github.com/advisories/GHSA-mmwr-2jhp-mc7j) | low | 2 | 5.2.13 | Django admin routes absent | Remediated |
| django 5.2.5 | CVE-2026-48587 / [GHSA-923m-gv2p-w5qp](https://github.com/advisories/GHSA-923m-gv2p-w5qp) | low | 2 | 5.2.15 | No Django response-cache middleware configured | Remediated |
| django 5.2.5 | CVE-2026-48588 / [GHSA-3h9f-r86x-qvjx](https://github.com/advisories/GHSA-3h9f-r86x-qvjx) | low | 2 | 5.2.16 | No Django response-cache middleware or cache_page decorators configured | Remediated |
| django 5.2.5 | CVE-2026-53877 / [GHSA-crhf-3pfg-w68w](https://github.com/advisories/GHSA-crhf-3pfg-w68w) | moderate | 2 | 5.2.16 | No GeoDjango raster ingestion | Remediated |
| django 5.2.5 | CVE-2026-53878 / [GHSA-8qcx-xf44-272x](https://github.com/advisories/GHSA-8qcx-xf44-272x) | moderate | 2 | 5.2.16 | No untrusted domain values copied into response headers through this validator | Remediated |
| django 5.2.5 | CVE-2026-5766 / [GHSA-w26r-rmm8-9c29](https://github.com/advisories/GHSA-w26r-rmm8-9c29) | moderate | 2 | 5.2.14 | ASGI upload handling outside default Gunicorn WSGI path | Remediated |
| django 5.2.5 | CVE-2026-6873 / [GHSA-h7pc-vwp9-298g](https://github.com/advisories/GHSA-h7pc-vwp9-298g) | low | 2 | 5.2.15 | No custom signed-cookie consumer in app routes | Remediated |
| django 5.2.5 | CVE-2026-6907 / [GHSA-5hrc-gvxj-w55p](https://github.com/advisories/GHSA-5hrc-gvxj-w55p) | low | 2 | 5.2.14 | No Django response-cache middleware configured | Remediated |
| django 5.2.5 | CVE-2026-7666 / [GHSA-mm6v-q8q9-pgcf](https://github.com/advisories/GHSA-mm6v-q8q9-pgcf) | low | 2 | 5.2.15 | Notification mail handled by Edge and Supabase Auth | Remediated |
| django 5.2.5 | CVE-2026-8404 / [GHSA-8cjm-8mp7-r2xf](https://github.com/advisories/GHSA-8cjm-8mp7-r2xf) | low | 2 | 5.2.15 | No Django response-cache middleware configured | Remediated |
| djangorestframework 3.16.1 | CVE-2026-114136 / [GHSA-3547-9m27-7rxg](https://github.com/advisories/GHSA-3547-9m27-7rxg) | high | 1 | 3.18.2 | No DRF JSON write endpoint in active account routes | Remediated |
| djangorestframework 3.16.1 | CVE-2026-114137 / [GHSA-xw6w-gcfp-cf8m](https://github.com/advisories/GHSA-xw6w-gcfp-cf8m) | high | 1 | 3.18.2 | DRF TokenProxy authentication and deletion absent | Remediated |
| djangorestframework 3.16.1 | CVE-2026-114138 / [GHSA-33wh-fxxf-88vv](https://github.com/advisories/GHSA-33wh-fxxf-88vv) | high | 1 | 3.18.2 | Public request headers reach DRF content negotiation | Remediated |
| djangorestframework 3.16.1 | CVE-2026-73228 / [GHSA-2m8g-3cmr-wg3w](https://github.com/advisories/GHSA-2m8g-3cmr-wg3w) | moderate | 1 | 3.17.2 | Current DRF account route is GET; Django PDF uses a separate request path | Remediated |
| djangorestframework 3.16.1 | CVE-2026-73229 / [GHSA-g47c-3xmw-q6m2](https://github.com/advisories/GHSA-g47c-3xmw-q6m2) | moderate | 1 | 3.17.2 | No AdminRenderer configured | Remediated |
| pyjwt 2.10.1 | CVE-2025-45768 / [GHSA-xpf8-484v-j9w6](https://github.com/advisories/GHSA-xpf8-484v-j9w6) | high | 1 | No fixed version listed | Signed JWT only; app does not require or request JWT encryption | Verified not applicable to AWEXEN |
| pyjwt 2.10.1 | CVE-2026-101917 / [GHSA-2gx3-rcp4-g85q](https://github.com/advisories/GHSA-2gx3-rcp4-g85q) | moderate | 1 | 2.14.0 | JWKS path accepts untrusted key identifiers | Remediated |
| pyjwt 2.10.1 | CVE-2026-101918 / [GHSA-42vr-xj54-vc7v](https://github.com/advisories/GHSA-42vr-xj54-vc7v) | moderate | 1 | 2.15.0 | JWT payload parsing on active asymmetric path | Remediated |
| pyjwt 2.10.1 | CVE-2026-102267 / [GHSA-9v7f-9g4p-ffgj](https://github.com/advisories/GHSA-9v7f-9g4p-ffgj) | high | 1 | 2.14.0 | JWKS client used; redirects depend on trusted Auth origin | Remediated |
| pyjwt 2.10.1 | CVE-2026-102268 / [GHSA-ffc3-869f-jxw9](https://github.com/advisories/GHSA-ffc3-869f-jxw9) | critical | 1 | 2.14.0 | No mixed symmetric/asymmetric algorithm list | Remediated |
| pyjwt 2.10.1 | CVE-2026-102269 / [GHSA-hxm8-2xgr-2p9m](https://github.com/advisories/GHSA-hxm8-2xgr-2p9m) | moderate | 1 | 2.14.0 | Staff revocation keys off session identity and cutoff, rather than token bytes | Remediated |
| pyjwt 2.10.1 | CVE-2026-102270 / [GHSA-jwrc-g2q2-pq5p](https://github.com/advisories/GHSA-jwrc-g2q2-pq5p) | moderate | 1 | 2.14.0 | Bearer verification passes configured key material; callers cannot set keys | Remediated |
| pyjwt 2.10.1 | CVE-2026-102271 / [GHSA-p4g4-x82p-q773](https://github.com/advisories/GHSA-p4g4-x82p-q773) | high | 1 | 2.14.0 | No public DER keys supplied as HMAC secrets | Remediated |
| pyjwt 2.10.1 | CVE-2026-102274 / [GHSA-w6j9-cwv2-h6wq](https://github.com/advisories/GHSA-w6j9-cwv2-h6wq) | moderate | 1 | 2.14.0 | A trusted JWKS issuer supplies RSA keys | Remediated |
| pyjwt 2.10.1 | CVE-2026-102275 / [GHSA-x33g-cr3x-6449](https://github.com/advisories/GHSA-x33g-cr3x-6449) | moderate | 1 | 2.15.0 | No OKP signing algorithms or private JWK ingestion | Remediated |
| pyjwt 2.10.1 | CVE-2026-32597 / [GHSA-752w-5fwx-jx9f](https://github.com/advisories/GHSA-752w-5fwx-jx9f) | high | 2 | 2.12.0 | Bearer tokens reach the JWT parser | Remediated |
| pyjwt 2.10.1 | CVE-2026-48522 / [GHSA-993g-76c3-p5m4](https://github.com/advisories/GHSA-993g-76c3-p5m4) | moderate | 1 | 2.13.0 | JWKS URL fixed to configured HTTPS project | Remediated |
| pyjwt 2.10.1 | CVE-2026-48523 / [GHSA-jq35-7prp-9v3f](https://github.com/advisories/GHSA-jq35-7prp-9v3f) | moderate | 2 | 2.12.1, 2.13.0 | AWEXEN supplies a key object and explicit algorithm list | Remediated |
| pyjwt 2.10.1 | CVE-2026-48524 / [GHSA-fhv5-28vv-h8m8](https://github.com/advisories/GHSA-fhv5-28vv-h8m8) | low | 2 | 2.13.0 | JWKS path accepts untrusted key identifiers | Remediated |
| pyjwt 2.10.1 | CVE-2026-48525 / [GHSA-w7vc-732c-9m39](https://github.com/advisories/GHSA-w7vc-732c-9m39) | moderate | 2 | 2.13.0 | Detached JWS flow absent | Remediated |
| pyjwt 2.10.1 | CVE-2026-48526 / [GHSA-xgmm-8j9v-c9wx](https://github.com/advisories/GHSA-xgmm-8j9v-c9wx) | high | 2 | 2.13.0 | Symmetric and asymmetric algorithm families are configured separately | Remediated |
| pyjwt 2.10.1 | [GHSA-pxh4-856f-4h89](https://github.com/advisories/GHSA-pxh4-856f-4h89) | high | 1 | 2.14.0 | Only ES256 and RS256 accepted in JWKS mode | Remediated |
| pytest 8.4.1 | CVE-2025-71176 / [GHSA-6w46-j5rx-g56g](https://github.com/advisories/GHSA-6w46-j5rx-g56g) | moderate | 2 | 9.0.3 | Test runner only; excluded from runtime image | Remediated |
| python-dotenv 1.1.1 | CVE-2026-28684 / [GHSA-mf9w-mj56-hr94](https://github.com/advisories/GHSA-mf9w-mj56-hr94) | moderate | 2 | 1.2.2 | Application reads environment only; vulnerable rewrite APIs unused | Remediated |

The unreviewed PyJWT encryption report identifies 2.10.1 without a supported affected range or fixed release. AWEXEN verifies signatures for bearer tokens and does not use JWT encryption. The selected release passed the unfiltered re-audit, but that scan alone is not the applicability decision.
