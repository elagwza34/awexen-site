begin;

create schema if not exists private;
create table private.awexen_staff_session_cutoff (
  user_id uuid primary key references public.profiles(user_id) on delete cascade,
  revoked_at timestamptz not null
);
alter table private.awexen_staff_session_cutoff enable row level security;
revoke all on private.awexen_staff_session_cutoff from public, anon, authenticated, service_role;

create table private.awexen_staff_session_audit (
  id bigint generated always as identity primary key,
  actor_user_id uuid,
  target_user_id uuid not null,
  revoked_at timestamptz not null
);
alter table private.awexen_staff_session_audit enable row level security;
revoke all on private.awexen_staff_session_audit from public, anon, authenticated, service_role;

create function private.record_awexen_staff_session_cutoff(target_id uuid)
returns void
language plpgsql security definer
set search_path = ''
as $$
declare
  cutoff timestamptz := clock_timestamp();
begin
  insert into private.awexen_staff_session_cutoff (user_id, revoked_at)
  values (target_id, cutoff)
  on conflict (user_id) do update set revoked_at = greatest(
    private.awexen_staff_session_cutoff.revoked_at, excluded.revoked_at
  );

  insert into private.awexen_staff_session_audit (actor_user_id, target_user_id, revoked_at)
  values ((select auth.uid()), target_id, cutoff);
end;
$$;
revoke all on function private.record_awexen_staff_session_cutoff(uuid) from public, anon, authenticated, service_role;

create function private.awexen_staff_status_changed()
returns trigger
language plpgsql security definer
set search_path = ''
as $$
begin
  perform private.record_awexen_staff_session_cutoff(new.user_id);
  return new;
end;
$$;
revoke all on function private.awexen_staff_status_changed() from public, anon, authenticated, service_role;

-- A session opened while suspended cannot acquire employee access on reactivation.
create trigger awexen_staff_status_changed
after update of is_active on public.profiles
for each row
when (old.is_active is distinct from new.is_active and (old.role <> 'viewer' or new.role <> 'viewer'))
execute function private.awexen_staff_status_changed();

create function public.awexen_staff_session_active()
returns boolean
language sql stable security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.profiles p
    join auth.sessions s on s.user_id = p.user_id
    left join private.awexen_staff_session_cutoff c on c.user_id = p.user_id
    where p.user_id = (select auth.uid())
      and s.id = case
        when ((select auth.jwt()) ->> 'session_id') ~
          '^[[:xdigit:]]{8}-[[:xdigit:]]{4}-[[:xdigit:]]{4}-[[:xdigit:]]{4}-[[:xdigit:]]{12}$'
        then ((select auth.jwt()) ->> 'session_id')::uuid
      end
      and p.is_active
      and (s.not_after is null or s.not_after > statement_timestamp())
      and (c.revoked_at is null or s.created_at > c.revoked_at)
  );
$$;
revoke all on function public.awexen_staff_session_active() from public, anon, authenticated, service_role;
grant execute on function public.awexen_staff_session_active() to authenticated;

create or replace function public.has_awexen_role(allowed_roles text[])
returns boolean
language sql stable security definer
set search_path = ''
as $$
  select public.awexen_staff_session_active() and exists (
    select 1 from public.profiles
    where user_id = (select auth.uid()) and role = any(allowed_roles)
  );
$$;

create function public.awexen_revoke_employee_sessions(target_user_id uuid)
returns void
language plpgsql security definer
set search_path = ''
as $$
declare
  target_role text;
  actor_id uuid := auth.uid();
begin
  if target_user_id is null or target_user_id = actor_id then
    raise exception 'Employee session revocation denied' using errcode = '42501';
  end if;

  perform p.user_id from public.profiles p
  where p.user_id in (actor_id, target_user_id)
  order by p.user_id for update;

  select role into target_role from public.profiles where user_id = target_user_id;
  if target_role is null or target_role in ('owner', 'viewer')
    or not public.is_awexen_owner_or_admin()
    or (target_role = 'admin' and not public.has_awexen_role(array['owner']))
  then
    raise exception 'Employee session revocation denied' using errcode = '42501';
  end if;

  perform private.record_awexen_staff_session_cutoff(target_user_id);
end;
$$;
revoke all on function public.awexen_revoke_employee_sessions(uuid) from public, anon, authenticated, service_role;
grant execute on function public.awexen_revoke_employee_sessions(uuid) to authenticated;

create or replace function public.awexen_support_is_agent()
returns boolean
language sql stable security definer
set search_path = ''
as $$
  select public.has_awexen_role(array['owner', 'admin', 'support']);
$$;

create or replace function public.set_awexen_user_access(
  target_user_id uuid,
  new_role text,
  active boolean
)
returns void
language plpgsql security definer
set search_path = ''
as $$
declare
  actor public.profiles%rowtype;
  target public.profiles%rowtype;
begin
  if target_user_id is null or target_user_id = (select auth.uid())
    or active is null or new_role is null
    or new_role not in ('admin', 'editor', 'hr', 'support', 'viewer')
  then
    raise exception 'Employee access change denied' using errcode = '42501';
  end if;

  perform p.user_id from public.profiles p
    where p.user_id in ((select auth.uid()), target_user_id)
    order by p.user_id for update;

  select * into actor from public.profiles where user_id = (select auth.uid());
  select * into target from public.profiles where user_id = target_user_id;
  if not public.awexen_staff_session_active() or actor.user_id is null or not actor.is_active or actor.role not in ('owner', 'admin')
    or target.user_id is null or target.role = 'owner'
    or (actor.role = 'admin' and (target.role = 'admin' or new_role = 'admin'))
  then
    raise exception 'Employee access change denied' using errcode = '42501';
  end if;

  if target.role = new_role and target.is_active = active then
    return;
  end if;

  update auth.users
  set raw_app_meta_data = coalesce(raw_app_meta_data, '{}'::jsonb)
    || jsonb_build_object('role', case when active then new_role else 'viewer' end)
  where id = target_user_id;

  update public.profiles
  set role = new_role, is_active = active, updated_at = now()
  where user_id = target_user_id;

  insert into public.awexen_employee_access_audit (
    actor_user_id, target_user_id, previous_role, updated_role, previous_active, updated_active
  ) values (
    actor.user_id, target.user_id, target.role, new_role, target.is_active, active
  );
end;
$$;

alter policy "admins read all sections" on public.page_sections
using (public.has_awexen_role(array['owner', 'admin', 'editor']));
alter policy "admins insert sections" on public.page_sections
with check (public.has_awexen_role(array['owner', 'admin', 'editor']));
alter policy "admins update sections" on public.page_sections
using (public.has_awexen_role(array['owner', 'admin', 'editor']))
with check (public.has_awexen_role(array['owner', 'admin', 'editor']));
alter policy "admins delete sections" on public.page_sections
using (public.has_awexen_role(array['owner', 'admin', 'editor']));
alter policy "admins manage page routes" on public.content_pages_extra
using (public.has_awexen_role(array['owner', 'admin', 'editor']))
with check (public.has_awexen_role(array['owner', 'admin', 'editor']));
alter policy "admins manage portfolio categories" on public.portfolio_categories
using (public.has_awexen_role(array['owner', 'admin', 'editor']))
with check (public.has_awexen_role(array['owner', 'admin', 'editor']));

commit;
