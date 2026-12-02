begin;
insert into auth.users values ('00000000-0000-4000-8000-000000000116','{}');
insert into public.profiles(user_id,role,is_active) values ('00000000-0000-4000-8000-000000000116','viewer',true);
insert into auth.sessions(id,user_id,created_at) values
 ('00000000-0000-4000-8000-000000000117','00000000-0000-4000-8000-000000000116',clock_timestamp());
insert into public.contact_messages(id,name,email,status) values (116,'Fixture lead','fixture@example.invalid','new');
insert into public.clients(id,name) values ('00000000-0000-4000-8000-000000000118','Fixture client');
insert into public.crm_deals(id,client_id,title) values('00000000-0000-4000-8000-000000000119','00000000-0000-4000-8000-000000000118','Fixture deal');
insert into public.crm_invoices(id,client_id,deal_id,due_on,items) values
 ('00000000-0000-4000-8000-000000000120','00000000-0000-4000-8000-000000000118','00000000-0000-4000-8000-000000000119',current_date,'[{"description":"Fixture","quantity":1,"unit_price":20}]');
insert into private.awexen_employee_permissions values
 ('00000000-0000-4000-8000-000000000116','clients','view',true),
 ('00000000-0000-4000-8000-000000000116','clients','view_sensitive',true),
 ('00000000-0000-4000-8000-000000000116','clients','view_financial',true),
 ('00000000-0000-4000-8000-000000000116','clients','create',true);
set local role authenticated;
set local fixture.uid = '00000000-0000-4000-8000-000000000116';
set local fixture.jwt = '{"session_id":"00000000-0000-4000-8000-000000000117"}';
do $$ begin
 begin
   perform public.awexen_crm_print_invoice('00000000-0000-4000-8000-000000000120');
   raise exception 'Finance read must not grant export';
 exception when insufficient_privilege then null;
 end;
 begin
   insert into public.clients(name,origin_table,origin_id) values ('Converted','contact_messages','116');
   raise exception 'Client create must not grant access to intake sources';
 exception when insufficient_privilege then null;
 end;
end $$;
reset role;
insert into private.awexen_employee_permissions values
 ('00000000-0000-4000-8000-000000000116','clients','export',true),
 ('00000000-0000-4000-8000-000000000116','messages','view',true),
 ('00000000-0000-4000-8000-000000000116','messages','view_sensitive',true);
set local role authenticated;
do $$ begin
 if public.awexen_crm_print_invoice('00000000-0000-4000-8000-000000000120')->'invoice'->>'id' is distinct from
  '00000000-0000-4000-8000-000000000120' then raise exception 'Expected authorized invoice'; end if;
 insert into public.clients(name,origin_table,origin_id) values ('Converted','contact_messages','116');
end $$;
rollback;
