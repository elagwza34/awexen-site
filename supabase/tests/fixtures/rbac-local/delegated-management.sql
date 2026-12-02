begin;
create policy fixture_profile_read on public.profiles for select to authenticated using (true);
insert into auth.users values
 ('00000000-0000-4000-8000-000000000231','{}'),
 ('00000000-0000-4000-8000-000000000232','{}'),
 ('00000000-0000-4000-8000-000000000233','{}');
insert into public.profiles(user_id,role,is_active) values
 ('00000000-0000-4000-8000-000000000231','admin',true),
 ('00000000-0000-4000-8000-000000000232','viewer',true),
 ('00000000-0000-4000-8000-000000000233','owner',true);
insert into auth.sessions(id,user_id,created_at) values
 ('00000000-0000-4000-8000-000000000234','00000000-0000-4000-8000-000000000231',clock_timestamp()),
 ('00000000-0000-4000-8000-000000000235','00000000-0000-4000-8000-000000000232',clock_timestamp()),
 ('00000000-0000-4000-8000-000000000236','00000000-0000-4000-8000-000000000233',clock_timestamp());
update public.profiles set email = 'employee@example.invalid' where user_id = '00000000-0000-4000-8000-000000000232';
insert into private.awexen_rbac_changes(actor_id,operation,target_id) values
 ('00000000-0000-4000-8000-000000000233','employee.save','00000000-0000-4000-8000-000000000232');
set local role authenticated;
set local fixture.uid = '00000000-0000-4000-8000-000000000231';
set local fixture.jwt = '{"session_id":"00000000-0000-4000-8000-000000000234"}';
do $$
declare operation text;
begin
  foreach operation in array array[
    $op$select public.awexen_rbac_directory()$op$,
    $op$select public.awexen_rbac_save_employee('00000000-0000-4000-8000-000000000232','No grant',null,'{}')$op$,
    $op$select public.awexen_rbac_save_role(null,'No grant','[]')$op$,
    $op$select public.awexen_employee_recovery_email('00000000-0000-4000-8000-000000000232')$op$,
    $op$select public.set_awexen_user_access('00000000-0000-4000-8000-000000000232','viewer',false)$op$,
    $op$select public.awexen_revoke_employee_sessions('00000000-0000-4000-8000-000000000232')$op$
  ] loop
    begin
      execute operation;
      raise exception 'Administration without grants was allowed: %', operation;
    exception when insufficient_privilege then null; end;
  end loop;
end $$;
reset role;
insert into private.awexen_employee_permissions
select '00000000-0000-4000-8000-000000000231', 'users', action, true
from unnest(array['edit','assign_permission','assign_role','manage','view','view_sensitive','suspend','reset_password','revoke_sessions']) as action;
insert into private.awexen_employee_permissions values ('00000000-0000-4000-8000-000000000231','blog','view',true);

set local role authenticated;
select public.awexen_rbac_save_employee('00000000-0000-4000-8000-000000000232','Managed employee',null,'{}');
do $$ begin
  perform public.awexen_rbac_save_employee('00000000-0000-4000-8000-000000000232','Managed employee',null,'{"blog.view":true}');
  raise exception 'Grant outside explicit delegation scope was allowed';
exception when insufficient_privilege then null; end $$;
do $$ begin
  perform public.awexen_set_delegation_scope('00000000-0000-4000-8000-000000000231','["blog.view"]');
  raise exception 'Administrator was permitted to set own scope';
exception when insufficient_privilege then null; end $$;
set local fixture.uid = '00000000-0000-4000-8000-000000000233';
set local fixture.jwt = '{"session_id":"00000000-0000-4000-8000-000000000236"}';
select public.awexen_set_delegation_scope('00000000-0000-4000-8000-000000000231','["blog.view"]');
set local fixture.uid = '00000000-0000-4000-8000-000000000231';
set local fixture.jwt = '{"session_id":"00000000-0000-4000-8000-000000000234"}';
select public.awexen_rbac_save_employee('00000000-0000-4000-8000-000000000232','Managed employee',null,'{"blog.view":true}');
do $$ begin
  if jsonb_array_length(public.awexen_rbac_directory()->'employees') <> 1 then
    raise exception 'Delegated directory exposed protected employees';
  end if;
  if (select count(*) from public.profiles) <> 1 then
    raise exception 'Direct profile reads exposed another profile';
  end if;
  if jsonb_array_length(public.awexen_rbac_directory()->'history') <> 0 then
    raise exception 'Directory disclosed history without the audit grant';
  end if;
  perform public.awexen_rbac_save_employee('00000000-0000-4000-8000-000000000231','Self',null,'{}');
  raise exception 'Self modification was allowed';
