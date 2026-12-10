-- Run manually after enabling Supabase Cron and pg_net and saving the
-- worker token in Vault under awexen_meta_lead_worker_token.
-- Store the same token in the Edge Function secret META_LEAD_WORKER_TOKEN.
select cron.schedule('awexen-meta-lead-worker', '30 seconds', $job$
  select net.http_post(
    url := 'https://rlppzlcdkwrxsuekszcm.supabase.co/functions/v1/meta-leads-webhook/process',
    headers := jsonb_build_object(
      'Content-Type', 'application/json',
      'Authorization', 'Bearer ' || secret.decrypted_secret
    ),
    body := '{}'::jsonb,
    timeout_milliseconds := 25000
  )
  from vault.decrypted_secrets secret
  where secret.name = 'awexen_meta_lead_worker_token'
$job$);
