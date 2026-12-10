-- Run against the full migration stack in an isolated database; never production.
\set ON_ERROR_STOP on
begin;

insert into auth.users (id) values
  ('22222222-2222-4222-8222-222222222201'),
  ('22222222-2222-4222-8222-222222222202'),
  ('22222222-2222-4222-8222-222222222203');
insert into public.profiles (user_id, role, is_active) values
  ('22222222-2222-4222-8222-222222222201','owner',true),
  ('22222222-2222-4222-8222-222222222202','support',true),
  ('22222222-2222-4222-8222-222222222203','admin',true);
insert into auth.sessions (id, user_id, created_at) values
  ('22222222-2222-4222-8222-222222222211','22222222-2222-4222-8222-222222222201',clock_timestamp()),
  ('22222222-2222-4222-8222-222222222212','22222222-2222-4222-8222-222222222202',clock_timestamp()),
  ('22222222-2222-4222-8222-222222222213','22222222-2222-4222-8222-222222222203',clock_timestamp());
insert into private.awexen_employee_permissions (employee_id, module, action, allowed) values
  ('22222222-2222-4222-8222-222222222202','clients','view_assigned',true),
  ('22222222-2222-4222-8222-222222222202','clients','view_all',false),
  ('22222222-2222-4222-8222-222222222203','clients','view_sensitive',false);

insert into private.meta_lead_forms (form_id,field_mapping) values ('200000000000001','{"name":"full_name"}');
insert into public.clients (id,name,source,owner_id,stage,created_at) values
  ('22222222-2222-4222-8222-222222222221','Test assigned Meta lead','meta_lead_ads',
    '22222222-2222-4222-8222-222222222202','lead',now()-interval '2 days'),
  ('22222222-2222-4222-8222-222222222222','Test separate Meta lead','meta_lead_ads',
    '22222222-2222-4222-8222-222222222203','lead',now()-interval '2 days');
insert into private.meta_lead_attribution
  (lead_id,client_id,page_id,form_id,campaign_id,submitted_at,qualification) values
  ('200000000000011','22222222-2222-4222-8222-222222222221','200000000000002',
    '200000000000001','200000000000003',now()-interval '2 days','{}'),
  ('200000000000012','22222222-2222-4222-8222-222222222222','200000000000002',
    '200000000000001','200000000000004',now()-interval '2 days','{}');
insert into public.crm_deals (id,client_id,title,stage,value)
values ('22222222-2222-4222-8222-222222222231','22222222-2222-4222-8222-222222222221','Fixture won deal','won',1000);
insert into public.crm_payments (client_id,deal_id,amount,paid_on)
values ('22222222-2222-4222-8222-222222222221','22222222-2222-4222-8222-222222222231',300,current_date-1);
insert into public.crm_tasks (client_id,title,due_date,assignee_id) values
  ('22222222-2222-4222-8222-222222222221','Fixture due',
    (now() at time zone 'Africa/Cairo')::date,'22222222-2222-4222-8222-222222222202'),
  ('22222222-2222-4222-8222-222222222221','Fixture overdue',
    (now() at time zone 'Africa/Cairo')::date-1,'22222222-2222-4222-8222-222222222202'),
  ('22222222-2222-4222-8222-222222222222','Fixture forbidden due',
    (now() at time zone 'Africa/Cairo')::date,'22222222-2222-4222-8222-222222222202');
select id as hidden_notice from private.crm_notifications
where type='assigned' and client_id='22222222-2222-4222-8222-222222222222' \gset

set local role authenticated;
set local fixture.uid = '22222222-2222-4222-8222-222222222201';
set local fixture.jwt = '{"session_id":"22222222-2222-4222-8222-222222222211"}';
select public.awexen_meta_save_form('200000000000001','{"name":"full_name","budget":"budget_egp"}');
do $$
begin
  if not exists (select 1 from jsonb_array_elements(public.awexen_meta_operations_state()->'forms') f
    where f->>'form_id'='200000000000001' and f->'field_mapping'->>'budget'='budget_egp') then
    raise exception 'Owner cannot update or read the exact input mapping';
  end if;
  begin
    perform public.awexen_meta_save_form('200000000000001','{"name":"full_name","unexpected":"field"}');
    raise exception 'Invalid mapping passed validation';
  exception when invalid_parameter_value then null;
  end;
  begin
    perform public.awexen_meta_start_sync('leads','200000000000001',current_date-3,current_date-1);
    raise exception 'Disabled sync flag bypassed';
  exception when invalid_parameter_value then null;
  end;
end $$;
select public.awexen_meta_set_operations('reconciliation_enabled',true);
select public.awexen_meta_start_sync('leads','200000000000001',current_date-3,current_date-1) as lead_job \gset
do $$
begin
  begin
    perform public.awexen_meta_start_sync('leads','200000000000001',current_date-3,current_date-1);
    raise exception 'Second request bypassed sync rate limit';
  exception when invalid_parameter_value then null;
  end;
  if public.awexen_meta_operations_state()->'conversion'->>'crm_enabled' is distinct from 'false' then
    raise exception 'Reconciliation unexpectedly enabled CRM feedback';
  end if;
