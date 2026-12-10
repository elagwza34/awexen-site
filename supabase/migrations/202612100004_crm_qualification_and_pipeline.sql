begin;

create table private.crm_scoring_rules (
  id uuid primary key default gen_random_uuid(),
  points jsonb not null,
  created_at timestamptz not null default clock_timestamp(),
  created_by uuid
);
alter table private.crm_scoring_rules enable row level security;
revoke all on private.crm_scoring_rules from public, anon, authenticated, service_role;
insert into private.crm_scoring_rules (points)
values ('{"budget":[0,20,30,40],"business":[0,10,25],"orders":[5,10,15,20],"timeline":[0,10,15]}');

create function private.awexen_crm_score_breakdown(
  budget numeric, business text, orders integer, timeline text, rules jsonb
) returns jsonb language sql immutable set search_path = '' as $$
  select jsonb_build_object(
    'budget', (rules->'budget')->(case
      when budget is null then null when budget < 10000 then 0
      when budget <= 15000 then 1 when budget <= 25000 then 2 else 3 end),
    'business', (rules->'business')->(case business
      when 'planning' then 0 when 'recent' then 1 when 'trading' then 2 end),
    'orders', (rules->'orders')->(case
      when orders is null then null when orders < 50 then 0
      when orders <= 200 then 1 when orders <= 500 then 2 else 3 end),
    'timeline', (rules->'timeline')->(case timeline
      when 'exploring' then 0 when 'month' then 1 when 'immediate' then 2 end)
  )
$$;

create function private.awexen_crm_score_classification(score integer)
returns text language sql immutable strict set search_path = '' as $$
  select case when score >= 80 then 'hot' when score >= 60 then 'warm'
    when score >= 40 then 'potential' else 'cold' end
$$;

revoke all on function private.awexen_crm_score_breakdown(numeric,text,integer,text,jsonb),
  private.awexen_crm_score_classification(integer) from public, anon, authenticated, service_role;

create table public.crm_lead_profiles (
  client_id uuid primary key references public.clients(id) on delete cascade,
  budget_egp numeric(14,2) check (budget_egp between 0 and 999999999999.99),
  business_status text check (business_status in ('planning', 'recent', 'trading')),
  monthly_orders integer check (monthly_orders between 0 and 100000000),
  implementation_timeline text check (implementation_timeline in ('exploring','month','immediate')),
  qualification_state text not null check (qualification_state in ('pending', 'qualified', 'unqualified')),
  qualification_reason text not null default '' check (char_length(qualification_reason) <= 500),
  scoring_version uuid not null references private.crm_scoring_rules(id),
  score smallint check (score between 0 and 100),
  classification text check (classification in ('hot','warm','potential','cold')),
  breakdown jsonb not null,
  updated_at timestamptz not null default now()
);
alter table public.crm_lead_profiles enable row level security;
revoke all on public.crm_lead_profiles from public, anon, authenticated, service_role;
grant select on public.crm_lead_profiles to authenticated;
create policy crm_qualified_profile_read on public.crm_lead_profiles for select to authenticated
using (public.awexen_crm_client_in_scope(client_id));

create function public.awexen_crm_scoring_settings()
returns jsonb language plpgsql stable security definer set search_path = '' as $$
begin
  if not public.awexen_has_all_permissions('clients', array['view','view_sensitive','manage_scoring']) then
    raise exception 'CRM scoring management permission required' using errcode = '42501';
  end if;
  return (select jsonb_build_object('id', id, 'points', points, 'updated_at', created_at)
    from private.crm_scoring_rules order by created_at desc, id desc limit 1);
end
$$;

create function public.awexen_crm_set_scoring_settings(points jsonb)
returns uuid language plpgsql security definer set search_path = '' as $$
declare
  criterion record;
  entry jsonb;
  previous_id uuid;
  previous_points jsonb;
  version_id uuid;
