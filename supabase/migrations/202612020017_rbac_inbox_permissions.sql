begin;

insert into private.awexen_system_permissions (role, module, action)
select r.role, p.module, p.action
from private.awexen_permissions p
join (values
  ('messages','admin'), ('messages','owner'), ('messages','support'),
  ('initiative','admin'), ('initiative','owner'), ('initiative','support'),
  ('newsletter','admin'), ('newsletter','owner'), ('newsletter','support'), ('newsletter','editor'),
  ('applications','admin'), ('applications','owner'), ('applications','hr'),
  ('inquiries','admin'), ('inquiries','owner'), ('inquiries','support'), ('inquiries','editor')
) r(module, role) on r.module = p.module
where (p.action in ('view','view_sensitive') or r.role in ('owner','admin')
  or (p.action = 'edit' and r.module in ('initiative','applications','inquiries'))
  or (p.action = 'edit' and r.module = 'newsletter' and r.role = 'support'))
  and (p.module <> 'messages' or p.action <> 'edit');

-- Each inbox returns sensitive rows. Require both the section and sensitive-read grants.
do $$
declare
  resource record;
  read_guard text;
  edit_guard text;
begin
  for resource in select * from (values
    ('contact_messages','messages'), ('initiative_applications','initiative'),
    ('newsletter_subscribers','newsletter'), ('job_applications','applications'),
    ('ai_inquiries','inquiries')
  ) r(relation, module)
  loop
    read_guard := format('(select public.awexen_has_all_permissions(%L, array[''view'', ''view_sensitive'']))', resource.module);
    edit_guard := format('(select public.awexen_has_all_permissions(%L, array[''view'', ''view_sensitive'', ''edit'']))', resource.module);
    execute format('create policy awexen_inbox_read on public.%I for select to authenticated using (%s)', resource.relation, read_guard);
    execute format('create policy awexen_inbox_read_boundary on public.%I as restrictive for select to authenticated using (%s)', resource.relation, read_guard);
    execute format('create policy awexen_inbox_edit_boundary on public.%I as restrictive for update to authenticated using (%s) with check (%s)', resource.relation, edit_guard, edit_guard);
    if resource.module <> 'messages' then
      execute format('create policy awexen_inbox_edit on public.%I for update to authenticated using (%s) with check (%s)', resource.relation, edit_guard, edit_guard);
    end if;
    execute format('revoke delete, truncate, trigger on public.%I from public, anon, authenticated', resource.relation);
  end loop;
end $$;

create policy awexen_inbox_deletion_audit_boundary on public.admin_deletion_log
as restrictive for select to authenticated using (
  case target_table
    when 'contact_messages' then public.awexen_has_all_permissions('messages', array['view', 'view_sensitive'])
    when 'initiative_applications' then public.awexen_has_all_permissions('initiative', array['view', 'view_sensitive'])
    when 'newsletter_subscribers' then public.awexen_has_all_permissions('newsletter', array['view', 'view_sensitive'])
    when 'job_applications' then public.awexen_has_all_permissions('applications', array['view', 'view_sensitive'])
    when 'ai_inquiries' then public.awexen_has_all_permissions('inquiries', array['view', 'view_sensitive'])
    else true
  end
);

create or replace function public.awexen_has_any_dashboard_access()
returns boolean language sql stable set search_path = ''
as $$
  select public.awexen_has_all_permissions('offers', array['view', 'view_financial']) or exists (
    select 1 from unnest(array['monitoring', 'calculator', 'pricing', 'blog', 'jobs', 'ai']) m(module)
    where public.awexen_has_permission(m.module, 'view')
  ) or exists (
    select 1 from unnest(array['messages','initiative','newsletter','applications','inquiries']) m(module)
    where public.awexen_has_all_permissions(m.module, array['view','view_sensitive'])
  );
$$;

