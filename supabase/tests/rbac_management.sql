do $$
begin
  if to_regprocedure('public.awexen_rbac_directory()') is null
    or to_regprocedure('public.awexen_rbac_save_role(uuid,text,jsonb)') is null
    or to_regprocedure('public.awexen_rbac_save_employee(uuid,text,uuid,jsonb)') is null then
    raise exception 'Missing role management contract';
  end if;
  if has_function_privilege('anon', 'public.awexen_rbac_directory()', 'EXECUTE')
    or has_table_privilege('authenticated', 'private.awexen_employee_permissions', 'UPDATE') then
    raise exception 'Unexpected employee administration privileges';
  end if;
end $$;
