-- Live lesson links. Provider credentials are managed as Edge Function secrets.
-- This migration was absent from the production ledger when revised.

create table if not exists public.courses_livemeeting (
  id uuid primary key default gen_random_uuid(),
  lesson_id uuid not null references public.courses_lesson(id) on delete cascade,
  provider text not null check (provider in ('zoom', 'google_meet')),
  meeting_url text not null default '',
  meeting_id text,
  meeting_password text,
  host_url text,
  starts_at timestamptz,
  ends_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint courses_livemeeting_lesson_unique unique (lesson_id)
);

create index if not exists idx_courses_livemeeting_lesson_id on public.courses_livemeeting (lesson_id);

alter table public.courses_livemeeting enable row level security;

drop policy if exists "LMS users read live meetings for visible lessons" on public.courses_livemeeting;
revoke all on public.courses_livemeeting from public, anon, authenticated;
grant select, insert, update on public.courses_livemeeting to service_role;

notify pgrst, 'reload schema';
