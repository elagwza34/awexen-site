begin;

insert into private.awexen_system_permissions (role, module, action)
select r.role, p.module, p.action
from private.awexen_permissions p
join (values
  ('blog', 'owner'), ('blog', 'admin'), ('blog', 'editor'),
  ('jobs', 'owner'), ('jobs', 'admin'), ('jobs', 'hr')
) r(module, role) on r.module = p.module;

create function public.awexen_dashboard_permissions()
returns text[] language sql stable security definer set search_path = ''
as $$
  select coalesce(array_agg(p.module || '.' || p.action order by p.module, p.action), '{}'::text[])
  from private.awexen_permissions p
  where public.awexen_has_permission(p.module, p.action);
$$;
revoke all on function public.awexen_dashboard_permissions() from public, anon, authenticated, service_role;
grant execute on function public.awexen_dashboard_permissions() to authenticated;

create or replace function public.awexen_has_any_dashboard_access()
returns boolean language sql stable set search_path = ''
as $$
  select exists (
    select 1 from unnest(array['monitoring', 'calculator', 'pricing', 'blog', 'jobs']) m(module)
    where public.awexen_has_permission(m.module, 'view')
  );
$$;

-- Prevent other permissive policies from bypassing the migrated actions.
do $$
declare
  resource record;
  view_filter text;
  action_guard text;
begin
  for resource in select * from (values
    ('blog_posts', 'blog', 'public read published posts'),
    ('jobs', 'jobs', 'public read published jobs')
  ) r(relation, module, public_policy)
  loop
    execute format('drop policy if exists %I on public.%I', 'admin manage ' || resource.relation, resource.relation);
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

create function private.awexen_check_editorial_publication()
returns trigger language plpgsql set search_path = ''
as $$
declare
  touches_publication boolean;
begin
  if current_user = 'authenticated' then
    touches_publication := case tg_op
      when 'INSERT' then new.status = 'published'
      when 'DELETE' then old.status = 'published'
      else old.status = 'published' or new.status = 'published'
    end;
    if touches_publication and not public.awexen_has_permission(tg_argv[0], 'publish') then
      raise exception 'Publication permission required' using errcode = '42501';
    end if;
  end if;
  if tg_op = 'DELETE' then return old; end if;
  return new;
end;
$$;
revoke all on function private.awexen_check_editorial_publication() from public, anon, authenticated, service_role;

create trigger awexen_editorial_publish before insert or update or delete on public.blog_posts
for each row execute function private.awexen_check_editorial_publication('blog');
create trigger awexen_editorial_publish before insert or update or delete on public.jobs
for each row execute function private.awexen_check_editorial_publication('jobs');

commit;