begin
  if not public.awexen_has_all_permissions('clients', array['view','view_sensitive','manage_scoring']) then
    raise exception 'CRM scoring management permission required' using errcode = '42501';
  end if;

  if jsonb_typeof(points) is distinct from 'object' then
    raise exception 'Invalid scoring rules' using errcode = '22023';
  end if;
  if (select count(*) from jsonb_object_keys(points)) <> 4 then
    raise exception 'Invalid scoring rules' using errcode = '22023';
  end if;
  for criterion in select * from (values
    ('budget', 4, 40), ('business', 3, 25), ('orders', 4, 20), ('timeline', 3, 15)
  ) as criteria(name, slots, ceiling)
  loop
    entry := points->criterion.name;
    if jsonb_typeof(entry) is distinct from 'array' then
      raise exception 'Invalid scoring rules' using errcode = '22023';
    end if;
    if jsonb_array_length(entry) <> criterion.slots or exists (
      select 1 from jsonb_array_elements(entry) e(value)
      where case when jsonb_typeof(value) <> 'number' then true
        else (value::numeric not between 0 and criterion.ceiling)
          or (value::numeric <> trunc(value::numeric)) end
    ) then
      raise exception 'Scoring points exceed their category limits or are invalid' using errcode = '22023';
    end if;
  end loop;

  lock table private.crm_scoring_rules in share row exclusive mode;
  select id, r.points into previous_id, previous_points
  from private.crm_scoring_rules r order by created_at desc, id desc limit 1;
  if previous_points = points then return previous_id; end if;

  insert into private.crm_scoring_rules (points, created_by) values (points, auth.uid())
  returning id into version_id;
  return version_id;
end
$$;

create function public.awexen_crm_save_lead(
  target_client uuid, budget numeric, business text, orders integer, timeline text, state text, reason text
) returns public.crm_lead_profiles language plpgsql security definer set search_path = '' as $$
declare
  client_stage text;
  current_state text;
  previous_reason text;
  rules private.crm_scoring_rules%rowtype;
  result public.crm_lead_profiles%rowtype;
  score_parts jsonb;
  score_total integer;
  archive_date timestamptz;
begin
  if not public.awexen_has_all_permissions('clients', array['view','view_sensitive','edit']) then
    raise exception 'Lead edit permission required' using errcode = '42501';
  end if;
  select c.stage, c.archived_at into client_stage, archive_date
  from public.clients c where c.id = target_client and public.awexen_crm_owner_in_scope(c.owner_id) for update;
  if not found or archive_date is not null then
    raise exception 'Active lead unavailable' using errcode = '42501';
  end if;
  if state is null or state not in ('pending','qualified','unqualified')
    or budget is not null and not (budget between 0 and 999999999999.99 and budget = round(budget, 2))
    or orders is not null and orders not between 0 and 100000000
    or business is not null and business not in ('planning','recent','trading')
    or timeline is not null and timeline not in ('exploring','month','immediate') then
    raise exception 'Invalid qualification details' using errcode = '22023';
  end if;
  reason := btrim(coalesce(reason, ''));
  if char_length(reason) > 500 or (state = 'unqualified' and reason = '') then
    raise exception 'A reason is required for disqualification' using errcode = '22023';
  end if;

  select p.qualification_state, p.qualification_reason into current_state, previous_reason
  from public.crm_lead_profiles p where p.client_id = target_client;
  select * into strict rules from private.crm_scoring_rules order by created_at desc, id desc limit 1;
  score_parts := private.awexen_crm_score_breakdown(budget, business, orders, timeline, rules.points);
  select sum(value::integer) into score_total from jsonb_each_text(score_parts) entries(key, value);

  insert into public.crm_lead_profiles (
    client_id, budget_egp, business_status, monthly_orders, implementation_timeline,
    qualification_state, qualification_reason, scoring_version, score, classification, breakdown
  ) values (
    target_client, budget, business, orders, timeline, state, reason, rules.id, score_total,
    private.awexen_crm_score_classification(score_total), score_parts
  ) on conflict (client_id) do update set
    budget_egp = excluded.budget_egp, business_status = excluded.business_status,
    monthly_orders = excluded.monthly_orders, implementation_timeline = excluded.implementation_timeline,
    qualification_state = excluded.qualification_state, qualification_reason = excluded.qualification_reason,
    scoring_version = excluded.scoring_version, score = excluded.score,
    classification = excluded.classification, breakdown = excluded.breakdown, updated_at = clock_timestamp()
  returning * into result;

  -- Preserve customer/deal lifecycle stages reached outside lead qualification.
  if state = 'qualified' and client_stage in ('lead','lost') then
    update public.clients set stage = 'qualified' where id = target_client;
  elsif state = 'unqualified' and client_stage in ('lead','qualified') then
    update public.clients set stage = 'lost' where id = target_client;
  elsif state = 'pending' and (
    (client_stage = 'qualified' and current_state = 'qualified') or (client_stage = 'lost' and current_state = 'unqualified')
  ) then
    update public.clients set stage = 'lead' where id = target_client;
  end if;

  if current_state is distinct from state or previous_reason is distinct from reason then
    insert into public.crm_activities (client_id, kind, body, created_by)
    values (target_client, 'system',
      case state when 'qualified' then 'تأهيل العميل المحتمل'
        when 'unqualified' then 'عدم تأهيل العميل المحتمل' else 'تأهيل العميل قيد المراجعة' end
        || case when reason <> '' then ': ' || reason else '' end,
      auth.uid());
  end if;
  return result;
