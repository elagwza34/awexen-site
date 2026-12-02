# Frontend integration audit

| Flow | Trace | Verification depth |
|---|---|---|
| Public content | Router → content context/CMS helpers → Supabase tables → fallback/render | Browser rendering and helper behavior verified. Published DB data remains unverified. |
| Intake | Form state → direct insert → table and notification trigger → user feedback | Source connected. Reload, validation parity, delivery and retries unverified. |
| LMS booking and progress | Screens → `lib/lmsApi.ts:76` → authenticated Edge routes → transaction RPC → query state | Code and contract fixtures reviewed. No real identity or DB flow executed. |
| Course draft | Instructor/admin action → `cloneVersionAsDraft` → draft RPC and independent child writes → dashboard | Partial persistence defect verified in source (AWX-002). |
| Live lesson | Provider selection → lesson save → provider call and DB upsert → response | Google Meet automation broken in source. Zoom availability unverified (AWX-003, AWX-005). |
| CRM | Workspace → queries/saves → Data API and SQL constraints → query invalidation | Calculation helpers passed. Full load architecture confirmed. Editing and RLS remain unverified. |
| Offers | Slug → `PublicOffer.tsx:18` → published offer RPC → pricing display | Helper tests cover price/slug math and browser tests cover unavailable state. Publication verification pending. |
| Calculator | Wizard → `calculator/publicApi.ts` → Edge price/quote → SQL → output | Pricing and config projection tested. Quotation persistence and admin publish untouched. |
| Support | Chat → support token/RPC → conversation tables → browser poll | Static trace complete for sampled RPCs. Reconnect, presence, moderation and push unverified. |
| Telemetry | Client event → Edge validator → hourly aggregate RPC → admin view | Pure contract tests passed. Delivery and scheduled retention unverified. |

[Feature matrix](15_FEATURE_STATUS_MATRIX.md) records available verification. Button-by-button review was not completed for authenticated screens.
