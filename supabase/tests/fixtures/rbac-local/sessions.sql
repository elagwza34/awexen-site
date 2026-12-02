begin;
insert into auth.users values ('00000000-0000-4000-8000-000000000001', '{}'), ('00000000-0000-4000-8000-000000000002', '{}');
insert into public.profiles (user_id, role, is_active) values
 ('00000000-0000-4000-8000-000000000001', 'owner', true),
 ('00000000-0000-4000-8000-000000000002', 'admin', true);
insert into auth.sessions (id, user_id, created_at) values
 ('00000000-0000-4000-8000-000000000011', '00000000-0000-4000-8000-000000000001', clock_timestamp() - interval '1 minute'),
 ('00000000-0000-4000-8000-000000000012', '00000000-0000-4000-8000-000000000002', clock_timestamp() - interval '1 minute');

set local role authenticated;
set local fixture.uid = '00000000-0000-4000-8000-000000000001';
set local fixture.jwt = '{"session_id":"00000000-0000-4000-8000-000000000011"}';
select public.set_awexen_user_access('00000000-0000-4000-8000-000000000002', 'admin', false);
set local fixture.uid = '00000000-0000-4000-8000-000000000002';
set local fixture.jwt = '{"session_id":"00000000-0000-4000-8000-000000000012"}';
do $$ begin
  if public.is_awexen_owner_or_admin() then raise exception 'Suspended employee retained access'; end if;
end $$;
set local fixture.uid = '00000000-0000-4000-8000-000000000001';
set local fixture.jwt = '{"session_id":"00000000-0000-4000-8000-000000000011"}';
select public.set_awexen_user_access('00000000-0000-4000-8000-000000000002', 'admin', true);
set local fixture.uid = '00000000-0000-4000-8000-000000000002';
set local fixture.jwt = '{"session_id":"00000000-0000-4000-8000-000000000012"}';
do $$ begin
  if public.is_awexen_owner_or_admin() then raise exception 'Reactivation restored old staff session'; end if;
end $$;
reset role;
insert into auth.sessions (id, user_id, created_at)
values ('00000000-0000-4000-8000-000000000013', '00000000-0000-4000-8000-000000000002', clock_timestamp() + interval '1 second');
set local role authenticated;
set local fixture.jwt = '{"session_id":"00000000-0000-4000-8000-000000000013"}';
do $$ begin
  if not public.is_awexen_owner_or_admin() then raise exception 'New legitimate staff session denied'; end if;
end $$;
set local fixture.uid = '00000000-0000-4000-8000-000000000001';
set local fixture.jwt = '{"session_id":"00000000-0000-4000-8000-000000000011"}';
select pg_sleep(1.01);
select public.awexen_revoke_employee_sessions('00000000-0000-4000-8000-000000000002');
set local fixture.uid = '00000000-0000-4000-8000-000000000002';
set local fixture.jwt = '{"session_id":"00000000-0000-4000-8000-000000000013"}';
do $$ begin
  if public.is_awexen_owner_or_admin() then raise exception 'Revoked employee session retained access'; end if;
end $$;
rollback;
