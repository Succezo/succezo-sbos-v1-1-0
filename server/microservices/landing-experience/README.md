# Landing Experience Microservice (`landing-experience`)

Owns **Blueprint Modules #20 (`landing-cms`), #19 (`cms`), and #21 (`customization`)**.

## Responsibilities
- Persisted tenant landing page customization (brand identity, theme tokens, announcement bar, SEO metadata, navigation/footer links, hero overrides, and ordered per-block section configuration).
- Versioned landing page publishing and instant rollback (`landingVersions`).
- Public UTM-attributed lead capture routed to CRM via `CrossModuleEventBus` (`landing-cms.lead.captured`).

## API Contract (`/api/v1/landing/*`)
- `GET /landing/config` (Public) — Load active tenant landing configuration.
- `PUT /landing/config` (Authenticated) — Save & validate landing customization.
- `POST /landing/config/reset` (Authenticated) — Reset to SZ Glassed defaults.
- `GET /landing/versions` (Authenticated) — List published snapshots.
- `POST /landing/versions/publish` (Authenticated) — Publish immutable snapshot.
- `POST /landing/versions/:versionId/restore` (Authenticated) — Roll back to snapshot.
- `POST /landing/lead-capture` (Public, rate-limited) — Submit conversion lead to CRM.
