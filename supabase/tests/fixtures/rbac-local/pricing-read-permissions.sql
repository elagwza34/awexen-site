begin;
insert into public.pricing_settings (id,installments_enabled,installment_markup_percent,installment_count)
values (1,true,30,3) on conflict (id) do nothing;
insert into auth.users values ('00000000-0000-4000-8000-000000000114','{}');
insert into public.profiles(user_id,role,is_active) values ('00000000-0000-4000-8000-000000000114','viewer',true);
insert into auth.sessions(id,user_id,created_at) values
 ('00000000-0000-4000-8000-000000000115','00000000-0000-4000-8000-000000000114',clock_timestamp());
set local role authenticated;
set local fixture.uid = '00000000-0000-4000-8000-000000000114';
set local fixture.jwt = '{"session_id":"00000000-0000-4000-8000-000000000115"}';
do $$ begin
 if (select count(*) from public.pricing_settings) <> 1 then raise exception 'Public installment terms must remain readable'; end if;
 begin
   perform public.awexen_read_installment_policy();
   raise exception 'Expected administration read to require a permission';
 exception when insufficient_privilege then null;
 end;
end $$;
reset role;
insert into private.awexen_employee_permissions values ('00000000-0000-4000-8000-000000000114','pricing','view',true);
set local role authenticated;
do $$ begin
 if (select count(*) from public.awexen_read_installment_policy()) <> 1 then raise exception 'Expected granted pricing read'; end if;
 begin
   perform public.awexen_update_installment_policy(true,15,3);
   raise exception 'View must not permit edits';
 exception when insufficient_privilege then null;
 end;
end $$;
rollback;
