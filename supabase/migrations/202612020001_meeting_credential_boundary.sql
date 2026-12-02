-- Preserve existing rows, including legacy fields in environments that have them.
-- Applications use managed Edge secrets and never read those fields.
alter table public.site_settings enable row level security;
revoke all on public.site_settings from public, anon, authenticated, service_role;

do $$
declare
  legacy_column text;
  meeting_column text;
  browser_role text;
begin
  for legacy_column in
    select attname from pg_attribute
    where attrelid = 'public.site_settings'::regclass
      and attnum > 0 and not attisdropped
      and attname in ('zoom_api_key', 'zoom_api_secret', 'zoom_account_id',
                      'google_meet_credentials', 'google_calendar_api_key',
                      'smtp_host', 'smtp_port', 'smtp_user', 'smtp_pass', 'smtp_from')
  loop
    execute format('revoke all privileges (%I) on public.site_settings from public, anon, authenticated, service_role', legacy_column);
    foreach browser_role in array array['anon', 'authenticated']
    loop
      if has_column_privilege(browser_role, 'public.site_settings', legacy_column, 'select,insert,update,references') then
        raise exception 'Unexpected inherited browser privilege on a legacy settings column';
      end if;
    end loop;
    if left(legacy_column, 5) = 'smtp_' then
      execute format('grant select (%I) on public.site_settings to service_role', legacy_column);
    elsif has_column_privilege('service_role', 'public.site_settings', legacy_column, 'select,insert,update,references') then
      raise exception 'Unexpected inherited service privilege on a retired provider column';
    end if;
  end loop;

  if to_regclass('public.courses_livemeeting') is not null then
    alter table public.courses_livemeeting enable row level security;
    drop policy if exists "LMS users read live meetings for visible lessons" on public.courses_livemeeting;
    revoke all on public.courses_livemeeting from public, anon, authenticated;
    for meeting_column in
      select attname from pg_attribute
      where attrelid = 'public.courses_livemeeting'::regclass and attnum > 0 and not attisdropped
    loop
      execute format('revoke all privileges (%I) on public.courses_livemeeting from public, anon, authenticated', meeting_column);
      foreach browser_role in array array['anon', 'authenticated']
      loop
        if has_column_privilege(browser_role, 'public.courses_livemeeting', meeting_column, 'select,insert,update,references') then
          raise exception 'Unexpected inherited browser privilege on a raw meeting column';
        end if;
      end loop;
    end loop;
    grant select, insert, update on public.courses_livemeeting to service_role;
  end if;
end $$;

grant select (id, name, brand_ar, tagline, description, address, email, phones, hours, whatsapp)
  on public.site_settings to anon;
grant select (
  id, name, brand_ar, tagline, description, address, email, phones, hours, whatsapp,
  instagram, facebook, tiktok, primary_color, seo_title, seo_description, canonical_url,
  analytics_id, meta_pixel_id, google_tag_id, custom_head, updated_at
) on public.site_settings to authenticated;
grant insert (
  id, name, brand_ar, tagline, description, address, email, phones, hours, whatsapp,
  instagram, facebook, tiktok, primary_color, seo_title, seo_description, canonical_url,
  analytics_id, meta_pixel_id, google_tag_id, custom_head
) on public.site_settings to authenticated;
grant update (
  id, name, brand_ar, tagline, description, address, email, phones, hours, whatsapp,
  instagram, facebook, tiktok, primary_color, seo_title, seo_description, canonical_url,
  analytics_id, meta_pixel_id, google_tag_id, custom_head
) on public.site_settings to authenticated;

notify pgrst, 'reload schema';
