# Awexen remediation implementation plan

Baseline: commit `8c88200`, branch `production-hardening-final`, evidence reviewed 2 December 2026. All 19 [audit reports](../audit/00_EXECUTIVE_SUMMARY.md) remain baseline evidence. Readiness remains 53/100 as an audit baseline. No issue is closed.

Production metadata shows zero of the five proposed meeting-provider columns and no live-meeting table. The source defect remains a deployment blocker. The ledger mismatch is confirmed. The dependency gate still reports three high entries in one chain. The package manifests, repository source, migrations and production configuration were untouched.

| Batch | Scope and dependency | Exit evidence |
|---|---|---|
| A — Credential boundary | AWX-001. Local code and disposable fixtures only. Remove browser provider credential fields and database fallbacks, and prepare a safe migration candidate after accounting for the ledger. | Branding and admin settings tests pass. Provider secrets stay server-side. Role and DTO fixtures deny sensitive access. |
| B — Dependency gate | AWX-006. Independent revision, after A evidence is accepted. | Clean install, audited lockfile, Vite and browser regression pass. |
| C — Migration reconciliation | AWX-010. Requires DB owner and isolated rehearsal. | Every catalog difference has a decision and an exact reviewed apply plan. |
| D — Functional fixes | AWX-002/003/004/005. Requires A and schema evidence from C. | Rollback and retries tested. Integrations gated on supported configuration. CMS helper scope adjudicated. |
| E — Operational and UX fixes | AWX-007/008/009. Use independent releases and verification records. | Pagination parity, fenced promotion and keyboard evidence pass. |
| F — Release readiness | Recover blocked suites, verify deployed metadata and rehearse restoration and release gates. | All required checks have current evidence and an owner signs off. |

- [x] Approve batch A implementation in the repository and disposable fixtures.
- [x] Implement and verify batch A locally and record fixture results.
- [ ] Review each batch independently. Obtain separate authorization before production DDL, secrets, provider operations, ledger work, or deployment.

[Security](01_CRITICAL_SECURITY_INVESTIGATION.md) · [Dependencies](02_DEPENDENCY_REMEDIATION.md) · [Migration reconciliation](03_MIGRATION_RECONCILIATION.md) · [Functional fixes](04_FUNCTIONAL_FIX_PLAN.md) · [Verification recovery](05_VERIFICATION_RECOVERY_PLAN.md) · [Regression tests](06_REGRESSION_TEST_PLAN.md) · [Rollback](07_ROLLBACK_STRATEGY.md) · [Tracker](08_REMEDIATION_TRACKER.csv)

[Batch A implementation and verification](09_BATCH_A_VERIFICATION.md)
