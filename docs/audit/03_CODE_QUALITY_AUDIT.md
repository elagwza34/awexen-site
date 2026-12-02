# Code quality audit

- `supabase/functions/lms-api/index.ts:799–1019,1205–1589` combines listing, workflow orchestration, access checks, projection, and routing. `applyOrdering` accepts an `any` query at line 682. This makes contract changes and branch review harder. Extract coherent workflows when fixing AWX-002 and AWX-005.
- `frontend/src/admin/crm/CrmWorkspace.tsx:69–93` contains long JSX expressions spanning event handling, display and mutation triggers. Preserve current behavior while moving changes near the workflows they affect.
- `createGoogleMeetMeeting` is an explicit placeholder in `supabase/functions/lms-api/index.ts:295–301`. Its visible provider entry is AWX-003.
- CMS content helpers validate localized strings and style tokens in the tested cases. The reorder function has a separate sort-direction defect (AWX-004).
- Frontend type-check and Edge type-check/lint results are in [testing](11_TESTING_REPORT.md). Automated dead-code, circular-import and complexity metrics were not run. Absence of findings for an individual file does not establish file-level review.
