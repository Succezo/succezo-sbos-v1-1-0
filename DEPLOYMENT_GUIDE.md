# Deployment guide

> The [1.1 release reference](RELEASE_REFERENCE.md) governs current stack versions, supported deployment and readiness.

Use Node.js 26.13.1 LTS, or patched Node.js 24.22.3 or later, with the npm lockfile.

## Build

```sh
npm ci
npm run typecheck
npm run test:security
npm test
npm run test:architecture
npm run build
```

Copy `.env.example` to `.env`. Set `NODE_ENV=production`, `APP_URL` to the HTTPS origin, and a generated `TOKEN_ENCRYPTION_KEY` of at least 32 characters. Configure a dedicated Firebase project and authorized domains. Provision roles and `tenant_id` using trusted Firebase Admin tooling, then refresh sign-in tokens. Review and deploy Firestore rules in that project. Existing users with an email-based administrator override need a provisioned signed role or protected profile role.

Set `DB_PROVIDER=hybrid` and `SUCCEZO_WAL_PATH` to a persistent writable directory. Module writes use the local snapshot. Run one process and one replica per file. PostgreSQL connectivity is diagnostic and does not migrate these module writes. Unsupported provider selections produce a failed readiness response and HTTP 503 for module routes.

## Shared Node hosting

Register `app.cjs` as the Passenger startup file using a dedicated subdomain. Upload `app.cjs`, `dist/`, `dist-server/`, `package.json`, `package-lock.json` and `firebase-applet-config.json` outside the public document root. Run `npm ci --omit=dev` using the selected runtime and set environment variables in the hosting panel. The provider must support Node processes, HTTPS, outbound Firebase access, persistent writable storage and a one-process limit. A static or PHP-only plan needs a separate Node service with the API available on the application's origin.

## Cloud service

Build with `npm ci && npm run build` and start with `npm start`. Set `HOST=0.0.0.0`, use the platform's `PORT`, attach a persistent volume, and set one replica. Point the readiness check at `/api/ready`. Ephemeral filesystems require a durable persistence adapter before retaining business records.

## VPS

Use `docker compose up -d --build` or PM2 with `ecosystem.config.cjs`. The optional `tls-proxy` profile runs Caddy using `APP_DOMAIN`. The supplied configuration runs a single application process and binds Compose to loopback. Put a TLS proxy in front. Set `TRUSTED_PROXY_CIDRS` only to known proxy addresses and have the proxy replace forwarded headers. Preserve SSE streaming and configure proxy response timeouts for it.

The Docker image uses Node 26.13.1, installs production dependencies, and runs as a non-root user. Retain the existing `succezo_wal_data` named volume during upgrades.

## Release and recovery checks

Check liveness at `/api/health`, storage readiness at `/api/ready`, one denied cross-workspace request, and one authorized persisted workflow after a restart. Stop the application before making a consistent backup of the snapshot and its object directory. Encrypt backups and preserve the encryption key. Restore on a scratch volume with the matching application version, verify balances and record counts, then replace the live volume through a documented maintenance window.

Full production approval still requires the database migration, branch permissions, provider acceptance and recovery evidence recorded in `FINAL_PRODUCTION_READINESS_REPORT.md`.
