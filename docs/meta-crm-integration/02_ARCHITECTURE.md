# Architecture

```mermaid
flowchart LR
  M[Meta Instant Form] --> H[Signed Page webhook]
  H --> Q[Private durable queue]
  S[Owner-configured scheduler] --> W[Authenticated worker]
  Q --> W
  W --> G[Meta Graph API]
  W --> A[Private attribution]
  W --> C[Existing Clients workspace]
  P[Public website] --> B[Consent and URL gates]
  B --> E[Meta Pixel browser events]
  B --> T[Existing GTM / GA4]
```

The queue acknowledges only after a successful write. Atomic claim uses row locks and a fenced lease. The completion transaction creates the client and its attribution record together. The Graph API version comes from `META_GRAPH_API_VERSION`. Meta's Graph API documentation lists v27.0, and its lead retrieval docs show v27.0 requests. [Graph API](https://developers.facebook.com/docs/graph-api/) [Lead retrieval](https://developers.facebook.com/docs/marketing-api/guides/lead-ads/retrieving/v2.8/)