end
$$;

create function public.awexen_crm_meta_lead_details(target_client uuid)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
begin
  if not exists (select 1 from public.clients c
    where c.id = target_client and public.awexen_crm_owner_in_scope(c.owner_id)) then
    raise exception 'Lead unavailable' using errcode = '42501';
  end if;
  return (
    select jsonb_build_object(
      'form_id', a.form_id, 'campaign_id', a.campaign_id, 'adset_id', a.adset_id,
      'ad_id', a.ad_id, 'submitted_at', a.submitted_at, 'answers', a.qualification
    ) from private.meta_lead_attribution a where a.client_id = target_client
    order by a.submitted_at desc, a.lead_id limit 1
  );
end
$$;

revoke all on function public.awexen_crm_scoring_settings(),
  public.awexen_crm_set_scoring_settings(jsonb), public.awexen_crm_save_lead(uuid,numeric,text,integer,text,text,text),
  public.awexen_crm_meta_lead_details(uuid) from public, anon, authenticated, service_role;
grant execute on function public.awexen_crm_scoring_settings(),
  public.awexen_crm_set_scoring_settings(jsonb), public.awexen_crm_save_lead(uuid,numeric,text,integer,text,text,text),
  public.awexen_crm_meta_lead_details(uuid) to authenticated;

alter table public.crm_deals drop constraint crm_deals_stage_check;
alter table public.crm_deals add constraint crm_deals_stage_check check (
  stage in ('lead', 'contacted','qualified','meeting','proposal','negotiation','won','lost','unqualified')
);

create table public.crm_deal_stage_history (
  id uuid primary key default gen_random_uuid(),
  deal_id uuid not null references public.crm_deals(id) on delete cascade,
  client_id uuid not null references public.clients(id) on delete cascade,
  previous_stage text,
  stage text not null,
  actor_id uuid,
  reason text,
  created_at timestamptz not null default clock_timestamp()
);
create index crm_deal_history_by_client on public.crm_deal_stage_history (client_id, created_at desc, id);
alter table public.crm_deal_stage_history enable row level security;
revoke all on public.crm_deal_stage_history from public, anon, authenticated, service_role;
grant select on public.crm_deal_stage_history to authenticated;
create policy crm_deal_history_read on public.crm_deal_stage_history for select to authenticated
using (public.awexen_crm_client_in_scope(client_id) and public.awexen_has_permission('clients','view_financial'));

create function private.awexen_crm_validate_deal_stage()
returns trigger language plpgsql set search_path = '' as $$
begin
  if new.stage in ('lost','unqualified') and btrim(new.lost_reason) = '' then
    raise exception 'A reason is required for lost or unqualified deals' using errcode = '22023';
  end if;
  if new.stage = 'won' and (new.value <= 0 or new.value = 'NaN'::numeric) then
    raise exception 'A won deal requires a positive recognized value' using errcode = '22023';
  end if;
  return new;
