# Reliability and recovery

- `frontend/index.html` includes a boot watchdog. `frontend/src/lib/appUpdate.ts:94–125,156–200,263–288` provides cache reset, stale-asset handling and version polling. Browser recovery checks run with local fixture configuration.
- `supabase/functions/lms-api/index.ts:1539,1554–1558,1574–1578` sends live-meeting email outside the successful transactional response path. The call sites suppress promise rejection. This is a delivery/reconciliation coverage gap. Actual sends and Edge lifetime behavior remain unverified.
- `202611260001_client_email_notifications.sql:39–79,105–115` uses queued HTTP notification and protected trigger exception paths. Monitoring and replay of failed deliveries were not demonstrated.
- `uptime.yml` schedules backend contract checks. `202611270002_telemetry_hourly_aggregates.sql` defines a separate telemetry retention mechanism. Historic docs report a change to the deployed scheduler. This audit did not independently inspect it.
- Frontend rollback is implemented in `rollback.yml`. Backend rollback is documented via the deployment workflow and historically lacked managed execution evidence. Migration rollback and RPO/RTO rely on verified operations procedures.
- `docs/deployment-supabase-hostinger.md:5–7` mentions backup/export before migration. No independent backup schedule, encryption/PITR evidence, restore exercise, or offline continuity drill was obtained. Availability and data recovery remain release-gate items.
