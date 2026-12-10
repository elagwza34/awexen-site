begin;

create table private.meta_conversion_settings (
  singleton boolean primary key default true check (singleton),
  website_enabled boolean not null default false,
  crm_enabled boolean not null default false
);
insert into private.meta_conversion_settings default values;

create table private.meta_crm_feedback_eligibility (
  client_id uuid primary key references public.clients(id) on delete cascade,
  enabled boolean not null,
  recorded_by uuid references auth.users(id) on delete set null,
  recorded_at timestamptz not null default now()
);

create table private.meta_conversion_health (
  stream text primary key check (stream in ('website','crm')),
  state text not null check (state in ('configured','sent','rate_limit','credentials','permissions','unavailable','invalid_event','expired')),
  last_attempt_at timestamptz not null default now(),
  last_success_at timestamptz
);

create table private.meta_conversion_outbox (
  id uuid primary key default gen_random_uuid(),
  event_id text not null unique,
  stream text not null check (stream in ('website','crm')),
  event_name text not null check (event_name in ('Lead','InitialLead','QualifiedLead','ConvertedLead')),
  event_time timestamptz not null,
  subject_id text not null,
  user_data jsonb not null default '{}',
  source_url text,
  consent_hash text,
  status text not null default 'pending' check (status in ('pending','sent','dead','cancelled')),
  attempts integer not null default 0,
  available_at timestamptz not null default now(),
  lease_id uuid,
  failure text check (failure in ('rate_limit','credentials','permissions','unavailable','invalid_event','expired')),
  sent_at timestamptz,
  created_at timestamptz not null default now(),
  check ((stream='website' and source_url in ('https://awexen.com/contact','https://awexen.com/quote') and event_name='Lead')
      or (stream='crm' and source_url is null and event_name in ('InitialLead','QualifiedLead','ConvertedLead')))
);
create index meta_conversion_ready_idx on private.meta_conversion_outbox(stream,available_at,created_at)
  where status='pending';
create index meta_conversion_consent_idx on private.meta_conversion_outbox(consent_hash,created_at)
  where consent_hash is not null;
create index meta_conversion_crm_subject_idx on private.meta_conversion_outbox(subject_id,event_time)
  where stream='crm';
create index meta_conversion_email_idx on private.meta_conversion_outbox((user_data->'em'->>0),created_at)
  where stream='website';

create table private.meta_website_submissions (
  submission_id uuid primary key,
  source_kind text not null check (source_kind in ('contact','quote')),
  consent_hash text not null,
  created_at timestamptz not null default now()
);

create table private.meta_website_withdrawals (
  consent_hash text primary key,
  created_at timestamptz not null default now()
);

alter table private.meta_conversion_settings enable row level security;
alter table private.meta_crm_feedback_eligibility enable row level security;
alter table private.meta_conversion_health enable row level security;
alter table private.meta_conversion_outbox enable row level security;
alter table private.meta_website_submissions enable row level security;
alter table private.meta_website_withdrawals enable row level security;
revoke all on private.meta_conversion_settings, private.meta_crm_feedback_eligibility, private.meta_conversion_health,
  private.meta_conversion_outbox, private.meta_website_submissions, private.meta_website_withdrawals
from public, anon, authenticated, service_role;

