-- Isolated Postgres with CRM and the AWEXEN permission registry installed.
begin;

insert into auth.users (id, raw_app_meta_data) values
  ('11111111-1111-4111-8111-111111111101','{}'),
  ('11111111-1111-4111-8111-111111111102','{}'),
  ('11111111-1111-4111-8111-111111111103','{}');
insert into public.profiles (user_id, role, is_active, full_name) values
  ('11111111-1111-4111-8111-111111111101','support',true,'Scoped agent'),
  ('11111111-1111-4111-8111-111111111102','admin',true,'Sales manager'),
  ('11111111-1111-4111-8111-111111111103','support',false,'Suspended employee');
insert into auth.sessions (id, user_id, created_at) values
  ('11111111-1111-4111-8111-111111111111','11111111-1111-4111-8111-111111111101',clock_timestamp()),
  ('11111111-1111-4111-8111-111111111112','11111111-1111-4111-8111-111111111102',clock_timestamp()),
  ('11111111-1111-4111-8111-111111111113','11111111-1111-4111-8111-111111111103',clock_timestamp());

insert into private.awexen_employee_permissions (employee_id, module, action, allowed)
select '11111111-1111-4111-8111-111111111101', 'clients', action, allowed
from (values ('view_assigned',true), ('view_all',false), ('assign',false),
  ('manage_deals',false), ('view_analytics',false), ('export',false)) flags(action,allowed);

insert into public.clients (id,name,owner_id) values
  ('11111111-1111-4111-8111-111111111121','Assigned fixture','11111111-1111-4111-8111-111111111101'),
  ('11111111-1111-4111-8111-111111111122','Hidden fixture','11111111-1111-4111-8111-111111111102'),
  ('11111111-1111-4111-8111-111111111123','Unassigned fixture',null);
insert into public.crm_deals (id,client_id,title) values
  ('11111111-1111-4111-8111-111111111131','11111111-1111-4111-8111-111111111121','Visible deal'),
  ('11111111-1111-4111-8111-111111111132','11111111-1111-4111-8111-111111111122','Hidden deal');
insert into public.crm_contacts (client_id,name) values
  ('11111111-1111-4111-8111-111111111121','Visible contact'),
  ('11111111-1111-4111-8111-111111111122','Hidden contact');
insert into public.crm_tasks (client_id,title,due_date) values
  ('11111111-1111-4111-8111-111111111121','Visible follow-up',current_date),
  ('11111111-1111-4111-8111-111111111122','Hidden follow-up',current_date);
insert into public.crm_invoices (id,client_id,deal_id,due_on,items) values
  ('11111111-1111-4111-8111-111111111141','11111111-1111-4111-8111-111111111121',
    '11111111-1111-4111-8111-111111111131',current_date,'[{"description":"Fixture","quantity":1,"unit_price":10}]'),
  ('11111111-1111-4111-8111-111111111142','11111111-1111-4111-8111-111111111122',
    '11111111-1111-4111-8111-111111111132',current_date,'[{"description":"Fixture","quantity":1,"unit_price":10}]');
insert into public.crm_payments (client_id,deal_id,amount) values
  ('11111111-1111-4111-8111-111111111121','11111111-1111-4111-8111-111111111131',2),
  ('11111111-1111-4111-8111-111111111122','11111111-1111-4111-8111-111111111132',2);

set local role authenticated;
set local fixture.uid = '11111111-1111-4111-8111-111111111101';
set local fixture.jwt = '{"session_id":"11111111-1111-4111-8111-111111111111"}';

do $$
declare
  own_client constant uuid := '11111111-1111-4111-8111-111111111121';
  other_client constant uuid := '11111111-1111-4111-8111-111111111122';
  other_employee constant uuid := '11111111-1111-4111-8111-111111111102';
