begin;

alter table private.awexen_custom_roles
  add column delegated_creator uuid references public.profiles(user_id) on delete set null;

-- Editing an assigned role can change every member's effective permissions.
create function private.awexen_can_edit_delegated_role(custom_role uuid)
returns boolean language sql stable security definer set search_path = ''
as $$
  select exists (select 1 from private.awexen_custom_roles where id = custom_role and delegated_creator = auth.uid())
    and private.awexen_can_delegate_role(custom_role)
    and not exists (select 1 from private.awexen_employee_roles where role_id = custom_role);
$$;
revoke all on function private.awexen_can_edit_delegated_role(uuid) from public, anon, authenticated, service_role;

create or replace function public.awexen_rbac_save_role(target_role_id uuid, role_name text, permission_keys jsonb)
returns uuid language plpgsql security definer set search_path = ''
as $$
declare
  saved_id uuid;
  owner_session boolean;
begin
  lock table private.awexen_delegation_scope, private.awexen_role_permissions,
    private.awexen_employee_roles, private.awexen_employee_permissions in share row exclusive mode;

  owner_session := public.has_awexen_role(array['owner']);
  if not owner_session and not (
    public.has_awexen_role(array['admin']) and public.awexen_has_permission('users','manage')
  ) then
    raise exception 'Role management denied' using errcode = '42501';
  end if;
  if jsonb_typeof(permission_keys) is distinct from 'array' or jsonb_array_length(permission_keys) > (select count(*) from private.awexen_permissions)
    or exists (
      select 1 from jsonb_array_elements_text(permission_keys) k
      where not exists (select 1 from private.awexen_permissions p where p.module || '.' || p.action = k)
    ) then
    raise exception 'Invalid role permissions' using errcode = '22023';
  end if;
  if length(btrim(coalesce(role_name, ''))) not between 1 and 80
    or lower(btrim(role_name)) in ('owner', 'admin', 'editor', 'hr', 'support', 'viewer') then
    raise exception 'Invalid or reserved role name' using errcode = '22023';
  end if;

  if not owner_session and (
    (target_role_id is not null and not private.awexen_can_edit_delegated_role(target_role_id))
    or exists (select 1 from jsonb_array_elements_text(permission_keys) k(key)
      where not private.awexen_can_delegate(split_part(k.key,'.',1),split_part(k.key,'.',2)))
  ) then
    raise exception 'Role change exceeds delegated authority' using errcode = '42501';
  end if;
  if target_role_id is null then
    insert into private.awexen_custom_roles (name, delegated_creator)
    values (btrim(role_name), case when not owner_session then auth.uid() end) returning id into saved_id;
  else
    update private.awexen_custom_roles set name = btrim(role_name) where id = target_role_id returning id into saved_id;
    if not found then raise exception 'Custom role not found' using errcode = '22023'; end if;
  end if;
  delete from private.awexen_role_permissions where role_id = saved_id;
  insert into private.awexen_role_permissions (role_id, module, action)
  select saved_id, p.module, p.action from private.awexen_permissions p
  where permission_keys ? (p.module || '.' || p.action);
  insert into private.awexen_rbac_changes (actor_id, operation, target_id) values (auth.uid(), 'role.save', saved_id);
  return saved_id;
end;
$$;

create or replace function public.awexen_rbac_delete_role(target_role_id uuid)
returns void language plpgsql security definer set search_path = ''
as $$
begin
  lock table private.awexen_delegation_scope, private.awexen_role_permissions,
    private.awexen_employee_roles, private.awexen_employee_permissions in share row exclusive mode;
  if not public.has_awexen_role(array['owner']) and not (
    public.has_awexen_role(array['admin']) and public.awexen_has_permission('users','manage')
    and private.awexen_can_edit_delegated_role(target_role_id)
  ) then
    raise exception 'Role deletion denied' using errcode = '42501';
  end if;
  delete from private.awexen_custom_roles where id = target_role_id;
  if not found then raise exception 'Custom role not found' using errcode = '22023'; end if;
  insert into private.awexen_rbac_changes (actor_id, operation, target_id) values (auth.uid(), 'role.delete', target_role_id);
