do $$
begin
  if to_regclass('public.courses') is not null
    or to_regclass('public.course_enrollments') is not null
    or to_regclass('public.commerce_coursebooking') is not null
    or to_regclass('public.lms_catalog_sync_status') is not null
    or to_regprocedure('public.lms_can_manage_portfolio()') is not null
    or to_regprocedure('public.lms_can_review_payments()') is not null
    or exists (select 1 from private.awexen_permissions where module <> 'calculator')
    or exists (select 1 from private.awexen_employee_permissions where module <> 'calculator')
    or exists (select 1 from private.awexen_role_permissions where module <> 'calculator')
    or exists (select 1 from private.awexen_system_permissions where module <> 'calculator')
  then
    raise exception 'Retired objects or permission bindings remain';
  end if;
  if (select count(*) from auth.users) <> 1
    or (select count(*) from public.accounts_user) <> 1
    or (select count(*) from public.profiles where role = 'owner') <> 1
    or (select count(*) from public.audit_auditevent where actor_id = 1 and organization_id = 1) <> 1
    or (select amount from public.crm_payments where id=1) is distinct from 1200
    or (select amount from public.quote_requests where id=1) is distinct from 1000
    or (select count(*) from public.portfolio_projects) <> 1
    or (select count(*) from public.site_settings where name = 'AWEXEN') <> 1
    or (select count(*) from private.awexen_employee_permissions where module = 'calculator') <> 1
  then
    raise exception 'Shared data or authorization changed';
  end if;
  begin
    delete from public.audit_auditevent where id=1;
    raise exception 'Audit protection was lost';
  exception when sqlstate '55000' then null;
  end;
end $$;

grant usage on schema storage to authenticated;
set role authenticated;
do $$
begin
  if (select count(*) from storage.objects) <> 1
    or not exists (select 1 from storage.objects where bucket_id='portfolio-media')
  then
    raise exception 'Storage boundary did not preserve only shared access';
  end if;
end $$;
reset role;
