begin;

do $$
begin
  if to_regprocedure('public.awexen_revoke_employee_sessions(uuid)') is null
    or to_regprocedure('public.awexen_staff_session_active()') is null
  then
    raise exception 'Expected CMS session controls';
  end if;
  if has_function_privilege('anon', 'public.awexen_revoke_employee_sessions(uuid)', 'EXECUTE')
    or has_table_privilege('authenticated', 'private.awexen_staff_session_cutoff', 'UPDATE')
  then
    raise exception 'Session cutoffs require the controlled authorization path';
  end if;
end $$;

rollback;
