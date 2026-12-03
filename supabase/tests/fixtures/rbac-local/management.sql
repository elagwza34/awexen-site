begin;
insert into auth.users values
 ('00000000-0000-4000-8000-000000000041', '{}'),
 ('00000000-0000-4000-8000-000000000042', '{}');
insert into public.profiles (user_id, role, is_active) values
 ('00000000-0000-4000-8000-000000000041', 'owner', true),
 ('00000000-0000-4000-8000-000000000042', 'viewer', true);
insert into auth.sessions (id, user_id, created_at) values
 ('00000000-0000-4000-8000-000000000043', '00000000-0000-4000-8000-000000000041', clock_timestamp()),
 ('00000000-0000-4000-8000-000000000044', '00000000-0000-4000-8000-000000000042', clock_timestamp());
set local role authenticated;
set local fixture.uid = '00000000-0000-4000-8000-000000000041';
set local fixture.jwt = '{"session_id":"00000000-0000-4000-8000-000000000043"}';

do $$
declare
  original uuid;
  duplicate uuid;
  employee uuid := '00000000-0000-4000-8000-000000000042';
begin
  perform public.awexen_update_installment_policy(true, 25, 4);
  original := public.awexen_rbac_save_role(null, 'Fixture writer', '["calculator.edit"]');
  duplicate := public.awexen_rbac_save_role(null, 'Fixture writer copy', '["calculator.edit"]');
  perform public.awexen_rbac_delete_role(duplicate);
  perform public.awexen_rbac_save_employee(employee, 'Fixture employee', original, '{"calculator.view":true}');
  if jsonb_array_length(public.awexen_rbac_directory()->'registry') <> 101 then
    raise exception 'Expected all active post-LMS permissions in directory';
  end if;
  begin
    perform public.awexen_rbac_delete_role(original);
    raise exception 'Assigned role deletion must be rejected';
  exception when foreign_key_violation then null;
  end;
end $$;

set local fixture.uid = '00000000-0000-4000-8000-000000000042';
set local fixture.jwt = '{"session_id":"00000000-0000-4000-8000-000000000044"}';
do $$ begin
  if not public.awexen_has_all_permissions('calculator', array['view','edit'])
    or public.awexen_has_permission('calculator','publish')
    or public.awexen_has_all_permissions('calculator', array[]::text[]) then
    raise exception 'Expected independent view and edit grants';
  end if;
  begin
    perform public.awexen_update_installment_policy(false, 10, 2);
    raise exception 'Expected pricing edit permission';
  exception when insufficient_privilege then null;
  end;
  begin
    perform public.awexen_rbac_directory();
    raise exception 'Expected owner-only directory';
  exception when insufficient_privilege then null;
  end;
end $$;

set local fixture.uid = '00000000-0000-4000-8000-000000000041';
set local fixture.jwt = '{"session_id":"00000000-0000-4000-8000-000000000043"}';
select public.awexen_revoke_employee_sessions('00000000-0000-4000-8000-000000000042');
set local fixture.uid = '00000000-0000-4000-8000-000000000042';
set local fixture.jwt = '{"session_id":"00000000-0000-4000-8000-000000000044"}';
do $$ begin
  if public.awexen_has_any_dashboard_access() then raise exception 'Revoked granular staff session retained dashboard access'; end if;
end $$;
rollback;
