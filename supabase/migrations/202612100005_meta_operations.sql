begin;

create table private.meta_sync_settings (
  singleton boolean primary key default true check (singleton),
  reconciliation_enabled boolean not null default false,
  insights_enabled boolean not null default false
);
insert into private.meta_sync_settings default values;

create table private.meta_sync_jobs (
  id uuid primary key default gen_random_uuid(),
  kind text not null check (kind in ('leads','insights','connection')),
  target text not null check (target ~ '^[0-9]{1,30}$'),
  date_from date not null,
  date_to date not null check (date_to >= date_from and date_to - date_from < 90),
  requested_by uuid references auth.users(id) on delete set null,
  cursor text check (length(cursor) <= 2048),
  batches integer not null default 0,
  row_count integer not null default 0,
  attempts integer not null default 0,
  available_at timestamptz not null default now(),
  lease_id uuid,
  status text not null default 'pending' check (status in ('pending','done','dead')),
  failure text check (failure in ('rate_limit','credentials','permissions','unavailable','invalid_lead','database','account_timezone')),
  created_at timestamptz not null default now(),
  completed_at timestamptz
);
create unique index meta_sync_one_pending_idx on private.meta_sync_jobs(kind) where status='pending';
create index meta_sync_coverage_idx on private.meta_sync_jobs(kind,status,date_from,date_to,completed_at);

create table private.meta_ad_spend (
  job_id uuid not null references private.meta_sync_jobs(id) on delete cascade,
  account_id text not null check (account_id ~ '^[0-9]{1,30}$'),
  campaign_id text not null check (campaign_id ~ '^[0-9]{1,30}$'),
  metric_date date not null,
  currency text not null check (currency ~ '^[A-Z]{3}$'),
  spend numeric(20,6) not null check (spend >= 0),
  primary key (job_id,campaign_id,metric_date)
);
create index meta_ad_spend_reporting_idx on private.meta_ad_spend(job_id,metric_date,campaign_id);

create table private.crm_notifications (
  id uuid primary key default gen_random_uuid(),
  type text not null check (type in ('new_lead','hot_lead','assigned','webhook_failure','capi_failure','sync_failure','credentials')),
  client_id uuid references public.clients(id) on delete cascade,
  recipient_id uuid references auth.users(id) on delete cascade,
  fingerprint text not null unique,
  created_at timestamptz not null default now()
);
create index crm_notification_recent_idx on private.crm_notifications(created_at desc);
create table private.crm_notification_reads (
  user_id uuid not null references auth.users(id) on delete cascade,
  notice_id text not null check (length(notice_id) <= 150),
  read_at timestamptz not null default now(),
  primary key (user_id,notice_id)
);

alter table private.meta_sync_settings enable row level security;
alter table private.meta_sync_jobs enable row level security;
alter table private.meta_ad_spend enable row level security;
alter table private.crm_notifications enable row level security;
alter table private.crm_notification_reads enable row level security;
revoke all on private.meta_sync_settings, private.meta_sync_jobs, private.meta_ad_spend,
  private.crm_notifications, private.crm_notification_reads from public, anon, authenticated, service_role;

create function private.awexen_meta_owner()
returns boolean language sql stable security definer set search_path='' as $$
  select public.has_awexen_role(array['owner']) and public.awexen_has_permission('clients','manage_integration');
$$;
revoke all on function private.awexen_meta_owner() from public, anon, authenticated, service_role;

create function public.awexen_meta_start_sync(sync_kind text, target_id text, first_day date, last_day date)
returns uuid language plpgsql security definer set search_path='' as $$
declare
  job_id uuid;
  allow_sync boolean;
  today_utc date := (now() at time zone 'UTC')::date;
begin
  if private.awexen_meta_owner() is not true then
    raise exception 'Owner integration permission required' using errcode='42501';
  end if;
  select case sync_kind when 'leads' then reconciliation_enabled when 'insights' then insights_enabled
    when 'connection' then true else false end into allow_sync from private.meta_sync_settings;
  if allow_sync is not true or target_id !~ '^[0-9]{1,30}$' or first_day is null or last_day is null or
    first_day < today_utc - 89 or last_day > today_utc or last_day < first_day then
    raise exception 'Invalid or disabled Meta synchronization request' using errcode='22023';
  end if;
  if sync_kind='leads' and not exists (select 1 from private.meta_lead_forms where form_id=target_id) then
    raise exception 'Configure the verified Instant Form mapping first' using errcode='22023';
  end if;
  -- Serialize owner requests per job type and cap repeated connection and job starts.
  perform pg_advisory_xact_lock(hashtextextended('awexen-meta-sync:' || sync_kind,0));
  if exists (select 1 from private.meta_sync_jobs where kind=sync_kind and created_at > now() - interval '1 minute') then
    raise exception 'Wait one minute before requesting this sync again' using errcode='22023';
  end if;
  insert into private.meta_sync_jobs(kind,target,date_from,date_to,requested_by)
  values(sync_kind,target_id,first_day,last_day,auth.uid()) returning id into job_id;
  return job_id;