begin
  if not public.awexen_crm_access() or not public.awexen_crm_client_in_scope(own_client)
    or public.awexen_crm_client_in_scope(other_client) then
    raise exception 'CRM visibility helper scope mismatch';
  end if;
  if (select count(*) from public.awexen_crm_client_directory) <> 1
    or (select count(*) from public.crm_deals) <> 1
    or (select count(*) from public.crm_tasks) <> 1
    or (select count(*) from public.crm_contacts) <> 1
    or (select count(*) from public.crm_payments) <> 1
    or (select count(*) from public.crm_invoices) <> 1
    or exists(select 1 from public.crm_activities where client_id <> own_client) then
    raise exception 'A parent or related record crossed the CRM client scope';
  end if;
  if (select count(*) from public.awexen_crm_assignment_members()) <> 1
    or public.awexen_crm_assignable(other_employee)
    or public.awexen_has_permission('clients','view_analytics')
    or public.awexen_has_permission('clients','manage_integration') then
    raise exception 'Assignment directory or privileged permissions leaked to scoped agent';
  end if;

  update public.clients set name='Hidden state changed' where id=other_client;
  if found then raise exception 'Cross-client update succeeded'; end if;
  update public.clients set name='Scoped update' where id=own_client;
  if not found then raise exception 'Scoped update failed'; end if;

  begin
    update public.clients set owner_id=other_employee where id=own_client;
    raise exception 'Reassignment bypassed assignment grant';
  exception when insufficient_privilege then null;
  end;
  begin
    insert into public.crm_contacts (client_id,name) values (other_client,'Cross-client contact');
    raise exception 'Cross-client child insert succeeded';
  exception when insufficient_privilege then null;
  end;
  begin
    update public.crm_contacts set client_id=other_client where client_id=own_client;
    raise exception 'Cross-client child move succeeded';
  exception when insufficient_privilege then null;
  end;
  begin
    insert into public.crm_deals (client_id,title) values (own_client,'Unauthorized deal');
    raise exception 'Deal write bypassed manage_deals';
  exception when insufficient_privilege then null;
  end;
  begin
    perform public.awexen_crm_export_clients();
    raise exception 'Export bypassed export grant';
  exception when insufficient_privilege then null;
  end;
  insert into public.clients (name,next_follow_up) values ('Scoped created fixture',current_date+1);
  if not exists (
    select 1 from public.awexen_crm_client_directory c
    join public.crm_tasks t on t.client_id=c.id
    where c.name='Scoped created fixture' and c.owner_id=auth.uid() and t.assignee_id=auth.uid()
  ) then raise exception 'Scoped creation and derived follow-up were not assigned to the caller'; end if;
end $$;

reset role;
update private.awexen_employee_permissions set allowed=true
where employee_id='11111111-1111-4111-8111-111111111101' and module='clients'
  and action in ('export','manage_deals');

set local role authenticated;
do $$
begin
  insert into public.crm_deals (client_id,title)
    values ('11111111-1111-4111-8111-111111111121','Authorized deal');
  if (select count(*) from public.awexen_crm_export_clients()) <> 2
    or (select count(*) from public.awexen_crm_export_deals()) <> 2
    or public.awexen_crm_print_invoice('11111111-1111-4111-8111-111111111142') is not null then
    raise exception 'An authorized export or print escaped scoped records';
  end if;
end $$;

reset role;
insert into private.awexen_employee_permissions (employee_id,module,action,allowed)
values ('11111111-1111-4111-8111-111111111101','clients','view_financial',false);
set local role authenticated;
do $$
begin
  insert into public.crm_activities (client_id,kind,body)
    values ('11111111-1111-4111-8111-111111111121','note','Scoped nonfinancial note');
  if not exists (select 1 from public.crm_activities where body='Scoped nonfinancial note')
    or exists (select 1 from public.crm_activities where kind='system') then
    raise exception 'Nonfinancial lead management failed to isolate financial system activity';
  end if;
  begin
    insert into public.crm_activities (client_id,kind,body)
      values ('11111111-1111-4111-8111-111111111121','system','Forged audit');
    raise exception 'Nonfinancial user could forge system activity';
  exception when insufficient_privilege then null;
  end;
end $$;

set local fixture.uid = '11111111-1111-4111-8111-111111111102';
set local fixture.jwt = '{"session_id":"11111111-1111-4111-8111-111111111112"}';
do $$
begin
  if (select count(*) from public.awexen_crm_client_directory) <> 4
    or (select count(*) from public.awexen_crm_assignment_members()) <> 2
    or not public.awexen_has_permission('clients','view_analytics')
    or public.awexen_has_permission('clients','manage_integration') then
    raise exception 'Full CRM manager access or privileged separation regressed';
  end if;
  update public.clients set owner_id='11111111-1111-4111-8111-111111111101'
  where id='11111111-1111-4111-8111-111111111123';
  if not found then raise exception 'Authorized reassignment failed'; end if;
  begin
    update public.clients set owner_id='11111111-1111-4111-8111-111111111103'
    where id='11111111-1111-4111-8111-111111111123';
    raise exception 'Assignment accepted suspended employee';
  exception when insufficient_privilege then null;
  end;
end $$;

set local fixture.uid = '11111111-1111-4111-8111-111111111103';
set local fixture.jwt = '{"session_id":"11111111-1111-4111-8111-111111111113"}';
do $$
begin
  if public.awexen_crm_access() or exists (select 1 from public.awexen_crm_client_directory) then
    raise exception 'Suspended employee retained CRM access';
  end if;
end $$;

reset role;
select private.record_awexen_staff_session_cutoff('11111111-1111-4111-8111-111111111101');
set local role authenticated;
set local fixture.uid = '11111111-1111-4111-8111-111111111101';
set local fixture.jwt = '{"session_id":"11111111-1111-4111-8111-111111111111"}';
do $$
begin
  if public.awexen_crm_access() or exists (select 1 from public.awexen_crm_client_directory)
    or exists (select 1 from public.awexen_crm_assignment_members()) then
    raise exception 'Revoked session retained CRM access';
  end if;
end $$;

rollback;