create function private.awexen_meta_website_conversion() returns trigger
language plpgsql security definer set search_path='' as $$
declare context jsonb;
declare request_headers jsonb;
declare session_hash text;
declare name_key text;
declare email_hash text;
declare allowed_phone text;
declare phone_digits text;
declare browser_agent text;
declare matching jsonb;
declare request_key uuid;
begin
  context := nullif(current_setting('awexen.meta_website_submit',true),'')::jsonb;
  if context is null then return new; end if;
  name_key := case tg_table_name when 'contact_messages' then 'contact' when 'quote_requests' then 'quote' end;
  if context->>'source' is distinct from name_key then return new; end if;
  -- Clear the local context so secondary inserts cannot reuse it.
  perform set_config('awexen.meta_website_submit','',true);
  request_key := (context->>'submission_id')::uuid;
  session_hash := encode(sha256(convert_to(context->>'consent_token','UTF8')),'hex');

  insert into private.meta_website_submissions(submission_id,source_kind,consent_hash)
    values(request_key,name_key,session_hash) on conflict do nothing;
  if not found then
    if exists (select 1 from private.meta_website_submissions
      where submission_id=request_key and source_kind=name_key and consent_hash=session_hash) then return null; end if;
    raise exception 'Submission identifier unavailable' using errcode='22023';
  end if;

  if not (select website_enabled from private.meta_conversion_settings where singleton) then return new; end if;
  request_headers := nullif(current_setting('request.headers',true),'')::jsonb;
  browser_agent := request_headers->>'user-agent';
  if request_headers->>'origin' is distinct from 'https://awexen.com' or
      browser_agent is null or char_length(trim(browser_agent)) not between 1 and 512 then return new; end if;
  perform pg_advisory_xact_lock(hashtextextended(session_hash,1493202736107478));
  if exists (select 1 from private.meta_website_withdrawals where consent_hash=session_hash) then return new; end if;

  if lower(trim(new.email)) !~ '^[^@[:space:]]+@[^@[:space:]]+\.[^@[:space:]]+$' then return new; end if;
  email_hash := encode(sha256(convert_to(lower(trim(new.email)),'UTF8')),'hex');
  perform pg_advisory_xact_lock(hashtextextended(email_hash,1631113988238356));
  if (select count(*) from private.meta_conversion_outbox
      where consent_hash=session_hash and created_at > now() - interval '1 hour') >= 20 or
     (select count(*) from private.meta_conversion_outbox
      where stream='website' and user_data->'em'->>0=email_hash and created_at > now() - interval '1 hour') >= 5 then
    return new;
  end if;
  matching := jsonb_build_object('em',jsonb_build_array(email_hash),'client_user_agent',browser_agent);
  allowed_phone := trim(coalesce(new.phone,''));
  if allowed_phone ~ '^\+?[0-9(). -]+$' then
    phone_digits := regexp_replace(allowed_phone,'[^0-9]','','g');
    if allowed_phone like '+%' then
      allowed_phone := phone_digits;
    elsif phone_digits ~ '^00[1-9][0-9]{7,14}$' then
      allowed_phone := substr(phone_digits,3);
    elsif phone_digits ~ '^01[0125][0-9]{8}$' then
      allowed_phone := '20' || substr(phone_digits,2);
    elsif phone_digits ~ '^201[0125][0-9]{8}$' then
      allowed_phone := phone_digits;
    else
      allowed_phone := null;
    end if;
    if allowed_phone ~ '^[1-9][0-9]{7,14}$' then
      matching := matching || jsonb_build_object('ph',jsonb_build_array(encode(sha256(convert_to(allowed_phone,'UTF8')),'hex')));
    end if;
  end if;
  if context->>'fbp' ~ '^fb\.[0-9]{1,2}\.[0-9]{13}\.[0-9]{1,20}$' then
    matching := matching || jsonb_build_object('fbp',context->>'fbp');
  end if;
  if context->>'fbc' ~ '^fb\.[0-9]{1,2}\.[0-9]{13}\.[A-Za-z0-9_-]{1,200}$' then
    matching := matching || jsonb_build_object('fbc',context->>'fbc');
  end if;
  insert into private.meta_conversion_outbox(event_id,stream,event_name,event_time,subject_id,user_data,source_url,consent_hash,available_at)
    values(request_key::text,'website','Lead',now(),name_key || ':' || new.id,matching,'https://awexen.com/' || name_key,
      session_hash,now()+interval '15 seconds');
  return new;
end $$;

create trigger awexen_meta_contact_conversion before insert on public.contact_messages
for each row execute function private.awexen_meta_website_conversion();
create trigger awexen_meta_quote_conversion before insert on public.quote_requests
for each row execute function private.awexen_meta_website_conversion();

