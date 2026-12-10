\set ON_ERROR_STOP on
begin;

do $$
declare
  rules jsonb := '{"budget":[0,20,30,40],"business":[0,10,25],"orders":[5,10,15,20],"timeline":[0,10,15]}';
  values jsonb;
begin
  values := private.awexen_crm_score_breakdown(null, null, null, null, rules);
  if values <> '{"budget":null,"business":null,"orders":null,"timeline":null}' then
    raise exception 'Missing answers must stay null';
  end if;
  values := private.awexen_crm_score_breakdown(10000, 'planning', 0, 'exploring', rules);
  if values <> '{"budget":20,"business":0,"orders":5,"timeline":0}' then
    raise exception 'Minimum threshold or explicit zero failed';
  end if;
  values := private.awexen_crm_score_breakdown(15000, 'recent', 50, 'month', rules);
  if values <> '{"budget":20,"business":10,"orders":10,"timeline":10}' then
    raise exception 'Intermediate threshold failed';
  end if;
  values := private.awexen_crm_score_breakdown(25000, 'trading', 201, 'immediate', rules);
  if values <> '{"budget":30,"business":25,"orders":15,"timeline":15}' then
    raise exception 'Upper threshold failed';
  end if;
  values := private.awexen_crm_score_breakdown(25000.01, 'trading', 501, 'immediate', rules);
  if values <> '{"budget":40,"business":25,"orders":20,"timeline":15}' then
    raise exception 'Maximum score failed';
  end if;
  if private.awexen_crm_score_classification(80) <> 'hot'
     or private.awexen_crm_score_classification(60) <> 'warm'
     or private.awexen_crm_score_classification(40) <> 'potential'
     or private.awexen_crm_score_classification(0) <> 'cold'
     or private.awexen_crm_score_classification(null) is not null then
    raise exception 'Score classes failed';
  end if;
  if has_function_privilege('anon', 'public.awexen_crm_save_lead(uuid,numeric,text,integer,text,text,text)', 'execute')
     or has_table_privilege('authenticated', 'public.crm_lead_profiles', 'update') then
    raise exception 'Scoring state exposed without authorization';
  end if;
end $$;

insert into auth.users (id, raw_app_meta_data) values
  ('22222222-2222-4222-8222-222222222101','{}'),
  ('22222222-2222-4222-8222-222222222102','{}');
insert into public.profiles (user_id, role, is_active, full_name) values
  ('22222222-2222-4222-8222-222222222101','support',true,'Scoped sales'),
  ('22222222-2222-4222-8222-222222222102','admin',true,'Sales admin');
insert into auth.sessions (id, user_id, created_at) values
  ('22222222-2222-4222-8222-222222222111','22222222-2222-4222-8222-222222222101',clock_timestamp()),
  ('22222222-2222-4222-8222-222222222112','22222222-2222-4222-8222-222222222102',clock_timestamp());
insert into private.awexen_employee_permissions (employee_id, module, action, allowed)
values ('22222222-2222-4222-8222-222222222101','clients','view_assigned',true),
  ('22222222-2222-4222-8222-222222222101','clients','view_all',false),
  ('22222222-2222-4222-8222-222222222101','clients','assign',false);
insert into public.clients (id, name, owner_id) values
  ('22222222-2222-4222-8222-222222222121','Own lead','22222222-2222-4222-8222-222222222101'),
  ('22222222-2222-4222-8222-222222222122','Other lead','22222222-2222-4222-8222-222222222102');
insert into public.crm_deals (id, client_id, title, value) values
  ('22222222-2222-4222-8222-222222222131','22222222-2222-4222-8222-222222222121','Own deal',15000),
  ('22222222-2222-4222-8222-222222222132','22222222-2222-4222-8222-222222222122','Other deal',15000);

set local role authenticated;
set local fixture.uid = '22222222-2222-4222-8222-222222222101';
set local fixture.jwt = '{"session_id":"22222222-2222-4222-8222-222222222111"}';

do $$
declare
  own constant uuid := '22222222-2222-4222-8222-222222222121';
  other constant uuid := '22222222-2222-4222-8222-222222222122';
  deal constant uuid := '22222222-2222-4222-8222-222222222131';
  saved public.crm_lead_profiles;
