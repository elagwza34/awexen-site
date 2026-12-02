# Architecture audit

| Layer | Observed boundary | Assessment |
|---|---|---|
| UI | `App.tsx:290–332`, admin tab registry in `pages/AdminDashboard.tsx:70–95` | Route-level separation and independent public/admin domains. Private tabs require role-aware integration testing. |
| Browser data | `lib/cms.ts`, `lib/lmsApi.ts`, `admin/crm/api.ts` | CMS and CRM use direct Data API operations. LMS applies an Edge boundary. Contract and error conventions vary. |
| Edge | `lms-api/index.ts:799,1205,1440,1712`; `project-calculator/index.ts` and `admin.ts` | LMS routing, provider orchestration, mutations and projections share one large file. Calculator separates pricing, HTTP and administration. |
| Database | `202608280002_lms_transactions.sql`, `202611270001_lms_atomic_instructor_assignment.sql` | Role checks and locks protect selected domain operations. Draft cloning crosses the transaction boundary (AWX-002). |
| Release | `.github/workflows/deploy.yml:57–58,206–231`; `docs/production-hardening/08_BACKEND_DEPLOYMENT.md:26–34` | Hostinger and Supabase release independently. Version polling detects misalignment after publication (AWX-008). |

The split supports growth with targeted work. Keep SQL responsible for critical invariants, use one atomic operation for multi-record writes, and isolate provider errors from content writes. Prisma or a second API layer is not required by the observed defects.

Retained Django models and migrations remain important to the bootstrap story. Runtime ownership for changed contracts should be explicit in each module. A whole-project import cycle scan and deployed capacity analysis remain open.
