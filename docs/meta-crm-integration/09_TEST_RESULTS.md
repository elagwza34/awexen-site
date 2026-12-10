# Tests

Five local Deno tests passed for challenge verification, HMAC, allowlists, size limits, precision, persistence failure, mapping and Graph error classification. Deno type-check passed for the Edge Function.

Isolated PostgreSQL 17 passed the migration and integration SQL checks against the CRM bootstrap fixture with the production website column. Tests exercised role privileges, duplicate enqueue, backoff, fenced completion and exact-once client creation. The fixture is smaller than the production schema and this run does not attest production policies.

Live Meta, browser consent traffic and production rollout acceptance remain pending.

Frontend checks passed: 40 Vitest tests, CRM regression script, TypeScript, production build, and 46 Chromium regression tests against the local build with Supabase disabled. npm audit --omit=dev reported zero vulnerabilities. The repository has no standalone lint script.
