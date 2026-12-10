begin read only;
select current_database(), current_setting('server_version');
select to_regnamespace('private'), to_regclass('public.clients'),
  to_regclass('public.crm_deals'), to_regclass('public.crm_tasks'),
  to_regclass('public.crm_payments'), to_regclass('public.contact_messages'),
  to_regclass('public.quote_requests'), to_regclass('private.awexen_permissions');
select to_regprocedure('public.awexen_staff_session_active()'),
  to_regprocedure('public.awexen_has_permission(text,text)'),
  to_regprocedure('public.has_awexen_role(text[])');
select version,name from supabase_migrations.schema_migrations order by version desc limit 30;
select table_name,column_name,data_type from information_schema.columns
where table_schema='public' and table_name in ('clients','crm_deals','contact_messages','quote_requests')
order by table_name,ordinal_position;
select tablename,policyname,cmd,roles from pg_policies
where schemaname='public' and tablename in ('clients','crm_deals','contact_messages','quote_requests');
select to_regclass('private.meta_webhook_events') as existing_intake,
  to_regclass('private.meta_conversion_outbox') as existing_capi,
  to_regclass('public.crm_lead_profiles') as existing_scoring,
  to_regclass('private.meta_sync_jobs') as existing_sync;
select count(*) as existing_clients from public.clients;
select count(*) as existing_deals from public.crm_deals;
rollback;
