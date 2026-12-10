begin;

create table private.meta_lead_forms (
  form_id text primary key check (form_id ~ '^[0-9]{1,30}$'),
  field_mapping jsonb not null check (jsonb_typeof(field_mapping) = 'object')
);

create table private.meta_webhook_events (
  lead_id text primary key check (lead_id ~ '^[0-9]{1,30}$'),
  page_id text not null check (page_id ~ '^[0-9]{1,30}$'),
  form_id text not null check (form_id ~ '^[0-9]{1,30}$'),
  ad_id text check (ad_id ~ '^[0-9]{1,30}$'),
  received_at timestamptz not null default now(),
  available_at timestamptz not null default now(),
  attempts integer not null default 0,
  lease_id uuid,
  status text not null default 'pending' check (status in ('pending','processed','dead')),
  failure text check (failure in ('rate_limit','credentials','permissions','unavailable','invalid_lead','mapping','database'))
);
create index meta_webhook_pending_idx on private.meta_webhook_events (available_at, received_at)
  where status = 'pending';

create table private.meta_lead_attribution (
  lead_id text primary key,
  client_id uuid not null references public.clients(id) on delete cascade,
  page_id text not null,
  form_id text not null,
  ad_id text,
  campaign_id text,
  adset_id text,
  submitted_at timestamptz not null,
  qualification jsonb not null
);
create index meta_lead_attribution_client_idx on private.meta_lead_attribution (client_id);

alter table private.meta_lead_forms enable row level security;
alter table private.meta_webhook_events enable row level security;
alter table private.meta_lead_attribution enable row level security;
revoke all on private.meta_lead_forms, private.meta_webhook_events, private.meta_lead_attribution
  from public, anon, authenticated, service_role;

create function public.awexen_meta_enqueue(events jsonb) returns void
language sql security definer set search_path = '' as $$
  insert into private.meta_webhook_events (lead_id, page_id, form_id, ad_id)
  select item.lead_id, item.page_id, item.form_id, item.ad_id
  from jsonb_to_recordset(events) as item(lead_id text, page_id text, form_id text, ad_id text)
  on conflict (lead_id) do nothing;
$$;

create function public.awexen_meta_claim() returns jsonb
language sql security definer set search_path = '' as $$
  with claimed as (
    update private.meta_webhook_events e
    set attempts = attempts + 1, lease_id = gen_random_uuid(), available_at = now() + interval '2 minutes'
    where e.lead_id = (
      select q.lead_id from private.meta_webhook_events q
      join private.meta_lead_forms f using (form_id)
      where q.status = 'pending' and q.available_at <= now()
      order by q.available_at, q.received_at
      limit 1 for update of q skip locked
    )
    returning e.*
  )
  select to_jsonb(c) || jsonb_build_object('field_mapping', f.field_mapping)
  from claimed c join private.meta_lead_forms f using (form_id);
$$;

create function public.awexen_meta_finish(event_id text, lease uuid, lead jsonb, error_code text, retryable boolean)
returns boolean language plpgsql security definer set search_path = '' as $$
declare
  event private.meta_webhook_events%rowtype;
  target_id uuid;
begin
  select * into event from private.meta_webhook_events
  where lead_id = event_id and lease_id = lease and status = 'pending' for update;
  if not found then return false; end if;

  if error_code is not null then
    update private.meta_webhook_events
    set failure = error_code, lease_id = null,
        status = case when retryable and attempts < 8 then 'pending' else 'dead' end,
        available_at = now() + interval '1 minute' * power(2::numeric, least(attempts - 1, 8))::double precision
    where lead_id = event_id;
    return true;
  end if;
  if lead is null or nullif(lead->>'name', '') is null then
    raise exception 'Invalid lead';
  end if;

  if not exists (select 1 from private.meta_lead_attribution where lead_id = event_id) then
    insert into public.clients (name, email, phone, company, website, source, stage)
    values (lead->>'name', coalesce(lead->>'email',''), coalesce(lead->>'phone',''),
      coalesce(lead->>'company',''), coalesce(lead->>'website',''), 'meta_lead_ads', 'lead')
    returning id into target_id;

    insert into private.meta_lead_attribution
      (lead_id, client_id, page_id, form_id, ad_id, campaign_id, adset_id, submitted_at, qualification)
    values (event_id, target_id, event.page_id, event.form_id, coalesce(lead->>'ad_id', event.ad_id),
      lead->>'campaign_id', lead->>'adset_id', (lead->>'submitted_at')::timestamptz, lead->'qualification');
  end if;

  update private.meta_webhook_events set status = 'processed', failure = null, lease_id = null
  where lead_id = event_id;
  return true;
end;
$$;

revoke all on function public.awexen_meta_enqueue(jsonb), public.awexen_meta_claim(),
  public.awexen_meta_finish(text,uuid,jsonb,text,boolean) from public, anon, authenticated, service_role;
grant execute on function public.awexen_meta_enqueue(jsonb), public.awexen_meta_claim(),
  public.awexen_meta_finish(text,uuid,jsonb,text,boolean) to service_role;

commit;
