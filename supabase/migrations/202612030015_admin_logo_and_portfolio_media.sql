begin;

create function public.awexen_list_admin_trusted_logos()
returns setof public.trusted_logos
language plpgsql stable security invoker set search_path = ''
as $$
begin
  if not public.awexen_has_permission('trusted_logos','view') then
    raise exception 'Trusted Logo view permission required' using errcode = '42501';
  end if;
  return query select * from public.trusted_logos;
end;
$$;
revoke all on function public.awexen_list_admin_trusted_logos() from public, anon, authenticated, service_role;
grant execute on function public.awexen_list_admin_trusted_logos() to authenticated;

-- Historical project images can predate the owned portfolio_projects-* folders.
-- Preserve unrelated CMS media and require portfolio authority for referenced images.
create function private.awexen_can_write_portfolio_media(object_name text)
returns boolean language sql stable security definer set search_path = ''
as $$
  select public.awexen_has_all_permissions('portfolio',array['view','manage'])
    or not exists (
      select 1 from public.portfolio_projects p
      where split_part(split_part(p.image_url,'?',1),'#',1) like '%/storage/v1/object/public/portfolio-media/%'
        and split_part(split_part(split_part(p.image_url,'?',1),'#',1),'/storage/v1/object/public/portfolio-media/',2) = object_name
    );
$$;
revoke all on function private.awexen_can_write_portfolio_media(text) from public, anon, authenticated, service_role;
grant execute on function private.awexen_can_write_portfolio_media(text) to authenticated;

create policy awexen_portfolio_referenced_media_insert on storage.objects as restrictive for insert to authenticated
with check (bucket_id <> 'portfolio-media' or private.awexen_can_write_portfolio_media(name));
create policy awexen_portfolio_referenced_media_update on storage.objects as restrictive for update to authenticated
using (bucket_id <> 'portfolio-media' or private.awexen_can_write_portfolio_media(name))
with check (bucket_id <> 'portfolio-media' or private.awexen_can_write_portfolio_media(name));
create policy awexen_portfolio_referenced_media_delete on storage.objects as restrictive for delete to authenticated
using (bucket_id <> 'portfolio-media' or private.awexen_can_write_portfolio_media(name));

create or replace function public.awexen_has_any_dashboard_access()
returns boolean language sql stable set search_path = ''
as $$
  select public.awexen_has_all_permissions('offers', array['view','view_financial'])
    or public.awexen_has_all_permissions('calculator', array['view','view_financial'])
    or public.awexen_has_all_permissions('quotes', array['view','view_sensitive','view_financial'])
    or exists (
      select 1 from unnest(array[
        'analytics','monitoring','pricing','blog','jobs','ai','overview','settings','portfolio','trusted_logos','knowledge'
      ]) m(module) where public.awexen_has_permission(m.module,'view')
    ) or exists (
      select 1 from unnest(array['messages','initiative','newsletter','applications','inquiries','clients','support']) m(module)
      where public.awexen_has_all_permissions(m.module,array['view','view_sensitive'])
    );
$$;

create or replace function public.awexen_support_push_subscribe(
  p_endpoint text,
  p_p256dh text,
  p_auth text,
  p_user_agent text default ''
)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_endpoint text := btrim(coalesce(p_endpoint, ''));
  v_p256dh text := btrim(coalesce(p_p256dh, ''));
  v_auth text := btrim(coalesce(p_auth, ''));
begin
  if not public.awexen_has_all_permissions('support', array['view','view_sensitive','manage']) then
    raise exception 'غير مصرّح بإشعارات الدعم.' using errcode = '42501';
  end if;

  if v_endpoint = '' or char_length(v_endpoint) > 2000
     or v_p256dh = '' or char_length(v_p256dh) > 200
     or v_auth = '' or char_length(v_auth) > 100 then
    raise exception 'بيانات اشتراك الإشعارات غير صحيحة.' using errcode = '22023';
  end if;

  insert into public.support_push_subscriptions (user_id, endpoint, p256dh, auth, user_agent, session_id)
  values (auth.uid(), v_endpoint, v_p256dh, v_auth, left(coalesce(p_user_agent, ''), 300), (auth.jwt()->>'session_id')::uuid)
  on conflict (endpoint) do update
    set session_id = excluded.session_id,
        p256dh = excluded.p256dh,
        auth = excluded.auth,
        user_agent = excluded.user_agent
    where support_push_subscriptions.user_id = auth.uid();
  if not found then
    raise exception 'Push subscription belongs to another employee' using errcode = '42501';
  end if;
end;
$$;

commit;
