begin;
insert into auth.users values ('00000000-0000-4000-8000-000000000071','{}');
insert into public.profiles (user_id,role,is_active) values ('00000000-0000-4000-8000-000000000071','viewer',true);
insert into auth.sessions (id,user_id,created_at) values
 ('00000000-0000-4000-8000-000000000072','00000000-0000-4000-8000-000000000071',clock_timestamp());
insert into public.job_applications values
 ('00000000-0000-4000-8000-000000000073','Fixture applicant','applicant@example.invalid',null,'new'),
 ('00000000-0000-4000-8000-000000000074','Fixture hired','hired@example.invalid',null,'accepted');
insert into public.newsletter_subscribers values (1,'reader@example.invalid',true);
insert into private.awexen_employee_permissions values
 ('00000000-0000-4000-8000-000000000071','applications','view',true),
 ('00000000-0000-4000-8000-000000000071','applications','view_sensitive',true),
 ('00000000-0000-4000-8000-000000000071','newsletter','view',true);
set local role authenticated;
set local fixture.uid = '00000000-0000-4000-8000-000000000071';
set local fixture.jwt = '{"session_id":"00000000-0000-4000-8000-000000000072"}';
do $$ begin
 if (select count(*) from public.job_applications) <> 2 or (select count(*) from public.newsletter_subscribers) <> 0 then
   raise exception 'Expected independent module and sensitive read grants';
 end if;
 update public.job_applications set status = 'reviewing' where id = '00000000-0000-4000-8000-000000000073';
 if found then raise exception 'Read grants unexpectedly allowed a status update'; end if;
end $$;
reset role;
insert into private.awexen_employee_permissions values
 ('00000000-0000-4000-8000-000000000071','applications','edit',true),
 ('00000000-0000-4000-8000-000000000071','applications','delete',true);
set local role authenticated;
do $$
declare
 result jsonb;
begin
 update public.job_applications set status = 'reviewing' where id = '00000000-0000-4000-8000-000000000073';
 if not found then raise exception 'Expected permitted status update'; end if;
 result := public.awexen_admin_delete_records('job_applications', array[
   '00000000-0000-4000-8000-000000000073','00000000-0000-4000-8000-000000000074'
 ]);
 if result->>'deleted' <> '1' or jsonb_array_length(result->'blocked') <> 1 then
   raise exception 'Expected only non-accepted record deletion';
 end if;
end $$;
rollback;