-- Security invoker deliberately preserves the existing public insert RLS.
create function public.awexen_submit_meta_website_lead(
  source_kind text, submission_id uuid, consent_token text, fields jsonb, fbp text default null, fbc text default null)
returns void language plpgsql set search_path='' as $$
begin
  if source_kind is null or source_kind not in ('contact','quote') or submission_id is null or consent_token is null or consent_token !~ '^[0-9a-f]{64}$'
     or jsonb_typeof(fields) is distinct from 'object' or octet_length(fields::text) > 30000 then
    raise exception 'Invalid website submission' using errcode='22023';
  end if;
  if coalesce(char_length(trim(fields->>'name')),0) not between 2 and 100
     or coalesce(char_length(trim(fields->>'email')),0) not between 5 and 254
     or coalesce(position('@' in fields->>'email'),0) < 2
     or char_length(trim(fields->>'phone')) > 30
     or (source_kind='contact' and coalesce(char_length(trim(fields->>'message')),0) not between 10 and 5000)
     or (source_kind='quote' and coalesce(char_length(trim(fields->>'goals')),0) not between 10 and 2000) then
    raise exception 'Invalid website lead fields' using errcode='22023';
  end if;
  perform set_config('awexen.meta_website_submit',jsonb_build_object(
    'source',source_kind,'submission_id',submission_id,'consent_token',consent_token,
    'fbp',left(fbp,240),'fbc',left(fbc,240))::text,true);
  if source_kind='contact' then
    insert into public.contact_messages(name,phone,email,service,budget,message)
      values(fields->>'name',fields->>'phone',fields->>'email',fields->>'service',fields->>'budget',fields->>'message');
  else
    insert into public.quote_requests(name,phone,email,project_type,industry,current_site,goals,pages,languages,
      design_style,colors,logo,content_ready,products,payments,features,hosting,domain,seo,analytics,maintenance,timeline,budget,reference,notes)
    values(fields->>'name',fields->>'phone',fields->>'email',fields->>'project_type',fields->>'industry',fields->>'current_site',
      fields->>'goals',fields->>'pages',fields->>'languages',fields->>'design_style',fields->>'colors',fields->>'logo',fields->>'content_ready',
      fields->>'products',fields->>'payments',fields->>'features',fields->>'hosting',fields->>'domain',fields->>'seo',
      fields->>'analytics',fields->>'maintenance',fields->>'timeline',fields->>'budget',fields->>'reference',fields->>'notes');
  end if;
  perform set_config('awexen.meta_website_submit','',true);
end $$;

create function public.awexen_meta_capi_withdraw(consent_token text) returns boolean
language plpgsql security definer set search_path='' as $$
declare session_hash text;
begin
  if consent_token is null or consent_token !~ '^[0-9a-f]{64}$' then return false; end if;
  session_hash := encode(sha256(convert_to(consent_token,'UTF8')),'hex');
  perform pg_advisory_xact_lock(hashtextextended(session_hash,1493202736107478));
  -- This RPC is deliberately reachable anonymously for consent withdrawal.
  -- Do not allow public callers to create arbitrary revocation records.
  if not exists (select 1 from private.meta_website_submissions where consent_hash=session_hash) then return false; end if;
  insert into private.meta_website_withdrawals(consent_hash)
    values(session_hash) on conflict (consent_hash) do update set created_at=excluded.created_at;
  update private.meta_conversion_outbox set status='cancelled', lease_id=null, user_data='{}'
    where stream='website' and consent_hash=session_hash and status in ('pending','dead');
  return true;
end $$;
create index meta_website_submissions_consent_idx on private.meta_website_submissions(consent_hash);

