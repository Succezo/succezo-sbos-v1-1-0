# Changelog

## 1.1.0

- Refreshed the stable dependency stack on Node.js 26.13.1 LTS.
- Migrated the server to Express 5 and updated request handling for its routing and query APIs.
- Added a release reference with locked versions, deployment guidance, verification and production acceptance requirements.

## Earlier changes

# Changelog: Unified AI Business OS

All notable changes to the SEST Unified Business Operating System are documented here.

---

## [2.6.0] - 2026-11-12 - Production-Grade Flawless Business OS Release

### Added
- **Offline & Unstable Network Architecture (`public/sw.js` & `src/utils/offlineCacheStrategy.ts`)**: Service worker pre-caching core shell and assets with stale-while-revalidate and cache-first strategies for Three.js 3D model geometries/textures; enhanced dual localStorage persistence (`maison_sest_offline_catalog_v2` and `maison_sest_offline_3d_state_v2`) for seamless offline storefront viewing and state recovery.
- **Customer 360 Voice Memo with Gemini AI Summarizer (`src/components/CrmPipelineManager.tsx` & `/api/crm/voice-memo/summarize`)**: Real-time microphone audio recording and speech dictation with automated Gemini `gemini-3.8-flash` structured summarization (sentiment, key takeaways, action items, lead score deltas) logged directly to client activity timeline.
- **Customer Support Desk Voice Dictation (`src/components/CustomerSupportDesk.tsx`)**: Web Speech API audio dictation engine for staff ticket replies and internal interaction notes with live visualizer pulse.
- **Storefront Low Stock Alerts & Dynamic Badges (`src/components/StorefrontSection.tsx`)**: Automated inventory alert banner and pulsating "Low Stock: Only X Left" badges for items with fewer than 5 units in reserve.
- **Shareable QR Code Generator (`src/components/StorefrontSection.tsx`)**: In-drawer scannable QR code generation via `qrcode.react` linking directly to product pages with single-click copying for physical boutique consultations.
- **Scroll Reveal Animations (`src/App.tsx`)**: Smooth intersection-observer based fade-in animations across sections powered by Framer Motion.
- **RbacPortalModal Customer Inquiries CSV Export (`src/components/RbacPortalModal.tsx`)**: Formatted RFC 4180 export with UTF-8 BOM encoding for Excel, Numbers, and Google Sheets compatibility.
- **Expanded Universal Command Center (`src/components/UnifiedCommandCenter.tsx`)**: 25 enterprise business module shortcuts and actions indexed with instant `Cmd+K` keyboard navigation.

### Enhanced
- Server permissions policy updated to `microphone=(self)` to support clean browser speech recognition and voice memo capturing.
- Mobile navigation expanded with 12 distinct operations suite engines.
- Zero TypeScript and linter errors across all components (`npm run build` and `tsc --noEmit` verified 100% clean).

---

## [2.5.0] - 2026-11-09 - Enterprise Indian Business OS Unified Release

### Added
- **Unified Command Center (`Cmd+K`)**: Global search palette indexing leads, customers, products, orders, invoices, appointments, tasks, and employees with instantaneous keyboard navigation.
- **Appointments & Service Booking Module (`AppointmentsBookingsModule.tsx`)**: Interactive service calendar, staff conflict prevention, booking duration slots, and automated reminder triggers.
- **HRMS & Indian Statutory Payroll Engine (`HrmsPayrollModule.tsx`)**: Comprehensive employee directory, attendance logger, and Indian statutory salary calculator (EPF 12%, ESI 0.75%/3.25%, Professional Tax, TDS) with printable pay slips.
- **Projects & Agile Task Tracker (`ProjectTaskTracker.tsx`)**: Kanban task columns (`Backlog`, `In Progress`, `Review`, `Done`), billable hourly rates in INR, and task assignees.
- **Customer Support Helpdesk (`CustomerSupportDesk.tsx`)**: Multi-channel ticket queue, SLA countdown timers, ticket chat history, and Gemini AI response copilot.
- **Centralized Integrations Hub (`IntegrationHub.tsx`)**: Real-time status console for WhatsApp Cloud, Razorpay, Cashfree, Blue Dart, Delhivery, Google Workspace, and biometric hardware.
- **Express Backend API Endpoints**:
  - `GET /api/search/global`: Multi-entity fast search.
  - `GET / POST / PATCH /api/appointments`: Service appointment CRUD.
  - `POST /api/hrms/payroll/calculate`: Indian statutory payroll computation engine.
  - `GET / POST / PATCH /api/tasks`: Agile task management & timesheet logging.
  - `GET / POST /api/support/tickets`: Support ticket queue and staff response routing.
- **Architecture Documentation Suite**: Added 20 comprehensive enterprise engineering and architectural specification artifacts.

### Enhanced
- Benchmark currency standardized to Indian Rupee (`₹` / `Rs. / INR`) with India-first numbering conventions (Lakhs and Crores).
- Unified RBAC switcher supporting seamless switching across Superadmin, Admin, Agency, Staff, and Client roles.
- POS Inventory Master enriched with multi-branch stock filtering and dual receipt formats (80mm Thermal vs A4 GST Tax Invoice).
