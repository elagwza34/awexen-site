begin;

insert into private.awexen_system_permissions (role, module, action)
select r.role, p.module, p.action
from private.awexen_permissions p
cross join (values ('owner'), ('admin'), ('support')) r(role)
where p.module = 'quotes' and (r.role <> 'support' or p.action <> 'delete');

alter policy "Allow admins to read quote_requests" on public.quote_requests
using ((select public.awexen_has_all_permissions('quotes', array['view','view_sensitive','view_financial'])));
alter policy "Allow admins to update quote_requests" on public.quote_requests
using ((select public.awexen_has_all_permissions('quotes', array['view','view_sensitive','view_financial','edit'])))
with check ((select public.awexen_has_all_permissions('quotes', array['view','view_sensitive','view_financial','edit'])));

create policy awexen_quotes_read_boundary on public.quote_requests as restrictive for select to authenticated
using ((select public.awexen_has_all_permissions('quotes', array['view','view_sensitive','view_financial'])));
create policy awexen_quotes_edit_boundary on public.quote_requests as restrictive for update to authenticated
using ((select public.awexen_has_all_permissions('quotes', array['view','view_sensitive','view_financial','edit'])))
with check ((select public.awexen_has_all_permissions('quotes', array['view','view_sensitive','view_financial','edit'])));
revoke delete, truncate, trigger on public.quote_requests from public, anon, authenticated;

-- The deletion RPC uses this guard only for its quote case. Other cases have their own module checks.
create or replace function public.awexen_can_delete_records()
returns boolean language sql stable security definer set search_path = ''
as $$
  select public.awexen_has_all_permissions('quotes', array['view','view_sensitive','view_financial','delete']);
$$;
alter policy "Allow admins to read admin_deletion_log" on public.admin_deletion_log
using (public.is_awexen_owner_or_admin());
create policy awexen_quote_deletion_audit_boundary on public.admin_deletion_log as restrictive for select to authenticated
using (target_table <> 'quote_requests' or (select public.awexen_has_all_permissions('quotes', array['view','view_sensitive','view_financial'])));

create function public.awexen_quote_for_print(quote_id bigint)
returns setof public.quote_requests language plpgsql stable set search_path = ''
as $$
begin
  if not public.awexen_has_all_permissions('quotes', array['view','view_sensitive','view_financial','export']) then
    raise exception 'Quote export permission required' using errcode = '42501';
  end if;
  return query select q.* from public.quote_requests q where q.id = quote_id and q.deleted_at is null;
end;
$$;
revoke all on function public.awexen_quote_for_print(bigint) from public, anon, authenticated, service_role;
grant execute on function public.awexen_quote_for_print(bigint) to authenticated;

create or replace function public.awexen_has_any_dashboard_access()
returns boolean language sql stable set search_path = ''
as $$
  select public.awexen_has_all_permissions('offers', array['view','view_financial'])
    or public.awexen_has_all_permissions('calculator', array['view','view_financial'])
    or public.awexen_has_all_permissions('quotes', array['view','view_sensitive','view_financial'])
    or exists (
    select 1 from unnest(array['monitoring','pricing','blog','jobs','ai','overview']) m(module)
    where public.awexen_has_permission(m.module, 'view')
  ) or exists (
    select 1 from unnest(array['messages','initiative','newsletter','applications','inquiries','clients']) m(module)
    where public.awexen_has_all_permissions(m.module, array['view','view_sensitive'])
  );
$$;

commit;
