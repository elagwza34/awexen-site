create table if not exists public.clients (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  company text not null default '',
  email text not null default '',
  phone text not null default '',
  source text not null default 'manual',
  stage text not null default 'lead'
    check (stage in ('lead', 'qualified', 'proposal', 'active', 'completed', 'lost')),
  service text not null default '',
  project_value numeric(14,2) not null default 0,
  paid_value numeric(14,2) not null default 0,
  next_follow_up date,
  notes text not null default '',
  owner_id uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (project_value >= 0 and paid_value >= 0)
);
alter table public.clients enable row level security;
grant select, insert, update, delete on public.clients to authenticated;
create function public.set_updated_at() returns trigger language plpgsql as $$
begin new.updated_at = now(); return new; end;
$$;
grant usage on schema auth to authenticated;
