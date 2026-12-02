begin;

insert into private.awexen_system_permissions (role, module, action)
select r.role, p.module, p.action
from private.awexen_permissions p
cross join (values ('owner'), ('admin')) r(role)
where p.module = 'offers';

drop policy if exists "Owners and admins manage offers" on public.client_offers;

do $$
declare
  action text;
  operation text;
  predicate text;
  clause text;
begin
  for action, operation in select * from (values
    ('view', 'select'), ('create', 'insert'), ('edit', 'update'), ('delete', 'delete')
  ) r(action, operation)
  loop
    predicate := format('(select public.awexen_has_all_permissions(''offers'', array[''view'', ''view_financial'', %L]))', action);
    clause := case operation
      when 'insert' then format('with check (%s)', predicate)
      when 'update' then format('using (%s) with check (%s)', predicate, predicate)
      else format('using (%s)', predicate)
    end;
    execute format('create policy %I on public.client_offers for %s to authenticated %s', 'offer_' || action, operation, clause);
    execute format('create policy %I on public.client_offers as restrictive for %s to authenticated %s', 'offer_' || action || '_boundary', operation, clause);
  end loop;
end $$;

create function private.awexen_check_offer_publication()
returns trigger language plpgsql set search_path = ''
as $$
declare
  touches_publication boolean;
begin
  if current_user = 'authenticated' then
    touches_publication := case tg_op
      when 'INSERT' then new.published
      when 'DELETE' then old.published
      else old.published or new.published
    end;
    if touches_publication and not public.awexen_has_permission('offers', 'publish') then
      raise exception 'Offer publication permission required' using errcode = '42501';
    end if;
  end if;
  if tg_op = 'DELETE' then return old; end if;
  return new;
end;
$$;
revoke all on function private.awexen_check_offer_publication() from public, anon, authenticated, service_role;
create trigger awexen_offer_publish before insert or update or delete on public.client_offers
for each row execute function private.awexen_check_offer_publication();

create or replace function public.awexen_has_any_dashboard_access()
returns boolean language sql stable set search_path = ''
as $$
  select public.awexen_has_all_permissions('offers', array['view', 'view_financial']) or exists (
    select 1 from unnest(array['monitoring', 'calculator', 'pricing', 'blog', 'jobs', 'ai']) m(module)
    where public.awexen_has_permission(m.module, 'view')
  );
$$;

commit;
