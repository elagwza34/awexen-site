begin;

create or replace function public.has_awexen_role(allowed_roles text[])
returns boolean
language sql stable security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.profiles
    where user_id = (select auth.uid()) and is_active and role = any(allowed_roles)
  );
$$;

create or replace function public.is_awexen_admin()
returns boolean
language sql stable security definer
set search_path = ''
as $$
  select public.has_awexen_role(array['owner', 'admin', 'editor', 'hr', 'support']);
$$;

create or replace function public.is_awexen_owner_or_admin()
returns boolean
language sql stable security definer
set search_path = ''
as $$
  select public.has_awexen_role(array['owner', 'admin']);
$$;

drop policy if exists "admins manage profiles" on public.profiles;
revoke insert, update, delete, truncate, references, trigger
  on public.profiles from public, anon, authenticated;

create table public.awexen_employee_access_audit (
  id bigint generated always as identity primary key,
  actor_user_id uuid not null,
  target_user_id uuid not null,
  previous_role text not null,
  updated_role text not null,
  previous_active boolean not null,
  updated_active boolean not null,
  occurred_at timestamptz not null default now()
);

alter table public.awexen_employee_access_audit enable row level security;
revoke all on public.awexen_employee_access_audit from public, anon, authenticated, service_role;
grant select on public.awexen_employee_access_audit to authenticated;
create policy "Owners read employee access audit" on public.awexen_employee_access_audit
for select to authenticated using (public.has_awexen_role(array['owner']));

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
  if actor.user_id is null or not actor.is_active or actor.role not in ('owner', 'admin')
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

revoke all on function public.set_awexen_user_access(uuid, text, boolean) from public, anon;
grant execute on function public.set_awexen_user_access(uuid, text, boolean) to authenticated;

create or replace function public.awexen_can_delete_records()
returns boolean
language sql stable security definer
set search_path = ''
as $$
  select public.is_awexen_owner_or_admin();
$$;

-- Staff review uses the target-scoped LMS API. Retain learner access to uploaded files.
drop policy if exists "Learners and admins read payment proofs" on storage.objects;
create policy "Learners read own payment proofs" on storage.objects
for select to authenticated using (
  bucket_id = 'payment-proofs'
  and (storage.foldername(name))[1] = (select auth.uid())::text
);

commit;
