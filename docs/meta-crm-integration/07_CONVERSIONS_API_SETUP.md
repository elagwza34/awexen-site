# Meta Conversions API

## Website leads

Successful /contact and /quote submissions can create an outbox event from the accepted database insert. Both the Pixel and server use the submission UUID and the event name `Lead`. The site path is derived from the form type. The server only sends its fixed URL, normalized and SHA-256-hashed email and supported phone numbers, the HTTP user agent, and existing Meta cookies if present and valid. It does not infer an IP address or send form text. Public submissions still work without optional consent and do not enqueue a conversion.

Server tracking uses the existing site-wide marketing release and consent gate. The website CAPI flag in Meta Operations separately gates queue creation and delivery. The worker waits 15 seconds before the first attempt and verifies eligibility immediately before delivery. Consent withdrawal asks the server to cancel pending and dead events and erase their matching parameters. The browser retries unconfirmed requests while consent records are retained locally. A request already in flight to Meta or accepted by Meta cannot be recalled by cancelling the local job.

Matching data is erased after successful delivery, withdrawal, permanent payload rejection or expiry. The website retry window is 48 hours to remain inside Meta's browser/server deduplication period. Redacted website outbox metadata is retained for 30 days and pruned by the website worker.

## CRM feedback

The CRM feedback stream uses `InitialLead`, `QualifiedLead`, and `ConvertedLead`. These are stable CRM milestone labels. Qualification and won events come from database changes to the existing Clients and Deals stages. Won indicates a confirmed CRM stage, and the payload carries no revenue. Events require original Meta lead attribution and Owner-recorded eligibility for the client. Disabling that eligibility cancels unsent events. Positive changes made before CRM feedback was authorized are not replayed automatically.

Meta treats CRM delivery as a separate integration. Events Manager can create a CRM dataset or convert an existing dataset. Meta recommends a separate dataset to avoid overlapping data, and AWEXEN requires the corresponding ID and access token to be explicitly supplied. Use the CRM integration's configuration in Events Manager. [Meta CRM dataset setup](https://developers.facebook.com/documentation/ads-commerce/conversions-api/conversion-leads-integration/crm-integration/2-getting-started-with-integration)

Payloads use `action_source=system_generated`, CRM metadata and the exact original, unhashed Meta lead ID. Retries preserve the event ID and cease after seven days. The worker attempts to send earlier queued milestones for each client before later ones. An original initial event that is already outside the delivery window cannot be queued. [Meta CRM payload and verification](https://developers.facebook.com/documentation/ads-commerce/conversions-api/conversion-leads-integration/crm-integration/3-implementing-the-crm-integration)

## Owner configuration

1. Complete the ordered manual SQL rollout and deploy the `meta-conversions-api` Edge Function through the approved production workflow.
2. In Supabase Edge Function Secrets configure `META_GRAPH_API_VERSION=v27.0`, `META_PIXEL_ID=1493202736107478`, `META_CAPI_ACCESS_TOKEN`, and an independent random `META_CAPI_WORKER_TOKEN`. Set `META_CRM_DATASET_ID` and `META_CRM_CAPI_ACCESS_TOKEN` for CRM delivery. `META_CAPI_TEST_EVENT_CODE` and `META_CRM_TEST_EVENT_CODE` are optional dataset-specific Test Events codes.
3. In Supabase Vault save the same worker token under `awexen_meta_capi_worker_token`. If using Supabase Cron and pg_net, run `schedule-conversions.sql` manually. The worker receives only a POST and authenticates via its independent bearer secret.
4. Enable each independently verified stream in CRM Meta Operations. Confirm any CRM client's feedback eligibility separately before moving the lead through the test stages.
5. Submit a controlled consented website inquiry and verify that Events Manager deduplicates the browser and server Lead with one ID. Test rejected consent and withdrawal independently. Use a controlled Meta lead and verify the CRM payload and stage order in the CRM dataset. Remove the Test Events codes before normal operation.

Worker endpoints are `/functions/v1/meta-conversions-api/website` and `/functions/v1/meta-conversions-api/crm`. Delivery health and retryable failures are exposed through Owner operations. A configured health state indicates presence of the required settings. Only a successful send verifies Meta accepted the credential and payload. [Meta event deduplication](https://developers.facebook.com/documentation/ads-commerce/conversions-api/deduplicate-pixel-and-server-events)
