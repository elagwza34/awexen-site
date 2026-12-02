begin;
insert into auth.users values ('00000000-0000-4000-8000-000000000061','{}');
insert into public.profiles (user_id,role,is_active) values ('00000000-0000-4000-8000-000000000061','viewer',true);
insert into auth.sessions (id,user_id,created_at) values
 ('00000000-0000-4000-8000-000000000062','00000000-0000-4000-8000-000000000061',clock_timestamp());
insert into public.client_offers (client_name,title,slug,published) values
 ('Public client','Published offer','fixture-public',true), ('Private client','Draft offer','fixture-draft',false);
insert into private.awexen_employee_permissions values
 ('00000000-0000-4000-8000-000000000061','ai','view',true),
 ('00000000-0000-4000-8000-000000000061','offers','view',true),
 ('00000000-0000-4000-8000-000000000061','offers','create',true);

set local role anon;
do $$ begin
 if (select count(*) from public.awexen_get_published_offer('fixture-public')) <> 1
   or (select count(*) from public.awexen_get_published_offer('fixture-draft')) <> 0 then
   raise exception 'Published-link projection changed';
 end if;
end $$;
reset role;

set local role authenticated;
set local fixture.uid = '00000000-0000-4000-8000-000000000061';
set local fixture.jwt = '{"session_id":"00000000-0000-4000-8000-000000000062"}';
do $$ begin
 if (select count(*) from public.awexen_ai_chat_settings_read()) <> 1
   or public.awexen_has_all_permissions('ai', array['view','manage'])
   or (select count(*) from public.client_offers) <> 0 then
   raise exception 'Unexpected view-only permissions';
 end if;
 begin
   perform public.awexen_ai_chat_settings_save(true,'test/example',null,false);
   raise exception 'Expected settings write denial for view-only employee';
 exception when insufficient_privilege then null;
 end;
end $$;
reset role;

insert into private.awexen_employee_permissions values
 ('00000000-0000-4000-8000-000000000061','ai','edit',true),
 ('00000000-0000-4000-8000-000000000061','ai','manage',true),
 ('00000000-0000-4000-8000-000000000061','offers','view_financial',true);
set local role authenticated;
do $$ begin
 perform public.awexen_ai_chat_settings_save(true,'test/example',null,false);
 if not public.awexen_has_all_permissions('ai', array['view','manage']) then
   raise exception 'Expected connection-test permission combination';
 end if;
 if (select count(*) from public.client_offers) <> 2 then
   raise exception 'Expected offer visibility with both grants';
 end if;
 insert into public.client_offers (client_name,title,slug) values ('Example client','Draft','fixture-new');
 begin
   insert into public.client_offers (client_name,title,slug,published) values ('Example','Published','fixture-publish',true);
   raise exception 'Expected publication denial without separate grant';
 exception when insufficient_privilege then null;
 end;
 update public.client_offers set title = 'Unexpected' where slug = 'fixture-new';
 if found then raise exception 'Create permission unexpectedly allowed editing'; end if;
end $$;
reset role;

insert into private.awexen_employee_permissions values
 ('00000000-0000-4000-8000-000000000061','offers','edit',true),
 ('00000000-0000-4000-8000-000000000061','offers','publish',true),
 ('00000000-0000-4000-8000-000000000061','offers','delete',true);
set local role authenticated;
do $$ begin
 update public.client_offers set published = true where slug = 'fixture-new';
 if not found then raise exception 'Expected publication after grant'; end if;
 delete from public.client_offers where slug = 'fixture-new';
 if not found then raise exception 'Expected authorized offer deletion'; end if;
end $$;
rollback;
