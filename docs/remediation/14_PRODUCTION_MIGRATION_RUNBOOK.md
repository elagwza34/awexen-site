# Production migration runbook — approval required

This is an execution package for review. Batch C executed catalog reads only. The operator must obtain a separate production approval for each schema or ledger operation below.

## Gate 1 — Freeze and identify

1. Pause broad migration automation and confirm the intended project, PostgreSQL version, schema owner, exact source commit and operator. Preserve the ledger snapshot and reviewed file hashes. Compare deployment state and expected compatible frontend/Edge artifacts. Take and verify backup as defined in [rollback](15_DATABASE_ROLLBACK_PLAN.md).
2. Run read-only preflight with an audited catalog-capable role. Record sanitized rows. Halt if missing table prerequisites, ledger movement, new exposed views/functions, unexpected effective memberships/grants, or changed production metadata.

```sql
begin read only;
select current_setting('server_version');
select version,name,cardinality(statements) as statement_count
from supabase_migrations.schema_migrations order by version;
select to_regclass('public.site_settings') as settings,
       to_regclass('public.courses_lesson') as lesson,
       to_regclass('public.courses_livemeeting') as live_meeting;
select c.relname,c.relrowsecurity,r.rolname,
       has_table_privilege(r.oid,c.oid,'SELECT') as table_read
from pg_class c cross join pg_roles r
where c.relnamespace='public'::regnamespace
  and c.relname in ('site_settings','courses_livemeeting')
  and r.rolname in ('anon','authenticated','service_role');
select table_name,column_name,data_type,is_nullable
from information_schema.columns
where table_schema='public'
  and table_name in ('site_settings','courses_livemeeting','courses_course');
select tablename,policyname,roles,cmd
from pg_policies where schemaname='public'
  and tablename in ('site_settings','courses_livemeeting');
select distinct n.nspname,c.relname,c.relkind
from pg_depend d join pg_rewrite rw on rw.oid=d.objid
join pg_class c on c.oid=rw.ev_class join pg_namespace n on n.oid=c.relnamespace
where d.classid='pg_rewrite'::regclass
  and d.refobjid in (to_regclass('public.site_settings'),to_regclass('public.courses_livemeeting'))
  and c.relkind in ('v','m');
select n.nspname,p.proname,p.prosecdef,
       has_function_privilege('anon',p.oid,'EXECUTE') as anon_execute,
       has_function_privilege('authenticated',p.oid,'EXECUTE') as authenticated_execute
from pg_proc p join pg_namespace n on n.oid=p.pronamespace
where p.prokind in ('f','p')
  and n.nspname in ('public','private','global')
  and p.prosrc ~* 'site_settings|courses_livemeeting';
commit;
```

Review underlying routine and nested view contracts on an isolated, secret-free clone. Verify the settings allowlist, lesson FK target and legacy branding/admin behavior. Compare function and policy fingerprints. Record settings singleton and reference-integrity booleans with no record values or secret outputs.

## Gate 2 — Stage the exact changes

- Restore a disposable Supabase-compatible environment with platform Auth, Storage, extensions, the retained Django/CMS baseline and synthetic rows. Compare migrations-only and legacy-upgrade candidates. Rehearse schema dependencies, auth/data API roles, and failure atomicity. Existing PostgreSQL fixtures prove the focused Batch A sequence only.
- Reconcile order from the [matrix](12_MIGRATION_RECONCILIATION_MATRIX.csv). Treat only the secure revised `202611120002_live_meetings_and_integrations.sql` and `202612020001_meeting_credential_boundary.sql` as currently staged SQL candidates. They already contain the meeting DDL, replay-safe ACL work and role guards. Apply them in that order for a clean legacy baseline where the meeting object is absent. Where the historical meeting migration already ran, apply the forward file only. Rehearse with the compatible Batch A frontend and Edge artifact.
- Draft separate forward files for payment proofs and course counters/catalog only after dependency and compatibility proof. The observed production routine and bucket drift justify preparing those deltas, with separate review. Reuse reviewed SQL from `202609270001` and `202611120003` only after comparing their prerequisites and intervening changes. Do not put unresolved data seed or rewrite migrations on any apply list.

## Gate 3 — Separate schema operations from ledger operations

**Schema track.** On the isolated clone, run the two approved SQL files using `psql -X --single-transaction -v ON_ERROR_STOP=1 -f <reviewed-meeting-file> -f <reviewed-boundary-file>`. Use the one-file variant for a verified legacy upgrade. Validate command exit, state and audit metadata. Once approved for production, use the supported migration runner with only the exact reviewed files visible for promotion and an auditable version record. First run `supabase migration list --linked`, then `supabase db push --linked --include-all --dry-run` in the controlled candidate checkout, and pass that output to `frontend/scripts/verify-migration-plan.mjs` with the reviewed list as documented in the workflow. Stop if the runner cannot scope the exact list, or if production pending state includes another file. Normal promotion uses the protected reviewed migration workflow once it can produce that exact plan. A broad production apply is blocked today.

**Ledger track.** Preserve existing alias entries, including the combined instructor/telemetry entry. Normalize metadata, compare effects, and restore a historical same-version file only from independently authenticated provenance. Prepare an exact per-ID ledger-only change proposal only when full equivalence is proven. Record previous and proposed ledger snapshots and prove the operation changes zero application objects. There is no approved production repair command or ID list. Keep ledger work and DDL in separate windows and verify each independently.

## Gate 4 — Validate and stop on drift

```sql
begin read only;
select count(*) = 1 as settings_singleton
from public.site_settings where id=1;
select not exists (
  select 1 from public.courses_livemeeting m
  left join public.courses_lesson l on l.id=m.lesson_id where l.id is null
) as no_orphan_meetings;
select not exists (
  select 1 from public.courses_livemeeting group by lesson_id having count(*)>1
) as unique_meeting_per_lesson;
select a.attname,r.rolname,
       has_column_privilege(r.oid,c.oid,a.attnum,'SELECT') as readable
from pg_class c join pg_attribute a on a.attrelid=c.oid cross join pg_roles r
where c.relnamespace='public'::regnamespace
  and c.relname in ('site_settings','courses_livemeeting')
  and a.attnum>0 and not a.attisdropped
  and (c.relname='courses_livemeeting' or a.attname in
    ('name','whatsapp','zoom_api_key','zoom_api_secret','zoom_account_id','google_meet_credentials','google_calendar_api_key'))
  and r.rolname in ('anon','authenticated','service_role')
order by c.relname,a.attname,r.rolname;
select version,name from supabase_migrations.schema_migrations order by version;
commit;
```

Run only after relation existence checks pass. Require restrictive RLS, zero browser grants on raw meetings or retired credentials, correct singleton and link integrity, and authorized backend on staging plus compatible data API smoke. Keep releases paused on unexpected drift, lock timeout, degraded branding/access, provider regression or unverifiable backup. No grandfathering of unsafe grants.

[Supabase CLI migration reference](https://supabase.com/docs/reference/cli/supabase-db-push)
