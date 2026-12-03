begin;
insert into auth.users values
 ('00000000-0000-4000-8000-000000000211','{}'),
 ('00000000-0000-4000-8000-000000000212','{}');
insert into public.profiles(user_id,role,is_active) values
 ('00000000-0000-4000-8000-000000000211','admin',true),
 ('00000000-0000-4000-8000-000000000212','viewer',true);
insert into auth.sessions(id,user_id,created_at) values
 ('00000000-0000-4000-8000-000000000213','00000000-0000-4000-8000-000000000211',clock_timestamp()),
 ('00000000-0000-4000-8000-000000000214','00000000-0000-4000-8000-000000000212',clock_timestamp());

set local role authenticated;
set local fixture.uid = '00000000-0000-4000-8000-000000000211';
set local fixture.jwt = '{"session_id":"00000000-0000-4000-8000-000000000213"}';
do $$ begin
 if not public.awexen_has_permission('analytics','view') then
   raise exception 'Active administrator missing analytics view';
 end if;
end $$;
set local fixture.uid = '00000000-0000-4000-8000-000000000212';
set local fixture.jwt = '{"session_id":"00000000-0000-4000-8000-000000000214"}';
do $$ begin
 if public.awexen_has_permission('analytics','view') then
   raise exception 'Viewer unexpectedly received analytics view';
 end if;
end $$;
reset role;
insert into private.awexen_employee_permissions values
 ('00000000-0000-4000-8000-000000000212','analytics','view',true);
set local role authenticated;
do $$ begin
 if not public.awexen_has_any_dashboard_access() then
   raise exception 'Analytics-only staff cannot reach the dashboard';
 end if;
end $$;
rollback;