create function private.awexen_enqueue_crm_milestone(target_client uuid, milestone text) returns void
language sql set search_path='' as $$
  insert into private.meta_conversion_outbox(event_id,stream,event_name,event_time,subject_id,user_data)
  select 'crm:' || a.lead_id || ':' || milestone,'crm',milestone,
    case when milestone='InitialLead' then greatest(c.created_at,a.submitted_at+interval '1 second') else now() end,
    target_client::text,jsonb_build_object('lead_id',a.lead_id)
  from private.meta_lead_attribution a
  join private.meta_crm_feedback_eligibility e on e.client_id=a.client_id and e.enabled
  join public.clients c on c.id=a.client_id
  where a.client_id=target_client and a.submitted_at < now()
    and (milestone <> 'InitialLead' or greatest(c.created_at,a.submitted_at+interval '1 second') > now() - interval '7 days')
    and (select crm_enabled from private.meta_conversion_settings where singleton)
  on conflict (event_id) do nothing;
$$;

create function private.awexen_meta_crm_conversion() returns trigger
language plpgsql security definer set search_path='' as $$
begin
  if tg_table_name='meta_crm_feedback_eligibility' then
    if new.enabled then
      perform private.awexen_enqueue_crm_milestone(new.client_id,'InitialLead');
    else
      update private.meta_conversion_outbox set status='cancelled',lease_id=null,user_data='{}'
        where stream='crm' and subject_id=new.client_id::text and status in ('pending','dead');
    end if;
  elsif tg_table_name='clients' then
    if old.stage is distinct from new.stage and new.stage='qualified' then
      perform private.awexen_enqueue_crm_milestone(new.id,'InitialLead');
      perform private.awexen_enqueue_crm_milestone(new.id,'QualifiedLead');
    end if;
  elsif new.stage='won' and (tg_op='INSERT' or old.stage is distinct from new.stage) then
    perform private.awexen_enqueue_crm_milestone(new.client_id,'InitialLead');
    perform private.awexen_enqueue_crm_milestone(new.client_id,'ConvertedLead');
  end if;
  return new;
end $$;

create trigger awexen_meta_crm_eligibility after insert or update of enabled on private.meta_crm_feedback_eligibility
for each row execute function private.awexen_meta_crm_conversion();
create trigger awexen_meta_crm_qualification after update of stage on public.clients
for each row execute function private.awexen_meta_crm_conversion();
create trigger awexen_meta_crm_won after insert or update of stage on public.crm_deals
for each row execute function private.awexen_meta_crm_conversion();

create function public.awexen_meta_capi_claim(stream_name text) returns jsonb
language plpgsql security definer set search_path='' as $$
declare job private.meta_conversion_outbox;
begin
  if stream_name not in ('website','crm') then return null; end if;
  if stream_name='website' then
    delete from private.meta_website_submissions where created_at < now()-interval '2 days';
    delete from private.meta_website_withdrawals where created_at < now()-interval '2 days';
    delete from private.meta_conversion_outbox where stream='website' and created_at < now()-interval '30 days';
  end if;
  -- Limit retention and close exhausted leases even if a delivery process died.
  update private.meta_conversion_outbox set status='dead',failure='expired',lease_id=null,user_data='{}'
    where stream=stream_name and status in ('pending','dead')
      and user_data <> '{}' and event_time <= now() - case stream when 'website' then interval '48 hours' else interval '7 days' end;
  update private.meta_conversion_outbox set status='dead',failure=coalesce(failure,'unavailable'),lease_id=null
    where stream=stream_name and status='pending' and attempts>=8 and available_at<=now();
  if not (select case stream_name when 'website' then website_enabled else crm_enabled end
      from private.meta_conversion_settings where singleton) then return null; end if;
  update private.meta_conversion_outbox e
    set attempts=e.attempts+1,lease_id=gen_random_uuid(),available_at=now()+interval '2 minutes'
    where e.id=(
      select q.id from private.meta_conversion_outbox q
      where q.stream=stream_name and q.status='pending' and q.available_at<=now() and q.attempts<8
        and (q.stream='website' or exists (select 1 from private.meta_crm_feedback_eligibility x
          where x.client_id::text=q.subject_id and x.enabled))
        and (q.stream='website' or not exists (select 1 from private.meta_conversion_outbox ahead
          where ahead.stream='crm' and ahead.subject_id=q.subject_id and ahead.status='pending' and
            (ahead.event_time,case ahead.event_name when 'InitialLead' then 1 when 'QualifiedLead' then 2 else 3 end) <
            (q.event_time,case q.event_name when 'InitialLead' then 1 when 'QualifiedLead' then 2 else 3 end)))
      order by q.event_time,q.id limit 1 for update of q skip locked
    ) returning * into job;
  if not found then return null; end if;
  return to_jsonb(job) - array['consent_hash','subject_id'];
