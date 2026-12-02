begin;

insert into private.awexen_system_permissions (role, module, action)
select role, 'clients', action
from (values ('owner'), ('admin'), ('support')) r(role)
cross join (values ('view'), ('view_sensitive'), ('view_financial'), ('create'), ('edit'), ('delete'), ('export'), ('manage')) a(action)
where role <> 'support' or action <> 'manage';

-- Audit and derived follow-up writes run only through existing fixed triggers.
alter function public.crm_record_change() security definer;
alter function public.crm_sync_follow_up() security definer;
revoke all on function public.crm_record_change(), public.crm_sync_follow_up() from public, anon, authenticated, service_role;

do $$
declare
  item record;
  predicate text;
  clause text;
begin
  for item in select * from (values
    ('clients',false,true,true,false),
    ('crm_contacts',false,true,true,false),
    ('crm_tasks',false,true,true,false),
    ('crm_activities',true,true,false,false),
    ('crm_deals',true,true,true,false),
    ('crm_invoices',true,true,true,false),
    ('crm_payments',true,true,false,true)
  ) t(relation, financial, allow_insert, allow_update, allow_delete)
  loop
    for predicate, clause in
      select policyname, cmd from pg_policies where schemaname='public' and tablename=item.relation
        and policyname in ('admin manage clients','crm_read','crm_insert','crm_update','crm_invoice_read',
          'crm_invoice_insert','crm_invoice_update','crm_payment_insert','crm_payment_delete')
    loop
      execute format('drop policy %I on public.%I', predicate, item.relation);
    end loop;
    for predicate, clause in
      select * from (values ('select','view'), ('insert','create'), ('update','edit'), ('delete','delete')) a(operation, action)
    loop
      if (predicate = 'insert' and not item.allow_insert) or (predicate = 'update' and not item.allow_update)
        or (predicate = 'delete' and not item.allow_delete) then
        execute format('create policy %I on public.%I as restrictive for %s to authenticated %s',
          'clients_' || predicate || '_blocked', item.relation, predicate,
          case when predicate = 'insert' then 'with check (false)' else 'using (false)' end);
        continue;
      end if;
      declare
        requirements text[] := array['view','view_sensitive',clause];
        filter text;
        policy_clause text;
      begin
        if item.financial then requirements := requirements || 'view_financial'::text; end if;
        if predicate <> 'select' and item.relation in ('crm_payments','crm_invoices') then
          requirements := requirements || 'manage'::text;
        end if;
        filter := format('(select public.awexen_has_all_permissions(''clients'', %L::text[]))', requirements);
        if item.relation = 'crm_activities' and predicate = 'insert' then
          filter := filter || ' and kind <> ''system'' and created_by = (select auth.uid())';
        end if;
        policy_clause := case predicate
          when 'insert' then format('with check (%s)', filter)
          when 'update' then format('using (%s) with check (%s)', filter, filter)
          else format('using (%s)', filter)
        end;
        execute format('create policy %I on public.%I for %s to authenticated %s',
          'clients_' || predicate, item.relation, predicate, policy_clause);
        execute format('create policy %I on public.%I as restrictive for %s to authenticated %s',
          'clients_' || predicate || '_boundary', item.relation, predicate, policy_clause);
      end;
    end loop;
  end loop;
end $$;

create function private.awexen_guard_client_archive()
returns trigger language plpgsql set search_path = ''
as $$
begin
  if current_user = 'authenticated' and (
    (tg_op = 'INSERT' and new.archived_at is not null)
    or (tg_op = 'UPDATE' and new.archived_at is distinct from old.archived_at)
  ) and not public.awexen_has_permission('clients', 'delete') then
    raise exception 'Client archive permission required' using errcode = '42501';
  end if;
  return new;
end;
$$;
revoke all on function private.awexen_guard_client_archive() from public, anon, authenticated, service_role;
create trigger awexen_guard_client_archive before insert or update on public.clients
for each row execute function private.awexen_guard_client_archive();

create or replace function public.awexen_has_any_dashboard_access()
returns boolean language sql stable set search_path = ''
as $$
  select public.awexen_has_all_permissions('offers', array['view', 'view_financial'])
    or public.awexen_has_all_permissions('calculator', array['view', 'view_financial']) or exists (
    select 1 from unnest(array['monitoring','pricing','blog','jobs','ai','overview']) m(module)
    where public.awexen_has_permission(m.module, 'view')
  ) or exists (
    select 1 from unnest(array['messages','initiative','newsletter','applications','inquiries','clients']) m(module)
    where public.awexen_has_all_permissions(m.module, array['view','view_sensitive'])
  );
$$;

-- Legacy financial totals were carried into the CRM ledger. Expose only the
-- business directory projection to browser roles so those columns do not
-- bypass the financial read gate.
revoke select, insert, update on public.clients from public, anon, authenticated;
revoke all privileges (project_value, paid_value) on public.clients from public, anon, authenticated;
grant select (
  id, name, company, email, phone, source, stage, service, notes, owner_id,
  next_follow_up, website, address, tags, priority, archived_at,
  created_at, updated_at, origin_table, origin_id
) on public.clients to authenticated;
grant insert (
  id, name, company, email, phone, source, stage, service, notes, owner_id,
  next_follow_up, website, address, tags, priority, archived_at,
  created_at, updated_at, origin_table, origin_id
),
  update (
  id, name, company, email, phone, source, stage, service, notes, owner_id,
  next_follow_up, website, address, tags, priority, archived_at,
  created_at, updated_at, origin_table, origin_id
) on public.clients to authenticated;

create view public.awexen_crm_client_directory with (security_invoker = true) as
select id, name, company, email, phone, source, stage, service, notes, owner_id,
  next_follow_up, website, address, tags, priority, archived_at,
  created_at, updated_at, origin_table, origin_id
from public.clients;
revoke all on public.awexen_crm_client_directory from public, anon, authenticated;
grant select on public.awexen_crm_client_directory to authenticated;

create function public.awexen_crm_export_clients()
returns setof public.awexen_crm_client_directory language plpgsql stable set search_path = ''
as $$
begin
  if not public.awexen_has_all_permissions('clients', array['view','view_sensitive','export']) then
    raise exception 'Client export permission required' using errcode = '42501';
  end if;
  return query select c.* from public.awexen_crm_client_directory c;
end;
$$;

create function public.awexen_crm_export_deals()
returns setof public.crm_deals language plpgsql stable set search_path = ''
as $$
begin
  if not public.awexen_has_all_permissions('clients', array['view','view_sensitive','view_financial','export']) then
    raise exception 'Financial export permission required' using errcode = '42501';
  end if;
  return query select d.* from public.crm_deals d;
end;
$$;

revoke all on function public.awexen_crm_export_clients(), public.awexen_crm_export_deals() from public, anon, authenticated, service_role;
grant execute on function public.awexen_crm_export_clients(), public.awexen_crm_export_deals() to authenticated;

commit;
