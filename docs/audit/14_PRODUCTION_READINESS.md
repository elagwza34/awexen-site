# Production readiness

**Release decision: NOT PRODUCTION READY.**

- AWX-001 requires a deployed privilege check and a private credential boundary. The checked-in SQL is unsafe for any environment where it is applied unchanged with configured provider credentials.
- AWX-006 independently fails the required high-severity package gate. AWX-008 leaves a frontend promotion path outside the documented CI release control. AWX-010 records a migration history discrepancy requiring reconciliation.
- `.github/workflows/deploy.yml:57–58,74–103,168–195` checks CI before normal backend deploy and verifies contracts after deployment. `deploy.yml:319–351` separately reviews the pending migration plan. `rollback.yml` defines frontend recovery and `uptime.yml` defines scheduled health checks.
- `frontend/public/.htaccess:5–13,27–49` defines SPA and cache behavior. Hostinger runtime headers, certificate and cache invalidation were not independently checked.
- Local build evidence uses an isolated checkout copy and disabled backend configuration. It establishes buildability and fixture coverage. A published artifact, production secrets, paid integrations, traffic capacity, restoration, real access controls and monitored deployment rollback remain open.
- No standalone installer or licensing flow was identified in the active web app. PMS licensing is outside this repository evidence.
