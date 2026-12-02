begin;

insert into private.awexen_system_permissions(role,module,action)
select r.role, p.module, p.action from private.awexen_permissions p
cross join (values ('owner'), ('admin'), ('support')) r(role) where p.module='support';

alter table public.support_push_subscriptions add column session_id uuid;

-- Separate the permission decision from the transport's session check.
create function private.awexen_employee_has_permission(employee uuid, requested_module text, requested_action text)
returns boolean language sql stable security definer set search_path=''
as $$
  select exists (select 1 from public.profiles where user_id=employee and is_active)
    and exists (select 1 from private.awexen_permissions where module=requested_module and action=requested_action)
    and coalesce(
      (select allowed from private.awexen_employee_permissions
       where employee_id=employee and module=requested_module and action=requested_action),
      exists (select 1 from public.profiles u join private.awexen_system_permissions p on p.role=u.role
        where u.user_id=employee and p.module=requested_module and p.action=requested_action)
      or exists (select 1 from private.awexen_employee_roles r join private.awexen_role_permissions p on p.role_id=r.role_id
        where r.employee_id=employee and p.module=requested_module and p.action=requested_action)
    );
$$;
revoke all on function private.awexen_employee_has_permission(uuid,text,text) from public, anon, authenticated, service_role;

create or replace function public.awexen_has_permission(requested_module text, requested_action text)
returns boolean language sql stable security definer set search_path=''
as $$
  select public.awexen_staff_session_active()
    and private.awexen_employee_has_permission(auth.uid(),requested_module,requested_action);
$$;

create function public.awexen_support_push_recipients()
returns table(id uuid,endpoint text,p256dh text,auth text)
language sql stable security definer set search_path=''
as $$
  select p.id,p.endpoint,p.p256dh,p.auth from public.support_push_subscriptions p
  join auth.sessions s on s.id=p.session_id and s.user_id=p.user_id
  left join private.awexen_staff_session_cutoff c on c.user_id=p.user_id
  where (s.not_after is null or s.not_after>statement_timestamp())
    and (c.revoked_at is null or s.created_at>c.revoked_at)
    and private.awexen_employee_has_permission(p.user_id,'support','view')
    and private.awexen_employee_has_permission(p.user_id,'support','view_sensitive')
    and private.awexen_employee_has_permission(p.user_id,'support','manage')
  order by p.id limit 500;
$$;
revoke all on function public.awexen_support_push_recipients() from public, anon, authenticated, service_role;
grant execute on function public.awexen_support_push_recipients() to service_role;

create or replace function public.awexen_support_admin_list()
returns table (
  id uuid,
  visitor_name text,
  visitor_email text,
  status text,
  created_at timestamptz,
  last_message_at timestamptz,
  last_message text,
  unread_count bigint,
  message_count bigint
)
language plpgsql
stable
security definer
set search_path = public
as $$
begin
  if not public.awexen_has_all_permissions('support', array['view','view_sensitive']) then
    raise exception 'غير مصرّح بالوصول لمحادثات الدعم.' using errcode = '42501';
  end if;

  return query
  select
    c.id,
    c.visitor_name,
    c.visitor_email,
    c.status,
    c.created_at,
    c.last_message_at,
    (
      select m.body
      from public.support_messages m
      where m.conversation_id = c.id
      order by m.created_at desc, m.id desc
      limit 1
    ),
    (
      select count(*)
      from public.support_messages m
      where m.conversation_id = c.id
        and m.sender = 'visitor'
        and not m.read_by_recipient
    ),
    (
      select count(*)
      from public.support_messages m
      where m.conversation_id = c.id
    )
  from public.support_conversations c
  order by coalesce(c.last_message_at, c.created_at) desc
  limit 200;
end;
$$;

create or replace function public.awexen_support_admin_thread(p_conversation_id uuid)
returns table (id bigint, sender text, body text, created_at timestamptz)
language plpgsql
security definer
set search_path = public
as $$
declare
  v_found boolean;
begin
  if not public.awexen_has_all_permissions('support', array['view','view_sensitive']) then
    raise exception 'غير مصرّح بالوصول لمحادثات الدعم.' using errcode = '42501';
  end if;

  select true into v_found
  from public.support_conversations c
  where c.id = p_conversation_id;

  if v_found is null then
    raise exception 'المحادثة غير موجودة.' using errcode = 'P0002';
  end if;

  update public.support_messages as m
  set read_by_recipient = true, read_at = now()
  where m.conversation_id = p_conversation_id
    and m.sender = 'visitor'
    and not m.read_by_recipient;

  return query
  select m.id, m.sender, m.body, m.created_at
  from public.support_messages m
  where m.conversation_id = p_conversation_id
  order by m.created_at asc, m.id asc;