end;
$$;

create or replace function public.set_awexen_user_access(
  target_user_id uuid,
  new_role text,
  active boolean
)
returns void
language plpgsql security definer
set search_path = ''
as $$
declare
  actor public.profiles%rowtype;
  target public.profiles%rowtype;
begin
  if target_user_id is null or target_user_id = (select auth.uid())
    or active is null or new_role is null
    or new_role not in ('admin', 'editor', 'hr', 'support', 'viewer')
  then
    raise exception 'Employee access change denied' using errcode = '42501';
  end if;

  lock table private.awexen_delegation_scope, private.awexen_role_permissions,
    private.awexen_employee_roles, private.awexen_employee_permissions in share row exclusive mode;
  perform p.user_id from public.profiles p
    where p.user_id in ((select auth.uid()), target_user_id)
    order by p.user_id for update;

  select * into actor from public.profiles where user_id = (select auth.uid());
  select * into target from public.profiles where user_id = target_user_id;
  if not public.awexen_staff_session_active() or actor.user_id is null or not actor.is_active or actor.role not in ('owner', 'admin')
    or target.user_id is null or target.role = 'owner'
    or (actor.role = 'admin' and (
      new_role <> 'viewer'
      or not public.awexen_has_permission('users','suspend')
      or not private.awexen_can_manage_target(target_user_id)
    ))
  then
    raise exception 'Employee access change denied' using errcode = '42501';
  end if;

  if target.role = new_role and target.is_active = active then
    return;
  end if;

  update auth.users
  set raw_app_meta_data = coalesce(raw_app_meta_data, '{}'::jsonb)
    || jsonb_build_object('role', case when active then new_role else 'viewer' end)
  where id = target_user_id;

  update public.profiles
  set role = new_role, is_active = active, updated_at = now()
  where user_id = target_user_id;

  if target.role = 'admin' and new_role <> 'admin' then
    delete from private.awexen_delegation_scope where administrator_id = target_user_id;
  end if;

  insert into public.awexen_employee_access_audit (
    actor_user_id, target_user_id, previous_role, updated_role, previous_active, updated_active
  ) values (
    actor.user_id, target.user_id, target.role, new_role, target.is_active, active
  );
end;
$$;

create or replace function public.awexen_revoke_employee_sessions(target_user_id uuid)
returns void
language plpgsql security definer
set search_path = ''
as $$
declare
  target_role text;
  actor_id uuid := auth.uid();
begin
  if target_user_id is null or target_user_id = actor_id then
    raise exception 'Employee session revocation denied' using errcode = '42501';
  end if;

  lock table private.awexen_delegation_scope, private.awexen_role_permissions,
    private.awexen_employee_roles, private.awexen_employee_permissions in share row exclusive mode;
  perform p.user_id from public.profiles p
  where p.user_id in (actor_id, target_user_id)
  order by p.user_id for update;

  select role into target_role from public.profiles where user_id = target_user_id;
  if target_role is null or target_role = 'owner'
    or (target_role = 'viewer' and not exists (
      select 1 from private.awexen_rbac_changes
      where target_id = target_user_id and operation = 'employee.save'
    ))
    or not public.is_awexen_owner_or_admin()
    or (not public.has_awexen_role(array['owner']) and (
      not public.awexen_has_permission('users','revoke_sessions')
      or not private.awexen_can_manage_target(target_user_id)
    ))
  then
    raise exception 'Employee session revocation denied' using errcode = '42501';
  end if;

  perform private.record_awexen_staff_session_cutoff(target_user_id);
