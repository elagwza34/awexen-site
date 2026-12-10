begin read only;
select c.relname, c.relrowsecurity from pg_class c
join pg_namespace n on n.oid=c.relnamespace
where n.nspname='private' and c.relname in ('meta_lead_forms','meta_webhook_events','meta_lead_attribution');
select p.oid::regprocedure as rpc,
  has_function_privilege('service_role',p.oid,'execute') as worker,
  has_function_privilege('authenticated',p.oid,'execute') as staff,
  has_function_privilege('anon',p.oid,'execute') as visitor
from pg_proc p join pg_namespace n on n.oid=p.pronamespace
where n.nspname='public' and p.proname in ('awexen_meta_enqueue','awexen_meta_claim','awexen_meta_finish');
select count(*) as existing_clients from public.clients;
rollback;
