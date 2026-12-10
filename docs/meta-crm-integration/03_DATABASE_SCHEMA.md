# Database schema

Migration `supabase/migrations/202612100001_meta_lead_intake.sql` adds three private tables. `meta_lead_forms` stores exact form-key mappings. `meta_webhook_events` stores identifiers, bounded retry state and redacted failure reasons. `meta_lead_attribution` links imported clients to original Meta identifiers, submission time and mapped qualification fields. Queue and attribution data are separate from the client APIs.

The worker uses service-role-only RPCs `awexen_meta_enqueue(jsonb)`, `awexen_meta_claim()` and `awexen_meta_finish(text,uuid,jsonb,text,boolean)`. Migration does not rewrite existing client rows. Processed queue rows currently serve as replay guards and have no automated retention.
