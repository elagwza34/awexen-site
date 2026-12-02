create table if not exists public.site_settings (
  id smallint primary key default 1 check (id = 1),
  name text not null default 'awexen.com',
  brand_ar text not null default 'أوكسين',
  tagline text not null default 'حلول رقمية للشركات',
  description text not null default '',
  address text not null default '',
  email text not null default 'info@awexen.com',
  phones text not null default '',
  hours text not null default '',
  whatsapp text not null default '201092400443',
  instagram text not null default '',
  facebook text not null default '',
  primary_color text not null default '#ff5a0a',
  seo_title text not null default '',
  seo_description text not null default '',
  canonical_url text not null default 'https://awexen.com',
  analytics_id text not null default '',
  meta_pixel_id text not null default '',
  google_tag_id text not null default '',
  custom_head text not null default '',
  updated_at timestamptz not null default now()
);
alter table public.site_settings add column tiktok text not null default '';
alter table public.site_settings enable row level security;
create policy public_fixture_settings on public.site_settings for select to anon, authenticated using (true);
grant select,insert,update on public.site_settings to authenticated;
insert into public.site_settings(id,analytics_id) values(1,'FIXTURE-ANALYTICS');
