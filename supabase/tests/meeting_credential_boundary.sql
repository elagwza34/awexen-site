\set ON_ERROR_STOP on
begin;

alter role service_role bypassrls;
create table public.site_settings (
  id integer primary key, name text, brand_ar text, tagline text, description text,
  address text, email text, phones text, hours text, whatsapp text, instagram text,
  facebook text, tiktok text, primary_color text, seo_title text, seo_description text,
  canonical_url text, analytics_id text, meta_pixel_id text, google_tag_id text,
  custom_head text, updated_at timestamptz
);
alter table public.site_settings enable row level security;
create policy "public read site settings" on public.site_settings
  for select to anon, authenticated using (true);
-- Fixture claims model the real shared authenticated role and administrative RLS split.
create policy "admin manage site settings" on public.site_settings for all to authenticated
  using (current_setting('fixture.admin', true) = 'true')
  with check (current_setting('fixture.admin', true) = 'true');
grant select on public.site_settings to anon, authenticated;
grant insert, update, delete on public.site_settings to authenticated;
insert into public.site_settings (id, name) values (1, 'Fixture site');
create table public.courses_lesson (id uuid primary key);
insert into public.courses_lesson values ('10000000-0000-4000-8000-000000000001');

-- Production-shaped case: hardening can run before the meeting table exists.
\ir ../migrations/202612020001_meeting_credential_boundary.sql
\ir ../migrations/202611120002_live_meetings_and_integrations.sql
do $$
begin
  if (select count(*) from pg_attribute where attrelid = 'public.site_settings'::regclass
      and attnum > 0 and not attisdropped) <> 22 then
    raise exception 'A fresh migration introduced a settings column';
  end if;
end $$;

-- Legacy case: old table-wide and explicit column grants exist.
alter table public.site_settings
  add zoom_api_key text, add zoom_api_secret text, add zoom_account_id text,
  add google_meet_credentials text, add google_calendar_api_key text,
  add smtp_host text, add smtp_port integer, add smtp_user text, add smtp_pass text, add smtp_from text;
update public.site_settings set zoom_api_secret = 'fixture-only-secret' where id = 1;
grant select on public.site_settings to anon, authenticated;
grant select on public.site_settings to service_role;
grant select (zoom_api_secret) on public.site_settings to public;
grant update (zoom_api_secret) on public.site_settings to authenticated;
grant select on public.courses_livemeeting to authenticated;
grant select (host_url) on public.courses_livemeeting to anon;
create policy "LMS users read live meetings for visible lessons"
  on public.courses_livemeeting for select to authenticated using (true);
\ir ../migrations/202612020001_meeting_credential_boundary.sql

set local role anon;
do $$
begin
  if (select name from public.site_settings where id=1) <> 'Fixture site' then
    raise exception 'Public branding unavailable';
  end if;
  begin
    perform zoom_api_secret from public.site_settings;
    raise exception 'Anonymous legacy credential read was permitted';
  exception when insufficient_privilege then null;
  end;
  if has_column_privilege(current_user, 'public.courses_livemeeting', 'host_url', 'select') then
    raise exception 'Anonymous host URL privilege remains';
  end if;
end $$;
reset role;

set local role authenticated;
do $$
begin
  if (select name from public.site_settings where id=1) <> 'Fixture site' then
    raise exception 'Authenticated branding unavailable';
  end if;
  update public.site_settings set name='Unauthorized' where id=1;
  if found then raise exception 'Unauthorized mutation succeeded'; end if;
  if has_table_privilege(current_user, 'public.courses_livemeeting', 'select') then
    raise exception 'Authenticated raw meeting access remains';
  end if;
end $$;
set local fixture.admin = 'true';
insert into public.site_settings (id,name,seo_title) values (1,'Updated fixture','Fixture SEO')
  on conflict (id) do update set id=excluded.id,name=excluded.name,seo_title=excluded.seo_title;
do $$
declare column_name text;
begin
  if (select seo_title from public.site_settings where id=1) <> 'Fixture SEO' then
    raise exception 'Administrative settings upsert failed';
  end if;
  foreach column_name in array array['zoom_api_key','zoom_api_secret','zoom_account_id',
                                    'google_meet_credentials','google_calendar_api_key']
  loop
    if has_column_privilege(current_user, 'public.site_settings', column_name, 'select,insert,update') then
      raise exception 'Administrative browser credential privilege remains';
    end if;
  end loop;
end $$;
reset role;

set local role service_role;
insert into public.courses_livemeeting (lesson_id,provider,meeting_url,host_url)
  values ('10000000-0000-4000-8000-000000000001','zoom','https://example.test/join','https://example.test/host')
  on conflict (lesson_id) do update set meeting_url=excluded.meeting_url;
do $$
begin
  if not exists (select 1 from public.courses_livemeeting where meeting_url='https://example.test/join') then
    raise exception 'Server fixture meeting unavailable';
  end if;
  if has_column_privilege(current_user, 'public.site_settings', 'zoom_api_secret', 'select') then
    raise exception 'Service API retained access to retired credentials';
  end if;
  if not has_column_privilege(current_user, 'public.site_settings', 'smtp_pass', 'select') then
    raise exception 'Existing server-only SMTP compatibility broken';
  end if;
end $$;
reset role;
do $$
begin
  if (select zoom_api_secret from public.site_settings where id=1) <> 'fixture-only-secret' then
    raise exception 'Legacy fixture data changed';
  end if;
end $$;
rollback;
