# Regression test plan

Use existing runners and pure/synthetic fixtures. Start each changed behavior with a failing assertion when appropriate. Preserve pre-existing passing behavior across the affected module.

| Case | Scope | Acceptance |
|---|---|---|
| SEC-01 | AWX-001 site settings | Safe branding reads as anon and auth. Allowed admin writes work. Unauthorized writes fail. Secret columns do not appear. |
| SEC-02 | AWX-001 and AWX-005 RPC, Edge and DTO | Learner, cross-org and authorized instructor responses follow existing access rules. Learners never receive host links. Provider config never enters an API body. |
| SEC-03 | AWX-001 provider startup | Synthetic env settings configure allowed provider paths. Missing config is explicit and non-sensitive. Former DB fallback fields and upstream failure details are not used. |
| DEP-01 | AWX-006 package gate | Clean Node 22 install, tree inspection, full audit, Vite production build, units and 3 browsers pass. Supported Wrangler preview starts and generic WebSocket regression passes. |
| SQL-01 | AWX-010 fresh and existing state | Clean disposable bootstrap and upgrade agree on required final metadata. A missing or extra migration causes plan verifier failure. |
| LMS-01 | AWX-002 clone | Empty and populated versions copy fully. Forced late failure rolls back. Same request retries singly. Different org and ambiguous draft cases follow policy. |
| CMS-01 | AWX-004 | If supported, adjacent moves with tie and stale/concurrent inputs preserve sibling order and page isolation. Existing numeric editor still works. |
| MEET-01 | AWX-003 and AWX-005 | Unsupported option unavailable. Authorized fixture provider transitions pending to ready once. Date validation, ambiguous timeout, failed persistence and retry preserve last known links. |
| CRM-01 | AWX-007 | 499/500/501 rows and higher synthetic volume preserve financial totals, filtered counts and stable ordering. Browser transfer bounded. |
| REL-01 | AWX-008 | Failing release gate cannot publish. Passing artifact yields expected version and smoke checks. Rollback has matching frontend/Edge contracts. |
| UI-01 | AWX-009 | Dialog focuses safe default, wraps forward/backward Tab, cancels with Escape and restores focus. Confirm resolves once. |

Run the baseline commands from the [audit testing report](../audit/11_TESTING_REPORT.md) where relevant. Add authorization fixture SQL and integration tests only after approval. No planned test in this document has been run against a remediation change.
