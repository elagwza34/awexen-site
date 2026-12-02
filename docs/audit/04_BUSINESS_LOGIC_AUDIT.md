# Business logic audit

| Workflow | Code evidence | Outcome and limits |
|---|---|---|
| Booking, proof, approval and enrollment | `lms-api/index.ts:1440–1580`; `202608280002_lms_transactions.sql:736,809,863` | Transactional RPCs and row locks support transitions. Real payment/proof and entitlement journey remains unverified. |
| Course authoring and live lessons | `lms-api/index.ts:1129–1202,1286,1358–1375` | Clone can strand a partial draft (AWX-002). Google Meet and failure handling need correction (AWX-003, AWX-005). |
| Student progress | `202608280002_lms_transactions.sql:1020–1048` | Ownership-filtered row locks are visible. Eligibility policy, concurrent completion and event retries remain unverified at runtime. |
| CRM payments and invoices | `20261105185619_crm_workspace.sql:57–145` | Positive payments, same-client/deal foreign keys, invoice status and totals are DB-enforced in SQL. Invoice lines round to two decimals before tax. Payment writes lock a linked invoice and require issued status. |
| Calculator and quote persistence | `project-calculator/index.ts:81,143,176`; calculator engine and migration `202611260005` | Server calculation plus stored quote path. Pure tests cover discounts, minimums, taxes, visibility and integer arithmetic. Concurrent persistence remains unverified. |
| Offers | `202611260003_client_offer_pricing.sql:1–60`; `PublicOffer.tsx:12–24` | Public lookup, pricing validation and DTO construction exist. Pricing arithmetic passed helper tests. Published/withdrawn state on the deployed backend remains unverified. |
| Marketing intake and support | `Contact.tsx:89`, `Quote.tsx:334`, `Initiative.tsx:814`, `lib/supportChat.ts:80–128` | Submission routes connect to Data API or RPC. Duplicate policy, delivery, role visibility and retries need fixtures. |
| CMS and catalog | `lib/cms.ts:277–398`, `App.tsx:290–324` | Reads and mutations are connected in code. An adjacent reorder can jump positions (AWX-004). |

Refund authority, overpayment handling, duplicate sales payment policy, invoice numbering regulation, LMS cancellation exceptions, and retention periods were not inferred from the implementation alone.