create or replace function public.awexen_admin_delete_records(
  p_table text,
  p_ids text[],
  p_reason text default null
)
returns jsonb
language plpgsql
security definer
set search_path = pg_catalog, public
as $$
declare
  v_module text := case p_table
    when 'contact_messages' then 'messages'
    when 'initiative_applications' then 'initiative'
    when 'newsletter_subscribers' then 'newsletter'
    when 'job_applications' then 'applications'
    when 'ai_inquiries' then 'inquiries'
  end;
  v_actor uuid := auth.uid();
  v_email text := coalesce(auth.jwt() ->> 'email', '');
  v_role text := coalesce(auth.jwt() -> 'app_metadata' ->> 'role', '');
  v_reason text := nullif(left(btrim(coalesce(p_reason, '')), 500), '');
  v_text_ids text[];
  v_bigint_ids bigint[];
  v_uuid_ids uuid[];
  v_deleted_ids text[] := '{}'::text[];
  v_archived_ids text[] := '{}'::text[];
  v_blocked jsonb := '[]'::jsonb;
  v_labels jsonb := '[]'::jsonb;
  v_storage jsonb := '[]'::jsonb;
begin
  if v_actor is null then
    raise exception 'يجب تسجيل الدخول لتنفيذ الحذف.'
      using errcode = '42501';
  end if;

  if (v_module is null and not public.awexen_can_delete_records())
    or (v_module is not null and not public.awexen_has_all_permissions(v_module, array['view', 'view_sensitive', 'delete']))
  then
    raise exception 'Record deletion permission required' using errcode = '42501';
  end if;

  if p_table is null or p_table not in (
    'contact_messages', 'quote_requests', 'initiative_applications',
    'newsletter_subscribers', 'job_applications', 'ai_inquiries'
  ) then
    raise exception 'هذا الجدول غير مدعوم في نظام الحذف.'
      using errcode = '22023';
  end if;

  v_text_ids := array(
    select btrim(x)
    from unnest(coalesce(p_ids, '{}'::text[])) as x
    where btrim(x) <> ''
  );

  if coalesce(array_length(v_text_ids, 1), 0) = 0 then
    raise exception 'لم يتم تحديد أي سجل للحذف.'
      using errcode = '22023';
  end if;

  if array_length(v_text_ids, 1) > 200 then
    raise exception 'الحد الأقصى لحذف دفعة واحدة هو 200 سجل.'
      using errcode = '22023';
  end if;

  if p_table = 'contact_messages' then
    begin
      v_bigint_ids := array(select x::bigint from unnest(v_text_ids) as x);
    exception when invalid_text_representation then
      raise exception 'معرّف سجل غير صالح.'
        using errcode = '22023';
    end;

    with deleted as (
      delete from public.contact_messages
      where id = any(v_bigint_ids)
      returning id, name, email
    )
    select
      coalesce(jsonb_agg(jsonb_build_object('id', id::text, 'label', coalesce(name, email))), '[]'::jsonb),
      coalesce(array_agg(id::text), '{}'::text[])
    into v_labels, v_deleted_ids
    from deleted;

  elsif p_table = 'quote_requests' then
    begin
      v_bigint_ids := array(select x::bigint from unnest(v_text_ids) as x);
    exception when invalid_text_representation then
      raise exception 'معرّف سجل غير صالح.'
        using errcode = '22023';
    end;

    select coalesce(
      jsonb_agg(jsonb_build_object('id', id::text, 'label', coalesce(name, email))),
      '[]'::jsonb
    )
    into v_labels
    from public.quote_requests
    where id = any(v_bigint_ids);

    with archived as (
      update public.quote_requests
      set deleted_at = now(),
          deleted_by = v_actor,
          deletion_reason = v_reason
      where id = any(v_bigint_ids)
        and deleted_at is null
        and (quoted_amount is not null or status in ('quoted', 'accepted'))
      returning id
    )
    select coalesce(array_agg(id::text), '{}'::text[])
    into v_archived_ids
    from archived;

    with deleted as (
      delete from public.quote_requests
      where id = any(v_bigint_ids)
        and quoted_amount is null
        and coalesce(status, 'new') not in ('quoted', 'accepted')
      returning id
    )
    select coalesce(array_agg(id::text), '{}'::text[])
    into v_deleted_ids
    from deleted;

  elsif p_table = 'initiative_applications' then
    begin
      v_bigint_ids := array(select x::bigint from unnest(v_text_ids) as x);
    exception when invalid_text_representation then
      raise exception 'معرّف سجل غير صالح.'
        using errcode = '22023';
    end;

    with deleted as (
      delete from public.initiative_applications
      where id = any(v_bigint_ids)
      returning id, applicant_name, business_name
    )
    select
      coalesce(jsonb_agg(jsonb_build_object('id', id::text, 'label', coalesce(applicant_name, business_name))), '[]'::jsonb),
      coalesce(array_agg(id::text), '{}'::text[])
    into v_labels, v_deleted_ids
    from deleted;

  elsif p_table = 'newsletter_subscribers' then
    begin
      v_bigint_ids := array(select x::bigint from unnest(v_text_ids) as x);
    exception when invalid_text_representation then
      raise exception 'معرّف سجل غير صالح.'
        using errcode = '22023';
    end;

    with deleted as (
      delete from public.newsletter_subscribers
      where id = any(v_bigint_ids)
      returning id, email
    )
    select
      coalesce(jsonb_agg(jsonb_build_object('id', id::text, 'label', email)), '[]'::jsonb),
      coalesce(array_agg(id::text), '{}'::text[])
    into v_labels, v_deleted_ids
    from deleted;

  elsif p_table = 'job_applications' then
    begin
      v_uuid_ids := array(select x::uuid from unnest(v_text_ids) as x);
    exception when invalid_text_representation then
      raise exception 'معرّف سجل غير صالح.'
        using errcode = '22023';
    end;

    select coalesce(
      jsonb_agg(jsonb_build_object(
        'id', id::text,
        'label', coalesce(full_name, email),
        'reason', 'المتقدم مقبول بالفعل؛ السجل محفوظ لأغراض التوظيف.'
      )),
      '[]'::jsonb
    )
    into v_blocked
    from public.job_applications
    where id = any(v_uuid_ids)
      and status = 'accepted';

    with deleted as (
      delete from public.job_applications
      where id = any(v_uuid_ids)
        and status <> 'accepted'
      returning id, full_name, email, cv_url
    )
    select
      coalesce(jsonb_agg(jsonb_build_object('id', id::text, 'label', coalesce(full_name, email))), '[]'::jsonb),
      coalesce(array_agg(id::text), '{}'::text[]),
      coalesce(
        jsonb_agg(distinct cv_url) filter (where cv_url is not null and cv_url <> ''),
        '[]'::jsonb
      )
    into v_labels, v_deleted_ids, v_storage
    from deleted;

  elsif p_table = 'ai_inquiries' then
    begin
      v_uuid_ids := array(select x::uuid from unnest(v_text_ids) as x);
    exception when invalid_text_representation then
      raise exception 'معرّف سجل غير صالح.'
        using errcode = '22023';
    end;

    with deleted as (
      delete from public.ai_inquiries
      where id = any(v_uuid_ids)
      returning id, question
    )
    select
      coalesce(jsonb_agg(jsonb_build_object('id', id::text, 'label', left(question, 120))), '[]'::jsonb),
      coalesce(array_agg(id::text), '{}'::text[])
    into v_labels, v_deleted_ids
    from deleted;
  end if;

  if coalesce(array_length(v_deleted_ids, 1), 0) > 0 then
    insert into public.admin_deletion_log (
      actor_id, actor_email, actor_role, target_table, action,
      record_ids, record_labels, record_count, reason
    ) values (
      v_actor, v_email, v_role, p_table, 'hard_delete',
      to_jsonb(v_deleted_ids), v_labels, array_length(v_deleted_ids, 1), v_reason
    );
  end if;

  if coalesce(array_length(v_archived_ids, 1), 0) > 0 then
    insert into public.admin_deletion_log (
      actor_id, actor_email, actor_role, target_table, action,
      record_ids, record_labels, record_count, reason
    ) values (
      v_actor, v_email, v_role, p_table, 'soft_delete',
      to_jsonb(v_archived_ids), v_labels, array_length(v_archived_ids, 1), v_reason
    );
  end if;

  return jsonb_build_object(
    'table', p_table,
    'deleted', coalesce(array_length(v_deleted_ids, 1), 0),
    'archived', coalesce(array_length(v_archived_ids, 1), 0),
    'deleted_ids', to_jsonb(v_deleted_ids),
    'archived_ids', to_jsonb(v_archived_ids),
    'blocked', v_blocked,
    'storage_urls', v_storage
  );
end;
$$;

commit;
