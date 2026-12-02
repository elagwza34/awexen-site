begin;

insert into private.awexen_system_permissions (role, module, action)
values ('owner', 'analytics', 'view'), ('admin', 'analytics', 'view')
on conflict do nothing;

commit;
