begin;

insert into private.awexen_system_permissions (role, module, action)
select r.role, p.module, p.action
from private.awexen_permissions p
cross join (values ('owner'), ('admin')) r(role)
where p.module = 'ai';

create or replace function public.awexen_has_any_dashboard_access()
returns boolean language sql stable set search_path = ''
as $$
  select exists (
    select 1 from unnest(array['monitoring', 'calculator', 'pricing', 'blog', 'jobs', 'ai']) m(module)
    where public.awexen_has_permission(m.module, 'view')
  );
$$;

create or replace function public.awexen_ai_chat_settings_read()
returns table (
  enabled boolean,
  model text,
  has_key boolean,
  key_hint text,
  updated_at timestamptz
)
language plpgsql
stable
security definer
set search_path = public
as $$
begin
  if not public.awexen_has_permission('ai', 'view') then
    raise exception 'غير مصرّح بإدارة المساعد الذكي.' using errcode = '42501';
  end if;

  return query
    select
      s.enabled,
      s.model,
      (s.api_key <> ''),
      case when s.api_key <> '' then '••••' || right(s.api_key, 4) else null end,
      s.updated_at
    from public.ai_chat_settings s
    where s.id = 1;
end;
$$;

-- ---------------------------------------------------------------------------
-- حفظ الإعدادات. api_key فاضي = الإبقاء على المفتاح الحالي.
-- ---------------------------------------------------------------------------
create or replace function public.awexen_ai_chat_settings_save(
  p_enabled boolean,
  p_model text,
  p_api_key text default null,
  p_clear_key boolean default false
)
returns table (
  enabled boolean,
  model text,
  has_key boolean,
  key_hint text,
  updated_at timestamptz
)
language plpgsql
security definer
set search_path = public
as $$
declare
  v_model text := btrim(coalesce(p_model, ''));
  v_key text := nullif(btrim(coalesce(p_api_key, '')), '');
begin
  if not public.awexen_has_all_permissions('ai', array['view', 'edit']) then
    raise exception 'غير مصرّح بإدارة المساعد الذكي.' using errcode = '42501';
  end if;

  if v_model = '' then
    v_model := 'openai/gpt-4o';
  end if;
  if v_model !~ '^[A-Za-z0-9._:/-]{1,120}$' then
    raise exception 'اسم الموديل غير صالح.' using errcode = '22023';
  end if;
  if v_key is not null and (length(v_key) < 10 or length(v_key) > 300 or v_key !~ '^[!-~]+$') then
    raise exception 'مفتاح API غير صالح. الصق المفتاح كامل بدون مسافات.' using errcode = '22023';
  end if;

  insert into public.ai_chat_settings as s (id, enabled, model, api_key, updated_at, updated_by)
  values (1, coalesce(p_enabled, false), v_model, coalesce(v_key, ''), now(), auth.uid())
  on conflict (id) do update
    set enabled = excluded.enabled,
        model = excluded.model,
        api_key = case
          when p_clear_key then ''
          when v_key is not null then v_key
          else s.api_key
        end,
        updated_at = now(),
        updated_by = auth.uid();

  return query
    select
      s.enabled,
      s.model,
      (s.api_key <> ''),
      case when s.api_key <> '' then '••••' || right(s.api_key, 4) else null end,
      s.updated_at
    from public.ai_chat_settings s
    where s.id = 1;
end;
$$;

commit;
