begin;

create table private.awexen_delegation_scope (
  administrator_id uuid not null references public.profiles(user_id) on delete cascade,
  module text not null check (module <> 'users'),
  action text not null,
  primary key (administrator_id,module,action),
  foreign key (module,action) references private.awexen_permissions(module,action) on delete cascade
);
alter table private.awexen_delegation_scope enable row level security;
revoke all on private.awexen_delegation_scope from public, anon, authenticated, service_role;

create function public.awexen_set_delegation_scope(administrator uuid, permission_keys jsonb)
returns void language plpgsql security definer set search_path = ''
as $$
begin
  perform private.awexen_require_permission_manager();
  lock table private.awexen_delegation_scope in share row exclusive mode;
  if not exists (select 1 from public.profiles where user_id = administrator and role = 'admin')
    or jsonb_typeof(permission_keys) is distinct from 'array' then
    raise exception 'Invalid delegation scope' using errcode = '22023';
  end if;
  if exists (
    select 1 from jsonb_array_elements_text(permission_keys) k(key)
    where not exists (
      select 1 from private.awexen_permissions p where p.module <> 'users' and p.module || '.' || p.action = k.key
    )
  ) then
    raise exception 'Invalid delegated permission' using errcode = '22023';
  end if;
  delete from private.awexen_delegation_scope where administrator_id = administrator;
  insert into private.awexen_delegation_scope
  select administrator,p.module,p.action from private.awexen_permissions p
  where permission_keys ? (p.module || '.' || p.action);
  insert into private.awexen_rbac_changes(actor_id, operation, target_id)
  values (auth.uid(),'employee.delegation_scope',administrator);
end;
$$;
revoke all on function public.awexen_set_delegation_scope(uuid,jsonb) from public, anon, authenticated, service_role;
grant execute on function public.awexen_set_delegation_scope(uuid,jsonb) to authenticated;

create function private.awexen_can_delegate(requested_module text, requested_action text)
returns boolean language sql stable security definer set search_path = ''
as $$
  select exists (
    select 1 from private.awexen_delegation_scope
    where administrator_id = auth.uid() and module = requested_module and action = requested_action
  );
$$;

create function private.awexen_can_delegate_role(custom_role uuid)
returns boolean language sql stable security definer set search_path = ''
as $$
  select custom_role is null or (
    exists (select 1 from private.awexen_custom_roles where id = custom_role)
    and not exists (
      select 1 from private.awexen_role_permissions
      where role_id = custom_role and not private.awexen_can_delegate(module,action)
    )
  );
$$;

create function private.awexen_can_manage_target(employee uuid)
returns boolean language sql stable security definer set search_path = ''
as $$
  select public.has_awexen_role(array['admin']) and employee <> auth.uid()
    and exists (select 1 from public.profiles where user_id = employee and role = 'viewer')
    and exists (
      select 1 from private.awexen_rbac_changes where target_id = employee and operation = 'employee.save'
    )
    and not exists (
      select 1 from private.awexen_employee_roles
      where employee_id = employee and not private.awexen_can_delegate_role(role_id)
    )
    and not exists (
      select 1 from private.awexen_employee_permissions
      where employee_id = employee and not private.awexen_can_delegate(module,action)
    );
$$;
revoke all on function private.awexen_can_delegate(text,text), private.awexen_can_delegate_role(uuid),
  private.awexen_can_manage_target(uuid) from public, anon, authenticated, service_role;

create or replace function public.awexen_rbac_save_employee(target_employee_id uuid, employee_name text, custom_role_id uuid, permission_overrides jsonb)
returns void language plpgsql security definer set search_path = ''
as $$
declare
  owner_session boolean;
  previous_name text;
  previous_role uuid;
  previous_overrides jsonb;
begin
  -- Serialize these decisions with changes to permission bindings and scope.
  lock table private.awexen_delegation_scope, private.awexen_role_permissions,
    private.awexen_employee_roles, private.awexen_employee_permissions in share row exclusive mode;
  perform p.user_id from public.profiles p
    where p.user_id in (auth.uid(), target_employee_id) order by p.user_id for update;
  owner_session := public.has_awexen_role(array['owner']);
  if not owner_session and not private.awexen_can_manage_target(target_employee_id) then
    raise exception 'Employee change denied' using errcode = '42501';
  end if;
  if jsonb_typeof(permission_overrides) is distinct from 'object'
    or exists (
      select 1 from jsonb_each(permission_overrides) e
      where jsonb_typeof(e.value) <> 'boolean'
        or not exists (select 1 from private.awexen_permissions p where p.module || '.' || p.action = e.key)
    ) then
    raise exception 'Invalid employee overrides' using errcode = '22023';
  end if;
  if length(btrim(coalesce(employee_name, ''))) not between 1 and 180 then
    raise exception 'Invalid employee name' using errcode = '22023';
  end if;
  if not owner_session then
    select full_name into previous_name from public.profiles where user_id = target_employee_id;
    select role_id into previous_role from private.awexen_employee_roles where employee_id = target_employee_id;
    select coalesce(jsonb_object_agg(module || '.' || action, allowed), '{}')
      into previous_overrides from private.awexen_employee_permissions where employee_id = target_employee_id;

    if (previous_name is distinct from btrim(employee_name) and not public.awexen_has_permission('users','edit'))
      or (previous_role is distinct from custom_role_id and (
        not public.awexen_has_permission('users','assign_role')
        or not private.awexen_can_delegate_role(custom_role_id)
      ))
      or (previous_overrides <> permission_overrides and (
        not public.awexen_has_permission('users','assign_permission')
        or exists (
          select 1 from jsonb_object_keys(permission_overrides) as requested(key)
          where not private.awexen_can_delegate(split_part(key,'.',1),split_part(key,'.',2))
        )
      )) then
      raise exception 'Employee change exceeds delegated authority' using errcode = '42501';
    end if;
    if previous_name is not distinct from btrim(employee_name)
      and previous_role is not distinct from custom_role_id
      and previous_overrides = permission_overrides then
      return;
    end if;
  end if;

  update public.profiles set full_name = btrim(employee_name), updated_at = now()
  where user_id = target_employee_id and role <> 'owner' and user_id <> auth.uid();
  if not found then raise exception 'Employee change denied' using errcode = '42501'; end if;

  delete from private.awexen_employee_roles where employee_id = target_employee_id;
  if custom_role_id is not null then
    insert into private.awexen_employee_roles (employee_id, role_id) values (target_employee_id, custom_role_id);
  end if;
  delete from private.awexen_employee_permissions where employee_id = target_employee_id;
  insert into private.awexen_employee_permissions (employee_id, module, action, allowed)
  select target_employee_id, p.module, p.action, e.value::boolean
  from jsonb_each(permission_overrides) e join private.awexen_permissions p on p.module || '.' || p.action = e.key;
  insert into private.awexen_rbac_changes (actor_id, operation, target_id)
  values (auth.uid(), 'employee.save', target_employee_id);
end;
$$;

commit;
