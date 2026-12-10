-- Requires Supabase Cron, pg_net, and the Vault secret used by schedule-worker.sql.
select cron.schedule('awexen-meta-sync-worker', '30 seconds', $job$
  select net.http_post(
    url := 'https://rlppzlcdkwrxsuekszcm.supabase.co/functions/v1/meta-leads-webhook/sync',
    headers := jsonb_build_object('Content-Type','application/json','Authorization','Bearer ' || secret.decrypted_secret),
    body := '{}'::jsonb,
    timeout_milliseconds := 25000
  )
  from vault.decrypted_secrets secret
  where secret.name='awexen_meta_lead_worker_token'
$job$);
