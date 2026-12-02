begin;
insert into auth.users values ('00000000-0000-4000-8000-000000000098','{}');
insert into public.profiles(user_id,role,is_active) values ('00000000-0000-4000-8000-000000000098','viewer',true);
insert into auth.sessions(id,user_id,created_at) values
 ('00000000-0000-4000-8000-000000000099','00000000-0000-4000-8000-000000000098',clock_timestamp());
insert into public.support_conversations(id,visitor_name,status) values
 ('00000000-0000-4000-8000-000000000100','Fixture visitor','open');
insert into private.awexen_employee_permissions values
 ('00000000-0000-4000-8000-000000000098','support','view',true),
 ('00000000-0000-4000-8000-000000000098','support','view_sensitive',true);
set local role authenticated;
set local fixture.uid = '00000000-0000-4000-8000-000000000098';
set local fixture.jwt = '{"session_id":"00000000-0000-4000-8000-000000000099"}';
do $$ begin
 if (select count(*) from public.awexen_support_admin_list()) <> 1 then raise exception 'Expected support listing'; end if;
 begin
   perform public.awexen_support_admin_reply('00000000-0000-4000-8000-000000000100','Fixture reply');
   raise exception 'Expected reply permission to be independent';
 exception when insufficient_privilege then null;
 end;
 begin
   perform public.awexen_support_admin_set_status('00000000-0000-4000-8000-000000000100','closed');
   raise exception 'Expected status permission to be independent';
 exception when insufficient_privilege then null;
 end;
end $$;
reset role;
insert into private.awexen_employee_permissions values
 ('00000000-0000-4000-8000-000000000098','support','create',true),
 ('00000000-0000-4000-8000-000000000098','support','edit',true),
 ('00000000-0000-4000-8000-000000000098','support','manage',true);
set local role authenticated;
select public.awexen_support_admin_reply('00000000-0000-4000-8000-000000000100','Fixture reply');
select public.awexen_support_admin_set_status('00000000-0000-4000-8000-000000000100','closed');
select public.awexen_support_push_subscribe('https://example.invalid/push','fixture-public','fixture-auth','Fixture');
set local role service_role;
do $$ begin
 if (select count(*) from public.awexen_support_push_recipients()) <> 1 then raise exception 'Expected eligible push subscription'; end if;
end $$;
reset role;
insert into private.awexen_staff_session_cutoff(user_id,revoked_at)
values ('00000000-0000-4000-8000-000000000098',clock_timestamp());
set local role service_role;
do $$ begin
 if exists (select 1 from public.awexen_support_push_recipients()) then raise exception 'Push session cutoff was ignored'; end if;
end $$;
rollback;
