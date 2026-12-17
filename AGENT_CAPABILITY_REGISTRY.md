# Agent Capability Registry & Risk Governance

Source of truth: `server/capabilities.ts` (discoverable at runtime via `GET /api/capabilities`).

## Risk Tiers & Execution Rules

1. **`tier_1_read_only`**: Non-mutating reads and validations. Permitted for AI without human confirmation.
2. **`tier_2_low_risk_reversible`**: Scoped CRM/task/support updates. Logged with tenant ID and actor identity.
3. **`tier_3_business_impacting`**: Inventory reservation, checkout totals, and slot-locked bookings. **Blocks `actorType: 'ai'` with `HTTP 409` unless `humanConfirmed: true`.** Supports 24h idempotency keys.
4. **`tier_4_high_impact_approval`**: Journal reversals, payment gateway initiation, statutory payroll calculation, and outbound bulk broadcasts. Restricted to `admin`/`superadmin` (plus client payment init) and strictly enforces AI human-confirmation + audit trail.

## Registered Capabilities

| Capability ID | Domain | Risk Tier | AI Confirmation Required | Idempotent |
|---|---|---|---|---|
| `platform.health.inspect` | Platform | `tier_1_read_only` | No | Yes |
| `crm.customer.read` | CRM 360 | `tier_1_read_only` | No | Yes |
| `crm.customer.upsert` | CRM 360 | `tier_2_low_risk_reversible` | No | Yes |
| `crm.timeline.append` | CRM 360 | `tier_2_low_risk_reversible` | No | No |
| `sales.order.checkout` | Commerce & POS | `tier_3_business_impacting` | **Yes (`409` without confirm)** | Yes |
| `finance.journal.validate` | Accounting & GST | `tier_1_read_only` | No | Yes |
| `finance.journal.reverse` | Accounting & GST | `tier_4_high_impact_approval` | **Yes (`409` without confirm)** | Yes |
| `finance.payment.initiate` | Billing & Payments | `tier_4_high_impact_approval` | **Yes (`409` without confirm)** | Yes |
| `appointments.slot.book` | Appointments | `tier_3_business_impacting` | **Yes (`409` without confirm)** | Yes |
| `tasks.workitem.manage` | Projects & Tasks | `tier_2_low_risk_reversible` | No | No |
| `support.ticket.manage` | Customer Support | `tier_2_low_risk_reversible` | No | No |
| `hrms.payroll.calculate` | HRMS & Payroll | `tier_4_high_impact_approval` | **Yes (`409` without confirm)** | Yes |
| `comms.campaign.dispatch` | Growth & Omnichannel | `tier_4_high_impact_approval` | **Yes (`409` without confirm)** | Yes |
| `ai.copilot.assist` | Hybrid AI Gateway | `tier_1_read_only` | No | No |
