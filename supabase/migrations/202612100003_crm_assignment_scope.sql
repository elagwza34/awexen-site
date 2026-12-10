begin;

insert into private.awexen_permissions (module, action) values
  ('clients', 'view_assigned'),
  ('clients', 'view_all'),
  ('clients', 'assign'),
  ('clients', 'manage_deals'),
  ('clients', 'view_analytics'),
  ('clients', 'manage_scoring'),
  ('clients', 'manage_integration');

insert into private.awexen_system_permissions (role, module, action)
select role, 'clients', action
from (values ('owner'), ('admin'), ('support')) r(role)
cross join (values ('view_all'), ('assign'), ('manage_deals'), ('view_analytics')) a(action)
union all select 'owner', 'clients', 'manage_integration'
union all select 'owner', 'clients', 'manage_scoring'
union all select 'admin', 'clients', 'manage_scoring';

-- Existing custom access remains valid across the cutover. Future grants of
-- view/create/edit do not automatically include a scope or assignment right.
with permission_map (previous_action, new_action) as (
  values ('view', 'view_all'), ('view', 'view_analytics'),
         ('create', 'assign'), ('edit', 'assign'),
         ('create', 'manage_deals'), ('edit', 'manage_deals')
)
insert into private.awexen_role_permissions (role_id, module, action)
select distinct old.role_id, 'clients', map.new_action
from private.awexen_role_permissions old
join permission_map map on old.action = map.previous_action
where old.module = 'clients';

with permission_map (previous_action, new_action) as (
  values ('view', 'view_all'), ('view', 'view_analytics'),
         ('create', 'assign'), ('edit', 'assign'),
         ('create', 'manage_deals'), ('edit', 'manage_deals')
)
insert into private.awexen_employee_permissions (employee_id, module, action, allowed)
select distinct old.employee_id, 'clients', map.new_action, true
from private.awexen_employee_permissions old
join permission_map map on old.action = map.previous_action
where old.module = 'clients' and old.allowed;

create function public.awexen_crm_access()
returns boolean language sql stable set search_path = ''
as $$
  select public.awexen_has_all_permissions('clients', array['view','view_sensitive'])
    and (
      public.awexen_has_permission('clients','view_all')
      or public.awexen_has_permission('clients','view_assigned')
    );
$$;

-- Pass the owner from an authoritative clients row when calling from a
-- SECURITY DEFINER function. All permission decisions still use session RBAC.
create function public.awexen_crm_owner_in_scope(owner_id uuid)
returns boolean language sql stable set search_path = ''
as $$
  select public.awexen_has_all_permissions('clients', array['view','view_sensitive'])
    and (
      public.awexen_has_permission('clients','view_all')
      or (owner_id = (select auth.uid()) and public.awexen_has_permission('clients','view_assigned'))
    ) is true;
$$;

create function public.awexen_crm_client_in_scope(client_id uuid)
returns boolean language sql stable set search_path = ''
as $$
  select exists (
    select 1 from public.clients c
    where c.id = client_id and public.awexen_crm_owner_in_scope(c.owner_id)
  );
$$;

revoke all on function public.awexen_crm_access(),
  public.awexen_crm_owner_in_scope(uuid), public.awexen_crm_client_in_scope(uuid)
  from public, anon, authenticated, service_role;
grant execute on function public.awexen_crm_access(),
  public.awexen_crm_owner_in_scope(uuid), public.awexen_crm_client_in_scope(uuid)
  to authenticated;

create index clients_owner_id_idx on public.clients (owner_id);

-- Scope is restrictive and applies in addition to each established operation
-- boundary, including finance, archive, export, and permitted write columns.
create policy crm_client_scope on public.clients as restrictive for all to authenticated
  using (
    (select public.awexen_has_permission('clients','view_all'))
    or (owner_id = (select auth.uid()) and (select public.awexen_has_permission('clients','view_assigned')))
  )
  with check (
    (select public.awexen_has_permission('clients','view_all'))
    or (owner_id = (select auth.uid()) and (select public.awexen_has_permission('clients','view_assigned')))
  );

do $$
declare relation text;
begin
  foreach relation in array array['crm_contacts','crm_deals','crm_tasks','crm_activities','crm_invoices','crm_payments']
  loop
    execute format(
      'create policy crm_parent_scope on public.%I as restrictive for all to authenticated
       using (exists (select 1 from public.clients c where c.id = %I.client_id))
       with check (exists (select 1 from public.clients c where c.id = %I.client_id))',
      relation, relation, relation
    );
  end loop;
end $$;

create policy crm_deal_manage_insert on public.crm_deals as restrictive for insert to authenticated
  with check ((select public.awexen_has_permission('clients','manage_deals')));
create policy crm_deal_manage_update on public.crm_deals as restrictive for update to authenticated
  using ((select public.awexen_has_permission('clients','manage_deals')))
  with check ((select public.awexen_has_permission('clients','manage_deals')));

-- Manual communication stays available to lead managers without displaying
-- the system audit rows that can include payment amounts.
alter policy clients_select on public.crm_activities
  using ((select public.awexen_has_all_permissions('clients',array['view','view_sensitive']))
    and (kind <> 'system' or (select public.awexen_has_permission('clients','view_financial'))));
alter policy clients_select_boundary on public.crm_activities
  using ((select public.awexen_has_all_permissions('clients',array['view','view_sensitive']))
    and (kind <> 'system' or (select public.awexen_has_permission('clients','view_financial'))));
