# Performance and scalability audit

## Measured evidence

Independent Vite 7.3.8 production-mode build. Windows, Node 24.19.0, preinstalled dependencies, backend config disabled. One run measured 5.96 seconds in Vite and 7.082 seconds wall time. These values describe build time.

| Artifact | Raw | Gzip from Vite |
|---|---:|---:|
| Entire output | 2,467,713 bytes across 82 files | Not measured in aggregate |
| All JavaScript chunks | 1,540,205 bytes across 49 chunks | Not measured in aggregate |
| Entry JS | 144.96 kB | 48.57 kB |
| React vendor | 232.02 kB | 74.42 kB |
| Supabase vendor | 216.82 kB | 57.10 kB |
| Admin dashboard | 324.77 kB | 85.92 kB |
| Main CSS | 160.66 kB | 24.65 kB |

Files span several routes. Combined output does not equal initial route transfer. Playwright case durations include startup and assertions and are not page-speed benchmarks.

## Source evidence

- Vite manually splits vendor chunks and preloads the home chunk (`frontend/vite.config.ts:32–57,81–87`). Static legal pages and Apache cache directives are present.
- CRM fetches all pages across multiple tables before filtering and retains the full result (AWX-007). Invalidating the workspace query after changes can repeat those reads.
- LMS uses bounded pagination on list endpoints (`lms-api/index.ts:666–689,890,936`). Batch projection and provider latency need representative staging measurements.
- Support includes recurring browser polling (`AiChat.tsx:393`, `SupportInbox.tsx:245,312`). Its service cost under simultaneous conversations remains unmeasured.

Production startup, CWV, API percentiles, SQL plans, CPU, memory, cache hit rates, connection saturation and concurrency were not measured. Historical metrics in prior hardening docs were excluded from current benchmarks.
