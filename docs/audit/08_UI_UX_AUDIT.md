# UI and UX audit

- Public route coverage includes home, agency and services, portfolio, PMS, lead capture, learning catalog, sign-in, chat, legal, missing-route and unavailable offer states. Browser assertions and exact counts are in [testing](11_TESTING_REPORT.md).
- `frontend/index.html:2` defaults to Arabic/RTL. The SEO/language suite tests switching to English, navigation and persisted document direction. `frontend/src/index.css:405,858` has reduced-motion rules. Responsive and assistive-technology coverage is narrower than desktop smoke coverage.
- `frontend/src/admin/crm/CrmEditor.tsx:87–104` uses a named native dialog and labeled fields. The shared custom confirmation gives focus to the affirmative action without enforcing modal tab boundaries or restoring opener focus (AWX-009).
- `frontend/src/pages/InstructorDashboard.tsx:378` exposes Google Meet even though the backend cannot provision it (AWX-003). The partial-save result also needs a visible status (AWX-005).
- `frontend/src/pages/ProjectCalculator.tsx:277–324` exposes retry, current-step semantics, labeled selection and disabled navigation. Live submission UI states remain unverified.

Authenticated dashboard layouts, all field errors, keyboard and screen reader flows, contrast, long bilingual copy, and real mobile-device compatibility remain open.

## Local screenshot evidence

- [Services, 390 × 844](evidence/services-mobile.png). The Arabic RTL page had no document-level horizontal overflow at the sampled viewport. The first-visit consent panel overlays content below the first calls to action.
- [Calculator unavailable state, 1280 × 900](evidence/calculator-unavailable.png). The backend-disabled state displays retry and quote-request actions. The page remained RTL with no document-level horizontal overflow.
