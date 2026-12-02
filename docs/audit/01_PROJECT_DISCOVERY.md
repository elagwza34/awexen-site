# Project discovery

Awexen combines a bilingual agency site, lead intake, sales CRM, project pricing and offers, content publishing, support chat, and an LMS. PMS is represented by a marketing route in this repository. A standalone PMS product is outside this repository boundary.

| Tracked area | Files at baseline | Purpose |
|---|---:|---|
| frontend | 222 | React SPA, public assets, operations scripts, unit and browser tests |
| backend | 115 | Retained Django implementation, SQL baselines and tests |
| supabase | 64 | 39 migrations, 9 Edge entrypoints, shared code, 5 SQL fixtures |
| docs | 44 | Deployment, permissions, data dictionary, architecture, prior reviews |
| .github | 4 | CI, deployment, rollback, uptime |
| Root | 6 | README, ignore rules, env template, Compose, lockfile, diagnostic PHP |

Baseline was commit `8c88200` on `production-hardening-final`, tracking `origin/production-hardening-final`. Local branches were `main`, `deploy-awexen-8c88200`, and the active branch. Pre-existing work included one modified deployment document and one untracked calculator security report. Both were treated as historical or working evidence. Sibling `tmp` lies outside the Git repository.

- Locked frontend versions include React 19.2.6, React Router 7.18.5, Vite 7.3.8, Tailwind 4.1.17, TypeScript 5.9.3, Supabase JS 2.112.3, TanStack Query 5.102.3, Vitest 5.1.2 and Playwright 1.65.1. Legacy Django 5.2.5, DRF 3.16.1, Celery 5.5.3, PostgreSQL and Redis remain in the retained tree. CI uses Node 22, Deno 2.x and PostgreSQL 17. Production PostgreSQL version remains unverified.
- `frontend/index.html` starts `frontend/src/main.tsx`. `frontend/src/App.tsx:290–332` maps agency and portfolio pages, blog and jobs, public intake, calculator, catalog, checkout, login, student and instructor areas, administration, offers, legal, export, chat and recovery routes. `backend/manage.py`, `backend/awexen_api/wsgi.py` and `backend/awexen_api/urls.py:5` are retained Django entrypoints.
- Nine Edge entrypoints are `lms-api`, `lms-public`, `project-calculator`, `ask-awexen`, `ai-chat-test`, `extract-knowledge-pdf`, `form-notify`, `support-push` and `client-events`. Browser-direct Supabase operations also exist.
- PostgreSQL uses `public`, `private`, `global`, Supabase Auth/Storage and extension namespaces. Major data groups include CMS and marketing, LMS identity/membership/enrollment and commerce, CRM, offers, calculator, support, and telemetry.
- Supabase Auth provides browser sessions. App roles include owner, admin, editor, support and HR. LMS includes student, instructor, organization roles and platform super admin. Source authorities are `frontend/src/lib/roleRouting.ts`, `docs/permission-matrix.md` and `supabase/functions/lms-api/index.ts:63–87,143–171`.
- Integrations include Hostinger static hosting and mail, Supabase Edge/Auth/Data/Storage, OpenRouter, Zoom, push and analytics. Google Meet has a UI option and a stub. `frontend/.env.example`, `frontend/.env.production`, `supabase/config.toml`, the deployment docs, and workflow variable references define environment boundaries. Variable values were excluded from this report.
- `README.md` identifies Supabase/Hostinger as the active topology. Compose, Django settings, OpenAPI and Django tests describe the retained stack. Unit tests, Playwright, Deno and SQL fixtures cover selected behavior. See [testing](11_TESTING_REPORT.md).
