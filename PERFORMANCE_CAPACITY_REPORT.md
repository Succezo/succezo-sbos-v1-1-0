# Performance, Resource Efficiency & Concurrency Benchmark Report

> The [1.1 release reference](RELEASE_REFERENCE.md) governs current stack versions, supported deployment and readiness.

## 1. Measured Runtime & Hardware Environment

Executed `npm run benchmark:load` (`tsx scripts/benchmark-load.ts`) against compiled production ESM server `dist-server/server.mjs` (`187.3kb`) on ephemeral port `3199` at `2026-11-14T06:47:05.439Z` (persisted artifact: `.data/benchmark-report.json`):

- **Node.js Runtime**: `v22.23.2`
- **Host Architecture**: `linux x64`
- **CPU / RAM**: `2 vCPU`, `4 GB RAM`

## 2. Progressive Concurrency Burst Results (Live Measured)

Mixed workload across `/api/health`, `/api/ready`, `/api/analytics/business-insights`, `/api/ai/gateway/status`, and `/api/capabilities`:

| Total Requests | Concurrency | Duration (ms) | Throughput (RPS) | p50 (ms) | p95 (ms) | p99 (ms) | Max (ms) | 5xx Error % | Process RSS / Heap MB |
|---:|---:|---:|---:|---:|---:|---:|---:|---:|---|
| 100 | 25 | 136.3 | 733.8 | 21.47 | 59.08 | 59.88 | 64.17 | 0.00% | 179.8 / 12.2 MB |
| 250 | 50 | 302.5 | 826.4 | 68.20 | 119.33 | 176.63 | 179.13 | 0.00% | 181.8 / 19.2 MB |
| 500 | 100 | 418.4 | 1,195.1 | 84.72 | 110.58 | 115.34 | 137.86 | 0.00% | 204.5 / 24.1 MB |
| 1,000 | 150 | 723.6 | 1,381.9 | 92.74 | 265.05 | 511.43 | 517.91 | 0.00% | 223.1 / 43.7 MB |
| 2,500 | 200 | 1,461.3 | 1,710.8 | 91.42 | 239.17 | 900.04 | 1,012.70 | 0.00% | 243.6 / 55.3 MB |
| 5,000 | 250 | 1,941.9 | 2,574.8 | 81.43 | 180.27 | 657.42 | 1,359.68 | 0.00% | 275.3 / 93.8 MB |

### Key Observations

- **Zero Server Failures (`0.00%` 5xx error rate)** across `9,350` cumulative burst requests up to `250` concurrent connections.
- **Active Protection Verified**: From step `250` upward, sliding-window rate limiting (`HTTP 429`) and unauthenticated RBAC guards (`HTTP 401` on `/api/analytics/business-insights` & `/api/capabilities`) enforced perimeter limits deterministically (`2,000` `HTTP 200`, `2,000` `HTTP 401`, `1,000` `HTTP 429` at the `5,000`-request burst).
- **Client Bundle Efficiency**: Opt-in `ThreeStage` Three.js showcase compiled to an isolated async chunk (`ThreeStage-DWlzDfEA.js`, `27.02 kB` raw / `8.04 kB` gzip) and is not loaded unless the optional luxury/3D pack is activated.
