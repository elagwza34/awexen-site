create table if not exists public.support_push_config (
  id smallint primary key default 1 check (id = 1),
  public_key text,
  private_key text,
  secret uuid not null default gen_random_uuid(),
  updated_at timestamptz not null default now()
);

insert into public.support_push_config (id) values (1) on conflict (id) do nothing;

create table if not exists public.support_push_subscriptions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid references auth.users (id) on delete cascade,
  endpoint text not null unique,
  p256dh text not null,
  auth text not null,
  user_agent text not null default '',
  created_at timestamptz not null default now()
);

create index if not exists idx_support_push_subscriptions_user
  on public.support_push_subscriptions (user_id);

alter table public.support_push_config enable row level security;
alter table public.support_push_subscriptions enable row level security;

revoke all on public.support_push_config from public, anon, authenticated;
revoke all on public.support_push_subscriptions from public, anon, authenticated;
grant select, insert, update, delete on public.support_push_config to service_role;
grant select, insert, update, delete on public.support_push_subscriptions to service_role;

-- ---------------------------------------------------------------------------
-- الأدمن: قراءة المفتاح العام (عشان المتصفح يشترك بيه).
-- ---------------------------------------------------------------------------
