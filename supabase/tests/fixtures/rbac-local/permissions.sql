begin;
insert into auth.users values ('00000000-0000-4000-8000-000000000021', '{}');
insert into public.profiles (user_id, role, is_active)
values ('00000000-0000-4000-8000-000000000021', 'editor', true);
insert into auth.sessions (id, user_id, created_at)
values ('00000000-0000-4000-8000-000000000022', '00000000-0000-4000-8000-000000000021', clock_timestamp());
insert into private.awexen_custom_roles (id, name) values ('00000000-0000-4000-8000-000000000023', 'Diagnostics');
insert into private.awexen_role_permissions values ('00000000-0000-4000-8000-000000000023', 'monitoring', 'view');
insert into private.awexen_employee_roles values ('00000000-0000-4000-8000-000000000021', '00000000-0000-4000-8000-000000000023');

set local role authenticated;
set local fixture.uid = '00000000-0000-4000-8000-000000000021';
set local fixture.jwt = '{"session_id":"00000000-0000-4000-8000-000000000022"}';
do $$ begin
  if not public.awexen_has_permission('monitoring','view')
    or public.awexen_has_permission('monitoring','manage')
    or public.awexen_has_permission('users','view')
    or public.awexen_has_permission('monitoring','unknown')
  then raise exception 'Expected only the assigned action'; end if;
end $$;

reset role;
insert into private.awexen_employee_permissions values ('00000000-0000-4000-8000-000000000021', 'monitoring', 'view', false);
set local role authenticated;
do $$ begin
  if public.awexen_has_permission('monitoring','view') then
    raise exception 'Expected override denial to take precedence';
  end if;
end $$;
rollback;
