begin;

create function public.awexen_crm_marketing_report(first_day date,last_day date)
returns jsonb language plpgsql stable security definer set search_path='' as $$
declare
  finance boolean;
  full_spend boolean;
  coverage uuid;
  result jsonb;
begin
  if not public.awexen_crm_access() or not public.awexen_has_permission('clients','view_analytics') then
    raise exception 'CRM analytics permission required' using errcode='42501';
  end if;
  if first_day is null or last_day is null or last_day<first_day or last_day-first_day>=90 then
    raise exception 'Choose a date range up to 90 days' using errcode='22023';
  end if;
  finance := public.awexen_has_permission('clients','view_financial');
  full_spend := finance and public.awexen_has_permission('clients','view_all');
  if full_spend then
    select j.id into coverage from private.meta_sync_jobs j
    where j.kind='insights' and j.status='done' and j.date_from<=first_day and j.date_to>=last_day
    order by j.completed_at desc limit 1;
  end if;
  with cohort as materialized (
    select c.id,c.source,a.campaign_id,
      case when p.qualification_state is not null and p.qualification_state<>'pending'
        then p.qualification_state='qualified' else c.stage in ('qualified','proposal','active','completed') end as qualified
    from public.clients c
    left join lateral (select r.campaign_id,r.submitted_at from private.meta_lead_attribution r
      where r.client_id=c.id order by r.submitted_at,r.lead_id limit 1) a on true
    left join public.crm_lead_profiles p on p.client_id=c.id
    where (coalesce(a.submitted_at,c.created_at) at time zone 'Africa/Cairo')::date between first_day and last_day
      and public.awexen_crm_owner_in_scope(c.owner_id)
  ), won_clients as (
    select c.id,sum(coalesce(p.collected,0)) as revenue
    from cohort c join public.crm_deals d on d.client_id=c.id and d.stage='won'
    left join lateral (select sum(amount) as collected from public.crm_payments
      where deal_id=d.id and paid_on<=last_day and finance) p on true
    group by c.id
  ), source_stats as (
    select c.source,count(*) leads,count(*) filter(where c.qualified) qualified,count(w.id) won,
      case when finance then coalesce(sum(w.revenue),0) end won_revenue
    from cohort c left join won_clients w on w.id=c.id group by c.source
  ), campaigns as (
    select c.campaign_id,count(*) leads,count(*) filter(where c.qualified) qualified,count(w.id) won,
      case when finance then coalesce(sum(w.revenue),0) end won_revenue
    from cohort c left join won_clients w on w.id=c.id where c.campaign_id is not null group by c.campaign_id
  ), advertising as (
    select campaign_id,case when count(distinct currency)=1 then min(currency) end currency,
      case when count(distinct currency)=1 then sum(spend) end spend
    from private.meta_ad_spend where job_id=coverage and metric_date between first_day and last_day
    group by campaign_id
  ), campaign_metrics as (
    select coalesce(c.campaign_id,a.campaign_id) campaign_id,coalesce(c.leads,0) leads,coalesce(c.qualified,0) qualified,
      coalesce(c.won,0) won,case when finance then coalesce(c.won_revenue,0) end won_revenue,a.currency,a.spend,
      round(a.spend/nullif(c.leads,0),2) cost_per_lead,
      round(a.spend/nullif(c.qualified,0),2) cost_per_qualified_lead,
      round(a.spend/nullif(c.won,0),2) acquisition_cost,
      case when finance and a.currency='EGP' then round(coalesce(c.won_revenue,0)/nullif(a.spend,0),2) end roas
    from campaigns c full join advertising a using(campaign_id)
  )
  select jsonb_build_object(
    'leads',count(*),'qualified',count(*) filter(where c.qualified),'won',count(w.id),
    'qualification_rate',round(100.0*count(*) filter(where c.qualified)/nullif(count(*),0),2),
    'sales_conversion_rate',round(100.0*count(w.id)/nullif(count(*),0),2),
    'won_revenue',case when finance then coalesce(sum(w.revenue),0) end,
    'spend_coverage',coverage is not null,
    'sources',coalesce((select jsonb_agg(to_jsonb(s) order by s.leads desc,s.source) from source_stats s),'[]'::jsonb),
    'campaigns',coalesce((select jsonb_agg(to_jsonb(m) order by m.leads desc,m.campaign_id) from campaign_metrics m),'[]'::jsonb)
  ) into result from cohort c left join won_clients w on w.id=c.id;
  return result;
end;
$$;
revoke all on function public.awexen_crm_marketing_report(date,date) from public, anon, authenticated, service_role;
grant execute on function public.awexen_crm_marketing_report(date,date) to authenticated;

commit;