end;
$$;

create or replace function public.awexen_support_admin_unread()
returns bigint
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  v_count bigint;
begin
  if not public.awexen_has_all_permissions('support', array['view','view_sensitive']) then
    return 0;
  end if;

  select count(*) into v_count
  from public.support_messages m
  where m.sender = 'visitor'
    and not m.read_by_recipient;

  return v_count;
end;
$$;

create or replace function public.awexen_support_admin_presence(p_conversation_id uuid)
returns table (
  visitor_typing boolean,
  visitor_read_upto bigint,
  visitor_read_at timestamptz
)
language plpgsql
security definer
set search_path = public
as $$
begin
  if not public.awexen_has_all_permissions('support', array['view','view_sensitive']) then
    raise exception 'غير مصرّح بالوصول لمحادثات الدعم.' using errcode = '42501';
  end if;

  return query
  select
    coalesce(c.visitor_typing_at > now() - interval '6 seconds', false),
    coalesce((
      select max(m.id)
      from public.support_messages m
      where m.conversation_id = c.id
        and m.sender = 'agent'
        and m.read_by_recipient
    ), 0::bigint),
    (
      select max(m.read_at)
      from public.support_messages m
      where m.conversation_id = c.id
        and m.sender = 'agent'
        and m.read_by_recipient
    )
  from public.support_conversations c
  where c.id = p_conversation_id;
end;
$$;

create or replace function public.awexen_support_admin_reply(
  p_conversation_id uuid,
  p_body text
)
returns table (id bigint, sender text, body text, created_at timestamptz)
language plpgsql
security definer
set search_path = public
as $$
declare
  v_body text := btrim(coalesce(p_body, ''));
  v_status text;
begin
  if not public.awexen_has_all_permissions('support', array['view','view_sensitive','create']) then
    raise exception 'غير مصرّح بالرد على المحادثات.' using errcode = '42501';
  end if;

  if v_body = '' then
    raise exception 'اكتب الرد أولًا.' using errcode = '22023';
  end if;
  if char_length(v_body) > 4000 then
    raise exception 'الرد طويل جدًا. الحد 4000 حرف.' using errcode = '22023';
  end if;

  select c.status into v_status
  from public.support_conversations c
  where c.id = p_conversation_id;

  if v_status is null then
    raise exception 'المحادثة غير موجودة.' using errcode = 'P0002';
  end if;
  if v_status <> 'open' then
    raise exception 'المحادثة مغلقة. افتحها الأول قبل الرد.' using errcode = 'P0001';
  end if;

  return query
  with inserted as (
    insert into public.support_messages as m (conversation_id, sender, body)
    values (p_conversation_id, 'agent', v_body)
    returning m.id, m.sender, m.body, m.created_at
  )
  select inserted.id, inserted.sender, inserted.body, inserted.created_at from inserted;

  update public.support_conversations as c
  set last_message_at = now(),
      agent_typing_at = null,
      updated_at = now()
  where c.id = p_conversation_id;
end;
$$;

