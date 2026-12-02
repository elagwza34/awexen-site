begin;
insert into private.awexen_system_permissions (role,module,action) values
 ('owner','calculator','create'),('owner','calculator','delete'),
 ('admin','calculator','create'),('admin','calculator','delete');
commit;
