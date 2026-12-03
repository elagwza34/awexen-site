# Production implementation report

**NO-GO.** Direct production implementation was authorized from checkpoint `b571fcd`. The required recoverable database and Storage backup gate failed. No migration, application deployment, Edge change, account change, object deletion, or ledger repair was executed.

## Production baseline

Supabase project `rlppzlcdkwrxsuekszcm`, AWEXEN Project in `eu-central-1`, was verified against the repository target. Read-only catalog queries found 70 public base tables, 88 public/private routines, 53 non-internal triggers, and 97 public/Storage policies. The active registry and delegated administration directory were absent. Auth sessions expose the four expected fields. Auth settings such as mail delivery and redirect options were not verified.

The baseline counted six Auth identities and six profiles, with one administrator, five viewers, and zero profiles with the owner role. It counted five clients, one CRM payment, one quotation, 13 portfolio projects, and five legacy course bookings. These are baseline counts for later comparisons. No customer records were selected or mutated. The absence of an owner profile must be reconciled with the release bootstrap before access checks become restrictive.

| Active Edge slug | Version |
| --- | ---: |
| project-calculator | 7 |
| extract-knowledge-pdf | 12 |
| lms-api | 13 |
| client-events | 3 |
| form-notify | 11 |
| ai-chat-test | 11 |
| support-push | 12 |
| ask-awexen | 25 |
| lms-public | 12 |

Production has neither employee-management nor the validated local dependency artifacts verified as deployed. Version inventory alone cannot prove the dependency versions embedded in active bundles.

## Backup and reconciliation gates

- `supabase backups list --project-ref rlppzlcdkwrxsuekszcm -o json` returned `backups: null`, empty physical backup data and `pitr_enabled: false`. There was no recoverable managed snapshot or PITR point available to verify through this interface.
- The production schema export attempt used `supabase db dump --project-ref rlppzlcdkwrxsuekszcm --schema public,private,storage --file <temporary-file>`. The CLI reached its dump phase and failed with `DockerRunError` because Docker and Podman were absent. No usable dump was produced. The previous disposable restore is evidence of procedure only.
- The LMS Storage inventory identified one course image and five payment proofs. Actual bytes were neither exported nor restored. No secure production Storage export credential or encrypted archive destination was available in the workspace.
- The production ledger remains at 12 rows against 71 repository migrations, with eight exact IDs and four alternate remote IDs. The read-only LMS preflight found 18 retirement relations, including shared-looking organization objects in the removal candidate list. PostgreSQL reported 129 normal dependency edges involving the retirement relations. This count includes dependencies among the candidates. The ordered drop must still be checked against external dependents and the catalog of a recovered copy.
- Reconciliation must preserve the five booking records and their proof references in a restricted archive, classify organization objects and dependencies, and establish owner bootstrap and compatible rollout order. Follow the [production runbook](11_PRODUCTION_RELEASE_RUNBOOK.md) for ledger evidence and recovery steps.

## Execution status and next action

No LMS database or Storage resources were removed. No RBAC objects, Edge functions, frontend or Django artifacts were deployed. No authenticated production test accounts or synthetic rows were created. Existing operations were left in place.

Provide an approved Linux runner with Docker and an encrypted backup destination. Make production dump and private Storage export credentials available through its secret store, or provide a verified complete database backup and the corresponding encrypted Storage export. Rehearse recovery on an isolated restore target and validate the reconciled migration sequence there. A separate Supabase staging project is not a prerequisite imposed by this report.

Verified production readiness remains **31/100**. Release decision remains **NO-GO** until backup recovery, reconciliation and owner bootstrap are verified.

## Backup and owner follow-up

- Native `pg_dump`, `pg_restore`, `pg_dumpall` and `psql` 17.11 were located. Production PostgreSQL reports 17.6. CLI-issued login parameters were available in process memory. Native `psql -X -w` with certificate verification and default read-only mode timed out before TLS on the direct IPv6 endpoint and both regional Session Pooler candidates on TCP 5432. No native dump was created. Docker is not needed for this path. A runner with TCP 5432 reachability to the exact project Session Pooler or direct endpoint is required.
- Both LMS buckets were downloaded over the authorized Storage CLI using `supabase storage cp -r`. One course image and five payment proofs were matched to their private manifest, checked against source sizes, and copied to a separate encrypted rehearsal directory. All six SHA-256 checksums matched after readback. The manifest preserves bucket names, object keys, content types, metadata, versions and checksums. Its SHA-256 is `3E4EF65D28C7BA2D8860D43A9F572D60843ECB2498C906302702724A2EADC51E`. All files are in an EFS-encrypted folder outside Git. Before destructive operations, escrow the EFS recovery certificate and private key or copy the package to an approved encrypted recovery destination and verify a readback there. Hosted Storage restoration was not executed.
- The user confirmed the only existing administrator, masked as `e***@g***` with Auth ID ending `08cd44a3`, as the legitimate owner. The live profile constraint permits the owner role. [The guarded bootstrap transaction](owner-bootstrap.sql) updates the existing active profile and Auth metadata atomically. It aborts if the target is no longer eligible or an owner already exists. It was not executed.
- A synthetic rehearsal on an isolated PostgreSQL clone denied the wrong UUID and promoted the eligible fixture. The original Auth identity and unrelated metadata survived, and exactly one owner existed after the transaction. Production sign-in and promotion remain pending.
- Fresh catalog inspection confirmed CMS sections, Support push configuration and Calculator draft already exist. The permission registry, central resolver and staff cutoff relation are absent. The four alternate version mappings in the historical matrix remain the starting point. The combined instructor/telemetry mapping requires further comparison because its full SQL fingerprint differed. Rehearse foundational RBAC migrations before the LMS retirement migration that references the registry. Use the recovered database to review every historical effect and prepare the minimum forward sequence. No migration was marked applied.
