-- Run manually in the production SQL Editor after applying the migrations,
-- deploying meta-conversions-api and creating the matching Vault secret.
-- Requires Supabase Cron and pg_net. Schedule each independently verified stream.
select cron.schedule('awexen-meta-website-capi', '30 seconds', $job$
  select net.http_post(
    url := 'https://rlppzlcdkwrxsuekszcm.supabase.co/functions/v1/meta-conversions-api/website',
    headers := jsonb_build_object(
      'Content-Type', 'application/json',
      'Authorization', 'Bearer ' || secret.decrypted_secret
    ),
    body := '{}'::jsonb,
    timeout_milliseconds := 25000
  )
  from vault.decrypted_secrets secret
  where secret.name = 'awexen_meta_capi_worker_token'
$job$);

select cron.schedule('awexen-meta-crm-capi', '30 seconds', $job$
  select net.http_post(
    url := 'https://rlppzlcdkwrxsuekszcm.supabase.co/functions/v1/meta-conversions-api/crm',
    headers := jsonb_build_object(
      'Content-Type', 'application/json',
      'Authorization', 'Bearer ' || secret.decrypted_secret
    ),
    body := '{}'::jsonb,
    timeout_milliseconds := 25000
  )
  from vault.decrypted_secrets secret
  where secret.name = 'awexen_meta_capi_worker_token'
$job$);

-- Pause independently by disabling the stream in Owner > Meta Operations
-- and unscheduling its job with cron.unschedule using the name above.