end;
$$;

create function public.awexen_meta_sync_claim()
returns jsonb language plpgsql security definer set search_path='' as $$
declare job private.meta_sync_jobs%rowtype;
begin
  update private.meta_sync_jobs set status='dead', failure=coalesce(failure,'unavailable'),
    completed_at=now(), lease_id=null
  where status='pending' and attempts>=8 and available_at<=now();
  update private.meta_sync_jobs j
    set attempts=j.attempts+1, lease_id=gen_random_uuid(), available_at=now()+interval '2 minutes'
  where j.id=(
    select q.id from private.meta_sync_jobs q cross join private.meta_sync_settings settings
    where q.status='pending' and q.available_at<=now() and q.attempts<8
      and case q.kind when 'leads' then settings.reconciliation_enabled when 'insights' then settings.insights_enabled else true end
    order by q.available_at,q.created_at limit 1 for update of q skip locked
  ) returning j.* into job;
  if not found then return null; end if;
  return to_jsonb(job);
end;
$$;

create function public.awexen_meta_sync_finish(job_id uuid, fence uuid, next_cursor text, records jsonb, error_code text, retryable boolean)
returns boolean language plpgsql security definer set search_path='' as $$
declare job private.meta_sync_jobs%rowtype;
begin
  select * into job from private.meta_sync_jobs j
  where j.id=job_id and j.lease_id=fence and j.status='pending' for update;
  if not found then return false; end if;
  if error_code is not null then
    update private.meta_sync_jobs j set failure=error_code, lease_id=null,
      available_at=now()+interval '1 minute' * power(2,least(job.attempts-1,7)),
      status=case when retryable and job.attempts<8 then 'pending' else 'dead' end,
      completed_at=case when retryable and job.attempts<8 then null else now() end
    where j.id=job_id;
    return true;
  end if;
  if jsonb_typeof(records) is distinct from 'array' or jsonb_array_length(records)>100 or job.batches>=500 then
    raise exception 'Invalid synchronization result';
  end if;
  if job.kind='leads' then
    if exists(select 1 from jsonb_array_elements(records) r where r->>'form_id' is distinct from job.target) then
      raise exception 'Instant Form mismatch';
    end if;
    perform public.awexen_meta_enqueue(records);
  elsif job.kind='insights' then
    if exists(select 1 from jsonb_array_elements(records) r where r->>'account_id' is distinct from job.target
      or (r->>'metric_date')::date not between job.date_from and job.date_to) then
      raise exception 'Advertising data outside job scope';
    end if;
    insert into private.meta_ad_spend(job_id,account_id,campaign_id,metric_date,currency,spend)
    select job.id,r.account_id,r.campaign_id,r.metric_date,r.currency,r.spend
    from jsonb_to_recordset(records) r(account_id text,campaign_id text,metric_date date,currency text,spend numeric)
    on conflict on constraint meta_ad_spend_pkey do update set spend=excluded.spend,currency=excluded.currency;
  end if;
  update private.meta_sync_jobs j set cursor=next_cursor, lease_id=null, attempts=0, failure=null,
    available_at=now()+interval '20 seconds', batches=j.batches+1, row_count=j.row_count+jsonb_array_length(records),
    status=case when next_cursor is null then 'done' else 'pending' end,
    completed_at=case when next_cursor is null then now() end
  where j.id=job_id;
  return true;
end;
$$;