begin
  select * into saved from public.awexen_crm_save_lead(own, 26000, 'trading', 600, 'immediate', 'qualified', '');
  if saved.score is distinct from 100 or saved.classification is distinct from 'hot'
    or (select stage from public.clients where id=own) is distinct from 'qualified' then
    raise exception 'Qualified lead and scores were not saved atomically';
  end if;
  select * into saved from public.awexen_crm_save_lead(own, null, 'planning', null, null, 'pending', '');
  if saved.score is distinct from 0 or saved.classification is distinct from 'cold'
    or (select stage from public.clients where id=own) is distinct from 'lead' then
    raise exception 'Explicit zero or transition back to pending failed';
  end if;

  begin
    perform public.awexen_crm_save_lead(other, null, null, null, null, 'qualified', '');
    raise exception 'Assigned-only employee modified another employee lead';
  exception when insufficient_privilege then null;
  end;
  begin
    perform public.awexen_crm_meta_lead_details(other);
    raise exception 'Assigned-only employee read another employee attribution';
  exception when insufficient_privilege then null;
  end;
  begin
    perform public.awexen_crm_save_lead(own, null, null, null, null, 'unqualified', ' ');
    raise exception 'Disqualification bypassed reason requirement';
  exception when invalid_parameter_value then null;
  end;
  begin
    perform public.awexen_crm_scoring_settings();
    raise exception 'Support employee read protected rules';
  exception when insufficient_privilege then null;
  end;

  begin
    perform public.awexen_crm_set_pipeline_stages('[]');
    raise exception 'Support employee configured stages';
  exception when insufficient_privilege then null;
  end;

  update public.crm_deals set stage='contacted' where id=deal;
  update public.crm_deals set stage='meeting' where id=deal;
  begin
    update public.crm_deals set stage='unqualified' where id=deal;
    raise exception 'Unqualified deal bypassed reason requirement';
  exception when invalid_parameter_value then null;
  end;
  begin
    update public.crm_deals set stage='won', value=0 where id=deal;
    raise exception 'Won deal accepted missing revenue';
  exception when invalid_parameter_value then null;
  end;
  update public.crm_deals set stage='won', probability=100 where id=deal;
  if not exists (select from public.crm_deal_stage_history
    where deal_id=deal and previous_stage='meeting' and stage='won' and actor_id=auth.uid())
    or exists (select from public.crm_deal_stage_history where client_id=other) then
    raise exception 'Deal stage history or isolation failed';
  end if;
end $$;

set local fixture.uid = '22222222-2222-4222-8222-222222222102';
set local fixture.jwt = '{"session_id":"22222222-2222-4222-8222-222222222112"}';

do $$
declare
  own constant uuid := '22222222-2222-4222-8222-222222222121';
  chosen uuid;
  previous_uuid uuid;
  new_points jsonb := '{"budget":[1,20,30,40],"business":[0,9,25],"orders":[5,10,15,20],"timeline":[0,10,15]}';
  saved public.crm_lead_profiles;
  pipeline jsonb;
begin
  select jsonb_agg(to_jsonb(s) || case s.key when 'lead' then '{"label_en":"Lead inbox","position":1,"default_probability":12}'::jsonb else '{}'::jsonb end)
    into pipeline from public.crm_pipeline_stages s;
  perform public.awexen_crm_set_pipeline_stages(pipeline);
  if not exists (select from public.crm_pipeline_stages where key='lead' and label_en='Lead inbox' and position=1 and default_probability=12) then
    raise exception 'Editable pipeline configuration did not persist';
  end if;
  begin
    perform public.awexen_crm_set_pipeline_stages(pipeline || (pipeline->0));
    raise exception 'Invalid duplicate stage configuration was accepted';
  exception when invalid_parameter_value then null;
  end;

  previous_uuid := (public.awexen_crm_scoring_settings()->>'id')::uuid;
  chosen := public.awexen_crm_set_scoring_settings(new_points);
  if chosen is not distinct from previous_uuid
    or public.awexen_crm_set_scoring_settings(new_points) is distinct from chosen then
    raise exception 'Scoring settings were not versioned and deduplicated';
  end if;
  if (select scoring_version from public.crm_lead_profiles where client_id=own) is distinct from previous_uuid then
    raise exception 'Existing scoring version was silently changed';
  end if;
  select * into saved from public.awexen_crm_save_lead(own, 1000, 'recent', null, null, 'qualified', '');
  if saved.score is distinct from 10 or saved.scoring_version is distinct from chosen then
    raise exception 'Updated scoring rules were not applied';
  end if;
  begin
    perform public.awexen_crm_set_scoring_settings(jsonb_set(new_points,'{budget,3}','41'));
    raise exception 'Settings exceeded the 100-point ceiling';
  exception when invalid_parameter_value then null;
  end;
end $$;

rollback;
