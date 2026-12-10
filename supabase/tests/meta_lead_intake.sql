\set ON_ERROR_STOP on
begin;

insert into private.meta_lead_forms values ('123', '{"name":"full_name"}');
set local role service_role;
select public.awexen_meta_enqueue('[{"lead_id":"9007199254740993","form_id":"123","page_id":"456"}]');
select public.awexen_meta_enqueue('[{"lead_id":"9007199254740993","form_id":"123","page_id":"456"}]');
select public.awexen_meta_claim()->>'lease_id' as lease \gset
select public.awexen_meta_finish('9007199254740993', :'lease', null, 'rate_limit', true);
reset role;

do $$
begin
  if not exists (select 1 from private.meta_webhook_events where status='pending' and attempts=1 and available_at > now()) then
    raise exception 'Retry not persisted';
  end if;
  if has_function_privilege('authenticated','public.awexen_meta_claim()','execute') or
     has_function_privilege('anon','public.awexen_meta_enqueue(jsonb)','execute') or
     has_table_privilege('authenticated', 'private.meta_lead_attribution','select') then
    raise exception 'Unexpected privileges';
  end if;
end $$;

update private.meta_webhook_events set available_at=now() where lead_id='9007199254740993';
set local role service_role;
select public.awexen_meta_claim()->>'lease_id' as second_lease \gset
select public.awexen_meta_finish('9007199254740993', :'second_lease',
  '{"name":"Meta fixture","submitted_at":"2026-12-10T12:00:00Z","qualification":{}}', null, false);
select public.awexen_meta_finish('9007199254740993', :'second_lease',
  '{"name":"Duplicate fixture","submitted_at":"2026-12-10T12:00:00Z","qualification":{}}', null, false);
reset role;

do $$
begin
  if (select count(*) from public.clients where source='meta_lead_ads') <> 1 then
    raise exception 'Expected exactly one imported client';
  end if;
  if not exists (select 1 from private.meta_webhook_events where status='processed' and attempts=2) then
    raise exception 'Successful processing not persisted';
  end if;
end $$;

rollback;
