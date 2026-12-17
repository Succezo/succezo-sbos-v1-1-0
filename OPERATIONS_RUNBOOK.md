# Succezo Business OS — Operations, Backup & PWA Runbook

## 1. Health & Readiness Endpoints

- **Liveness (`GET /api/health`)**: Returns `{ ok: true, status: "healthy" }` for container/load-balancer probes (`Dockerfile` `HEALTHCHECK` & `docker-compose.yml`).
- **Readiness (`GET /api/ready`)**: Returns live `DB_PROVIDER` state, PostgreSQL connection probe (`postgresConnected`), WAL path, and AI Gateway readiness (`geminiConfigured`, `ollamaConfigured`, circuit breaker flags).

## 2. Backup & Restore Procedures

### PostgreSQL (`DB_PROVIDER=postgres | hybrid`)
```bash
# Logical consistent backup
docker exec succezo-postgres pg_dump -U "${SQL_USER:-succezo}" -Fc "${SQL_DB_NAME:-succezo_os}" > "backup_$(date +%Y%m%d_%H%M%S).dump"

# Restore to target database
docker exec -i succezo-postgres pg_restore -U "${SQL_USER:-succezo}" -d "${SQL_DB_NAME:-succezo_os}" --clean --if-exists < backup_file.dump
```

### Local WAL Store (`.data/succezo-store.json`)
- Written atomically via `.tmp` write + `fs.renameSync` rename in `server/persistence.ts`.
- Back up `/app/.data/succezo-store.json` (volume `succezo_wal_data` in Docker Compose) alongside `TOKEN_ENCRYPTION_KEY` (required to decrypt stored OAuth tokens).

## 3. Graceful Shutdown & Incident Triage

- `server.ts` handles `SIGTERM` and `SIGINT` by closing HTTP keep-alives and awaiting `persistence.shutdown()` (`pgPool.end()` + final WAL flush) before exiting cleanly.
- If Ollama or Gemini experiences transient outages, `server/aiGateway.ts` opens a 60-second circuit breaker after 3 errors and serves deterministic rule responses without blocking POS or billing routes.

## 4. PWA & Offline Outbox Operations

- `public/sw.js` and `src/utils/offlineOutbox.ts` queue POS/offline mutations client-side when network connectivity drops and replay idempotently on reconnect. Static `index.html` and hashed assets follow stale-while-revalidate / cache-first policies for core shell files without caching authenticated `/api/*` responses.
