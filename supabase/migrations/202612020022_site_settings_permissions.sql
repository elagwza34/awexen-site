begin;

insert into private.awexen_system_permissions(role,module,action)
select r.role, p.module, p.action from private.awexen_permissions p
cross join (values ('owner'), ('admin')) r(role) where p.module='settings';

-- Keep the public site projection available. Administrative fields use RPCs.
revoke all on public.site_settings from public, anon, authenticated;
revoke insert (
  id, name, brand_ar, tagline, description, address, email, phones, hours, whatsapp, instagram, facebook, tiktok, primary_color, seo_title, seo_description, canonical_url, analytics_id, meta_pixel_id, google_tag_id, custom_head
), update (
  id, name, brand_ar, tagline, description, address, email, phones, hours, whatsapp, instagram, facebook, tiktok, primary_color, seo_title, seo_description, canonical_url, analytics_id, meta_pixel_id, google_tag_id, custom_head
) on public.site_settings from public, anon, authenticated;
revoke select (analytics_id, meta_pixel_id, google_tag_id, custom_head) on public.site_settings from public, anon, authenticated;
grant select (id, name, brand_ar, tagline, description, address, email, phones, hours, whatsapp)
  on public.site_settings to anon, authenticated;

create function public.awexen_read_site_settings()
returns jsonb language plpgsql stable security definer set search_path = ''
as $$
declare data jsonb;
begin
  if not public.awexen_has_permission('settings','view') then
    raise exception 'Settings view permission required' using errcode='42501';
  end if;
  select jsonb_object_agg(entry.key, entry.value) into data
  from public.site_settings s cross join lateral jsonb_each(to_jsonb(s)) entry
  where s.id=1 and (
    entry.key in ('name', 'brand_ar', 'tagline', 'description', 'address', 'email', 'phones', 'hours', 'whatsapp', 'instagram', 'facebook', 'tiktok', 'primary_color', 'seo_title', 'seo_description', 'canonical_url')
    or (entry.key in ('analytics_id', 'meta_pixel_id', 'google_tag_id', 'custom_head') and public.awexen_has_permission('settings','view_sensitive'))
  );
  return coalesce(data,'{}');
end;
$$;

create function public.awexen_save_site_settings(patch jsonb)
returns void language plpgsql security definer set search_path = ''
as $$
begin
  if not public.awexen_has_all_permissions('settings', array['view','edit']) then
    raise exception 'Settings edit permission required' using errcode='42501';
  end if;
  if jsonb_typeof(patch) is distinct from 'object' or exists (
    select 1 from jsonb_each(patch) e where jsonb_typeof(e.value) <> 'string'
      or e.key not in ('name', 'brand_ar', 'tagline', 'description', 'address', 'email', 'phones', 'hours', 'whatsapp', 'instagram', 'facebook', 'tiktok', 'primary_color', 'seo_title', 'seo_description', 'canonical_url', 'analytics_id', 'meta_pixel_id', 'google_tag_id', 'custom_head')
  ) then
    raise exception 'Invalid site setting fields' using errcode='22023';
  end if;
  if patch ?| array['analytics_id', 'meta_pixel_id', 'google_tag_id', 'custom_head']
    and not public.awexen_has_all_permissions('settings', array['view_sensitive','manage']) then
    raise exception 'Settings management permission required' using errcode='42501';
  end if;
  insert into public.site_settings (id) values (1) on conflict (id) do nothing;
  update public.site_settings set
    name = coalesce(patch->>'name', name),
    brand_ar = coalesce(patch->>'brand_ar', brand_ar),
    tagline = coalesce(patch->>'tagline', tagline),
    description = coalesce(patch->>'description', description),
    address = coalesce(patch->>'address', address),
    email = coalesce(patch->>'email', email),
    phones = coalesce(patch->>'phones', phones),
    hours = coalesce(patch->>'hours', hours),
    whatsapp = coalesce(patch->>'whatsapp', whatsapp),
    instagram = coalesce(patch->>'instagram', instagram),
    facebook = coalesce(patch->>'facebook', facebook),
    tiktok = coalesce(patch->>'tiktok', tiktok),
    primary_color = coalesce(patch->>'primary_color', primary_color),
    seo_title = coalesce(patch->>'seo_title', seo_title),
    seo_description = coalesce(patch->>'seo_description', seo_description),
    canonical_url = coalesce(patch->>'canonical_url', canonical_url),
    analytics_id = coalesce(patch->>'analytics_id', analytics_id),
    meta_pixel_id = coalesce(patch->>'meta_pixel_id', meta_pixel_id),
    google_tag_id = coalesce(patch->>'google_tag_id', google_tag_id),
    custom_head = coalesce(patch->>'custom_head', custom_head)
  where id=1;
end;
$$;

revoke all on function public.awexen_read_site_settings(), public.awexen_save_site_settings(jsonb) from public, anon, authenticated, service_role;
grant execute on function public.awexen_read_site_settings(), public.awexen_save_site_settings(jsonb) to authenticated;

create or replace function public.awexen_has_any_dashboard_access()
returns boolean language sql stable set search_path = ''
as $$
  select public.awexen_has_all_permissions('offers', array['view','view_financial'])
    or public.awexen_has_all_permissions('calculator', array['view','view_financial'])
    or public.awexen_has_all_permissions('quotes', array['view','view_sensitive','view_financial'])
    or exists (
    select 1 from unnest(array['monitoring','pricing','blog','jobs','ai','overview','settings']) m(module)
    where public.awexen_has_permission(m.module, 'view')
  ) or exists (
    select 1 from unnest(array['messages','initiative','newsletter','applications','inquiries','clients']) m(module)
    where public.awexen_has_all_permissions(m.module, array['view','view_sensitive'])
  );
$$;

commit;