create function public.awexen_meta_operations_state()
returns jsonb language plpgsql stable security definer set search_path='' as $$
begin
  if private.awexen_meta_owner() is not true then
    raise exception 'Owner integration permission required' using errcode='42501';
  end if;
  return jsonb_build_object(
    'settings',(select to_jsonb(s)-'singleton' from private.meta_sync_settings s),
    'conversion',(select to_jsonb(s)-'singleton' from private.meta_conversion_settings s),
    'forms',coalesce((select jsonb_agg(to_jsonb(f) order by f.form_id) from private.meta_lead_forms f),'[]'::jsonb),
    'last_lead',(select max(received_at) from private.meta_webhook_events where status='processed'),
    'last_conversion',(select max(sent_at) from private.meta_conversion_outbox where status='sent'),
    'conversion_health',coalesce((select jsonb_agg(to_jsonb(h)) from private.meta_conversion_health h),'[]'::jsonb),
    'sync_jobs',coalesce((select jsonb_agg(to_jsonb(j)) from (
      select id,kind,status,failure,batches,row_count,date_from,date_to,created_at,completed_at
      from private.meta_sync_jobs order by created_at desc limit 15
    ) j),'[]'::jsonb),
    'failures',coalesce((select jsonb_agg(to_jsonb(f)) from (
      select 'webhook'::text as stream,lead_id as id,failure,attempts,received_at as event_time
      from private.meta_webhook_events where status='dead'
      union all
      select stream,id::text,failure,attempts,event_time from private.meta_conversion_outbox where status='dead'
      order by event_time desc limit 40
    ) f),'[]'::jsonb)
  );
end;
$$;