alter policy clients_insert on public.crm_activities
  with check ((select public.awexen_has_all_permissions('clients',array['view','view_sensitive','create']))
    and kind <> 'system' and created_by = (select auth.uid()));
alter policy clients_insert_boundary on public.crm_activities
  with check ((select public.awexen_has_all_permissions('clients',array['view','view_sensitive','create']))
    and kind <> 'system' and created_by = (select auth.uid()));

create function private.awexen_crm_eligible_member(member_id uuid)
returns boolean language sql stable security definer set search_path = ''
as $$
  select private.awexen_employee_has_permission(member_id,'clients','view')
    and private.awexen_employee_has_permission(member_id,'clients','view_sensitive')
    and (
      private.awexen_employee_has_permission(member_id,'clients','view_assigned')
      or private.awexen_employee_has_permission(member_id,'clients','view_all')
    );
$$;
revoke all on function private.awexen_crm_eligible_member(uuid) from public, anon, authenticated, service_role;

create or replace function public.awexen_crm_assignment_members()
returns table (user_id uuid, full_name text)
language sql stable security definer set search_path = ''
as $$
  select p.user_id, p.full_name
  from public.profiles p
  where (select public.awexen_crm_access())
    and (p.user_id = (select auth.uid())
      or (select public.awexen_has_permission('clients','assign'))
      or (select public.awexen_has_all_permissions('clients',array['view_all','view_analytics'])))
    and p.is_active and private.awexen_crm_eligible_member(p.user_id);
$$;

create function public.awexen_crm_assignable(member_id uuid)
returns boolean language sql stable security definer set search_path = ''
as $$
  select public.awexen_crm_access()
    and public.awexen_has_permission('clients','assign')
    and private.awexen_crm_eligible_member(member_id);
$$;
revoke all on function public.awexen_crm_assignable(uuid) from public, anon, authenticated, service_role;
grant execute on function public.awexen_crm_assignable(uuid) to authenticated;

-- Effective database role distinguishes direct staff edits from the existing
-- audited follow-up trigger and the service-only intake functions.
create function private.awexen_crm_assignment_guard()
returns trigger language plpgsql set search_path = ''
as $$
declare
  previous_owner uuid;
  requested_owner uuid;
  actor uuid := auth.uid();
begin
  if current_user <> 'authenticated' then
    return new;
  end if;
  if tg_table_name = 'crm_tasks' then
    requested_owner := new.assignee_id;
    if tg_op = 'UPDATE' then previous_owner := old.assignee_id; end if;
  else
    requested_owner := new.owner_id;
    if tg_op = 'UPDATE' then previous_owner := old.owner_id; end if;
  end if;

  if tg_op = 'INSERT' and tg_table_name = 'clients' and requested_owner is null
    and public.awexen_has_permission('clients','view_assigned')
    and not public.awexen_has_permission('clients','view_all') then
    new.owner_id := actor;
    requested_owner := actor;
  end if;

  if requested_owner is not distinct from previous_owner then return new; end if;
  if tg_op = 'INSERT' and requested_owner = actor then return new; end if;
  if not public.awexen_has_permission('clients','assign') then
    raise exception 'CRM assignment permission required' using errcode = '42501';
  end if;
  if requested_owner is not null and not public.awexen_crm_assignable(requested_owner) then
    raise exception 'CRM assignee is unavailable' using errcode = '42501';
  end if;
  return new;
end;
$$;
revoke all on function private.awexen_crm_assignment_guard() from public, anon, authenticated, service_role;

create trigger awexen_crm_assignment_guard before insert or update of owner_id on public.clients
  for each row execute function private.awexen_crm_assignment_guard();
create trigger awexen_crm_assignment_guard before insert or update of owner_id on public.crm_deals
  for each row execute function private.awexen_crm_assignment_guard();
create trigger awexen_crm_assignment_guard before insert or update of assignee_id on public.crm_tasks
  for each row execute function private.awexen_crm_assignment_guard();

create or replace function public.awexen_crm_export_clients()
returns setof public.awexen_crm_client_directory language plpgsql stable set search_path = ''
as $$
begin
  if not public.awexen_crm_access() or not public.awexen_has_permission('clients','export') then
    raise exception 'Client export permission required' using errcode = '42501';
  end if;
  return query select c.* from public.awexen_crm_client_directory c;
end;
$$;

create or replace function public.awexen_crm_export_deals()
returns setof public.crm_deals language plpgsql stable set search_path = ''
as $$
begin
  if not public.awexen_crm_access() or not public.awexen_has_all_permissions('clients',array['view_financial','export']) then
    raise exception 'Financial export permission required' using errcode = '42501';
  end if;
  return query select d.* from public.crm_deals d;
end;
$$;

create or replace function public.awexen_has_any_dashboard_access()
returns boolean language sql stable set search_path = ''
as $$
  select public.awexen_crm_access()
    or public.awexen_has_all_permissions('offers', array['view','view_financial'])
    or public.awexen_has_all_permissions('calculator', array['view','view_financial'])
    or public.awexen_has_all_permissions('quotes', array['view','view_sensitive','view_financial'])
    or exists (
      select 1 from unnest(array[
        'analytics','monitoring','pricing','blog','jobs','ai','overview','settings','portfolio','trusted_logos','knowledge'
      ]) m(module) where public.awexen_has_permission(m.module,'view')
    ) or exists (
      select 1 from unnest(array['messages','initiative','newsletter','applications','inquiries','support']) m(module)
      where public.awexen_has_all_permissions(m.module,array['view','view_sensitive'])
    );
$$;

commit;
