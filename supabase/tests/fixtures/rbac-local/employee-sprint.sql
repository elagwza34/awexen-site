begin;
insert into auth.users values
 ('00000000-0000-4000-8000-000000000121','{}'),
 ('00000000-0000-4000-8000-000000000122','{}');
insert into public.profiles(user_id,role,is_active) values
 ('00000000-0000-4000-8000-000000000121','owner',true),
 ('00000000-0000-4000-8000-000000000122','viewer',true);
insert into auth.sessions(id,user_id,created_at) values
 ('00000000-0000-4000-8000-000000000123','00000000-0000-4000-8000-000000000121',clock_timestamp()),
 ('00000000-0000-4000-8000-000000000124','00000000-0000-4000-8000-000000000122',clock_timestamp());
set local role authenticated;
set local fixture.uid = '00000000-0000-4000-8000-000000000121';
set local fixture.jwt = '{"session_id":"00000000-0000-4000-8000-000000000123"}';
do $$ begin
 if not public.awexen_has_all_permissions('users',array['create','reset_password']) then
   raise exception 'Expected protected provisioning and recovery grants for owner';
 end if;
 perform public.awexen_rbac_save_employee(
   '00000000-0000-4000-8000-000000000122','Fixture reader',
   public.awexen_rbac_save_role(null,'Fixture sprint reader','["knowledge.view"]'),
   '{"knowledge.create":false}');
 begin
   perform public.set_awexen_user_access('00000000-0000-4000-8000-000000000122','owner',true);
   raise exception 'Expected protected-role assignment denial';
 exception when insufficient_privilege then null;
 end;
end $$;
set local fixture.uid = '00000000-0000-4000-8000-000000000122';
set local fixture.jwt = '{"session_id":"00000000-0000-4000-8000-000000000124"}';
do $$ begin
 if not public.awexen_has_permission('knowledge','view') or public.awexen_has_permission('knowledge','create') then
   raise exception 'Expected inherited read and denied create';
 end if;
 if public.awexen_has_permission('users','create') or public.awexen_has_permission('users','reset_password') then
   raise exception 'A custom read role unexpectedly permits provisioning or recovery';
 end if;
end $$;
set local fixture.uid = '00000000-0000-4000-8000-000000000121';
set local fixture.jwt = '{"session_id":"00000000-0000-4000-8000-000000000123"}';
select public.awexen_rbac_save_employee('00000000-0000-4000-8000-000000000122','Fixture reader',null,'{"knowledge.view":true,"knowledge.create":true}');
set local fixture.uid = '00000000-0000-4000-8000-000000000122';
set local fixture.jwt = '{"session_id":"00000000-0000-4000-8000-000000000124"}';
do $$ begin
 if not public.awexen_has_all_permissions('knowledge',array['view','create']) then
   raise exception 'Grant change did not take effect in active session';
 end if;
end $$;
set local fixture.uid = '00000000-0000-4000-8000-000000000121';
set local fixture.jwt = '{"session_id":"00000000-0000-4000-8000-000000000123"}';
select public.set_awexen_user_access('00000000-0000-4000-8000-000000000122','viewer',false);
select public.set_awexen_user_access('00000000-0000-4000-8000-000000000122','viewer',true);
set local fixture.uid = '00000000-0000-4000-8000-000000000122';
set local fixture.jwt = '{"session_id":"00000000-0000-4000-8000-000000000124"}';
do $$ begin
 if public.awexen_has_any_dashboard_access() or public.awexen_has_permission('knowledge','view') then
   raise exception 'Old staff session regained access after reactivation';
 end if;
end $$;
rollback;