end;
$$;
create function public.awexen_employee_recovery_email(employee uuid)
returns text language plpgsql security definer set search_path = ''
as $$
declare recipient text;
begin
  if employee = auth.uid() or not public.awexen_has_permission('users','reset_password')
    or not (public.has_awexen_role(array['owner']) or (
      public.awexen_has_permission('users','view_sensitive') and private.awexen_can_manage_target(employee)
    )) then
    raise exception 'Employee recovery denied' using errcode = '42501';
  end if;
  select email into recipient from public.profiles p
  where p.user_id = employee and p.role <> 'owner'
    and (p.role <> 'viewer' or exists (
      select 1 from private.awexen_rbac_changes c where c.target_id = p.user_id and c.operation = 'employee.save'
    ));
  if recipient is not null then
    insert into private.awexen_rbac_changes(actor_id, operation, target_id)
    values (auth.uid(),'employee.recovery_requested',employee);
  end if;
  return recipient;
end;
$$;
revoke all on function public.awexen_employee_recovery_email(uuid) from public, anon, authenticated, service_role;
grant execute on function public.awexen_employee_recovery_email(uuid) to authenticated;

create or replace function public.awexen_rbac_directory()
returns jsonb language plpgsql security definer set search_path = ''
as $$
declare owner_session boolean := public.has_awexen_role(array['owner']);
begin
  if not owner_session and not (
    public.has_awexen_role(array['admin'])
    and public.awexen_has_all_permissions('users', array['view','view_sensitive'])
  ) then
    raise exception 'Employee directory access denied' using errcode = '42501';
  end if;
  return jsonb_build_object(
    'registry', coalesce((select jsonb_agg(module || '.' || action order by module, action) from private.awexen_permissions p where owner_session or private.awexen_can_delegate(p.module,p.action)), '[]'),
    'system', coalesce((select jsonb_object_agg(role, permissions) from (
      select role, jsonb_agg(module || '.' || action) as permissions from private.awexen_system_permissions where owner_session group by role
    ) s), '{}'),
    'roles', coalesce((select jsonb_agg(jsonb_build_object(
      'id', r.id, 'name', r.name, 'editable', (owner_session or private.awexen_can_edit_delegated_role(r.id)), 'permissions', coalesce((
        select jsonb_agg(p.module || '.' || p.action order by p.module, p.action)
        from private.awexen_role_permissions p where p.role_id = r.id
      ), '[]')
    ) order by r.name) from private.awexen_custom_roles r where owner_session or private.awexen_can_delegate_role(r.id)), '[]'),
    'employees', coalesce((select jsonb_agg(jsonb_build_object(
      'id', p.user_id, 'email', p.email, 'name', p.full_name, 'role', p.role,
      'active', p.is_active, 'delegation_scope', case when owner_session and p.role = 'admin' then coalesce((
        select jsonb_agg(s.module || '.' || s.action order by s.module,s.action)
        from private.awexen_delegation_scope s where s.administrator_id = p.user_id
      ), '[]') else '[]'::jsonb end, 'custom_role', r.role_id, 'overrides', coalesce((
        select jsonb_object_agg(e.module || '.' || e.action, e.allowed)
        from private.awexen_employee_permissions e where e.employee_id = p.user_id
      ), '{}')
    ) order by p.email)
    from public.profiles p left join private.awexen_employee_roles r on r.employee_id = p.user_id
    where ((owner_session and p.role <> 'viewer') or r.role_id is not null
      or exists (select 1 from private.awexen_employee_permissions e where e.employee_id = p.user_id)
      or exists (select 1 from private.awexen_rbac_changes c where c.target_id = p.user_id and c.operation = 'employee.save')) and (owner_session or private.awexen_can_manage_target(p.user_id))), '[]'),
    'history', case when owner_session or public.awexen_has_permission('users','view_audit') then coalesce((select jsonb_agg(to_jsonb(a) order by a.occurred_at desc) from (
      select * from (
        select actor_id, operation, target_id, occurred_at from private.awexen_rbac_changes
        union all
        select actor_user_id, 'employee.access', target_user_id, occurred_at from public.awexen_employee_access_audit
        union all
        select actor_user_id, 'employee.revoke', target_user_id, revoked_at from private.awexen_staff_session_audit
      ) entries
      where owner_session or private.awexen_can_manage_target(entries.target_id)
      order by occurred_at desc limit 100
    ) a), '[]') else '[]'::jsonb end
  );
end;
$$;

commit;