end $$;

set local role service_role;
select public.awexen_meta_sync_claim()->>'lease_id' as lead_lease \gset
select public.awexen_meta_sync_finish(:'lead_job',:'lead_lease',null,null,'rate_limit',true);
reset role;
do $$
begin
  if not exists (
    select 1 from private.meta_sync_jobs where kind='leads' and status='pending' and failure='rate_limit'
      and attempts=1 and lease_id is null and available_at>now()
  ) then raise exception 'Reconciliation retry did not back off and clear lease'; end if;
end $$;
update private.meta_sync_jobs set available_at=now() where id=:'lead_job';

set local role service_role;
select public.awexen_meta_sync_claim()->>'lease_id' as lead_second_lease \gset
select public.awexen_meta_sync_finish(:'lead_job',:'lead_second_lease','fixture-next',
  '[{"lead_id":"200000000000015","page_id":"200000000000002","form_id":"200000000000001"}]',null,false);
select public.awexen_meta_sync_finish(:'lead_job',:'lead_second_lease',null,'[]',null,false);
reset role;
do $$
begin
  if not exists (select 1 from private.meta_sync_jobs where kind='leads' and status='pending'
    and cursor='fixture-next' and batches=1 and row_count=1 and available_at>now()) then
    raise exception 'Sync cursor and required delay were not persisted, or a stale lease completed the job';
  end if;
end $$;
update private.meta_sync_jobs set available_at=now() where id=:'lead_job';

set local role service_role;
select public.awexen_meta_sync_claim()->>'lease_id' as lead_third_lease \gset
select public.awexen_meta_sync_finish(:'lead_job',:'lead_third_lease',null,
  '[{"lead_id":"200000000000015","page_id":"200000000000002","form_id":"200000000000001"}]',null,false);
select public.awexen_meta_claim()->>'lease_id' as webhook_lease \gset
select public.awexen_meta_finish('200000000000015',:'webhook_lease',null,'credentials',false);

reset role;
do $$
begin
  if (select count(*) from private.meta_webhook_events where lead_id='200000000000015')<>1
    or not exists (select 1 from private.meta_sync_jobs where kind='leads' and status='done' and batches=2)
    or not exists (select 1 from private.crm_notifications where type='credentials') then
    raise exception 'Reconciled lead was duplicated, job did not finish, or credential notice is absent';
  end if;
end $$;

insert into private.meta_conversion_outbox(event_id,stream,event_name,event_time,subject_id,user_data,source_url)
values ('fixture:operation:failure','website','Lead',now(),'fixture-subject',
  '{"em":["redaction-marker"]}','https://awexen.com/contact');
update private.meta_conversion_outbox set status='dead',failure='unavailable'
where event_id='fixture:operation:failure';

set local role authenticated;
do $$
declare integration jsonb := public.awexen_meta_operations_state();
begin
  if jsonb_array_length(integration->'failures')<>2 or position('redaction-marker' in integration::text)>0 then
    raise exception 'Owner failure state does not expose the expected redacted failures';
  end if;
  if not public.awexen_meta_retry_failed('webhook','200000000000015') then
    raise exception 'Owner could not retry a failed webhook event';
  end if;
  if not exists (select 1 from jsonb_array_elements(public.awexen_crm_notifications()) e where e->>'type'='capi_failure') then
    raise exception 'CAPI failure notification is absent';
  end if;
end $$;

select public.awexen_meta_set_operations('insights_enabled',true);
select public.awexen_meta_start_sync('insights','200000000000020',current_date-3,current_date-1) as insights_job \gset
set local role service_role;
select public.awexen_meta_sync_claim()->>'lease_id' as insights_lease \gset
select public.awexen_meta_sync_finish(:'insights_job',:'insights_lease',null,
  jsonb_build_array(jsonb_build_object('account_id','200000000000020','campaign_id','200000000000003',
    'metric_date',current_date-2,'currency','EGP','spend',100)),null,false);

set local role authenticated;
do $$
declare report jsonb := public.awexen_crm_marketing_report(current_date-3,current_date-1);
declare campaign jsonb;
begin
  select e into campaign from jsonb_array_elements(report->'campaigns') e where e->>'campaign_id'='200000000000003';
  if report->>'leads' is distinct from '2' or (report->>'won_revenue')::numeric is distinct from 300
    or report->>'spend_coverage' is distinct from 'true' or (campaign->>'cost_per_lead')::numeric is distinct from 100
    or (campaign->>'acquisition_cost')::numeric is distinct from 100 or (campaign->>'roas')::numeric is distinct from 3 then
    raise exception 'Attributed cohort or observed advertising costs did not match fixture values';
  end if;
