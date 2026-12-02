begin;
insert into auth.users values
 ('00000000-0000-4000-8000-000000000221','{}'),
 ('00000000-0000-4000-8000-000000000222','{}'),
 ('00000000-0000-4000-8000-000000000223','{}');
insert into public.profiles(user_id,role,is_active) values
 ('00000000-0000-4000-8000-000000000221','admin',true),
 ('00000000-0000-4000-8000-000000000222','viewer',true),
 ('00000000-0000-4000-8000-000000000223','owner',true);

set local role service_role;
do $$ begin
  perform public.awexen_register_invited_employee(
    '00000000-0000-4000-8000-000000000221','00000000-0000-4000-8000-000000000222','New employee');
  raise exception 'Admin without the create grant was allowed to register an employee';
exception when insufficient_privilege then null; end $$;
reset role;
insert into private.awexen_employee_permissions values
 ('00000000-0000-4000-8000-000000000221','users','create',true);

set local role authenticated;
do $$ begin
  perform public.awexen_register_invited_employee(
    '00000000-0000-4000-8000-000000000221','00000000-0000-4000-8000-000000000222','New employee');
  raise exception 'Browser can invoke the server-only registration RPC';
exception when insufficient_privilege then null; end $$;
reset role;

set local role service_role;
select public.awexen_register_invited_employee(
  '00000000-0000-4000-8000-000000000221','00000000-0000-4000-8000-000000000222','New employee');
do $$ begin
  perform public.awexen_register_invited_employee(
    '00000000-0000-4000-8000-000000000221','00000000-0000-4000-8000-000000000223','Owner renamed');
  raise exception 'Delegated invitation can edit the protected owner';
exception when insufficient_privilege then null; end $$;
reset role;
do $$ begin
  if not exists (select 1 from public.profiles where user_id = '00000000-0000-4000-8000-000000000222'
    and role = 'viewer' and full_name = 'New employee') then
    raise exception 'Expected a registered viewer profile';
  end if;
  if exists (select 1 from private.awexen_employee_roles where employee_id = '00000000-0000-4000-8000-000000000222')
    or exists (select 1 from private.awexen_employee_permissions where employee_id = '00000000-0000-4000-8000-000000000222') then
    raise exception 'Invitation assigned access';
  end if;
end $$;
rollback;
