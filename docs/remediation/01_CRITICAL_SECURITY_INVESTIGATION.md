# AWX-001 — Meeting-provider credential boundary

[Batch A implementation and verification](09_BATCH_A_VERIFICATION.md) supersedes the candidate SQL below. The investigation is retained as the pre-implementation baseline.

## Read-only production evidence

Catalog queries against the connected Awexen project checked relation and column metadata, effective privileges, RLS, view dependencies and routine references. Zero of the five named provider columns exist in `public.site_settings`. A catalog-wide name scan for Zoom, Meet and Calendar fields found no matching columns in the checked forms. `public.courses_livemeeting` is absent. The table has RLS enabled, with an unrestricted SELECT policy for `anon` and `authenticated` and a separate authenticated admin-management policy. Effective SELECT is true for both browser roles on the 22 existing settings columns. No registered dependent view or materialized view was found. The routine scan matched `private.lms_payment_phone`, whose checked-in implementation selects only WhatsApp. No routine explicitly referenced the provider fields in the scan. Static reference scans cannot exclude indirect dynamic SQL, external services or prior configurations.

The five columns are `zoom_api_key`, `zoom_api_secret`, `zoom_account_id`, `google_meet_credentials` and `google_calendar_api_key`. Their absence means the audited production relation cannot currently return these fields to anonymous or unauthorized authenticated users. No value, populated-row check, secret listing or live credential response was requested. LMS Edge v12 is active. Its full deployed source and response parity remain unverified.

## Repository paths and root cause

| Surface | Evidence | Proposed change |
|---|---|---|
| SQL baseline | `backend/sql/awexen_cms_schema.sql:433–435,502,520,527` grants browser-role table SELECT and admin management under RLS | Keep safe settings accessible. Ensure future credential fields cannot inherit browser privileges. |
| Pending migration | `supabase/migrations/202611120002_live_meetings_and_integrations.sql:3–8,10–43` adds all five fields and a live-meeting table | Replace the unsafe pending design after rehearsal and ledger review. Keep provider secrets outside exposed relations. |
| Admin settings | `frontend/src/admin/SettingsPanels.tsx:30–46,56–90,112–115` reads the whole row, loads all five into form state, and includes them in the upsert | Project specific safe fields and send only safe payload keys. Remove secret fields and corresponding defaults/types. Verify actual settings saves against the current 22-column shape. |
| Public branding | `frontend/src/context/ContentContext.tsx:56–61` explicitly reads branding and filters by id | Retain the existing branding projection and default fallback. |
| Provider clients | `supabase/functions/lms-api/index.ts:192–208,254–320` reads provider secrets from env first, then SQL settings. Calendar API key has no Edge consumer in the checked-in source | Delete DB fallback and wildcard settings load. Resolve Zoom and approved Google credentials only in managed Edge secrets. Keep SMTP compatibility review scoped to its own config. |
| Meeting responses | `lms-api/index.ts:187–190,336–340,633–638` passes an unsanitized meeting object into learner output. The pending migration's read policy includes published lessons and needs an effective grants review | Use explicit participant/admin DTOs. Keep host links server-side unless a documented host operation authorizes them. Verify enrollment and deny direct browser access to raw meeting rows. Track this under AWX-005. |

Provider errors at `lms-api/index.ts:264,281,321–323` currently include upstream bodies in error objects. Keep provider diagnostics redacted based on an allowlist of status and request IDs. Learner email may carry authorized meeting join details, never provider configuration or host URLs.

## Candidate SQL for a disposable rehearsal

The primary fix omits all sensitive columns from the pending schema. This defensive change hardens future browser reads and can be rehearsed separately. The explicit safe list mirrors the observed existing schema and supports the admin UI after its projection is fixed. Before adoption, verify inherited role grants and pre-existing column grants. This draft has not been executed.

```sql
begin;
revoke select, insert, update on table public.site_settings
  from public, anon, authenticated;
grant select (
  id, name, brand_ar, tagline, description, address, email, phones, hours,
  whatsapp, instagram, facebook, tiktok, primary_color, seo_title,
  seo_description, canonical_url, analytics_id, meta_pixel_id, google_tag_id,
  custom_head, updated_at
) on public.site_settings to anon, authenticated;
grant insert (
  id, name, brand_ar, tagline, description, address, email, phones, hours,
  whatsapp, instagram, facebook, tiktok, primary_color, seo_title,
  seo_description, canonical_url, analytics_id, meta_pixel_id, google_tag_id,
  custom_head
) on public.site_settings to authenticated;
grant update (
  name, brand_ar, tagline, description, address, email, phones, hours,
  whatsapp, instagram, facebook, tiktok, primary_color, seo_title,
  seo_description, canonical_url, analytics_id, meta_pixel_id, google_tag_id,
  custom_head
) on public.site_settings to authenticated;
commit;
```

Determine the exact UPSERT privilege requirement for id in fixture testing. If the client includes id in the update set, use a targeted settings update on the existing singleton or document a safe id grant under existing RLS. A variant with historical sensitive columns requires explicit column-level revokes and inherited-grant review before a cutover. The current production shape calls for no secret data cleanup.

## Metadata-only verification and decision

```sql
select a.attname, r.rolname,
       has_column_privilege(r.oid,c.oid,a.attnum,'SELECT') as readable,
       has_column_privilege(r.oid,c.oid,a.attnum,'UPDATE') as writable
from pg_class c join pg_attribute a on a.attrelid=c.oid
cross join pg_roles r
where c.oid='public.site_settings'::regclass
  and a.attnum>0 and not a.attisdropped
  and r.rolname in ('anon','authenticated','service_role')
  and a.attname in ('name','whatsapp','zoom_api_key','zoom_api_secret',
                    'zoom_account_id','google_meet_credentials','google_calendar_api_key')
order by 2,1;
select policyname, roles, cmd, qual='true' as unrestricted
from pg_policies where schemaname='public' and tablename='site_settings';
```

Require safe public reads, authorized settings saves, denied unauthorized writes, zero credential fields in public schema or returned DTOs, and passing server-side provisioning with synthetic secrets. Verify staging views and RPC projections against synthetic sentinels. Current evidence does not justify emergency rotation for this production table alone. Rotate if provider owners find prior population in a publicly readable environment, browser exposure, or unaccounted historical use. Coordinate replacement first and revoke old keys after successful authorized verification.

Stop on any role/DTO regression. Before commit, roll back the transaction. After commit, restore only a tested safe column allowlist or roll forward. Revert to a credential-safe client/Edge artifact and preserve the secret boundary. See [rollback](07_ROLLBACK_STRATEGY.md).