create function public.awexen_meta_save_form(target_form text, mapping jsonb)
returns void language plpgsql security definer set search_path='' as $$
begin
  if private.awexen_meta_owner() is not true then
    raise exception 'Owner integration permission required' using errcode='42501';
  end if;
  if target_form is null or target_form !~ '^[0-9]{1,30}$'
    or jsonb_typeof(mapping) is distinct from 'object' or nullif(btrim(mapping->>'name'),'') is null then
    raise exception 'Form ID and name mapping are required' using errcode='22023';
  end if;
  if exists(select 1 from jsonb_each(mapping) m where
    m.key not in ('name','email','phone','company','website','business_status','monthly_orders','budget','timeline','category')
    or jsonb_typeof(m.value)<>'string' or length(btrim(m.value#>>'{}')) not between 1 and 200) then
    raise exception 'Invalid form mapping' using errcode='22023';
  end if;
  insert into private.meta_lead_forms(form_id,field_mapping) values(target_form,mapping)
  on conflict(form_id) do update set field_mapping=excluded.field_mapping;
end;
$$;

create function public.awexen_meta_set_operations(flag text, enabled boolean)
returns void language plpgsql security definer set search_path='' as $$
begin
  if private.awexen_meta_owner() is not true then
    raise exception 'Owner integration permission required' using errcode='42501';
  end if;
  case flag
    when 'reconciliation_enabled' then update private.meta_sync_settings set reconciliation_enabled=enabled;
    when 'insights_enabled' then update private.meta_sync_settings set insights_enabled=enabled;
    when 'website_enabled' then update private.meta_conversion_settings set website_enabled=enabled;
    when 'crm_enabled' then update private.meta_conversion_settings set crm_enabled=enabled;
    else raise exception 'Unknown feature flag' using errcode='22023';
  end case;
end;
$$;

create function public.awexen_meta_retry_failed(event_stream text, event_identifier text)
returns boolean language plpgsql security definer set search_path='' as $$
begin
  if private.awexen_meta_owner() is not true then
    raise exception 'Owner integration permission required' using errcode='42501';
  end if;
  if event_stream='webhook' then
    update private.meta_webhook_events set status='pending',attempts=0,available_at=now(),lease_id=null,failure=null
    where lead_id=event_identifier and status='dead';
  elsif event_stream in ('website','crm') then
    update private.meta_conversion_outbox set status='pending',attempts=0,available_at=now(),lease_id=null,failure=null
    where id::text=event_identifier and stream=event_stream and status='dead' and user_data is not null and user_data<>'{}'::jsonb
      and event_time>now()-case when event_stream='website' then interval '48 hours' else interval '7 days' end;
  else
    raise exception 'Unknown integration stream' using errcode='22023';
  end if;
  return found;
end;
$$;

create function public.awexen_meta_set_feedback_eligibility(target_client uuid, enabled boolean)
returns void language plpgsql security definer set search_path='' as $$
begin
  if private.awexen_meta_owner() is not true then
    raise exception 'Owner integration permission required' using errcode='42501';
  end if;
  if not exists(select 1 from private.meta_lead_attribution where client_id=target_client) then
    raise exception 'Meta lead attribution required' using errcode='22023';
  end if;
  insert into private.meta_crm_feedback_eligibility(client_id,enabled,recorded_by,recorded_at)
  values(target_client,enabled,auth.uid(),now())
  on conflict(client_id) do update set enabled=excluded.enabled,recorded_by=excluded.recorded_by,recorded_at=excluded.recorded_at;
  if not enabled then
    update private.meta_conversion_outbox set status='cancelled',user_data='{}'::jsonb,lease_id=null
    where stream='crm' and subject_id=target_client::text and status in ('pending','dead');
  end if;
end;
$$;

create function public.awexen_meta_feedback_eligible(target_client uuid)
returns boolean language plpgsql stable security definer set search_path='' as $$
begin
  if private.awexen_meta_owner() is not true then
    raise exception 'Owner integration permission required' using errcode='42501';
  end if;
  return exists(select 1 from private.meta_crm_feedback_eligibility where client_id=target_client and enabled);
end;
$$;

create function private.awexen_crm_notice_event()
returns trigger language plpgsql security definer set search_path='' as $$
begin
  if tg_table_name='clients' then
    if tg_op='INSERT' then
      insert into private.crm_notifications(type,client_id,fingerprint)
      values('new_lead',new.id,'lead:'||new.id) on conflict(fingerprint) do nothing;
      if new.owner_id is null then return new; end if;
    elsif new.owner_id is not distinct from old.owner_id or new.owner_id is null then return new;
    end if;
    insert into private.crm_notifications(type,client_id,recipient_id,fingerprint)
    values('assigned',new.id,new.owner_id,'assigned:'||gen_random_uuid());
  elsif tg_table_name='crm_lead_profiles' then
    if new.classification='hot' then
      insert into private.crm_notifications(type,client_id,fingerprint)
      values('hot_lead',new.client_id,'hot:'||new.client_id) on conflict(fingerprint) do nothing;
    end if;
  elsif tg_table_name='meta_conversion_health' then
    if new.state='credentials' and (tg_op='INSERT' or old.state is distinct from new.state)
      and exists (select 1 from private.meta_conversion_settings s
        where case new.stream when 'website' then s.website_enabled else s.crm_enabled end) then
      insert into private.crm_notifications(type,fingerprint)
      values('credentials','delivery-config:'||new.stream)
      on conflict(fingerprint) do update set created_at=now();
    end if;
  elsif tg_table_name='meta_sync_jobs' then
    if new.status='dead' and old.status is distinct from new.status then
      insert into private.crm_notifications(type,fingerprint)
      values(case when new.failure='credentials' then 'credentials' else 'sync_failure' end,'meta-sync:'||new.id)
      on conflict(fingerprint) do update set created_at=now();
    end if;
  elsif tg_table_name='meta_webhook_events' and new.status='dead' and old.status is distinct from new.status then
    insert into private.crm_notifications(type,fingerprint)
    values(case when new.failure='credentials' then 'credentials' else 'webhook_failure' end,'hook:'||new.lead_id)
    on conflict(fingerprint) do update set created_at=now();
  elsif tg_table_name='meta_conversion_outbox' and new.status='dead' and old.status is distinct from new.status then
    insert into private.crm_notifications(type,fingerprint)
    values(case when new.failure='credentials' then 'credentials' else 'capi_failure' end,'capi:'||new.id)
    on conflict(fingerprint) do update set created_at=now();
  end if;
  return new;
end;
$$;
revoke all on function private.awexen_crm_notice_event() from public, anon, authenticated, service_role;
create trigger awexen_crm_client_notice after insert or update of owner_id on public.clients
for each row execute function private.awexen_crm_notice_event();
create trigger awexen_crm_score_notice after insert or update of classification on public.crm_lead_profiles
for each row execute function private.awexen_crm_notice_event();
create trigger awexen_meta_webhook_notice after update of status on private.meta_webhook_events
for each row execute function private.awexen_crm_notice_event();
create trigger awexen_meta_conversion_notice after update of status on private.meta_conversion_outbox
for each row execute function private.awexen_crm_notice_event();
create trigger awexen_meta_conversion_config_notice after insert or update of state on private.meta_conversion_health
for each row execute function private.awexen_crm_notice_event();
create trigger awexen_meta_sync_notice after update of status on private.meta_sync_jobs
for each row execute function private.awexen_crm_notice_event();

create function private.awexen_crm_visible_notices()
returns table(id text,type text,created_at timestamptz) language sql stable security definer set search_path='' as $$
  select n.id::text,n.type,n.created_at
  from private.crm_notifications n left join public.clients c on c.id=n.client_id
  where n.created_at>now()-interval '30 days'
    and (n.recipient_id is null or n.recipient_id=auth.uid())
    and case when n.client_id is null then private.awexen_meta_owner()
      else public.awexen_crm_owner_in_scope(c.owner_id) end
  union all
  select 'task:'||t.id||':'||t.due_date||':'||case when t.due_date < d.today then 'overdue' else 'due' end,
    case when t.due_date < d.today then 'overdue' else 'due' end,t.due_date::timestamp at time zone 'Africa/Cairo'
  from public.crm_tasks t join public.clients c on c.id=t.client_id
  cross join (select (now() at time zone 'Africa/Cairo')::date as today) d
  where t.status='open' and t.due_date<=d.today and (t.assignee_id=auth.uid() or c.owner_id=auth.uid())
    and public.awexen_crm_owner_in_scope(c.owner_id);
$$;
revoke all on function private.awexen_crm_visible_notices() from public, anon, authenticated, service_role;

create function public.awexen_crm_notifications()
returns jsonb language sql stable security definer set search_path='' as $$
  select coalesce(jsonb_agg(to_jsonb(n)),'[]'::jsonb) from (
    select v.id,v.type,v.created_at,(r.read_at>=v.created_at) is true as seen
    from private.awexen_crm_visible_notices() v left join private.crm_notification_reads r
      on r.notice_id=v.id and r.user_id=auth.uid()
    order by v.created_at desc,v.id limit 30
  ) n
  where public.awexen_staff_session_active();
$$;

create function public.awexen_crm_mark_notice(notice text)
returns void language sql security definer set search_path='' as $$
  insert into private.crm_notification_reads(user_id,notice_id)
  select auth.uid(),v.id from private.awexen_crm_visible_notices() v
  where v.id=notice and public.awexen_staff_session_active()
  on conflict(user_id,notice_id) do update set read_at=now();
$$;

create function public.awexen_crm_bulk_clients(targets uuid[], operation text, assignee uuid default null)
returns integer language plpgsql set search_path='' as $$
declare
  requested integer;
  changed integer;
begin
  if not public.awexen_crm_access() or not public.awexen_has_permission('clients','edit') then
    raise exception 'CRM edit permission required' using errcode='42501';
  end if;
  if coalesce(cardinality(targets),0) not between 1 and 100 or array_position(targets,null) is not null then
    raise exception 'Choose between 1 and 100 clients' using errcode='22023';
  end if;
  select count(distinct target) into requested from unnest(targets) as target;
  case operation
    when 'assign' then
      if assignee is null or not public.awexen_crm_assignable(assignee) then
        raise exception 'Eligible employee and assignment permission required' using errcode='42501';
      end if;
      update public.clients set owner_id=assignee where id=any(targets);
    when 'archive' then
      if not public.awexen_has_permission('clients','delete') then
        raise exception 'CRM archive permission required' using errcode='42501';
      end if;
      update public.clients set archived_at=coalesce(archived_at,statement_timestamp()) where id=any(targets);
    else
      raise exception 'Invalid CRM bulk action' using errcode='22023';
  end case;
  get diagnostics changed = row_count;
  if changed<>requested then
    raise exception 'One or more selected clients are outside your access scope' using errcode='42501';
  end if;
  return changed;
end;
$$;

revoke all on function public.awexen_meta_sync_claim(),public.awexen_meta_sync_finish(uuid,uuid,text,jsonb,text,boolean)
  from public, anon, authenticated, service_role;
grant execute on function public.awexen_meta_sync_claim(),public.awexen_meta_sync_finish(uuid,uuid,text,jsonb,text,boolean)
  to service_role;
revoke all on function public.awexen_meta_start_sync(text,text,date,date),public.awexen_meta_operations_state(),
  public.awexen_meta_save_form(text,jsonb),
  public.awexen_meta_set_operations(text,boolean),public.awexen_meta_retry_failed(text,text),
  public.awexen_meta_set_feedback_eligibility(uuid,boolean),public.awexen_meta_feedback_eligible(uuid),
  public.awexen_crm_notifications(),public.awexen_crm_mark_notice(text),public.awexen_crm_bulk_clients(uuid[],text,uuid)
  from public, anon, authenticated, service_role;
grant execute on function public.awexen_meta_start_sync(text,text,date,date),public.awexen_meta_operations_state(),
  public.awexen_meta_save_form(text,jsonb),
  public.awexen_meta_set_operations(text,boolean),public.awexen_meta_retry_failed(text,text),
  public.awexen_meta_set_feedback_eligibility(uuid,boolean),public.awexen_meta_feedback_eligible(uuid),
  public.awexen_crm_notifications(),public.awexen_crm_mark_notice(text),public.awexen_crm_bulk_clients(uuid[],text,uuid)
  to authenticated;

commit;
