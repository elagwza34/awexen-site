# Owner configuration checklist

1. Confirm a recoverable database backup and preflight. Use the [deployment runbook](10_PRODUCTION_DEPLOYMENT.md) to apply and verify the six ordered migrations manually. Release both Edge Functions and the frontend through the existing workflow.
2. In Meta App `1530699012261161` under Business `863165273181265`, obtain the App Secret and Page access credential for Page `1109924035547597`. Verify app mode, Page task assignment, Lead Access, and any Advanced Access, App Review and Business Verification shown by Meta. The Page webhook guide lists `leads_retrieval`, `pages_manage_metadata`, `pages_show_list`, `pages_read_engagement` and `ads_management` for subscription setup. [Meta lead webhooks](https://developers.facebook.com/docs/graph-api/webhooks/getting-started/webhooks-for-leadgen/)
3. Set the Edge Function secrets listed below. In Clients > Meta integration > Meta Instant Form field mapping, set the exact keys for Instant Form `1631113988238356`. Confirm the form access and verify its answer values before configuring the CRM scoring rules.
4. Save the two independent worker secrets in Supabase Vault for the matching schedules. Enable the required Cron and pg_net extensions and run [intake scheduler SQL](schedule-worker.sql), [sync scheduler SQL](schedule-sync.sql), and [CAPI scheduler SQL](schedule-conversions.sql), or use equivalent authenticated private scheduling.
5. Set `META_LEADS_ENABLED=true` when ready. Verify the callback and Page-level subscription as described in [webhook setup](05_META_WEBHOOK_SETUP.md). Test lead intake in Meta's testing tool and verify one record, qualification fields, expected assignment permissions and restricted access.
6. Review the published GTM container and optional marketing consent disclosures before approving the tracking release gate. Set the website Pixel ID to `1493202736107478`. Use Meta Events Manager to validate consented calls and browser/server Lead deduplication.
7. Confirm the CRM-specific Dataset and configure its separate credential. Run Events Manager Test Events for website and CRM outcomes using controlled data. Document a lawful basis before approving individual lead feedback. Enable each appropriate flag from the Owner panel only when ready.
8. If synchronizing campaign spend, use an account-scoped token with `ads_read` for Ad Account `1044956577958486`. Verify its timezone matches the Cairo reporting cohort and review account currency. Run a small completed sync and reconcile against a read-only Meta Insights report. No advertising asset settings need to change.

## Required secret configuration

Set through Supabase Edge Function Secrets. Treat verification and worker secrets as independent randomly generated 32-byte values and enter them securely.

| Feature | Configuration |
| --- | --- |
| Lead intake | `META_APP_SECRET`, `META_VERIFY_TOKEN`, `META_PAGE_ID=1109924035547597`, `META_ALLOWED_FORM_IDS=1631113988238356`, `META_PAGE_ACCESS_TOKEN`, `META_LEAD_WORKER_TOKEN`, `META_LEADS_ENABLED` |
| Graph version | `META_GRAPH_API_VERSION=v27.0` |
| Website CAPI | `META_PIXEL_ID=1493202736107478`, `META_CAPI_ACCESS_TOKEN`, `META_CAPI_WORKER_TOKEN`, optional `META_CAPI_TEST_EVENT_CODE` |
| CRM CAPI | `META_CRM_DATASET_ID`, `META_CRM_CAPI_ACCESS_TOKEN`, shared worker authorization `META_CAPI_WORKER_TOKEN`, optional `META_CRM_TEST_EVENT_CODE` |
| Marketing Insights | `META_AD_ACCOUNT_ID=1044956577958486`, `META_ADS_READ_ACCESS_TOKEN` |

The Page token and CAPI tokens are separate credentials. App ID and Business ID identify the managed assets and are not needed by the current runtime. Clear Test Events codes before live operation.

Webhook callback

https://rlppzlcdkwrxsuekszcm.supabase.co/functions/v1/meta-leads-webhook
