# Owner configuration

In Meta App Settings > Basic, reveal the App Secret in the authorized owner session. Configure a Page token for the AWEXEN Page. Meta's Page lead webhook guide lists `leads_retrieval`, `pages_manage_metadata`, `pages_show_list`, `pages_read_engagement` and `ads_management` for subscription setup. Grant the Page task and business Lead Access needed by the app and credential owner. Check App Dashboard requirements for Advanced Access, App Review, Business Verification and live app mode. Verify lead access and inspect the form's actual field keys before scheduling the worker. [Page webhook permissions](https://developers.facebook.com/docs/graph-api/webhooks/getting-started/webhooks-for-leadgen/) [Lead access check](https://developers.facebook.com/docs/graph-api/reference/has-lead-access/)

Set these through Supabase Edge Function Secrets. Use two independently generated 32-byte random secrets for the verification and worker tokens. Keep values out of source, logs and shell history.

- Intake uses `META_LEADS_ENABLED`, `META_APP_SECRET`, `META_VERIFY_TOKEN`, `META_PAGE_ID`, `META_ALLOWED_FORM_IDS`, `META_PAGE_ACCESS_TOKEN`, `META_GRAPH_API_VERSION` and `META_LEAD_WORKER_TOKEN`.
- Set Page ID `1109924035547597`, allowed form ID `1631113988238356`, and Graph API version `v27.0`.
- Requested configuration reserved for future features includes `META_APP_ID`, `META_BUSINESS_ID`, `META_AD_ACCOUNT_ID`, `META_PIXEL_ID` and `META_CAPI_ACCESS_TOKEN`. A CAPI test event code is also optional in the future integration. Ad analytics permissions are separate from Page webhook permissions.

Insert the verified form mapping through the SQL Editor into `private.meta_lead_forms`. Use JSON properties `name`, `phone`, `email`, `company`, `website`, `business_status`, `category`, `monthly_orders`, `budget` and `timeline` as applicable. Values are exact input field keys returned by Meta. Missing properties are allowed apart from `name`.

After the manual migration and app release, configure the scheduler and enable `META_LEADS_ENABLED=true`. Verify the callback and subscribe to the Page as described in the webhook guide. Submit a controlled test lead through Meta Lead Ads Testing Tool. Confirm one client, verified field mapping, intact attribution and unauthorized access denial before any live lead intake.
