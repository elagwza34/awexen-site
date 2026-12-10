\set ON_ERROR_STOP on
begin;

update private.meta_conversion_settings set website_enabled=true,crm_enabled=true;
select set_config('request.headers','{"origin":"https://awexen.com","user-agent":"AWEXEN Fixture"}',true);
set local role anon;
insert into public.contact_messages(name,email,phone,message)
values('No tracking fixture','declined@example.test','01012345678','An untracked inquiry fixture');
select public.awexen_submit_meta_website_lead('contact','00000000-0000-4000-8000-000000000001',repeat('a',64),
  '{"name":"Allowed fixture","email":" CLIENT@example.test ","phone":"01012345678","message":"Valid message content"}',
  'fb.1.1760000000000.123');
select public.awexen_submit_meta_website_lead('contact','00000000-0000-4000-8000-000000000001',repeat('a',64),
  '{"name":"Allowed fixture","email":" CLIENT@example.test ","phone":"01012345678","message":"Valid message content"}');
select public.awexen_submit_meta_website_lead('quote','00000000-0000-4000-8000-000000000002',repeat('b',64),
  '{"name":"Quote fixture","email":"quote@example.test","goals":"Valid goals content"}');
reset role;

do $$
begin
  if (select count(*) from public.contact_messages where name='Allowed fixture') <> 1 or
     (select count(*) from private.meta_conversion_outbox where stream='website') <> 2 then
    raise exception 'Business write and queue must be idempotent and consent-gated';
  end if;
  if not exists(select 1 from private.meta_conversion_outbox e where event_id='00000000-0000-4000-8000-000000000001'
    and source_url='https://awexen.com/contact' and user_data->'em'->>0=encode(sha256(convert_to('client@example.test','UTF8')),'hex')
    and user_data->'ph'->>0=encode(sha256(convert_to('201012345678','UTF8')),'hex')
    and user_data->>'fbp'='fb.1.1760000000000.123' and user_data->>'client_user_agent'='AWEXEN Fixture') then
    raise exception 'Matching data contract violated';
  end if;
  if has_function_privilege('anon','public.awexen_meta_capi_claim(text)','execute') or
     has_function_privilege('authenticated','public.awexen_meta_capi_finish(uuid,uuid,text,boolean)','execute') or
     has_table_privilege('authenticated','private.meta_conversion_outbox','select') then
    raise exception 'Worker RPC or outbox unexpectedly browser-accessible';
  end if;
end $$;

set local role anon;
do $$
begin
  begin
    perform public.awexen_submit_meta_website_lead('contact','00000000-0000-4000-8000-000000000007',repeat('a',64),
      '{"name":"Invalid fixture","email":"not-an-email","message":"Valid message content"}');
    raise exception 'Expected insert policy denial';
  exception when insufficient_privilege or invalid_parameter_value then null;
  end;
end $$;
select public.awexen_meta_capi_withdraw(repeat('a',64));
reset role;

do $$
begin
  if not exists(select 1 from private.meta_conversion_outbox where event_id='00000000-0000-4000-8000-000000000001'
    and status='cancelled' and user_data='{}') then raise exception 'Consent withdrawal did not revoke queue event'; end if;
  if exists(select 1 from private.meta_website_submissions where submission_id='00000000-0000-4000-8000-000000000007') then
    raise exception 'Invalid intake persisted a side effect';
  end if;
end $$;

update private.meta_conversion_outbox set available_at=now() where event_id='00000000-0000-4000-8000-000000000002';
set local role service_role;
select public.awexen_meta_capi_claim('website') as claim \gset
select (:'claim'::jsonb->>'id') as job_id, (:'claim'::jsonb->>'lease_id') as lease_id \gset
select public.awexen_meta_capi_authorize(:'job_id',:'lease_id') as authorized \gset
\if :authorized
\else
  \echo 'Eligible job failed authorization'
  \quit 1
\endif
select public.awexen_meta_capi_finish(:'job_id',:'lease_id','rate_limit',true);
reset role;

do $$
begin
  if not exists(select 1 from private.meta_conversion_outbox where event_id='00000000-0000-4000-8000-000000000002'
    and status='pending' and attempts=1 and available_at>now() and failure='rate_limit') then
    raise exception 'Graph rejection did not schedule retry';
  end if;
end $$;

insert into public.clients(id,name,source)
values('00000000-0000-4000-8000-000000000003','CRM fixture','meta_lead_ads');
insert into private.meta_lead_attribution(lead_id,client_id,page_id,form_id,submitted_at,qualification)
values('99999999999999999','00000000-0000-4000-8000-000000000003','123','456',now()-interval '1 hour','{}');
update public.clients set stage='qualified' where id='00000000-0000-4000-8000-000000000003';
insert into private.meta_crm_feedback_eligibility(client_id,enabled)
values('00000000-0000-4000-8000-000000000003',true);
update public.clients set stage='lead' where id='00000000-0000-4000-8000-000000000003';
update public.clients set stage='qualified' where id='00000000-0000-4000-8000-000000000003';
update public.clients set stage='lead' where id='00000000-0000-4000-8000-000000000003';
update public.clients set stage='qualified' where id='00000000-0000-4000-8000-000000000003';
insert into public.crm_deals(client_id,title,stage,value)
values('00000000-0000-4000-8000-000000000003','Won fixture','won',20000);

do $$
begin
  if (select count(*) from private.meta_conversion_outbox where stream='crm') <> 3 or
     not exists(select 1 from private.meta_conversion_outbox where event_id='crm:99999999999999999:ConvertedLead'
       and user_data='{"lead_id":"99999999999999999"}') then
    raise exception 'CRM milestones or deduplication violated';
  end if;
  if public.awexen_meta_capi_claim('crm')->>'event_name' is distinct from 'InitialLead' then
    raise exception 'Initial lead must be queued first';
  end if;
  if public.awexen_meta_capi_claim('crm') is not null then
    raise exception 'CRM worker must wait for leased initial stage';
  end if;
end $$;

update private.meta_crm_feedback_eligibility set enabled=false;
do $$
begin
  if exists(select 1 from private.meta_conversion_outbox where stream='crm' and (status<>'cancelled' or user_data<>'{}')) then
    raise exception 'CRM withdrawal left conversion events eligible';
  end if;
end $$;

rollback;
