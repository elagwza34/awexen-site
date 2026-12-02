begin;

insert into private.awexen_system_permissions (role, module, action)
select r.role, 'pricing', a.action
from (values ('owner'), ('admin')) r(role)
cross join (values ('view'), ('edit')) a(action);

create function public.awexen_update_installment_policy(
  enabled boolean, markup numeric, installments integer
)
returns void language plpgsql security definer set search_path = ''
as $$
begin
  if not public.awexen_has_permission('pricing', 'edit') then
    raise exception 'Pricing edit permission required' using errcode = '42501';
  end if;
  if enabled is null or markup is null or markup not between 0 and 100
    or installments is null or installments not between 2 and 24 then
    raise exception 'Invalid installment policy' using errcode = '22023';
  end if;
  insert into public.pricing_settings (id, installments_enabled, installment_markup_percent, installment_count)
  values (1, enabled, markup, installments)
  on conflict (id) do update set
    installments_enabled = excluded.installments_enabled,
    installment_markup_percent = excluded.installment_markup_percent,
    installment_count = excluded.installment_count;
end;
$$;
revoke all on function public.awexen_update_installment_policy(boolean,numeric,integer) from public, anon, authenticated, service_role;
grant execute on function public.awexen_update_installment_policy(boolean,numeric,integer) to authenticated;

revoke insert, update, delete, truncate, trigger on public.pricing_settings from public, anon, authenticated;

create or replace function public.awexen_has_any_dashboard_access()
returns boolean language sql stable set search_path = ''
as $$
  select public.awexen_has_permission('monitoring', 'view')
    or public.awexen_has_permission('calculator', 'view')
    or public.awexen_has_permission('pricing', 'view');
$$;

commit;
