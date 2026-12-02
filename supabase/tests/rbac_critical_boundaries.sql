begin;

do $$
begin
  if has_table_privilege('authenticated', 'public.profiles', 'UPDATE')
    or has_table_privilege('authenticated', 'public.profiles', 'DELETE')
    or has_table_privilege('authenticated', 'public.profiles', 'INSERT')
    or has_function_privilege('anon', 'public.set_awexen_user_access(uuid,text,boolean)', 'EXECUTE')
  then
    raise exception 'Employee writes must go through the authorized RPC';
  end if;

  if has_table_privilege('authenticated', 'public.awexen_employee_access_audit', 'INSERT')
    or has_table_privilege('authenticated', 'public.awexen_employee_access_audit', 'UPDATE')
    or has_table_privilege('authenticated', 'public.awexen_employee_access_audit', 'DELETE')
  then
    raise exception 'Employee access audit must be append-only through the authorized RPC';
  end if;

end
$$;

rollback;
