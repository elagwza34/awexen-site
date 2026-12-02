begin;

-- Only the Edge service can register the identity returned by Auth invitation.
create function public.awexen_register_invited_employee(inviter_id uuid, invited_user_id uuid, employee_name text)
returns void
language plpgsql security definer set search_path = ''
as $$
begin
  if invited_user_id is null or invited_user_id = inviter_id
    or not exists (
      select 1 from public.profiles
      where user_id = inviter_id and role in ('owner', 'admin') and is_active
    )
    or not private.awexen_employee_has_permission(inviter_id, 'users', 'create') then
    raise exception 'Employee invitation denied' using errcode = '42501';
  end if;

  if length(btrim(coalesce(employee_name, ''))) not between 1 and 180 then
    raise exception 'Invalid employee name' using errcode = '22023';
  end if;

  update public.profiles set full_name = btrim(employee_name), updated_at = now()
  where user_id = invited_user_id and role = 'viewer';
  if not found then raise exception 'Invited employee profile unavailable' using errcode = '42501'; end if;

  insert into private.awexen_rbac_changes (actor_id, operation, target_id)
  values (inviter_id, 'employee.save', invited_user_id);
end;
$$;

revoke all on function public.awexen_register_invited_employee(uuid,uuid,text)
from public, anon, authenticated, service_role;
grant execute on function public.awexen_register_invited_employee(uuid,uuid,text) to service_role;

commit;
