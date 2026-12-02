begin;
insert into auth.users values ('00000000-0000-4000-8000-000000000112','{}');
insert into public.profiles(user_id,role,is_active) values ('00000000-0000-4000-8000-000000000112','viewer',true);
insert into auth.sessions(id,user_id,created_at) values
 ('00000000-0000-4000-8000-000000000113','00000000-0000-4000-8000-000000000112',clock_timestamp());
insert into public.ai_knowledge values (1,'published',null),(2,'draft',null);
set local role anon;
do $$ begin
 if (select count(*) from public.ai_knowledge) <> 1 then raise exception 'Expected published-only read'; end if;
end $$;
reset role;
insert into private.awexen_employee_permissions values
 ('00000000-0000-4000-8000-000000000112','knowledge','view',true),
 ('00000000-0000-4000-8000-000000000112','knowledge','create',true);
set local role authenticated;
set local fixture.uid = '00000000-0000-4000-8000-000000000112';
set local fixture.jwt = '{"session_id":"00000000-0000-4000-8000-000000000113"}';
do $$ begin
 if (select count(*) from public.ai_knowledge) <> 2 then raise exception 'Expected staff draft read'; end if;
 insert into public.ai_knowledge values (3,'draft',null);
 update public.ai_knowledge set status='published' where id=3;
 if found then raise exception 'Create must not grant editing'; end if;
 begin
   insert into storage.objects(name,bucket_id) values('00000000-0000-4000-8000-000000000112/document.pdf','knowledge-files');
   raise exception 'Expected manage grant for upload';
 exception when insufficient_privilege then null;
 end;
end $$;
reset role;
insert into private.awexen_employee_permissions values
 ('00000000-0000-4000-8000-000000000112','knowledge','manage',true),
 ('00000000-0000-4000-8000-000000000112','knowledge','edit',true);
set local role authenticated;
do $$
declare pdf text := '00000000-0000-4000-8000-000000000112/document.pdf';
begin
 insert into storage.objects(name,bucket_id) values(pdf,'knowledge-files');
 update public.ai_knowledge set file_path=pdf where id=3;
 if not found then raise exception 'Expected edit grant'; end if;
 delete from storage.objects where name=pdf and bucket_id='knowledge-files';
 if found then raise exception 'Registered PDF removal requires delete grant'; end if;
 delete from public.ai_knowledge where id=3;
 if found then raise exception 'Document removal requires delete grant'; end if;
end $$;
reset role;
insert into private.awexen_employee_permissions values
 ('00000000-0000-4000-8000-000000000112','knowledge','delete',true);
set local role authenticated;
do $$ begin
 delete from public.ai_knowledge where id=3;
 if not found then raise exception 'Expected authorized document removal'; end if;
 delete from storage.objects where name='00000000-0000-4000-8000-000000000112/document.pdf' and bucket_id='knowledge-files';
 if not found then raise exception 'Expected authorized PDF removal'; end if;
end $$;
rollback;
