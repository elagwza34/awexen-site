begin;
insert into auth.users values ('00000000-0000-4000-8000-000000000096','{}');
insert into public.profiles(user_id,role,is_active) values ('00000000-0000-4000-8000-000000000096','viewer',true);
insert into auth.sessions(id,user_id,created_at) values
 ('00000000-0000-4000-8000-000000000097','00000000-0000-4000-8000-000000000096',clock_timestamp());
set local role anon;
do $$ begin
 if (select count(name) from public.site_settings) <> 1 then raise exception 'Public branding must remain readable'; end if;
 if has_function_privilege(current_user,'public.awexen_read_site_settings()','EXECUTE') then raise exception 'Admin RPC is public'; end if;
end $$;
reset role;
insert into private.awexen_employee_permissions values
 ('00000000-0000-4000-8000-000000000096','settings','view',true),
 ('00000000-0000-4000-8000-000000000096','settings','edit',true);
set local role authenticated;
set local fixture.uid = '00000000-0000-4000-8000-000000000096';
set local fixture.jwt = '{"session_id":"00000000-0000-4000-8000-000000000097"}';
do $$ begin
 if public.awexen_read_site_settings() ? 'analytics_id'
   or has_column_privilege(current_user,'public.site_settings','analytics_id','SELECT')
   or has_column_privilege(current_user,'public.site_settings','name','UPDATE')
 then raise exception 'Unexpected direct settings privilege'; end if;
 perform public.awexen_save_site_settings('{"name":"New fixture name"}');
 if public.awexen_read_site_settings()->>'name' <> 'New fixture name' then raise exception 'Expected regular settings edit'; end if;
 begin
   perform public.awexen_save_site_settings('{"analytics_id":"DENIED"}');
   raise exception 'Generic edit unexpectedly enabled tracking mutation';
 exception when insufficient_privilege then null;
 end;
end $$;
reset role;
insert into private.awexen_employee_permissions values
 ('00000000-0000-4000-8000-000000000096','settings','view_sensitive',true),
 ('00000000-0000-4000-8000-000000000096','settings','manage',true);
set local role authenticated;
do $$ begin
 if public.awexen_read_site_settings()->>'analytics_id' <> 'FIXTURE-ANALYTICS' then raise exception 'Expected protected read'; end if;
 perform public.awexen_save_site_settings('{"analytics_id":"NEW-FIXTURE"}');
 if public.awexen_read_site_settings()->>'analytics_id' <> 'NEW-FIXTURE' then raise exception 'Expected protected edit'; end if;
end $$;
rollback;
