begin read only;
select n.nspname,c.relname,c.relrowsecurity
from pg_class c join pg_namespace n on n.oid=c.relnamespace
where c.relkind='r' and (n.nspname='private' and
  (c.relname like 'meta_%' or c.relname like 'crm_notification%')
  or n.nspname='public' and c.relname in ('clients','crm_deals','crm_tasks','crm_lead_profiles'))
order by n.nspname,c.relname;
select p.oid::regprocedure as rpc,
  has_function_privilege('service_role',p.oid,'execute') as worker,
  has_function_privilege('authenticated',p.oid,'execute') as staff,
  has_function_privilege('anon',p.oid,'execute') as visitor
from pg_proc p join pg_namespace n on n.oid=p.pronamespace
where n.nspname='public' and (p.proname like 'awexen_meta_%' or p.proname like 'awexen_crm_%'
  or p.proname='awexen_submit_meta_website_lead')
order by (p.oid::regprocedure)::text;
select module,action from private.awexen_permissions where module='clients' order by action;
select reconciliation_enabled,insights_enabled from private.meta_sync_settings;
select website_enabled,crm_enabled from private.meta_conversion_settings;
select count(*) as existing_clients from public.clients;
select count(*) as existing_deals from public.crm_deals;
rollback;
