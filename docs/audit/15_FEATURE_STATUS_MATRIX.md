# Feature status matrix

Statuses describe the named feature slice. Runtime verification of public routes used a local backend-disabled build.

| Feature | Status | Evidence and remaining boundary |
|---|---|---|
| Static agency navigation and public fallback screens | Fully functional in tested fixture | Public route smoke suite. Dynamic sources are separate below. |
| Static terms/privacy and React handoff | Fully functional in tested fixture | Legal browser suite. |
| Public language switching and boot recovery | Fully functional in tested fixture | SEO/language and recovery browser suites when executed. |
| Portfolio, blog, jobs and dynamic CMS detail | Partially functional | Route and data readers exist. Live records and all edge cases unverified. |
| CMS adjacent reordering | Broken | Query selects farthest eligible row, AWX-004. |
| Contact, quote, initiative, jobs and newsletter submissions | Not verified | Connected source. Submissions, storage and delivery untested in isolation. |
| LMS signup, OTP, sign-in, reset and role routing | Not verified | Routes and Auth clients exist. No real session or SMTP test. |
| LMS checkout, proofs, enrollment, approvals and progress | Not verified | Edge and SQL paths exist. End-to-end DB/Storage outcomes unverified. |
| LMS clone version | Partially functional | Implemented with incomplete-draft risk on failure, AWX-002. |
| Google Meet auto-provisioning | Broken | Selectable provider backed by a stub, AWX-003. |
| Zoom live lessons | Partially functional | Provider code exists. Recovery and status defect, AWX-005. |
| Calculator pricing and public config projection | Fully functional in tested fixture | Vitest, Node and Deno cases cover defined helper scenarios. |
| Calculator lead/quote persistence and admin publish | Not verified | Web service, SQL routines and dashboard connected in source. |
| CRM calculations | Fully functional in tested fixture | Script assertions for stage labels, payment allocation and follow-up. |
| CRM workspace CRUD and finance | Not verified | Direct Data API and SQL relations documented. Interactive round trip untested. |
| Published offers | Partially functional | Price/slug tests and unavailable route; published-record access unverified. |
| AI assistant and PDF knowledge ingestion | Not verified | Provider, extraction and admin code present. No provider upload or real response. |
| Support inbox, presence and push | Not verified | Browser clients and RPCs traced. End-to-end delivery untested. |
| Telemetry contract | Fully functional in tested fixture | Closed-field and categorization checks. |
| Telemetry dashboard and scheduled retention | Not verified | Browser display, Edge and SQL exist. Current deployed pipeline untouched. |
| Legacy Django flows | Not verified | Retained entrypoints and tests. Runtime dependency missing locally. |
