# November 26 release assessment

> The [1.1 release reference](RELEASE_REFERENCE.md) governs current stack versions, supported deployment and readiness.

The replacement codebase is packaged for a controlled pilot. Server business writes still use a single process and a local JSON store. Production release approval remains open.

| Area | Changes in this release | Remaining acceptance work |
| --- | --- | --- |
| Workspace access and platform | Signed tenant claims, stricter sensitive route permissions, service token audience and scope checks, and removal of email based administrator grants | Branch membership, per record authorization, live Firebase and Firestore rules validation |
| POS, inventory, procurement and finance | Workspace catalog isolation, atomic stock and ledger writes, partial goods receipts with duplicate checks, and server confirmed expense reviews | SQL-backed transactions and inventory costing, reconciliation across modules, finance acceptance with real fixtures |
| Commerce and payments | Catalog validation for public checkout, removal of client supplied discounts, and authenticated webhook replay detection | Complete stock reservations, payment and refund reconciliation, provider sandbox acceptance |
| CRM, projects, support, content and industry modules | Shared security and persistence changes apply through the gateway. Heavy workspace views load on demand. | Authenticated browser coverage for each module, role and business workflow |
| Offline and operations | Queues and snapshots are owner scoped. Replay preserves order per document. Readiness checks the supported persistence mode and writable storage. | Cross device conflict resolution, recovery drills, durable event delivery and capacity testing |
| Deployment | Node 26 LTS, npm lockfile, compiled startup, CI, Docker Compose, Caddy and PM2 configuration | Verify actual hosting target, TLS, persistent volumes, deployment and rollback |

Use DEPLOYMENT_GUIDE.md for setup. PostgreSQL and Firestore server provider selections remain unsupported for module writes. Existing records in the formerly shared catalog require attribution before loading them into separate workspaces. Older browser queues and snapshots lack account ownership and need manual recovery where required.
