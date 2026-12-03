begin;
insert into auth.users values ('00000000-0000-4000-8000-000000000104','{}');
insert into public.profiles(user_id,role,is_active) values ('00000000-0000-4000-8000-000000000104','viewer',true);
insert into auth.sessions(id,user_id,created_at) values
 ('00000000-0000-4000-8000-000000000105','00000000-0000-4000-8000-000000000104',clock_timestamp());
insert into public.trusted_logos(name) values('Existing fixture logo');
set local role authenticated;
do $$ begin
 if (select count(*) from public.trusted_logos) <> 1 then raise exception 'Public logo read changed'; end if;
 begin
   perform public.awexen_list_admin_trusted_logos();
   raise exception 'Public listing granted administration access';
 exception when insufficient_privilege then null;
 end;
end $$;
reset role;
set local role anon;
do $$ begin
 if (select count(*) from public.trusted_logos) <> 1 then raise exception 'Public logo listing changed'; end if;
end $$;
reset role;
insert into private.awexen_employee_permissions values
 ('00000000-0000-4000-8000-000000000104','trusted_logos','view',true),
 ('00000000-0000-4000-8000-000000000104','trusted_logos','create',true);
set local role authenticated;
set local fixture.uid = '00000000-0000-4000-8000-000000000104';
set local fixture.jwt = '{"session_id":"00000000-0000-4000-8000-000000000105"}';
do $$ begin
 if (select count(*) from public.awexen_list_admin_trusted_logos()) <> 1 then raise exception 'Expected granted administration listing'; end if;
 insert into public.trusted_logos(name) values('New logo');
 update public.trusted_logos set sort_order=4;
 if found then raise exception 'Create must not grant editing'; end if;
 delete from public.trusted_logos;
 if found then raise exception 'Create must not grant deletion'; end if;
 begin
   insert into storage.objects(name,bucket_id) values('00000000-0000-4000-8000-000000000104/logo/image.png','client-logos');
   raise exception 'Expected upload to require manage grant';
 exception when insufficient_privilege then null;
 end;
end $$;
reset role;
insert into private.awexen_employee_permissions values
 ('00000000-0000-4000-8000-000000000104','trusted_logos','edit',true),
 ('00000000-0000-4000-8000-000000000104','trusted_logos','delete',true),
 ('00000000-0000-4000-8000-000000000104','trusted_logos','manage',true);
set local role authenticated;
do $$ begin
 update public.trusted_logos set sort_order=4 where name='New logo';
 if not found then raise exception 'Expected permitted logo editing'; end if;
 delete from public.trusted_logos where name='New logo';
 if not found then raise exception 'Expected permitted logo deletion'; end if;
 insert into storage.objects(name,bucket_id) values('00000000-0000-4000-8000-000000000104/logo/image.png','client-logos');
end $$;
rollback;
