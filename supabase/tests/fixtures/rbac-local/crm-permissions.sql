begin;
insert into auth.users values ('00000000-0000-4000-8000-000000000091','{}');
insert into public.profiles (user_id,role,is_active) values ('00000000-0000-4000-8000-000000000091','viewer',true);
insert into auth.sessions (id,user_id,created_at) values
 ('00000000-0000-4000-8000-000000000092','00000000-0000-4000-8000-000000000091',clock_timestamp());
insert into private.awexen_employee_permissions values
 ('00000000-0000-4000-8000-000000000091','clients','view',true),
 ('00000000-0000-4000-8000-000000000091','clients','view_sensitive',true),
 ('00000000-0000-4000-8000-000000000091','clients','create',true),
 ('00000000-0000-4000-8000-000000000091','clients','edit',true);
-- Replay the legacy fixture before or after explicit CRM scope was introduced.
insert into private.awexen_employee_permissions
select '00000000-0000-4000-8000-000000000091', module, action, true
from private.awexen_permissions
where module='clients' and action in ('view_all','manage_deals');
set local role authenticated;
set local fixture.uid = '00000000-0000-4000-8000-000000000091';
set local fixture.jwt = '{"session_id":"00000000-0000-4000-8000-000000000092"}';
do $$
declare client uuid := '00000000-0000-4000-8000-000000000093';
begin
 insert into public.clients(id,name,next_follow_up) values (client,'Fixture client',current_date+3);
 if (select count(*) from public.awexen_crm_client_directory where id=client) <> 1
   or (select count(*) from public.crm_tasks where client_id=client) <> 1 then
   raise exception 'Expected authorized client and derived follow-up';
 end if;
 if has_column_privilege(current_user,'public.clients','project_value','SELECT') then
   raise exception 'Legacy finance column remains visible';
 end if;
 begin
   perform public.awexen_crm_export_clients();
   raise exception 'Client read access unexpectedly permits export';
 exception when insufficient_privilege then null;
 end;
 begin
   update public.clients set archived_at=now() where id=client;
   raise exception 'Client edit unexpectedly permits archiving';
 exception when insufficient_privilege then null;
 end;
 begin
   insert into public.crm_deals(client_id,title,value) values (client,'Fixture deal',1200);
   raise exception 'Client create unexpectedly permits financial writes';
 exception when insufficient_privilege then null;
 end;
end $$;

reset role;
insert into private.awexen_employee_permissions values
 ('00000000-0000-4000-8000-000000000091','clients','delete',true),
 ('00000000-0000-4000-8000-000000000091','clients','export',true),
 ('00000000-0000-4000-8000-000000000091','clients','view_financial',true);
set local role authenticated;
do $$
declare client uuid := '00000000-0000-4000-8000-000000000093';
begin
 update public.clients set archived_at=now() where id=client;
 if not found or (select count(*) from public.awexen_crm_export_clients() where id=client) <> 1 then
   raise exception 'Expected permitted archive and export';
 end if;
 insert into public.crm_deals(client_id,title,value) values (client,'Fixture deal',1200);
 if (select count(*) from public.awexen_crm_export_deals()) <> 1 then raise exception 'Expected financial export'; end if;
 if (select count(*) from public.crm_activities where client_id=client and kind='system') < 3 then
   raise exception 'Expected transactional audit trail';
 end if;
end $$;
rollback;
