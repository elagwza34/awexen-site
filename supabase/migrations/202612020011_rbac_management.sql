begin;

alter table private.awexen_employee_roles
  drop constraint awexen_employee_roles_role_id_fkey,
  add foreign key (role_id) references private.awexen_custom_roles(id) on delete restrict,
  add unique (employee_id);

create table private.awexen_rbac_changes (
  id bigint generated always as identity primary key,
  actor_id uuid not null,
  operation text not null,
  target_id uuid not null,
  occurred_at timestamptz not null default clock_timestamp()
);
alter table private.awexen_rbac_changes enable row level security;
revoke all on private.awexen_rbac_changes from public, anon, authenticated, service_role;

create function private.awexen_require_permission_manager()
returns void language plpgsql security definer set search_path = ''
as $$
begin
  if not public.has_awexen_role(array['owner']) then
    raise exception 'Permission management requires an active owner session' using errcode = '42501';
  end if;
end;
$$;
revoke all on function private.awexen_require_permission_manager() from public, anon, authenticated, service_role;

create function public.awexen_rbac_directory()
returns jsonb language plpgsql security definer set search_path = ''
as $$
begin
  perform private.awexen_require_permission_manager();
  return jsonb_build_object(
    'registry', coalesce((select jsonb_agg(module || '.' || action order by module, action) from private.awexen_permissions), '[]'),
    'system', coalesce((select jsonb_object_agg(role, permissions) from (
      select role, jsonb_agg(module || '.' || action) as permissions from private.awexen_system_permissions group by role
    ) s), '{}'),
    'roles', coalesce((select jsonb_agg(jsonb_build_object(
      'id', r.id, 'name', r.name, 'permissions', coalesce((
        select jsonb_agg(p.module || '.' || p.action order by p.module, p.action)
        from private.awexen_role_permissions p where p.role_id = r.id
      ), '[]')
    ) order by r.name) from private.awexen_custom_roles r), '[]'),
    'employees', coalesce((select jsonb_agg(jsonb_build_object(
      'id', p.user_id, 'email', p.email, 'name', p.full_name, 'role', p.role,
      'active', p.is_active, 'custom_role', r.role_id, 'overrides', coalesce((
        select jsonb_object_agg(e.module || '.' || e.action, e.allowed)
        from private.awexen_employee_permissions e where e.employee_id = p.user_id
      ), '{}')
    ) order by p.email)
    from public.profiles p left join private.awexen_employee_roles r on r.employee_id = p.user_id
    where p.role <> 'viewer' or r.role_id is not null
      or exists (select 1 from private.awexen_employee_permissions e where e.employee_id = p.user_id)
      or exists (select 1 from private.awexen_rbac_changes c where c.target_id = p.user_id and c.operation = 'employee.save')), '[]'),
    'history', coalesce((select jsonb_agg(to_jsonb(a) order by a.occurred_at desc) from (
      select actor_id, operation, target_id, occurred_at from private.awexen_rbac_changes
      union all
      select actor_user_id, 'employee.access', target_user_id, occurred_at from public.awexen_employee_access_audit
      union all
      select actor_user_id, 'employee.revoke', target_user_id, revoked_at from private.awexen_staff_session_audit
      order by occurred_at desc limit 100
    ) a), '[]')
  );
end;
$$;

create function public.awexen_rbac_save_role(target_role_id uuid, role_name text, permission_keys jsonb)
returns uuid language plpgsql security definer set search_path = ''
as $$
declare
  saved_id uuid;
begin
  perform private.awexen_require_permission_manager();
  if jsonb_typeof(permission_keys) is distinct from 'array' or jsonb_array_length(permission_keys) > 124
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

  if target_role_id is null then
    insert into private.awexen_custom_roles (name) values (btrim(role_name)) returning id into saved_id;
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

create function public.awexen_rbac_delete_role(target_role_id uuid)
returns void language plpgsql security definer set search_path = ''
as $$
begin
  perform private.awexen_require_permission_manager();
  delete from private.awexen_custom_roles where id = target_role_id;
  if not found then raise exception 'Custom role not found' using errcode = '22023'; end if;
  insert into private.awexen_rbac_changes (actor_id, operation, target_id) values (auth.uid(), 'role.delete', target_role_id);
end;
$$;

create function public.awexen_rbac_save_employee(target_employee_id uuid, employee_name text, custom_role_id uuid, permission_overrides jsonb)
returns void language plpgsql security definer set search_path = ''
as $$
begin
  perform private.awexen_require_permission_manager();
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

revoke all on function public.awexen_rbac_directory(), public.awexen_rbac_save_role(uuid,text,jsonb),
  public.awexen_rbac_delete_role(uuid), public.awexen_rbac_save_employee(uuid,text,uuid,jsonb)
  from public, anon, authenticated, service_role;
grant execute on function public.awexen_rbac_directory(), public.awexen_rbac_save_role(uuid,text,jsonb),
  public.awexen_rbac_delete_role(uuid), public.awexen_rbac_save_employee(uuid,text,uuid,jsonb) to authenticated;

drop trigger awexen_staff_status_changed on public.profiles;
create trigger awexen_staff_status_changed
after update of is_active on public.profiles
for each row
when (old.is_active is distinct from new.is_active)
execute function private.awexen_staff_status_changed();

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
    or (target_role = 'admin' and not public.has_awexen_role(array['owner']))
  then
    raise exception 'Employee session revocation denied' using errcode = '42501';
  end if;

  perform private.record_awexen_staff_session_cutoff(target_user_id);
end;
$$;
commit;
