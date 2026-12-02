begin;

create temporary table obsolete_awexen_permissions (
  module text not null,
  action text not null,
  primary key (module, action)
) on commit drop;

insert into obsolete_awexen_permissions values
  ('analytics', 'export'),
  ('monitoring', 'manage'),
  ('messages', 'edit'),
  ('calculator', 'export'),
  ('pricing', 'view_financial');

delete from private.awexen_employee_permissions using obsolete_awexen_permissions
where (awexen_employee_permissions.module, awexen_employee_permissions.action) =
  (obsolete_awexen_permissions.module, obsolete_awexen_permissions.action);
delete from private.awexen_role_permissions using obsolete_awexen_permissions
where (awexen_role_permissions.module, awexen_role_permissions.action) =
  (obsolete_awexen_permissions.module, obsolete_awexen_permissions.action);
delete from private.awexen_system_permissions using obsolete_awexen_permissions
where (awexen_system_permissions.module, awexen_system_permissions.action) =
  (obsolete_awexen_permissions.module, obsolete_awexen_permissions.action);
delete from private.awexen_permissions using obsolete_awexen_permissions
where (awexen_permissions.module, awexen_permissions.action) =
  (obsolete_awexen_permissions.module, obsolete_awexen_permissions.action);

commit;