exception when insufficient_privilege then null; end $$;
reset role;
insert into private.awexen_employee_permissions values ('00000000-0000-4000-8000-000000000231','users','view_audit',true);
set local role authenticated;
do $$ begin
  if jsonb_array_length(public.awexen_rbac_directory()->'history') = 0 then
    raise exception 'Delegated audit omitted the eligible employee history';
  end if;
end $$;
do $$ begin
  perform public.awexen_rbac_save_employee('00000000-0000-4000-8000-000000000233','Owner',null,'{}');
  raise exception 'Owner modification was allowed';
exception when insufficient_privilege then null; end $$;

do $$
declare role_id uuid;
  temporary_role uuid;
begin
  temporary_role := public.awexen_rbac_save_role(null,'Temporary delegated role','[]');
  perform public.awexen_rbac_save_role(temporary_role,'Updated delegated role','["blog.view"]');
  perform public.awexen_rbac_delete_role(temporary_role);
  role_id := public.awexen_rbac_save_role(null,'Delegated reader','["blog.view"]');
  perform public.awexen_rbac_save_employee(
    '00000000-0000-4000-8000-000000000232','Managed employee',role_id,'{"blog.view":false}'
  );
  begin
    perform public.awexen_rbac_save_role(role_id,'Assigned reader','[]');
    raise exception 'Administrator could change a live assignment indirectly';
  exception when insufficient_privilege then null; end;
  begin
    perform public.awexen_rbac_save_role(null,'Unscoped role','["users.manage"]');
    raise exception 'Administrator could create a role with management privileges';
  exception when insufficient_privilege then null; end;
  if public.awexen_employee_recovery_email('00000000-0000-4000-8000-000000000232') is distinct from 'employee@example.invalid' then
    raise exception 'Delegated recovery did not return the employee email';
  end if;
  begin
    perform public.set_awexen_user_access('00000000-0000-4000-8000-000000000232','admin',true);
    raise exception 'Administrator could grant a protected system role';
  exception when insufficient_privilege then null; end;
end $$;
set local fixture.uid = '00000000-0000-4000-8000-000000000232';
set local fixture.jwt = '{"session_id":"00000000-0000-4000-8000-000000000235"}';
do $$ begin
  if public.awexen_has_permission('blog','view') then
    raise exception 'Explicit deny did not override the custom role';
  end if;
end $$;
set local fixture.uid = '00000000-0000-4000-8000-000000000231';
set local fixture.jwt = '{"session_id":"00000000-0000-4000-8000-000000000234"}';
select public.awexen_rbac_save_employee('00000000-0000-4000-8000-000000000232','Managed employee',
  (select (entry->>'id')::uuid from jsonb_array_elements(public.awexen_rbac_directory()->'roles') entry where entry->>'name' = 'Delegated reader'),'{}');
set local fixture.uid = '00000000-0000-4000-8000-000000000232';
set local fixture.jwt = '{"session_id":"00000000-0000-4000-8000-000000000235"}';
do $$ begin
  if not public.awexen_has_permission('blog','view') then
    raise exception 'Removing deny did not restore inheritance in the active session';
  end if;
end $$;
set local fixture.uid = '00000000-0000-4000-8000-000000000231';
set local fixture.jwt = '{"session_id":"00000000-0000-4000-8000-000000000234"}';
select public.set_awexen_user_access('00000000-0000-4000-8000-000000000232','viewer',false);
select public.set_awexen_user_access('00000000-0000-4000-8000-000000000232','viewer',true);
select public.awexen_revoke_employee_sessions('00000000-0000-4000-8000-000000000232');
set local fixture.uid = '00000000-0000-4000-8000-000000000232';
set local fixture.jwt = '{"session_id":"00000000-0000-4000-8000-000000000235"}';
do $$ begin
  if public.awexen_has_permission('blog','view') then
    raise exception 'Old employee session regained access';
  end if;
end $$;
rollback;
