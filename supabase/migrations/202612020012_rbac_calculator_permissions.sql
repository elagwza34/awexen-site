begin;

insert into private.awexen_system_permissions (role, module, action)
select r.role, p.module, p.action
from (values ('owner'), ('admin')) r(role)
cross join private.awexen_permissions p
where p.module = 'calculator'
  and p.action in ('view', 'edit', 'publish', 'manage', 'view_sensitive', 'view_financial');

create function public.awexen_has_all_permissions(requested_module text, requested_actions text[])
returns boolean language sql stable set search_path = ''
as $$
  select coalesce(cardinality(requested_actions) > 0, false)
    and not exists (
      select 1 from unnest(requested_actions) a(action)
      where public.awexen_has_permission(requested_module, a.action) is distinct from true
    );
$$;
revoke all on function public.awexen_has_all_permissions(text,text[]) from public, anon, authenticated, service_role;
grant execute on function public.awexen_has_all_permissions(text,text[]) to authenticated;

create function public.awexen_has_any_dashboard_access()
returns boolean language sql stable set search_path = ''
as $$
  select public.awexen_has_permission('monitoring', 'view')
    or public.awexen_has_permission('calculator', 'view');
$$;
revoke all on function public.awexen_has_any_dashboard_access() from public, anon, authenticated, service_role;
grant execute on function public.awexen_has_any_dashboard_access() to authenticated;

commit;
