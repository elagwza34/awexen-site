begin;
insert into auth.users values ('00000000-0000-4000-8000-000000000116','{}');
insert into public.profiles(user_id,role,is_active) values ('00000000-0000-4000-8000-000000000116','admin',true);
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
 ('00000000-0000-4000-8000-000000000116','clients','view_financial',false),
 ('00000000-0000-4000-8000-000000000116','clients','create',true),
 ('00000000-0000-4000-8000-000000000116','clients','edit',false),
 ('00000000-0000-4000-8000-000000000116','clients','delete',false),
 ('00000000-0000-4000-8000-000000000116','clients','manage',false),
 ('00000000-0000-4000-8000-000000000116','clients','export',false),
 ('00000000-0000-4000-8000-000000000116','messages','view_sensitive',false);
set local role authenticated;
set local fixture.uid = '00000000-0000-4000-8000-000000000116';
set local fixture.jwt = '{"session_id":"00000000-0000-4000-8000-000000000117"}';
do $$ begin
 if exists (select from public.crm_invoices) then
   raise exception 'Financial deny did not override the administrator grant';
 end if;
 update public.clients set name='Unauthorized edit' where id='00000000-0000-4000-8000-000000000118';
 if found then raise exception 'Edit deny did not override the administrator grant'; end if;
end $$;
reset role;
delete from private.awexen_employee_permissions where employee_id='00000000-0000-4000-8000-000000000116'
  and module='clients' and action in ('view_financial','edit');
set local role authenticated;
do $$ begin
 if not exists (select from public.crm_invoices where id='00000000-0000-4000-8000-000000000120') then
   raise exception 'Expected inherited financial visibility';
 end if;
 update public.clients set name='Authorized edit' where id='00000000-0000-4000-8000-000000000118';
 if not found then raise exception 'Expected inherited edit'; end if;
 update public.crm_invoices set notes='Unauthorized invoice edit' where id='00000000-0000-4000-8000-000000000120';
 if found then raise exception 'Finance edit without manage succeeded'; end if;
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
delete from private.awexen_employee_permissions where employee_id='00000000-0000-4000-8000-000000000116'
  and ((module='clients' and action in ('export','manage')) or (module='messages' and action='view_sensitive'));
set local role authenticated;
do $$ begin
 if public.awexen_crm_print_invoice('00000000-0000-4000-8000-000000000120')->'invoice'->>'id' is distinct from
  '00000000-0000-4000-8000-000000000120' then raise exception 'Expected authorized invoice'; end if;
 insert into public.clients(name,origin_table,origin_id) values ('Converted','contact_messages','116');
 update public.crm_invoices set notes='Authorized invoice edit', status='issued'
   where id='00000000-0000-4000-8000-000000000120';
 if not found then raise exception 'Expected inherited invoice manage'; end if;
 insert into public.crm_payments(id,client_id,deal_id,invoice_id,amount) values
   ('00000000-0000-4000-8000-000000000121','00000000-0000-4000-8000-000000000118',
    '00000000-0000-4000-8000-000000000119','00000000-0000-4000-8000-000000000120',10);
 delete from public.crm_payments where id='00000000-0000-4000-8000-000000000121';
 if found then raise exception 'Delete deny did not override inherited invoice payment access'; end if;
end $$;
reset role;
delete from private.awexen_employee_permissions where employee_id='00000000-0000-4000-8000-000000000116'
 and module='clients' and action='delete';
set local role authenticated;
do $$ begin
 delete from public.crm_payments where id='00000000-0000-4000-8000-000000000121';
 if not found then raise exception 'Expected inherited payment deletion'; end if;
end $$;
rollback;
