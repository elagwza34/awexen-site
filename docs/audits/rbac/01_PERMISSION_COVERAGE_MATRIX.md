# Dashboard permission coverage matrix

`O` owner, `A` admin, `E` editor, `H` HR, `S` support. All 26 rows are registered in `frontend/src/pages/AdminDashboard.tsx:70–95` and render at lines 344–403. All rows have fixed-role frontend access. **None exposes separately assignable per-employee, module, or action grants.** Action columns describe existing operations. An unlisted operation was not found in that panel. Backend and database columns identify boundaries, with layer differences and evidence gaps retained.

| Module (`?section=`) | Permission exists / fixed UI roles | Existing actions | Admin configurable per employee/action | Frontend enforcement | Backend enforcement | Database enforcement | Executed permission tests |
|---|---|---|---|---|---|---|---|
| `overview` | All dashboard roles | Aggregate views and navigation shortcuts | No | Destination is checked; widgets themselves are not role-filtered | Direct Data API count | Per-table SELECT RLS; denial can appear as zero | Routing helper only |
| `analytics` | O/A + verified UI | View report and date range | No | Extra role gate | Disconnected report loader | No report store queried | No live data test |
| `monitoring` | O/A | View and refresh aggregated diagnostics | No | Section gate | client-events GET checks Auth user app_metadata | Service-only aggregate SELECT; browser denied | No actor journey |
| `messages` | O/A/S | View, status update, delete | No | Inbox; delete restricted O/A UI | Direct updates; deletion RPC | Deployed SELECT O/A/S; no UPDATE policy observed; delete RPC | No actor journey |
| `support` | O/A/S | List, threads, reply, status, unread, presence, push configuration/subscription where enabled | No | Section and local controls | awexen_support_admin_* and push RPCs; Edge delivery | RPC agent checks; raw table policies differ from callable functions | No actor journey |
| `quotes` | O/A/S | View, update, archive/delete, print | No | Delete O/A UI; print inherits read | QuoteInbox direct data + delete RPC | SELECT/UPDATE policies and privileged delete; print local | No actor journey |
| `calculator` | O/A + claim gate | Overview; projects, sections, questions, options, quick prices, pricing, discounts, rules, templates, preview, settings, quotations, leads, analytics, audit, versions; save, publish, restore, lead status | No | Section role; subviews same role | project-calculator/admin.ts claim checks before service calls | Restricted calculator tables/RPCs in 202611260005; privilege evidence sampled | No role-specific runtime test |
| `offers` | O/A | Draft, edit, publish/unpublish, price, translation, delete and public link | No | Section gate | Direct Data API; public published DTO RPC | O/A ALL; public RPC separate | No actor journey |
| `initiative` | O/A/S | View PII, status update, delete | No | Inbox; delete O/A UI | Direct read/update + deletion RPC | Deployed SELECT/UPDATE; privileged delete | No actor journey |
| `newsletter` | O/A/E/S | Read email, status update, delete | No | Inbox role; delete O/A UI | Direct read/update + deletion RPC | Live SELECT O/A/E/S; UPDATE O/A/S; DELETE O/A and RPC | No actor journey |
| `clients` | O/A/S | Clients, contacts, pipeline, tasks, activity, intake, invoices/payments, reports, CSV and print | No | Finance mutations O/A, ordinary access can include financial reads | crm/api.ts direct Data API; local CSV/print | CRM individual table policies O/A/S; finance writes O/A; no per-employee export guard | No actor journey |
| `portfolio` | O/A/E | Project CRUD, bulk operations, publish/draft, media and category management | No | ResourceManager plus ManagedOptions | Direct Data API and Storage | Portfolio/category grants and RLS; review Storage separately | No actor journey |
| `blog` | O/A/E | Posts CRUD, bulk operations and publish/draft | No | ResourceManager | Direct Data API | O/A/E ALL; public published read | No actor journey |
| `trusted_logos` | O/A/E | Logo CRUD, sorting and media | No | ResourceManager | Direct Data API and Storage | O/A/E ALL; public read; upload policies separate | No actor journey |
| `jobs` | O/A/H | Job CRUD, bulk operations and publish/draft | No | ResourceManager | Direct Data API | O/A/H ALL; public published read | No actor journey |
| `applications` | O/A/H | Application PII and CV links, status, delete | No | Inbox; delete O/A | Direct Data API plus deletion RPC | O/A/H SELECT/UPDATE; delete RPC | No actor journey |
| `courses` | O/A/E | Catalog view, instructor assignments, batch student enrollment | No | CourseAssignments role + LMS data | lms-api admin course/instructor and enrollment endpoints | Org checks and service RPCs; public catalog sync view differs | No actor journey |
| `lms` | O/A/E | Courses, draft versions, modules, lessons, cohorts, enrollments, rules, thumbnails, publish/restore/archive/clone | No | LmsManager with fixed authoring gates | lms-api admin routes and course/version access checks | Active membership RPCs, service-role writes and selected RLS; operation-specific | No actor journey |
| `approvals` | O/A/E | View course requests, approve/publish, reject | No | LmsApprovals fixed role checks | lms-api version actions | LMS transaction RPC checks org and state | No actor journey |
| `enrollments` | O/A/E/S | Payment bookings, list/detail, signed proof, approve/reject | No | Role and proof viewer | Admin booking and payment-proof endpoints | Booking updates scoped; proof signing uses service role with source-level org gap | No actor journey |
| `ai` | O/A | Read/save model settings, test provider | No | Fixed section role | AI settings RPCs use JWT; AI test Edge checks active profile | Raw table service-only in migration; RPC separate | No actor journey |
| `knowledge` | O/A/E | Knowledge CRUD, PDF upload, extract and signed links | No | KnowledgeManager + ResourceManager | Data API, Storage and extract-knowledge-pdf active profile guard | O/A/E writes; deployed Storage policies require separate actor verification | No actor journey |
| `inquiries` | O/A/E/S | Read PII/questions, update status, delete | No | Inbox; delete O/A | Data API + deletion RPC | Deployed SELECT/UPDATE O/A/E/S; deletion RPC | No actor journey |
| `pricing` | O/A | View and update installment settings | No | Fixed section role | Direct Data API | Public SELECT and O/A management | No actor journey |
| `users` | O/A | List existing profiles; assign role and toggle profile active | No | UsersPanel shared role list; no target hierarchy | set_awexen_user_access plus direct profiles RLS | Deployed fingerprints and grants verified; hierarchy/revocation gaps | 11 routing assertions only |
| `settings` | O/A | View/save branding, contact, SEO and tracking fields | No | SiteSettingsPanel fixed section role | Direct Data API | Current production table-wide SELECT and O/A management; local Batch A separate | No actor journey |

