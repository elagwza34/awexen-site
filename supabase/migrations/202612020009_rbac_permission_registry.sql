begin;

create table private.awexen_permissions (
  module text not null,
  action text not null,
  primary key (module, action)
);

insert into private.awexen_permissions (module, action) values
  ('overview', 'view'),
  ('analytics', 'view'),
  ('analytics', 'export'),
  ('monitoring', 'view'),
  ('monitoring', 'manage'),
  ('messages', 'view'),
  ('messages', 'edit'),
  ('messages', 'delete'),
  ('messages', 'view_sensitive'),
  ('support', 'view'),
  ('support', 'create'),
  ('support', 'edit'),
  ('support', 'manage'),
  ('support', 'view_sensitive'),
  ('quotes', 'view'),
  ('quotes', 'edit'),
  ('quotes', 'delete'),
  ('quotes', 'export'),
  ('quotes', 'view_sensitive'),
  ('quotes', 'view_financial'),
  ('calculator', 'view'),
  ('calculator', 'create'),
  ('calculator', 'edit'),
  ('calculator', 'delete'),
  ('calculator', 'publish'),
  ('calculator', 'export'),
  ('calculator', 'manage'),
  ('calculator', 'view_sensitive'),
  ('calculator', 'view_financial'),
  ('offers', 'view'),
  ('offers', 'create'),
  ('offers', 'edit'),
  ('offers', 'delete'),
  ('offers', 'publish'),
  ('offers', 'view_financial'),
  ('initiative', 'view'),
  ('initiative', 'edit'),
  ('initiative', 'delete'),
  ('initiative', 'view_sensitive'),
  ('newsletter', 'view'),
  ('newsletter', 'edit'),
  ('newsletter', 'delete'),
  ('newsletter', 'view_sensitive'),
  ('clients', 'view'),
  ('clients', 'create'),
  ('clients', 'edit'),
  ('clients', 'delete'),
  ('clients', 'export'),
  ('clients', 'manage'),
  ('clients', 'view_sensitive'),
  ('clients', 'view_financial'),
  ('portfolio', 'view'),
  ('portfolio', 'create'),
  ('portfolio', 'edit'),
  ('portfolio', 'delete'),
  ('portfolio', 'publish'),
  ('portfolio', 'manage'),
  ('blog', 'view'),
  ('blog', 'create'),
  ('blog', 'edit'),
  ('blog', 'delete'),
  ('blog', 'publish'),
  ('trusted_logos', 'view'),
  ('trusted_logos', 'create'),
  ('trusted_logos', 'edit'),
  ('trusted_logos', 'delete'),
  ('trusted_logos', 'manage'),
  ('jobs', 'view'),
  ('jobs', 'create'),
  ('jobs', 'edit'),
  ('jobs', 'delete'),
  ('jobs', 'publish'),
  ('applications', 'view'),
  ('applications', 'edit'),
  ('applications', 'delete'),
  ('applications', 'view_sensitive'),
  ('courses', 'view'),
  ('courses', 'edit'),
  ('courses', 'manage'),
  ('lms', 'view'),
  ('lms', 'create'),
  ('lms', 'edit'),
  ('lms', 'delete'),
  ('lms', 'publish'),
  ('lms', 'manage'),
  ('approvals', 'view'),
  ('approvals', 'approve'),
  ('approvals', 'reject'),
  ('approvals', 'publish'),
  ('enrollments', 'view'),
  ('enrollments', 'approve'),
  ('enrollments', 'reject'),
  ('enrollments', 'view_sensitive'),
  ('enrollments', 'view_financial'),
  ('ai', 'view'),
  ('ai', 'edit'),
  ('ai', 'manage'),
  ('knowledge', 'view'),
  ('knowledge', 'create'),
  ('knowledge', 'edit'),
  ('knowledge', 'delete'),
  ('knowledge', 'manage'),
  ('inquiries', 'view'),
  ('inquiries', 'edit'),
  ('inquiries', 'delete'),
  ('inquiries', 'view_sensitive'),
  ('pricing', 'view'),
  ('pricing', 'edit'),
  ('pricing', 'view_financial'),
  ('users', 'view'),
  ('users', 'create'),
  ('users', 'edit'),
  ('users', 'manage'),
  ('users', 'view_sensitive'),
  ('users', 'assign_role'),
  ('users', 'assign_permission'),
  ('users', 'suspend'),
  ('users', 'reset_password'),
  ('users', 'revoke_sessions'),
  ('users', 'view_audit'),
  ('settings', 'view'),
  ('settings', 'edit'),
  ('settings', 'manage'),
  ('settings', 'view_sensitive');

-- Only permissions already enforced by module entry points can have system defaults.
create table private.awexen_system_permissions (
  role text not null check (role in ('owner', 'admin', 'editor', 'hr', 'support')),
  module text not null,
  action text not null,
  primary key (role, module, action),
  foreign key (module, action) references private.awexen_permissions(module, action)
);
insert into private.awexen_system_permissions values
  ('owner', 'monitoring', 'view'), ('admin', 'monitoring', 'view');

create table private.awexen_custom_roles (
  id uuid primary key default gen_random_uuid(),
  name text not null unique check (length(btrim(name)) between 1 and 80)
);

create table private.awexen_role_permissions (
  role_id uuid not null references private.awexen_custom_roles(id) on delete cascade,
  module text not null,
  action text not null,
  primary key (role_id, module, action),
  foreign key (module, action) references private.awexen_permissions(module, action)
);

create table private.awexen_employee_roles (
  employee_id uuid not null references public.profiles(user_id) on delete cascade,
  role_id uuid not null references private.awexen_custom_roles(id) on delete cascade,
  primary key (employee_id, role_id)
);

create table private.awexen_employee_permissions (
  employee_id uuid not null references public.profiles(user_id) on delete cascade,
  module text not null,
  action text not null,
  allowed boolean not null,
  primary key (employee_id, module, action),
  foreign key (module, action) references private.awexen_permissions(module, action)
);

alter table private.awexen_system_permissions enable row level security;
revoke all on private.awexen_system_permissions from public, anon, authenticated, service_role;
alter table private.awexen_permissions enable row level security;
alter table private.awexen_custom_roles enable row level security;
alter table private.awexen_role_permissions enable row level security;
alter table private.awexen_employee_roles enable row level security;
alter table private.awexen_employee_permissions enable row level security;
revoke all on private.awexen_permissions, private.awexen_custom_roles,
  private.awexen_role_permissions, private.awexen_employee_roles,
  private.awexen_employee_permissions from public, anon, authenticated, service_role;

create function public.awexen_has_permission(requested_module text, requested_action text)
returns boolean
language sql stable security definer
set search_path = ''
as $$
  select public.awexen_staff_session_active()
    and exists (
      select 1 from private.awexen_permissions
      where module = requested_module and action = requested_action
    )
    and coalesce(
      (
        select allowed from private.awexen_employee_permissions
        where employee_id = (select auth.uid())
          and module = requested_module and action = requested_action
      ),
      exists (
        select 1 from public.profiles u
        join private.awexen_system_permissions p on p.role = u.role
        where u.user_id = (select auth.uid())
          and p.module = requested_module and p.action = requested_action
      ) or exists (
        select 1 from private.awexen_employee_roles r
        join private.awexen_role_permissions p on p.role_id = r.role_id
        where r.employee_id = (select auth.uid())
          and p.module = requested_module and p.action = requested_action
      )
    );
$$;
revoke all on function public.awexen_has_permission(text, text) from public, anon, authenticated, service_role;
grant execute on function public.awexen_has_permission(text, text) to authenticated;

commit;
