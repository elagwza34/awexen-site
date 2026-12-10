# Meta webhook setup

Callback URL
https://rlppzlcdkwrxsuekszcm.supabase.co/functions/v1/meta-leads-webhook

In the AWEXEN CRM Integration app, configure Page Webhooks with this callback and the same `META_VERIFY_TOKEN` stored in Supabase. Verify the callback and subscribe to `leadgen`. With an authorized Page access token, use Graph API Explorer for the same app to POST `/1109924035547597/subscribed_apps?subscribed_fields=leadgen`. Read back `/1109924035547597/subscribed_apps` and confirm the app and field. [Meta Page lead webhooks](https://developers.facebook.com/docs/graph-api/webhooks/getting-started/webhooks-for-leadgen/)

Only the Meta webhook function receives JWT-gateway exemption. GET verifies the token and POST verifies HMAC over the raw body. The worker uses a separate bearer secret and accepts POST at the Callback URLwith `/process` appended. Configure an authenticated scheduler to call it. Each run processes at most one queued lead. Empty queues return 204.

For Supabase-hosted scheduling, enable Cron and pg_net. In Vault, add the worker token under awexen_meta_lead_worker_token, then run schedule-worker.sql in SQL Editor. Pause by unscheduling awexen-meta-lead-worker. [Supabase scheduling](https://supabase.com/docs/guides/functions/schedule-functions) [Supabase Vault](https://supabase.com/docs/guides/database/vault)
