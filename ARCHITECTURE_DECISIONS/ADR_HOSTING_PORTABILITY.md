# ADR-HOSTING-001: Vendor-Neutral OCI & Hybrid Deployment Portability

- **Status**: Accepted & Implemented
- **Date**: 2026-11-14

## Decision

Package Succezo Business OS with zero proprietary cloud runtime lock-in:

1. **Multi-Stage Alpine OCI Container (`Dockerfile`)**: Builds static Vite client (`dist/`) and bundled Express ESM server (`dist-server/server.mjs` at `187.3kb`) on `node:20-alpine`, runs as non-root `appuser`, persists local WAL in `/app/.data`, exposes `3000`, and defines container `HEALTHCHECK` against `/api/health`.
2. **Full Self-Hosted Compose Stack (`docker-compose.yml`)**:
   - `business-os` (Node 20 Express + SPA on port `3000`)
   - `postgres` (`postgres:16-alpine` with persistent `succezo_pg_data` volume & `pg_isready` healthcheck)
   - `ollama` (optional profile `local-ai` with persistent model volume)
   - `caddy` (optional profile `tls-proxy` automatic HTTPS reverse proxy)
3. **Cloud & VPS Compatibility**: Supports Google Cloud Run, Render, Railway, AWS ECS, Linux VPS (`ecosystem.config.cjs` + Nginx), and Vercel static hosting (`vercel.json`). No cloud-specific metadata server API is required to boot.