## Adjacent entry points

| Route or surface | Scope and verification |
|---|---|
| `/awexen` | `App.tsx:82–193,321` verifies the session, resolves a dashboard role and requires a browser-local unlock. The active section is selected with a validated query key. The unlock is UI state. |
| `/admin`, `/admin/*` | `App.tsx:249–251,329–330` redirect to the dashboard and carry the query/hash. No separate policies. |
| `/login`, `/learn/login`, `/reset-password` | Auth entry/recovery and redirect. These are adjacent to RBAC, not staff administration. |
| `/instructor` and admin/instructor API routes | Separate instructor role and org/course access checks. Includes draft authoring and review submission. No general employee permission composition. |
| `/learn`, lesson routes and `/checkout/:slug` | Learner/checkout paths use active identity and enrollment/booking entitlements. Adjacent protected data, distinct from employee permissions. |
| `/export` | Public route exporting bundled/default site content and checking public readiness. Source did not show a privileged employee/CRM database export. `ExportData.tsx:54–112`. |
| CMS visual preview and content backend | `CmsContext.tsx:139–205`, `lib/cms.ts:277–398`, and `202610030001_cms_sections.sql`. Preview messages and content reads have their own boundary. Database edits use fixed-role policies. |
| External/provider functions | `form-notify` and `support-push` use internal request controls and do not share a configurable employee permission list. `ask-awexen`, `lms-public`, telemetry ingestion and the public calculator have separate public contracts. |
| Django retained API | `backend/apps/accounts/urls.py:6` exposes current user, and `backend/awexen_api/urls.py:5–11` mounts legacy domain routes. Django tables appearing in production do not demonstrate an active staff permission management API. |

