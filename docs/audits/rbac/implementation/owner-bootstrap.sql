-- Release operator only. Run after backup, recovery and compatibility gates.
-- Supply the full confirmed Auth UUID as the psql variable owner_uuid.
\set ON_ERROR_STOP on
begin;
select set_config('awexen_bootstrap.owner_uuid', :'owner_uuid', true) is not null as target_set;
lock table public.profiles in share row exclusive mode;

do $bootstrap$
declare
  target uuid := current_setting('awexen_bootstrap.owner_uuid')::uuid;
begin
  if right(target::text, 8) <> '08cd44a3' then
    raise exception 'Target differs from the confirmed owner';
  end if;
  if exists (select 1 from public.profiles where role = 'owner') then
    raise exception 'An owner already exists. Reconcile before continuing';
  end if;

  perform 1 from auth.users where id = target and email_confirmed_at is not null for update;
  if not found then
    raise exception 'Confirmed Auth identity is unavailable';
  end if;

  update public.profiles set role = 'owner', updated_at = now()
  where user_id = target and role = 'admin' and is_active;
  if not found then
    raise exception 'Target is no longer an active administrator';
  end if;

  update auth.users
  set raw_app_meta_data = coalesce(raw_app_meta_data, '{}'::jsonb) || jsonb_build_object('role','owner')
  where id = target;
  if not found then
    raise exception 'Auth identity was not updated';
  end if;
end;
$bootstrap$;

select count(*) = 1 as exactly_one_owner from public.profiles where role = 'owner';
commit;
