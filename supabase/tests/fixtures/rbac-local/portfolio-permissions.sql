begin;
insert into auth.users values ('00000000-0000-4000-8000-000000000101','{}');
insert into public.profiles(user_id,role,is_active) values ('00000000-0000-4000-8000-000000000101','viewer',true);
insert into auth.sessions(id,user_id,created_at) values
 ('00000000-0000-4000-8000-000000000102','00000000-0000-4000-8000-000000000101',clock_timestamp());
insert into private.awexen_employee_permissions values
 ('00000000-0000-4000-8000-000000000101','portfolio','view',true),
 ('00000000-0000-4000-8000-000000000101','portfolio','create',true),
 ('00000000-0000-4000-8000-000000000101','portfolio','edit',true);
insert into storage.objects(name,bucket_id) values('fixture/legacy/image.png','portfolio-media');
insert into public.portfolio_projects(id,title,status,image_url)
values(2,'Legacy project','published','https://fixture.invalid/storage/v1/object/public/portfolio-media/fixture/legacy/image.png?v=1');
set local role authenticated;
set local fixture.uid = '00000000-0000-4000-8000-000000000101';
set local fixture.jwt = '{"session_id":"00000000-0000-4000-8000-000000000102"}';
do $$ begin
 insert into public.portfolio_projects values(1,'Fixture project','draft');
 insert into storage.objects(name,bucket_id) values('fixture/cms/image.png','portfolio-media');
 update storage.objects set name='fixture/legacy/renamed.png' where name='fixture/legacy/image.png';
 if found then raise exception 'Legacy project media rename bypassed portfolio manage'; end if;
 delete from storage.objects where name='fixture/legacy/image.png';
 if found then raise exception 'Legacy project media delete bypassed portfolio manage'; end if;
 begin
   insert into public.portfolio_categories values(1);
   raise exception 'Category creation bypassed portfolio manage';
 exception when insufficient_privilege then null;
 end;
 begin
   insert into storage.objects(name,bucket_id) values('00000000-0000-4000-8000-000000000101/portfolio_projects-new/image.png','portfolio-media');
   raise exception 'Expected project media manage grant';
 exception when insufficient_privilege then null;
 end;
 begin
   update public.portfolio_projects set status='published' where id=1;
   raise exception 'Expected independent publish grant';
 exception when insufficient_privilege then null;
 end;
end $$;
reset role;
insert into private.awexen_employee_permissions values
 ('00000000-0000-4000-8000-000000000101','portfolio','publish',true),
 ('00000000-0000-4000-8000-000000000101','portfolio','delete',true),
 ('00000000-0000-4000-8000-000000000101','portfolio','manage',true);
set local role authenticated;
do $$ begin
 insert into public.portfolio_categories values(1);
 insert into storage.objects(name,bucket_id) values('00000000-0000-4000-8000-000000000101/portfolio_projects-new/image.png','portfolio-media');
 delete from storage.objects where name='fixture/legacy/image.png';
 if not found then raise exception 'Expected authorized legacy media removal'; end if;
 update public.portfolio_projects set status='published' where id=1;
 if not found then raise exception 'Expected authorized publication'; end if;
 delete from public.portfolio_projects where id=1;
 if not found then raise exception 'Expected authorized deletion'; end if;
end $$;
rollback;
