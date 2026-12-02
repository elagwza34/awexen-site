begin;
insert into auth.users values ('00000000-0000-4000-8000-000000000081','{}');
insert into public.profiles (user_id,role,is_active) values ('00000000-0000-4000-8000-000000000081','viewer',true);
insert into auth.sessions (id,user_id,created_at) values
 ('00000000-0000-4000-8000-000000000082','00000000-0000-4000-8000-000000000081',clock_timestamp());
insert into private.awexen_employee_permissions values
 ('00000000-0000-4000-8000-000000000081','blog','view',true);
set local role authenticated;
set local fixture.uid = '00000000-0000-4000-8000-000000000081';
set local fixture.jwt = '{"session_id":"00000000-0000-4000-8000-000000000082"}';
do $$ begin
 begin
   perform public.awexen_dashboard_overview();
   raise exception 'Module access unexpectedly allowed overview';
 exception when insufficient_privilege then null;
 end;
end $$;
reset role;
insert into private.awexen_employee_permissions values
 ('00000000-0000-4000-8000-000000000081','overview','view',true);
set local role authenticated;
do $$ begin
 if public.awexen_dashboard_overview() is distinct from '{"posts":0}'::jsonb then
   raise exception 'Overview exposed counts for unrelated sections';
 end if;
end $$;
rollback;