create or replace function public.awexen_support_agent_typing(p_conversation_id uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  if not public.awexen_has_all_permissions('support', array['view','view_sensitive','create']) then
    raise exception 'غير مصرّح بالوصول لمحادثات الدعم.' using errcode = '42501';
  end if;

  update public.support_conversations as c
  set agent_typing_at = now()
  where c.id = p_conversation_id
    and c.status = 'open';
end;
$$;

create or replace function public.awexen_support_admin_set_status(
  p_conversation_id uuid,
  p_status text
)
returns table (conversation_status text)
language plpgsql
security definer
set search_path = public
as $$
begin
  if not public.awexen_has_all_permissions('support', array['view','view_sensitive','edit']) then
    raise exception 'غير مصرّح بتعديل المحادثات.' using errcode = '42501';
  end if;

  if p_status is null or p_status not in ('open', 'closed') then
    raise exception 'حالة المحادثة غير صحيحة.' using errcode = '22023';
  end if;

  update public.support_conversations
  set status = p_status, updated_at = now()
  where id = p_conversation_id;

  if not found then
    raise exception 'المحادثة غير موجودة.' using errcode = 'P0002';
  end if;

  return query
  select c.status
  from public.support_conversations c
  where c.id = p_conversation_id;
end;
$$;

create or replace function public.awexen_support_push_config_get()
returns table (public_key text)
language plpgsql
stable
security definer
set search_path = public
as $$
begin
  if not public.awexen_has_all_permissions('support', array['view','view_sensitive','manage']) then
    raise exception 'غير مصرّح بإشعارات الدعم.' using errcode = '42501';
  end if;

  return query
  select c.public_key
  from public.support_push_config c
  where c.id = 1;
end;
$$;

create or replace function public.awexen_support_push_config_save(
  p_public_key text,
  p_private_key text
)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_public text := btrim(coalesce(p_public_key, ''));
  v_private text := btrim(coalesce(p_private_key, ''));
  v_changed boolean;
begin
  if not public.awexen_has_all_permissions('support', array['view','view_sensitive','manage']) then
    raise exception 'غير مصرّح بإشعارات الدعم.' using errcode = '42501';
  end if;

  if v_public = '' or v_private = '' or char_length(v_public) > 200 or char_length(v_private) > 200 then
    raise exception 'مفاتيح الإشعارات غير صحيحة.' using errcode = '22023';
  end if;

  select coalesce(c.public_key, '') <> v_public into v_changed
  from public.support_push_config c
  where c.id = 1;

  update public.support_push_config
  set public_key = v_public, private_key = v_private, updated_at = now()
  where id = 1;

  -- لو المفاتيح اتغيّرت، كل الاشتراكات القديمة بقت غير صالحة.
  if coalesce(v_changed, true) then
    delete from public.support_push_subscriptions
    where id is not null;
  end if;
end;
$$;

create or replace function public.awexen_support_push_subscribe(
  p_endpoint text,
  p_p256dh text,
  p_auth text,
  p_user_agent text default ''
)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_endpoint text := btrim(coalesce(p_endpoint, ''));
  v_p256dh text := btrim(coalesce(p_p256dh, ''));
  v_auth text := btrim(coalesce(p_auth, ''));
begin
  if not public.awexen_has_all_permissions('support', array['view','view_sensitive','manage']) then
    raise exception 'غير مصرّح بإشعارات الدعم.' using errcode = '42501';
  end if;

  if v_endpoint = '' or char_length(v_endpoint) > 2000
     or v_p256dh = '' or char_length(v_p256dh) > 200
     or v_auth = '' or char_length(v_auth) > 100 then
    raise exception 'بيانات اشتراك الإشعارات غير صحيحة.' using errcode = '22023';
  end if;

  insert into public.support_push_subscriptions (user_id, endpoint, p256dh, auth, user_agent, session_id)
  values (auth.uid(), v_endpoint, v_p256dh, v_auth, left(coalesce(p_user_agent, ''), 300), (auth.jwt()->>'session_id')::uuid)
  on conflict (endpoint) do update
    set user_id = excluded.user_id,
        session_id = excluded.session_id,
        p256dh = excluded.p256dh,
        auth = excluded.auth,
        user_agent = excluded.user_agent;
end;
$$;

create or replace function public.awexen_support_push_unsubscribe(p_endpoint text)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  if not public.awexen_has_all_permissions('support', array['view','view_sensitive','manage']) then
    raise exception 'غير مصرّح بإشعارات الدعم.' using errcode = '42501';
  end if;

  delete from public.support_push_subscriptions
  where user_id = auth.uid() and endpoint = btrim(coalesce(p_endpoint, ''));
end;
$$;

revoke all on function public.awexen_support_push_config_get(),
  public.awexen_support_push_config_save(text,text),
  public.awexen_support_push_subscribe(text,text,text,text),
  public.awexen_support_push_unsubscribe(text) from public, anon, authenticated, service_role;
grant execute on function public.awexen_support_push_config_get(),
  public.awexen_support_push_config_save(text,text),
  public.awexen_support_push_subscribe(text,text,text,text),
  public.awexen_support_push_unsubscribe(text) to authenticated;

create or replace function public.awexen_has_any_dashboard_access()
returns boolean language sql stable set search_path = ''
as $$
  select public.awexen_has_all_permissions('offers', array['view','view_financial'])
    or public.awexen_has_all_permissions('calculator', array['view','view_financial'])
    or public.awexen_has_all_permissions('quotes', array['view','view_sensitive','view_financial'])
    or exists (
    select 1 from unnest(array['monitoring','pricing','blog','jobs','ai','overview','settings']) m(module)
    where public.awexen_has_permission(m.module, 'view')
  ) or exists (
    select 1 from unnest(array['messages','initiative','newsletter','applications','inquiries','clients','support']) m(module)
    where public.awexen_has_all_permissions(m.module, array['view','view_sensitive'])
  );
$$;

commit;
