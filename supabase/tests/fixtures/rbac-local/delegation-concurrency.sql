-- Disposable PostgreSQL fixture. The supplied local connection must be able to use SET ROLE.
create extension if not exists dblink;
begin;
insert into auth.users values
 ('00000000-0000-4000-8000-000000000241','{}'),
 ('00000000-0000-4000-8000-000000000242','{}');
insert into public.profiles(user_id,role,is_active) values
 ('00000000-0000-4000-8000-000000000241','admin',true),
 ('00000000-0000-4000-8000-000000000242','viewer',true);
update public.profiles set full_name = 'Managed employee' where user_id = '00000000-0000-4000-8000-000000000242';
insert into auth.sessions(id,user_id,created_at) values
 ('00000000-0000-4000-8000-000000000243','00000000-0000-4000-8000-000000000241',clock_timestamp());
insert into private.awexen_rbac_changes(actor_id,operation,target_id) values
 ('00000000-0000-4000-8000-000000000241','employee.save','00000000-0000-4000-8000-000000000242');
insert into private.awexen_employee_permissions values
 ('00000000-0000-4000-8000-000000000241','users','assign_permission',true);
insert into private.awexen_delegation_scope values ('00000000-0000-4000-8000-000000000241','blog','view');
commit;

select dblink_connect('scope_writer', :'fixture_connection');
select dblink_connect('permission_writer', :'fixture_connection');
select dblink_exec('scope_writer','begin');
select dblink_exec('scope_writer',$sql$
  delete from private.awexen_delegation_scope where administrator_id = '00000000-0000-4000-8000-000000000241'
$sql$);
select dblink_exec('permission_writer','set role authenticated');
select dblink_exec('permission_writer',$sql$set fixture.uid = '00000000-0000-4000-8000-000000000241'$sql$);
select dblink_exec('permission_writer',$sql$set fixture.jwt = '{"session_id":"00000000-0000-4000-8000-000000000243"}'$sql$);
select dblink_send_query('permission_writer',$sql$
  do $$ begin
    perform public.awexen_rbac_save_employee('00000000-0000-4000-8000-000000000242','Managed employee',null,'{"blog.view":true}');
    raise exception 'Concurrent assignment used stale delegation scope';
  exception when insufficient_privilege then null; end $$;
$sql$);
select pg_sleep(0.2);
do $$ begin
  if dblink_is_busy('permission_writer') <> 1 then
    raise exception 'Permission writer did not wait for the scope transaction';
  end if;
end $$;
select dblink_exec('scope_writer','commit');
select * from dblink_get_result('permission_writer') as result(status text);
select dblink_disconnect('permission_writer');
select dblink_disconnect('scope_writer');

delete from private.awexen_rbac_changes where target_id = '00000000-0000-4000-8000-000000000242';
delete from auth.sessions where id = '00000000-0000-4000-8000-000000000243';
delete from public.profiles where user_id in ('00000000-0000-4000-8000-000000000241','00000000-0000-4000-8000-000000000242');
delete from auth.users where id in ('00000000-0000-4000-8000-000000000241','00000000-0000-4000-8000-000000000242');
