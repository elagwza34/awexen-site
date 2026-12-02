begin;

insert into private.awexen_system_permissions(role,module,action)
select r.role,p.module,p.action from private.awexen_permissions p
cross join (values ('owner'),('admin'),('editor')) r(role)
where p.module='trusted_logos';

drop policy "admin manage trusted logos" on public.trusted_logos;
do $$
declare
  operation text;
  action text;
  guard text;
  policy_clause text;
begin
  for operation, action in select * from (values ('insert','create'), ('update','edit'), ('delete','delete')) a(operation,action)
  loop
    guard := format('(select public.awexen_has_all_permissions(''trusted_logos'', array[''view'',%L]))', action);
    policy_clause := case operation
      when 'insert' then format('with check (%s)',guard)
      when 'update' then format('using (%s) with check (%s)',guard,guard)
      else format('using (%s)',guard)
    end;
    execute format('create policy %I on public.trusted_logos for %s to authenticated %s',
      'logo_' || action,operation,policy_clause);
    execute format('create policy %I on public.trusted_logos as restrictive for %s to authenticated %s',
      'logo_' || action || '_boundary',operation,policy_clause);
  end loop;
end $$;
revoke truncate, trigger on public.trusted_logos from authenticated;

create policy awexen_client_logos_insert on storage.objects as restrictive for insert to authenticated
with check (bucket_id <> 'client-logos' or ((storage.foldername(name))[1] = (select auth.uid())::text
  and (select public.awexen_has_all_permissions('trusted_logos', array['view','manage']))));
create policy awexen_client_logos_update on storage.objects as restrictive for update to authenticated
using (bucket_id <> 'client-logos' or ((storage.foldername(name))[1] = (select auth.uid())::text
  and (select public.awexen_has_all_permissions('trusted_logos', array['view','manage']))))
with check (bucket_id <> 'client-logos' or ((storage.foldername(name))[1] = (select auth.uid())::text
  and (select public.awexen_has_all_permissions('trusted_logos', array['view','manage']))));
create policy awexen_client_logos_delete on storage.objects as restrictive for delete to authenticated
using (bucket_id <> 'client-logos' or ((storage.foldername(name))[1] = (select auth.uid())::text
  and (select public.awexen_has_all_permissions('trusted_logos', array['view','manage']))));

create or replace function public.awexen_has_any_dashboard_access()
returns boolean language sql stable set search_path = ''
as $$
  select public.awexen_has_all_permissions('offers', array['view','view_financial'])
    or public.awexen_has_all_permissions('calculator', array['view','view_financial'])
    or public.awexen_has_all_permissions('quotes', array['view','view_sensitive','view_financial'])
    or exists (
    select 1 from unnest(array['monitoring','pricing','blog','jobs','ai','overview','settings','portfolio','trusted_logos']) m(module)
    where public.awexen_has_permission(m.module, 'view')
  ) or exists (
    select 1 from unnest(array['messages','initiative','newsletter','applications','inquiries','clients','support']) m(module)
    where public.awexen_has_all_permissions(m.module, array['view','view_sensitive'])
  );
$$;

commit;
