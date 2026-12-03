-- Run only on a new, disposable PostgreSQL instance.
create role anon;
create role authenticated;
create role service_role;
create schema auth;
create schema storage;
create function auth.uid() returns uuid language sql stable as
$$ select coalesce(nullif(current_setting('fixture.uid', true), ''),
  nullif(current_setting('request.jwt.claims', true), '')::jsonb->>'sub')::uuid $$;
create function auth.jwt() returns jsonb language sql stable as
$$ select coalesce(nullif(current_setting('fixture.jwt', true), ''),
  nullif(current_setting('request.jwt.claims', true), ''), '{}')::jsonb $$;
create table auth.users (id uuid primary key, raw_app_meta_data jsonb);
create table auth.sessions (
  id uuid primary key, user_id uuid not null references auth.users(id),
  created_at timestamptz not null, not_after timestamptz
);
create table public.profiles (
  user_id uuid primary key references auth.users(id), role text not null,
  is_active boolean not null, updated_at timestamptz,
  email text not null default '', full_name text not null default ''
);
alter table public.profiles enable row level security;
grant select, insert, update, delete on public.profiles to authenticated;
create table storage.objects (name text, bucket_id text);
create function storage.foldername(text) returns text[] language sql as
$$ select string_to_array($1, '/') $$;
create policy "Learners and admins read payment proofs" on storage.objects for select to authenticated using (true);
create table public.page_sections (id int);
create policy "admins read all sections" on public.page_sections for select using (true);
create policy "admins insert sections" on public.page_sections for insert with check (true);
create policy "admins update sections" on public.page_sections for update using (true) with check (true);
create policy "admins delete sections" on public.page_sections for delete using (true);
create table public.content_pages_extra (id int);
create policy "admins manage page routes" on public.content_pages_extra using (true) with check (true);
create table public.portfolio_categories (id int);
create policy "admins manage portfolio categories" on public.portfolio_categories using (true) with check (true);
create table public.pricing_settings (
  id smallint primary key, installments_enabled boolean not null,
  installment_markup_percent numeric not null, installment_count integer not null
);
grant select, insert, update, delete on public.pricing_settings to authenticated;
create table public.blog_posts (id integer primary key, title text not null, status text not null);
create table public.jobs (id integer primary key, title text not null, status text not null);
alter table public.blog_posts enable row level security;
alter table public.jobs enable row level security;
grant select on public.blog_posts, public.jobs to anon, authenticated;
grant insert, update, delete on public.blog_posts, public.jobs to authenticated;