end $$;

create function public.awexen_meta_capi_authorize(job_id uuid,fence uuid) returns boolean
language sql stable security definer set search_path='' as $$
  select exists (
    select 1 from private.meta_conversion_outbox o cross join private.meta_conversion_settings s
    where o.id=job_id and o.lease_id=fence and o.status='pending' and o.available_at>now()
      and ((o.stream='website' and s.website_enabled and not exists(
        select 1 from private.meta_website_withdrawals w where w.consent_hash=o.consent_hash))
        or (o.stream='crm' and s.crm_enabled and exists(
        select 1 from private.meta_crm_feedback_eligibility e where e.client_id::text=o.subject_id and e.enabled))));
$$;

create function public.awexen_meta_capi_finish(job_id uuid,fence uuid,error_code text,retryable boolean)
returns boolean language plpgsql security definer set search_path='' as $$
declare job private.meta_conversion_outbox;
begin
  update private.meta_conversion_outbox
    set status=case when error_code is null then 'sent' when retryable and attempts<8 then 'pending' else 'dead' end,
        user_data=case when error_code is null or error_code in ('invalid_event','expired') then '{}' else user_data end,
        sent_at=case when error_code is null then now() else null end,
        failure=error_code,lease_id=null,available_at=now()+interval '1 minute'*power(2::numeric,least(attempts-1,8))::double precision
    where id=job_id and lease_id=fence and status='pending'
    returning * into job;
  if not found then return false; end if;
  insert into private.meta_conversion_health(stream,state,last_attempt_at,last_success_at)
    values(job.stream,coalesce(error_code,'sent'),now(),job.sent_at)
    on conflict (stream) do update set state=excluded.state,last_attempt_at=excluded.last_attempt_at,
      last_success_at=coalesce(excluded.last_success_at,private.meta_conversion_health.last_success_at);
  return true;
end $$;

create function public.awexen_meta_capi_health(stream_name text,state text) returns void
language sql security definer set search_path='' as $$
  insert into private.meta_conversion_health(stream,state)
    values(stream_name,state)
    on conflict (stream) do update set state=excluded.state,last_attempt_at=now()
    where excluded.state='credentials' or private.meta_conversion_health.state in ('configured','credentials');
$$;

revoke all on function private.awexen_meta_website_conversion(), private.awexen_enqueue_crm_milestone(uuid,text),
  private.awexen_meta_crm_conversion() from public, anon, authenticated, service_role;
revoke all on function public.awexen_submit_meta_website_lead(text,uuid,text,jsonb,text,text),
  public.awexen_meta_capi_withdraw(text),public.awexen_meta_capi_claim(text),public.awexen_meta_capi_authorize(uuid,uuid),
  public.awexen_meta_capi_finish(uuid,uuid,text,boolean),public.awexen_meta_capi_health(text,text)
  from public,anon,authenticated,service_role;
grant execute on function public.awexen_submit_meta_website_lead(text,uuid,text,jsonb,text,text),public.awexen_meta_capi_withdraw(text)
  to anon,authenticated;
grant execute on function public.awexen_meta_capi_claim(text),public.awexen_meta_capi_authorize(uuid,uuid),
  public.awexen_meta_capi_finish(uuid,uuid,text,boolean),public.awexen_meta_capi_health(text,text) to service_role;

commit;
