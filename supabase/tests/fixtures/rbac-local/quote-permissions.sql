begin;
insert into auth.users values ('00000000-0000-4000-8000-000000000094','{}');
insert into public.profiles(user_id,role,is_active) values ('00000000-0000-4000-8000-000000000094','viewer',true);
insert into auth.sessions(id,user_id,created_at) values
 ('00000000-0000-4000-8000-000000000095','00000000-0000-4000-8000-000000000094',clock_timestamp());
insert into public.quote_requests(id,name,email,status,quoted_amount) values
 (1,'Fixture contact','contact@example.invalid','quoted',1500),
 (2,'Fixture lead','lead@example.invalid','new',null);
insert into private.awexen_employee_permissions values
 ('00000000-0000-4000-8000-000000000094','quotes','view',true),
 ('00000000-0000-4000-8000-000000000094','quotes','view_sensitive',true);
set local role authenticated;
set local fixture.uid = '00000000-0000-4000-8000-000000000094';
set local fixture.jwt = '{"session_id":"00000000-0000-4000-8000-000000000095"}';
do $$
begin
 if exists (select 1 from public.quote_requests) then raise exception 'Expected remaining financial grant'; end if;
end $$;
reset role;

insert into private.awexen_employee_permissions values
 ('00000000-0000-4000-8000-000000000094','quotes','view_financial',true);
set local role authenticated;
do $$
begin
 if (select count(*) from public.quote_requests) <> 2 then raise exception 'Expected quote visibility'; end if;
 update public.quote_requests set status='accepted' where id=1;
 if found then raise exception 'Read unexpectedly permits editing'; end if;
 begin
   perform public.awexen_quote_for_print(1);
   raise exception 'Read unexpectedly permits export';
 exception when insufficient_privilege then null;
 end;
end $$;
reset role;

insert into private.awexen_employee_permissions values
 ('00000000-0000-4000-8000-000000000094','quotes','edit',true),
 ('00000000-0000-4000-8000-000000000094','quotes','export',true),
 ('00000000-0000-4000-8000-000000000094','quotes','delete',true);
set local role authenticated;
do $$
declare result jsonb;
begin
 update public.quote_requests set status='accepted' where id=1;
 if not found or (select quoted_amount from public.awexen_quote_for_print(1)) <> 1500 then
   raise exception 'Expected authorized edit and export';
 end if;
 result := public.awexen_admin_delete_records('quote_requests',array['1','2']);
 if result->>'archived' <> '1' or result->>'deleted' <> '1'
   or exists (select 1 from public.awexen_quote_for_print(1)) then
   raise exception 'Expected financed record archive and ordinary deletion';
 end if;
end $$;
rollback;
