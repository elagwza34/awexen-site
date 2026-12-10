# Architecture

```mermaid
flowchart LR
  M[Meta Instant Form] --> H[Signed Page webhook]
  H --> Q[Private intake queue]
  B[Owner reconciliation request] --> S[Scheduled sync worker]
  S --> G[Graph API leads and Insights]
  S --> Q
  S --> I[Completed campaign spend snapshots]
  Q --> W[Scheduled lead worker]
  W --> G
  W --> C[Existing Clients and Deals]
  W --> A[Private lead attribution]
  C --> R[Scoped CRM and marketing reports]
  I --> R
  A --> R
  C --> N[Scoped sales notifications]
  A --> F[Owner-authorized CRM milestones]
  U[Successful consented website form] --> P[Meta Pixel]
  U --> O[Private conversion outbox]
  F --> O
  O --> D[Scheduled CAPI workers]
  D --> E[Meta website and CRM datasets]
```

The database is the source for accepted inquiries, lead attribution, qualification and won stages. Campaign spend only enters the report after a full snapshot finishes. Website Pixel and CAPI use the same event name and submission UUID. CRM milestones use only verified attributed records with explicit owner authorization. Worker leases are fenced so a stale attempt cannot complete a later attempt's job.
