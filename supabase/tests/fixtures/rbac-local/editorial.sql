begin;
insert into auth.users values ('00000000-0000-4000-8000-000000000051','{}');
insert into public.profiles (user_id, role, is_active) values ('00000000-0000-4000-8000-000000000051','viewer',true);
insert into auth.sessions (id,user_id,created_at) values
 ('00000000-0000-4000-8000-000000000052','00000000-0000-4000-8000-000000000051',clock_timestamp());
insert into public.blog_posts values (1,'Public article','published'),(2,'Draft article','draft');
insert into public.jobs values (1,'Public job','published'),(2,'Draft job','draft');

set local role anon;
do $$ begin
 if (select count(*) from public.blog_posts) <> 1 or (select count(*) from public.jobs) <> 1 then
   raise exception 'Expected published-only anonymous visibility';
 end if;
end $$;
reset role;

insert into private.awexen_employee_permissions values
 ('00000000-0000-4000-8000-000000000051','blog','view',true),
 ('00000000-0000-4000-8000-000000000051','blog','create',true),
 ('00000000-0000-4000-8000-000000000051','blog','edit',true);
set local role authenticated;
set local fixture.uid = '00000000-0000-4000-8000-000000000051';
set local fixture.jwt = '{"session_id":"00000000-0000-4000-8000-000000000052"}';
do $$ begin
 if (select count(*) from public.blog_posts) <> 2 or (select count(*) from public.jobs) <> 1 then
   raise exception 'Expected independent module visibility';
 end if;
 if not public.awexen_has_any_dashboard_access() or not ('blog.create' = any(public.awexen_dashboard_permissions())) then
   raise exception 'Expected employee dashboard and action projection';
 end if;
 insert into public.blog_posts values (3,'New draft','draft');
 update public.blog_posts set title = 'Edited draft' where id = 3;
 if not found then raise exception 'Expected draft editing'; end if;
 delete from public.blog_posts where id = 3;
 if found then raise exception 'Create and edit unexpectedly granted deletion'; end if;
 begin
   update public.blog_posts set status = 'published' where id = 3;
   raise exception 'Publication requires its own grant';
 exception when insufficient_privilege then null;
 end;
end $$;
reset role;

insert into private.awexen_employee_permissions values
 ('00000000-0000-4000-8000-000000000051','blog','publish',true),
 ('00000000-0000-4000-8000-000000000051','blog','delete',true);
set local role authenticated;
do $$ begin
 update public.blog_posts set status = 'published' where id = 3;
 if not found then raise exception 'Expected publication after grant'; end if;
 delete from public.blog_posts where id = 3;
 if not found then raise exception 'Expected authorized deletion'; end if;
end $$;
reset role;
update public.profiles set role = 'hr' where user_id = '00000000-0000-4000-8000-000000000051';
set local role authenticated;
do $$ begin
 if (select count(*) from public.jobs) <> 2 then raise exception 'Expected legacy HR draft visibility'; end if;
 insert into public.jobs values (3,'New job','draft');
 update public.jobs set title = 'Updated job', status = 'published' where id = 3;
 if not found then raise exception 'Expected HR publication'; end if;
 delete from public.jobs where id = 3;
 if not found then raise exception 'Expected HR deletion'; end if;
end $$;
reset role;
insert into private.awexen_employee_permissions values
 ('00000000-0000-4000-8000-000000000051','jobs','publish',false);
set local role authenticated;
do $$ begin
 update public.jobs set title = 'Updated private job' where id = 2;
 if not found then raise exception 'Expected retained HR edit permission'; end if;
 begin
   update public.jobs set status = 'published' where id = 2;
   raise exception 'Employee deny must take precedence over HR role';
 exception when insufficient_privilege then null;
 end;
end $$;
rollback;
