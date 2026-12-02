begin;

insert into private.awexen_system_permissions(role,module,action)
select r.role,p.module,p.action from private.awexen_permissions p
cross join (values ('owner'),('admin'),('editor')) r(role)
where p.module='knowledge';

alter policy "public read knowledge" on public.ai_knowledge
to anon, authenticated using (status = 'published');
drop policy "admin manage ai_knowledge" on public.ai_knowledge;

create policy knowledge_staff_read on public.ai_knowledge for select to authenticated
using ((select public.awexen_has_permission('knowledge','view')));
create policy knowledge_read_boundary on public.ai_knowledge as restrictive for select to authenticated
using (status = 'published' or (select public.awexen_has_permission('knowledge','view')));
create policy knowledge_public_boundary on public.ai_knowledge as restrictive for select to anon
using (status = 'published');

do $$
declare
  operation text;
  action text;
  guard text;
  policy_clause text;
begin
  for operation, action in select * from (values ('insert','create'),('update','edit'),('delete','delete')) t(operation,action)
  loop
    guard := format('(select public.awexen_has_all_permissions(''knowledge'', array[''view'',%L]))',action);
    policy_clause := case operation
      when 'insert' then format('with check (%s)',guard)
      when 'update' then format('using (%s) with check (%s)',guard,guard)
      else format('using (%s)',guard)
    end;
    execute format('create policy %I on public.ai_knowledge for %s to authenticated %s',
      'knowledge_' || action,operation,policy_clause);
    execute format('create policy %I on public.ai_knowledge as restrictive for %s to authenticated %s',
      'knowledge_' || action || '_boundary',operation,policy_clause);
  end loop;
end $$;
revoke delete, truncate, trigger on public.ai_knowledge from public, anon;
revoke truncate, trigger on public.ai_knowledge from authenticated;

drop policy if exists "Awexen admins upload knowledge PDFs" on storage.objects;
drop policy if exists "Awexen admins read knowledge PDFs" on storage.objects;
drop policy if exists "Awexen admins update knowledge PDFs" on storage.objects;
drop policy if exists "Awexen admins delete knowledge PDFs" on storage.objects;

create policy knowledge_file_read on storage.objects for select to authenticated
using (bucket_id='knowledge-files' and (select public.awexen_has_permission('knowledge','view')));
create policy knowledge_file_read_boundary on storage.objects as restrictive for select to authenticated
using (bucket_id<>'knowledge-files' or (select public.awexen_has_permission('knowledge','view')));
create policy knowledge_file_anonymous_boundary on storage.objects as restrictive for all to anon
using (bucket_id<>'knowledge-files') with check (bucket_id<>'knowledge-files');

create policy knowledge_file_upload on storage.objects for insert to authenticated
with check (bucket_id='knowledge-files' and (storage.foldername(name))[1]=(select auth.uid())::text
  and (select public.awexen_has_all_permissions('knowledge',array['view','create','manage'])));
create policy knowledge_file_upload_boundary on storage.objects as restrictive for insert to authenticated
with check (bucket_id<>'knowledge-files' or ((storage.foldername(name))[1]=(select auth.uid())::text
  and (select public.awexen_has_all_permissions('knowledge',array['view','create','manage']))));

-- PDFs are uploaded once. Replacing bytes would change the source behind existing chunks.
create policy knowledge_file_update_boundary on storage.objects as restrictive for update to authenticated
using (bucket_id<>'knowledge-files') with check (bucket_id<>'knowledge-files');

-- Keep cleanup possible after a failed import and require delete for registered files.
create function public.awexen_can_remove_knowledge_pdf(object_name text)
returns boolean language sql stable security definer set search_path=''
as $$
  select public.awexen_has_all_permissions('knowledge',array['view','manage'])
    and (
      public.awexen_has_permission('knowledge','delete')
      or (
        public.awexen_has_permission('knowledge','create')
        and (storage.foldername(object_name))[1]=(select auth.uid())::text
        and not exists (select 1 from public.ai_knowledge where file_path=object_name)
      )
    );
$$;
revoke all on function public.awexen_can_remove_knowledge_pdf(text) from public, anon, authenticated, service_role;
grant execute on function public.awexen_can_remove_knowledge_pdf(text) to authenticated;
create policy knowledge_file_delete on storage.objects for delete to authenticated
using (bucket_id='knowledge-files' and public.awexen_can_remove_knowledge_pdf(name));
create policy knowledge_file_delete_boundary on storage.objects as restrictive for delete to authenticated
using (bucket_id<>'knowledge-files' or public.awexen_can_remove_knowledge_pdf(name));

create or replace function public.awexen_has_any_dashboard_access()
returns boolean language sql stable set search_path = ''
as $$
  select public.awexen_has_all_permissions('offers', array['view','view_financial'])
    or public.awexen_has_all_permissions('calculator', array['view','view_financial'])
    or public.awexen_has_all_permissions('quotes', array['view','view_sensitive','view_financial'])
    or exists (
    select 1 from unnest(array['monitoring','pricing','blog','jobs','ai','overview','settings','portfolio','trusted_logos','knowledge']) m(module)
    where public.awexen_has_permission(m.module, 'view')
  ) or exists (
    select 1 from unnest(array['messages','initiative','newsletter','applications','inquiries','clients','support']) m(module)
    where public.awexen_has_all_permissions(m.module, array['view','view_sensitive'])
  );
$$;

commit;