end
$$;

create function private.awexen_crm_record_deal_stage()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if tg_op = 'INSERT' or old.stage is distinct from new.stage then
    insert into public.crm_deal_stage_history (deal_id, client_id, previous_stage, stage, actor_id, reason)
    values (new.id, new.client_id, case when tg_op = 'UPDATE' then old.stage end, new.stage, auth.uid(),
      case when new.stage in ('lost','unqualified') then nullif(btrim(new.lost_reason),'') end);
  end if;
  return null;
end
$$;

revoke all on function private.awexen_crm_validate_deal_stage(), private.awexen_crm_record_deal_stage()
  from public, anon, authenticated, service_role;
create trigger awexen_crm_validate_deal_on_create before insert on public.crm_deals
for each row execute function private.awexen_crm_validate_deal_stage();
create trigger awexen_crm_validate_deal_on_change before update of stage, value, lost_reason on public.crm_deals
for each row when (old.stage is distinct from new.stage or old.value is distinct from new.value or old.lost_reason is distinct from new.lost_reason)
execute function private.awexen_crm_validate_deal_stage();
create trigger awexen_crm_track_deal_stage after insert or update of stage on public.crm_deals
for each row execute function private.awexen_crm_record_deal_stage();

create table public.crm_pipeline_stages (
  key text primary key,
  label_ar text not null check (char_length(btrim(label_ar)) between 1 and 80),
  label_en text not null check (char_length(btrim(label_en)) between 1 and 80),
  position integer not null check (position between 1 and 999),
  default_probability integer not null check (default_probability between 0 and 100),
  check (key <> 'won' or default_probability = 100),
  check (key not in ('lost','unqualified') or default_probability = 0)
);
insert into public.crm_pipeline_stages (key, label_ar, label_en, position, default_probability) values
  ('lead','فرصة جديدة','New',10,10), ('contacted','تم التواصل','Contacted',20,20),
  ('qualified','تأهيل','Qualified',30,30), ('meeting','اجتماع مجدول','Meeting scheduled',40,40),
  ('proposal','عرض سعر','Proposal sent',50,50), ('negotiation','تفاوض','Negotiation',60,75),
  ('won','تم الفوز','Won',70,100), ('lost','خسارة','Lost',80,0),
  ('unqualified','غير مؤهل','Unqualified',90,0);
alter table public.crm_pipeline_stages enable row level security;
revoke all on public.crm_pipeline_stages from public, anon, authenticated, service_role;
grant select on public.crm_pipeline_stages to authenticated;
create policy crm_pipeline_stages_read on public.crm_pipeline_stages for select to authenticated
using ((select public.awexen_crm_access()));

create function public.awexen_crm_set_pipeline_stages(stages jsonb)
returns void language plpgsql security definer set search_path = '' as $$
declare
  changed integer;
begin
  if not public.awexen_crm_access() or not public.awexen_has_permission('clients','manage') then
    raise exception 'CRM pipeline management permission required' using errcode = '42501';
  end if;
  if jsonb_typeof(stages) is distinct from 'array' then
    raise exception 'Invalid pipeline settings' using errcode = '22023';
  end if;
  if jsonb_array_length(stages) <> 9 or (
    select count(distinct position) from jsonb_to_recordset(stages) as items(position integer)
  ) <> 9 then
    raise exception 'Every pipeline stage requires a unique position' using errcode = '22023';
  end if;
  update public.crm_pipeline_stages current set label_ar = btrim(settings.label_ar), label_en = btrim(settings.label_en),
      position = settings.position, default_probability = settings.default_probability
  from jsonb_to_recordset(stages) as settings(key text,label_ar text,label_en text,position integer,default_probability integer)
  where current.key = settings.key;
  get diagnostics changed = row_count;
  if changed <> 9 then raise exception 'Unknown or duplicate pipeline stage' using errcode = '22023'; end if;
end
$$;

revoke all on function public.awexen_crm_set_pipeline_stages(jsonb) from public, anon, authenticated, service_role;
grant execute on function public.awexen_crm_set_pipeline_stages(jsonb) to authenticated;

commit;
