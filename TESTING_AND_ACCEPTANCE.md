# Testing & Acceptance Criteria: Unified AI Business OS

---

## 1. Automated & Manual Test Suites

1. **SEO Regression Suite (`scripts/test-seo.ts`)**:
   - Validates 28 automated checks: Canonical HTTPS tags, OpenGraph meta, JSON-LD Schema.org, robots.txt, sitemap XML generator, security headers, clean URLs.
   - Target: 100% passing tests (28/28).

2. **TypeScript Compilation & Linting**:
   - `compile_applet`: Zero build errors.
   - `lint_applet` (`tsc --noEmit`): Zero type errors.

3. **REST API Contract Verification**:
   - Health checks, global search, appointment creation, payroll calculator, task status update, support ticketing, and AI endpoints return HTTP 200 with valid JSON.

---

## 2. Module Acceptance Matrix

| Module | Verification Step | Pass Criteria |
|--------|-------------------|---------------|
| **Command Center (Cmd+K)** | Press `Cmd+K` or click search bar | Modal opens in < 20ms; typing "alexander" reveals patron; clicking item navigates to record. |
| **Appointments & Bookings** | Select date, staff member, service duration | Booking appears on calendar; triggers reminder modal; status toggles between confirmed/completed. |
| **HRMS & Indian Payroll** | Input Basic (₹1,00,000), HRA (₹40,000) | Calculates EPF (12% = ₹12,000), ESI (exempt > ₹21k), PT (₹200), TDS; produces printable salary slip. |
| **Projects & Task Board** | Drag/move task from "Backlog" to "In Progress" | Task column updates immediately; logs billable hours in INR. |
| **Customer Support Desk** | Create ticket `TICK-1001` with "High" priority | Displays active SLA timer; AI draft button creates empathetic response draft. |
| **Centralized Integrations Hub**| Navigate to Integrations Hub | Displays real-time status badges for WhatsApp, Razorpay, Cashfree, Blue Dart, and Webhooks. |
| **Indian Billing Studio** | Create invoice for product with 18% GST | Displays CGST 9% + SGST 9% (or IGST 18%), HSN code, thermal print preview, and WhatsApp share button. |
