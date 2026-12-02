# Backend and API audit

| Surface | Contract evidence | Main gap |
|---|---|---|
| LMS | `lms-api/index.ts:63–101,666–689,1440–1589,1698–1712` | Auth resolution, status envelope, page limits, rate limit and organization checks are explicit. Error propagation and retry vary across mutation branches. |
| Public readiness | `lms-public/index.ts:6–29`; backend contract test script | Readiness and liveness are distinct. Contract tests use fixture responses. |
| Calculator | `project-calculator/index.ts:120–176`; `project-calculator/admin.ts:30–79` | Public/admin actions and quote idempotency exist. Production timeout and duplicate-race behavior remain unverified. |
| AI/PDF | `ask-awexen/index.ts:147–166,198–242`; `extract-knowledge-pdf/index.ts` | AI has input-length and provider timeout handling. Authorized upload behavior and provider response limits require runtime checks. |
| Notification/push | `form-notify/index.ts:185–242`; `support-push/index.ts:57–92,117–138` | Internal request checks exist. Delivery, retries and stale-subscription handling need provider-backed fixtures. |
| Direct Data API | `lib/cms.ts:345–398`; `admin/crm/api.ts:4–38`; `lib/supportChat.ts:80–128` | Authorization depends on SQL policy and grants. Responses and failure states vary by feature. |
| Legacy API | `backend/awexen_api/urls.py:5–11`; `docs/openapi.yml` | Retained DRF routes include account, commerce, learner, admin and instructor operations. Current Edge contract parity remains unverified. |

Preserve request-ID correlation and normalize client-visible integration failures as part of AWX-005. Verify public SDK errors, rate limiting across instances, and role-scoped API/Storage responses before release.
