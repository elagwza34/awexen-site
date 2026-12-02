begin;
alter table public.initiative_applications add column applicant_name text, add column business_name text;
insert into auth.users values ('00000000-0000-4000-8000-000000000126','{}');
insert into public.profiles(user_id,role,is_active) values ('00000000-0000-4000-8000-000000000126','viewer',true);
insert into auth.sessions(id,user_id,created_at) values
 ('00000000-0000-4000-8000-000000000127','00000000-0000-4000-8000-000000000126',clock_timestamp());
insert into public.contact_messages(id,name,email,status) values (126,'Fixture','fixture@example.invalid','new');
insert into public.initiative_applications(id,status,applicant_name) values (126,'new','Fixture applicant');
insert into public.newsletter_subscribers(id,email,is_active) values (126,'fixture@example.invalid',true);
insert into public.ai_inquiries(id,question,status) values ('00000000-0000-4000-8000-000000000128','Fixture question','new');
insert into private.awexen_employee_permissions
select '00000000-0000-4000-8000-000000000126',module,'view',true
from unnest(array['messages','initiative','newsletter','inquiries']) m(module);
set local role authenticated;
set local fixture.uid = '00000000-0000-4000-8000-000000000126';
set local fixture.jwt = '{"session_id":"00000000-0000-4000-8000-000000000127"}';
do $$ begin
 if exists(select 1 from public.contact_messages) or exists(select 1 from public.initiative_applications)
   or exists(select 1 from public.newsletter_subscribers) or exists(select 1 from public.ai_inquiries) then
   raise exception 'View alone must not disclose sensitive inbox rows';
 end if;
end $$;
reset role;
insert into private.awexen_employee_permissions
select '00000000-0000-4000-8000-000000000126',module,'view_sensitive',true
from unnest(array['messages','initiative','newsletter','inquiries']) m(module);
set local role authenticated;
do $$ begin
 if (select count(*) from public.contact_messages) <> 1 or (select count(*) from public.initiative_applications) <> 1
   or (select count(*) from public.newsletter_subscribers) <> 1 or (select count(*) from public.ai_inquiries) <> 1 then
   raise exception 'Expected authorized inbox reads';
 end if;
 begin
   perform public.awexen_admin_delete_records('contact_messages',array['126']);
   raise exception 'Read permissions must not grant deletion';
 exception when insufficient_privilege then null;
 end;
 update public.ai_inquiries set status='resolved';
 if found then raise exception 'Read permissions must not grant status edits'; end if;
 update public.initiative_applications set status='reviewing' where id=126;
 if found then raise exception 'Initiative read permissions must not grant status edits'; end if;
 update public.newsletter_subscribers set is_active=false where id=126;
 if found then raise exception 'Newsletter read permissions must not grant status edits'; end if;
end $$;
reset role;
insert into private.awexen_employee_permissions
select '00000000-0000-4000-8000-000000000126',module,'delete',true
from unnest(array['messages','initiative','newsletter','inquiries']) m(module);
insert into private.awexen_employee_permissions values ('00000000-0000-4000-8000-000000000126','inquiries','edit',true);
insert into private.awexen_employee_permissions values
 ('00000000-0000-4000-8000-000000000126','initiative','edit',true),
 ('00000000-0000-4000-8000-000000000126','newsletter','edit',true);
set local role authenticated;
do $$ begin
 update public.ai_inquiries set status='resolved';
 if not found then raise exception 'Expected granted status edit'; end if;
 update public.initiative_applications set status='reviewing' where id=126;
 if not found then raise exception 'Expected granted initiative status edit'; end if;
 update public.newsletter_subscribers set is_active=false where id=126;
 if not found then raise exception 'Expected granted newsletter status edit'; end if;
 if public.awexen_admin_delete_records('contact_messages',array['126'])->>'deleted' <> '1'
   or public.awexen_admin_delete_records('initiative_applications',array['126'])->>'deleted' <> '1'
   or public.awexen_admin_delete_records('newsletter_subscribers',array['126'])->>'deleted' <> '1'
   or public.awexen_admin_delete_records('ai_inquiries',array['00000000-0000-4000-8000-000000000128'])->>'deleted' <> '1' then
   raise exception 'Expected scoped inbox deletions';
 end if;
end $$;
rollback;
