begin;
insert into private.awexen_system_permissions (role,module,action) values
 ('owner','users','create'),('owner','users','reset_password');
commit;
