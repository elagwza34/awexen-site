begin;

insert into private.awexen_system_permissions(role,module,action)
select r.role,p.module,p.action from private.awexen_permissions p
cross join (values ('owner'),('admin'),('editor')) r(role)
where p.module='portfolio';

-- Prevent other permissive policies from bypassing the migrated actions.
do $$
declare
  resource record;
  view_filter text;
  action_guard text;
begin
  for resource in select * from (values
    ('portfolio_projects', 'portfolio', 'public read published portfolio')
  ) r(relation, module, public_policy)
  loop
    execute format('drop policy if exists %I on public.%I', 'admin manage portfolio', resource.relation);
    execute format('drop policy if exists %I on public.%I', resource.public_policy, resource.relation);
    view_filter := format('(status = ''published'' or (select public.awexen_has_permission(%L, ''view'')))', resource.module);
    execute format('create policy editorial_public_read on public.%I for select to anon, authenticated using (status = ''published'')', resource.relation);
    execute format('create policy editorial_staff_read on public.%I for select to authenticated using (%s)', resource.relation, view_filter);
    execute format('create policy editorial_staff_read_boundary on public.%I as restrictive for select to authenticated using (%s)', resource.relation, view_filter);
    execute format('create policy editorial_anon_read_boundary on public.%I as restrictive for select to anon using (status = ''published'')', resource.relation);

    action_guard := format('(select public.awexen_has_all_permissions(%L, array[''view'', ''create'']))', resource.module);
    execute format('create policy editorial_create on public.%I for insert to authenticated with check (%s)', resource.relation, action_guard);
    execute format('create policy editorial_create_boundary on public.%I as restrictive for insert to authenticated with check (%s)', resource.relation, action_guard);
    action_guard := format('(select public.awexen_has_all_permissions(%L, array[''view'', ''edit'']))', resource.module);
    execute format('create policy editorial_edit on public.%I for update to authenticated using (%s) with check (%s)', resource.relation, action_guard, action_guard);
    execute format('create policy editorial_edit_boundary on public.%I as restrictive for update to authenticated using (%s) with check (%s)', resource.relation, action_guard, action_guard);
    action_guard := format('(select public.awexen_has_all_permissions(%L, array[''view'', ''delete'']))', resource.module);
    execute format('create policy editorial_delete on public.%I for delete to authenticated using (%s)', resource.relation, action_guard);
    execute format('create policy editorial_delete_boundary on public.%I as restrictive for delete to authenticated using (%s)', resource.relation, action_guard);
    execute format('revoke insert, update, delete, truncate, trigger on public.%I from public, anon', resource.relation);
    execute format('revoke truncate, trigger on public.%I from authenticated', resource.relation);
  end loop;
end $$;

create trigger awexen_editorial_publish before insert or update or delete on public.portfolio_projects
for each row execute function private.awexen_check_editorial_publication('portfolio');

drop policy "admins manage portfolio categories" on public.portfolio_categories;
create policy awexen_portfolio_category_read on public.portfolio_categories for select to authenticated
using ((select public.awexen_has_permission('portfolio','view')));
create policy awexen_portfolio_category_write on public.portfolio_categories for all to authenticated
using ((select public.awexen_has_all_permissions('portfolio',array['view','manage'])))
with check ((select public.awexen_has_all_permissions('portfolio',array['view','manage'])));
create policy awexen_portfolio_category_write_boundary on public.portfolio_categories as restrictive for all to authenticated
using ((select public.awexen_has_permission('portfolio','view')))
with check ((select public.awexen_has_all_permissions('portfolio',array['view','manage'])));
create policy awexen_portfolio_category_delete_boundary on public.portfolio_categories as restrictive for delete to authenticated
using ((select public.awexen_has_all_permissions('portfolio',array['view','manage'])));

-- The bucket also contains CMS media. Restrict the project's owned upload path
-- without changing public reads or other folders' policies.
create policy awexen_portfolio_media_insert on storage.objects as restrictive for insert to authenticated
with check (bucket_id <> 'portfolio-media' or left(coalesce((storage.foldername(name))[2], ''), 19) <> 'portfolio_projects-'
  or ((storage.foldername(name))[1] = (select auth.uid())::text
    and (select public.awexen_has_all_permissions('portfolio',array['view','manage']))));
create policy awexen_portfolio_media_update on storage.objects as restrictive for update to authenticated
using (bucket_id <> 'portfolio-media' or left(coalesce((storage.foldername(name))[2], ''), 19) <> 'portfolio_projects-'
  or ((storage.foldername(name))[1] = (select auth.uid())::text
    and (select public.awexen_has_all_permissions('portfolio',array['view','manage']))))
with check (bucket_id <> 'portfolio-media' or left(coalesce((storage.foldername(name))[2], ''), 19) <> 'portfolio_projects-'
  or ((storage.foldername(name))[1] = (select auth.uid())::text
    and (select public.awexen_has_all_permissions('portfolio',array['view','manage']))));
create policy awexen_portfolio_media_delete on storage.objects as restrictive for delete to authenticated
using (bucket_id <> 'portfolio-media' or left(coalesce((storage.foldername(name))[2], ''), 19) <> 'portfolio_projects-'
  or ((storage.foldername(name))[1] = (select auth.uid())::text
    and (select public.awexen_has_all_permissions('portfolio',array['view','manage']))));

create or replace function public.awexen_has_any_dashboard_access()
returns boolean language sql stable set search_path = ''
as $$
  select public.awexen_has_all_permissions('offers', array['view','view_financial'])
    or public.awexen_has_all_permissions('calculator', array['view','view_financial'])
    or public.awexen_has_all_permissions('quotes', array['view','view_sensitive','view_financial'])
    or exists (
    select 1 from unnest(array['monitoring','pricing','blog','jobs','ai','overview','settings','portfolio']) m(module)
    where public.awexen_has_permission(m.module, 'view')
  ) or exists (
    select 1 from unnest(array['messages','initiative','newsletter','applications','inquiries','clients','support']) m(module)
    where public.awexen_has_all_permissions(m.module, array['view','view_sensitive'])
  );
$$;

commit;
