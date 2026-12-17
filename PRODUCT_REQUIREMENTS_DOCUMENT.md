# Product Requirements Document (PRD): Unified AI Business OS

**Product Name**: SEST Unified Business Operating System (Business OS)  
**Version**: 2.5 Enterprise India Edition  
**Owner**: Principal Architect & Product Engineering Team  
**Target Market**: Indian SMEs, High-Growth D2C, Luxury Retail Boutiques, Enterprise Field Services, Manufacturing & Tech Consultancies  
**Default Currency**: Indian Rupee (`₹` / `Rs. / INR`)  
**Timezone**: Asia/Kolkata (IST, UTC+5:30)

---

## 1. Problem Statement & Strategic Vision

Modern businesses in India struggle with disconnected software silos:
- Shopify or WooCommerce for online sales
- Tally, Zoho Books, or Busy for accounting & GST
- WhatsApp Web on staff personal devices without audit trails
- Excel sheets for inventory and multi-warehouse counts
- GreytHR or Zoho People for attendance and payroll
- Freshdesk or Zendesk for customer support
- Calendly or custom forms for appointments

This fragmentation causes lost sales leads, stockouts, uncollected receivables, delayed tax compliance, poor customer visibility, and chaotic operations.

**The Vision**: A unified, high-performance, responsive web application combining 25 mission-critical operational modules into one reactive, interconnected interface with embedded Gemini AI intelligence, role-based access control, and India-first statutory compliance.

---

## 2. User Personas & Permissions Hierarchy

### Persona 1: Enterprise Owner / Promotor (Superadmin)
- **Goal**: Full visibility into live revenue velocity, net margins, cash flow, multi-branch stock levels, and audit logs.
- **Needs**: Real-time executive dashboards, branch switching, tax compliance reports (GSTR-1/3B summary), approval rights on high-value discounts and purchase orders.

### Persona 2: Operations & Branch Manager (Admin)
- **Goal**: Flawless day-to-day operations across inventory, POS counters, dispatches, and staff attendance.
- **Needs**: Fast POS scanner, stock transfer requests, supplier purchase orders, low-stock alerts, courier AWB generation.

### Persona 3: Sales Executive & Concierge (Staff)
- **Goal**: Fast lead response, relationship nurturing, customer quotations, WhatsApp outreach, and appointment management.
- **Needs**: 360° customer timeline, AI-generated sales copy and pitches, 1-click WhatsApp quote dispatch, task list.

### Persona 4: Field Technician & Support Specialist (Field / Support)
- **Goal**: Timely service execution, ticket resolution, customer sign-off, and timesheet logging.
- **Needs**: Mobile-first appointment card, ticket queue with SLA indicators, GPS check-in, signature capture.

### Persona 5: External Customer / Patron (Client)
- **Goal**: Self-service tracking of past orders, warranty certificates, invoice downloads, and private booking scheduling.
- **Needs**: Secure, frictionless Client Portal with authentication, loyalty tiers, and WhatsApp notifications.

---

## 3. High-Priority Functional Requirements by Module

### FR-01: Unified Navigation & Command Palette (`Cmd+K`)
- **Requirement**: A modal command center accessible anywhere via `Cmd+K` / `Ctrl+K` or search button.
- **Capabilities**:
  - Global indexing of leads, customers, products, orders, invoices, appointments, tasks, and employees.
  - Quick action shortcuts: "New Invoice", "Book Appointment", "Scan Barcode", "Run AI Demand Forecast", "New Task".
  - Keyboard navigation (arrows + Enter) with instantaneous response (< 10ms).

### FR-02: Appointments & Service Booking Module
- **Requirement**: Complete service booking and resource allocation system.
- **Capabilities**:
  - Calendar view (Day, Week, Month) with time-slot intervals (30m, 60m, 90m).
  - Technician / Staff allocation with conflict prevention.
  - Status lifecycle: `Scheduled` -> `Confirmed` -> `In Progress` -> `Completed` -> `Cancelled`.
  - India-first automated WhatsApp and SMS appointment confirmation and reminder dispatch.

### FR-03: HRMS & Indian Statutory Payroll Engine
- **Requirement**: Full-stack employee directory and statutory salary calculator.
- **Capabilities**:
  - Employee Master: PAN, Aadhaar (masked), UAN, ESIC IP, Designation, Department, Base Salary.
  - Attendance Tracker: Monthly working days, leaves, biometric sync simulator.
  - Statutory Deductions:
    - Employee Provident Fund (EPF): 12% on Basic (capped as per statutory wage rules or actual).
    - Employee State Insurance (ESI): 0.75% Employee, 3.25% Employer (for gross <= ₹21,000).
    - Professional Tax (PT): State-specific monthly slab deduction (e.g., Maharashtra/Karnataka ₹200).
    - Tax Deducted at Source (TDS): Section 192 income tax deduction.
  - Downloadable & Printable Salary Slip with company letterhead formatting.

### FR-04: Projects & Task Management (Kanban & Timesheet)
- **Requirement**: Collaborative agile task tracker for client deliverables and internal milestones.
- **Capabilities**:
  - Drag-and-drop or 1-click status transitions: `Backlog` -> `In Progress` -> `In Review` -> `Done`.
  - Priority markers (`Urgent`, `High`, `Normal`, `Low`), due dates, and assignee linking.
  - Billable hours logger with rate per hour in INR for automated service invoicing.

### FR-05: Customer Support Helpdesk & SLA Tracker
- **Requirement**: Multi-channel support ticketing console.
- **Capabilities**:
  - Auto-generated ticket IDs (`TICK-1001`).
  - Priority-driven SLA countdown (Critical: 2h, High: 6h, Medium: 24h).
  - AI Response Copilot (Gemini 3.8 Flash) generating polite, helpful, brand-aligned answers.
  - Customer satisfaction (CSAT) rating capture upon ticket resolution.

### FR-06: Centralized Integrations Hub
- **Requirement**: Single-screen connectivity control center for external APIs.
- **Capabilities**:
  - Payment Gateways: Razorpay, Cashfree, PayU, UPI Intent.
  - Logistics & Courier: Blue Dart, Delhivery, DTDC, Shiprocket.
  - Messaging: WhatsApp Cloud API, SMS Gateway, SMTP.
  - Cloud Suites: Google Workspace (Drive, Calendar), Microsoft 365 (Outlook, OneDrive).
  - Webhooks: Inbound event listener configuration and outbound payload dispatch testing.

---

## 4. Non-Functional Requirements (NFR)

1. **Performance**: Initial page load < 1.5s; client route transitions < 50ms; Command Palette search indexing < 15ms.
2. **Security**: OWASP Top 10 compliance, strict security headers (no-sniff, frame-options, referrer-policy), sensitive credential masking, role-checked API endpoints.
3. **Availability & Resilience**: Offline-tolerant local cache for POS and inventory data; automatic reconnection to Firestore and Express backends.
4. **Accessibility & Design**: Zero-pill discipline, high-contrast dark/light luxury theme, accessible keyboard shortcuts, screen-reader friendly ARIA attributes.
5. **Mobile Responsiveness**: Complete touch support for smartphones, tablets, and POS handheld scanners.