end $$;

set local fixture.uid = '22222222-2222-4222-8222-222222222202';
set local fixture.jwt = '{"session_id":"22222222-2222-4222-8222-222222222212"}';
select public.awexen_crm_mark_notice(:'hidden_notice');
select public.awexen_crm_save_lead('22222222-2222-4222-8222-222222222221',30000,'trading',501,'immediate','qualified','');
do $$
declare notifications jsonb := public.awexen_crm_notifications();
declare report jsonb := public.awexen_crm_marketing_report(current_date-3,current_date-1);
declare notice text;
begin
  if jsonb_array_length(notifications)<>5 or exists (
    select 1 from jsonb_array_elements(notifications) e where e->>'type' not in ('assigned','new_lead','hot_lead','due','overdue')
  ) then raise exception 'Assigned staff sees the wrong notifications or cross-client notice'; end if;
  select e->>'id' into notice from jsonb_array_elements(notifications) e where e->>'type'='hot_lead';
  if notice is null then raise exception 'Hot lead notice missing'; end if;
  perform public.awexen_crm_mark_notice(notice);
  if not exists (
    select 1 from jsonb_array_elements(public.awexen_crm_notifications()) e where e->>'id'=notice and (e->>'seen')::boolean
  ) then raise exception 'Mark seen did not update the caller''s notice state'; end if;
  if report->>'spend_coverage' is distinct from 'false' or report->>'leads' is distinct from '1'
    or (report->>'qualification_rate')::numeric is distinct from 100
    or exists (select 1 from jsonb_array_elements(report->'campaigns') e where
      e->>'campaign_id'<>'200000000000003' or e->>'spend' is not null or e->>'cost_per_lead' is not null) then
    raise exception 'Scoped reporting disclosed unassigned leads or account spend';
  end if;
  begin
    perform public.awexen_meta_operations_state();
    raise exception 'Staff accessed owner integration state';
  exception when insufficient_privilege then null;
  end;
  begin
    perform public.awexen_meta_retry_failed('webhook','200000000000015');
    raise exception 'Staff accessed owner retry';
  exception when insufficient_privilege then null;
  end;
  begin
    perform public.awexen_meta_save_form('200000000000001','{"name":"full_name"}');
    raise exception 'Staff changed Meta field mapping';
  exception when insufficient_privilege then null;
  end;
  begin
    perform public.awexen_crm_bulk_clients(array[
      '22222222-2222-4222-8222-222222222221'::uuid,'22222222-2222-4222-8222-222222222222'::uuid
    ],'assign','22222222-2222-4222-8222-222222222202');
    raise exception 'Assigned employee bulk action crossed scope';
  exception when insufficient_privilege then null;
  end;
  begin
    perform public.awexen_meta_sync_claim();
    raise exception 'Staff accessed service worker claim';
  exception when insufficient_privilege then null;
  end;
end $$;

reset role;
do $$
begin
  if exists (
    select 1 from private.crm_notification_reads r join private.crm_notifications n on n.id::text=r.notice_id
    where r.user_id='22222222-2222-4222-8222-222222222202' and n.client_id='22222222-2222-4222-8222-222222222222'
  ) then raise exception 'Assigned staff marked another employee''s notice as read'; end if;
end $$;
set local role authenticated;

set local fixture.uid = '22222222-2222-4222-8222-222222222203';
set local fixture.jwt = '{"session_id":"22222222-2222-4222-8222-222222222213"}';
do $$
begin
  begin
    perform public.awexen_crm_marketing_report(current_date-3,current_date-1);
    raise exception 'CRM sensitive denial permitted access to advertising report';
  exception when insufficient_privilege then null;
  end;
end $$;

set local fixture.uid = '22222222-2222-4222-8222-222222222201';
set local fixture.jwt = '{"session_id":"22222222-2222-4222-8222-222222222211"}';
do $$
declare targets uuid[] := array[
  '22222222-2222-4222-8222-222222222221'::uuid,'22222222-2222-4222-8222-222222222222'::uuid
];
begin
  if public.awexen_crm_bulk_clients(targets,'assign','22222222-2222-4222-8222-222222222202')<>2 then
    raise exception 'Bulk assignment did not report both clients';
  end if;
  if (select count(*) from public.clients where id=any(targets)
      and owner_id='22222222-2222-4222-8222-222222222202')<>2 then
    raise exception 'Bulk assignment did not affect both clients';
  end if;
  if public.awexen_crm_bulk_clients(targets,'archive')<>2 then
    raise exception 'Bulk archive did not report both clients';
  end if;
  if (select count(*) from public.clients where id=any(targets) and archived_at is not null)<>2 then
    raise exception 'Bulk archive did not affect both clients';
  end if;
end $$;

rollback;
