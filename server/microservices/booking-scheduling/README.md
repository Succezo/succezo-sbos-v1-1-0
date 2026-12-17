# Booking & Scheduling Microservice (`booking-scheduling`)

Owns **Blueprint Module #05 (`booking`)** cleanly separated from `operations-projects` and `hospitality`.

## Responsibilities
- Customizable branches/locations, bookable services (duration, fee, deposit %, virtual/in-person/hybrid mode), host rosters, working hours, buffer minutes, cancellation rules, and intake questions.
- Real-time conflict-checked slot availability calculator.
- Public landing-page reservation endpoint with atomic slot locking (`HTTP 409` on overlap) and `booking.reservation.confirmed` Event Bus handoff.
- Authenticated appointment management and two-way Google/Outlook calendar sync.

## API Contract (`/api/v1/booking/*`, `/api/v1/appointments/*`)
- `GET /booking/config` (Public) — Load booking widget & engine configuration.
- `PUT /booking/config` (Authenticated) — Save branches, services, hosts, schedule & intake questions.
- `POST /booking/config/reset` (Authenticated) — Restore default booking setup.
- `GET /booking/availability` (Public) — Compute live available slots for date/service/host.
- `POST /booking/public/reserve` (Public, rate-limited) — Reserve slot atomically & emit event.
- `GET/POST/PATCH/DELETE /appointments` (Authenticated) — Full appointment lifecycle.
- `GET/PUT /appointments/sync-config` & `POST /workspace/sync-calendar` (Authenticated).
