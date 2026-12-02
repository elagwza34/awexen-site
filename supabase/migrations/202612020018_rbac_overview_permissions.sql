begin;

insert into private.awexen_system_permissions (role, module, action) values
  ('owner', 'overview', 'view'), ('admin', 'overview', 'view'),
  ('editor', 'overview', 'view'), ('hr', 'overview', 'view'), ('support', 'overview', 'view');

create function public.awexen_dashboard_overview()
returns jsonb language plpgsql stable set search_path = ''
as $$
declare
  cards jsonb := '{}'::jsonb;
begin
  if not public.awexen_has_permission('overview', 'view') then
    raise exception 'Overview permission required' using errcode = '42501';
  end if;
  if public.awexen_has_all_permissions('messages', array['view', 'view_sensitive']) then
    cards := cards || jsonb_build_object('messages', (select count(*) from public.contact_messages));
  end if;
  if public.has_awexen_role(array['owner', 'admin', 'support']) then
    cards := cards || jsonb_build_object(
      'quotes', (select count(*) from public.quote_requests),
      'clients', (select count(*) from public.clients)
    );
  end if;
  if public.awexen_has_all_permissions('newsletter', array['view', 'view_sensitive']) then
    cards := cards || jsonb_build_object('newsletter', (select count(*) from public.newsletter_subscribers));
  end if;
  if public.awexen_has_all_permissions('applications', array['view', 'view_sensitive']) then
    cards := cards || jsonb_build_object('applications', (select count(*) from public.job_applications));
  end if;
  if public.awexen_has_permission('blog', 'view') then
    cards := cards || jsonb_build_object('posts', (select count(*) from public.blog_posts));
  end if;
  if public.awexen_has_all_permissions('inquiries', array['view', 'view_sensitive']) then
    cards := cards || jsonb_build_object('inquiries', (select count(*) from public.ai_inquiries));
  end if;
  return cards;
end;
$$;

revoke all on function public.awexen_dashboard_overview() from public, anon, authenticated, service_role;
grant execute on function public.awexen_dashboard_overview() to authenticated;

create or replace function public.awexen_has_any_dashboard_access()
returns boolean language sql stable set search_path = ''
as $$
  select public.awexen_has_all_permissions('offers', array['view', 'view_financial'])
    or public.awexen_has_all_permissions('calculator', array['view', 'view_financial']) or exists (
    select 1 from unnest(array['monitoring', 'pricing', 'blog', 'jobs', 'ai', 'overview']) m(module)
    where public.awexen_has_permission(m.module, 'view')
  ) or exists (
    select 1 from unnest(array['messages','initiative','newsletter','applications','inquiries']) m(module)
    where public.awexen_has_all_permissions(m.module, array['view','view_sensitive'])
  );
$$;

commit;
