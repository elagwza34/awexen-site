# Migration, deployment and rollback

The versioned migration is `supabase/migrations/202612020007_rbac_critical_boundaries.sql`. It replaces four existing authorization routines and the employee access RPC, removes broad profile write access, introduces an append-only employee access audit table and replaces the proof Storage SELECT policy. No existing profile or booking backfill is required. Deploying it assumes the CMS foundation and LMS Storage policy already exist and that each staff account has a correct profile row. Profile-backed evaluation can remove access if the profile and Auth metadata already disagree.

## Preflight and rollout

1. Resolve the existing migration baseline discrepancy in an approved isolated environment. Verify object definitions, ownership, grants, column-level privileges and all permissive policies. Capture pre-change definitions and privileges without exporting personal data or credentials.
2. Compare active CMS roles with legacy claims by counts and resolve discrepancies individually through reviewed changes. Test linked CMS/LMS identities and protect learner access explicitly.
3. Apply the migration in a representative staging database. Run `supabase/tests/rbac_critical_boundaries.sql`. Exercise employee and LMS contracts with synthetic actors and IDs, including same-organization reviewer, across-organization reviewer, learner owner, inactive employee, anonymous and authorized owner.
4. Release the scoped LMS Edge endpoint before the Storage policy change and proof-viewer bundle. Verify that staff can open valid proofs through the Edge endpoint and that existing learner upload/replacement remains available. Release the two profile-backed Edge checks after verifying profile mappings.
5. Require separate production approval and independent post-change authorization verification before closing any production finding.

## Rollback

A failed SQL transaction rolls back automatically. After a committed rollout, use a reviewed forward migration to restore only the specific compatible pieces needed. Keep the owner and tenant security boundaries in place during mitigation. A blanket replay of the legacy functions or policies would restore the vulnerabilities. If the LMS signer is unavailable, keep staff signing unavailable until the scoped endpoint is restored. Learner-owned Storage access remains available. Keep employee access audit rows for investigation. Roll back affected application versions only after checking that the rollback does not depend on the old broad Storage policy or on browser writes to roles. Re-run grants, scope and functional checks after any rollback.
