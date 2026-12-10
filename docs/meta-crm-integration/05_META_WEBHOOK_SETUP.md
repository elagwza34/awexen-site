# Meta webhook setup

Callback URL
https://rlppzlcdkwrxsuekszcm.supabase.co/functions/v1/meta-leads-webhook

In the AWEXEN CRM Integration app, configure Page Webhooks with this callback and the same `META_VERIFY_TOKEN` stored in Supabase. Verify the callback and subscribe to `leadgen`. With an authorized Page access token, use Graph API Explorer for the same app to POST `/1109924035547597/subscribed_apps?subscribed_fields=leadgen`. Read back `/1109924035547597/subscribed_apps` and confirm the app and field. [Meta Page lead webhooks](https://developers.facebook.com/docs/graph-api/webhooks/getting-started/webhooks-for-leadgen/)

GET verifies the callback token and POST verifies HMAC over the raw body. The worker accepts POST at the callback URL with `/process` appended and checks a separate bearer credential. Each run processes at most one queued lead. The `/health` endpoint validates the caller's live staff session and owner status before returning configuration booleans.

For Supabase-hosted scheduling, enable Cron and pg_net. In Vault, add the worker token under awexen_meta_lead_worker_token, then run schedule-worker.sql in SQL Editor. Pause by unscheduling awexen-meta-lead-worker. [Supabase scheduling](https://supabase.com/docs/guides/functions/schedule-functions) [Supabase Vault](https://supabase.com/docs/guides/database/vault)

Historical reconciliation uses the form's Graph leads connection, timestamp filters, bounded pages, durable cursors and a 90-day request window. Page Lead Access, form age and Graph availability can reduce the recoverable range. The Owner panel authorizes jobs and shows status. Run [schedule-sync.sql](schedule-sync.sql) to invoke `/sync` with the existing Vault worker secret. [Meta lead retrieval and filtering](https://developers.facebook.com/docs/marketing-api/guides/lead-ads/retrieving/v2.8/)

Insights calls are GET-only. The worker checks the configured ad account timezone before importing spend. A mismatch stops the sync so cost metrics and CRM cohorts use comparable days. ROAS is available when spend and collections use EGP. [Meta Insights API](https://developers.facebook.com/docs/marketing-api/insights/)
