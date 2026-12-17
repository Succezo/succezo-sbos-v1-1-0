# Target Architecture: Unified AI Business Operating System

**Architecture Style**: Modular Reactive Monolith with Server-Side Express Gateway & Micro-Services Readiness  
**Target Environment**: Node.js 20+ / Express + Vite React 19 + TypeScript + Google Cloud Run  
**Database Tier**: Firebase Firestore NoSQL Document Engine with optional Cloud SQL (PostgreSQL) bridge  
**AI Tier**: Google GenAI SDK (`@google/genai` v0.1.1) running Gemini 3.8 Flash & Gemini 2.5 Flash

---

## 1. High-Level Architectural Diagram

```
+----------------------------------------------------------------------------------------------------+
|                                    CLIENT TIER (React 19 SPA)                                      |
|                                                                                                    |
|  [ Unified Command Center (Cmd+K) ]      [ Global Nav & Module Switcher ]    [ 3D Three.js Stage ] |
|                                                                                                    |
|  +---------------------------+  +---------------------------+  +--------------------------------+  |
|  | Commerce & Operations     |  | CRM, Sales & Marketing    |  | People, Projects & Support     |  |
|  | - Storefront & Bag        |  | - 360 Customer Records    |  | - Appointments & Calendar      |  |
|  | - POS Scanner & Inventory |  | - Lead Scoring & Drips    |  | - HRMS & Indian Payroll        |  |
|  | - Invoicing & GST Studio  |  | - WhatsApp & Omnichannel  |  | - Kanban Tasks & Timesheets    |  |
|  | - Supplier & Purchasing   |  | - D3/Recharts Analytics   |  | - Support Helpdesk & SLA       |  |
|  +---------------------------+  +---------------------------+  +--------------------------------+  |
|                                                                                                    |
|            [ Client-Side State: React Context + LocalStorage Offline Sync + Firestore SDK ]        |
+--------------------------------------------------+-------------------------------------------------+
                                                   | REST / JSON (Express Proxy)
                                                   v
+----------------------------------------------------------------------------------------------------+
|                                    BACKEND SERVER TIER (Node/Express)                              |
|                                                                                                    |
|  [ Security & SEO Middleware ]  -->  [ Rate Limiter & Helmet ]  -->  [ RBAC Authorization Guard ]  |
|                                                                                                    |
|  +---------------------+  +---------------------+  +---------------------+  +--------------------+ |
|  | Business APIs       |  | AI Intelligence     |  | Localization Engine |  | Integration Hub    | |
|  | - /api/appointments |  | - Gemini Chat 3.8   |  | - Indian GSTIN/HSN  |  | - WhatsApp Cloud   | |
|  | - /api/hrms/payroll |  | - Demand Forecast   |  | - EPF/ESI/PT Slabs  |  | - Razorpay / UPI   | |
|  | - /api/tasks        |  | - Client Sentiment  |  | - Blue Dart AWB     |  | - Google Workspace | |
|  | - /api/support      |  | - Copywriting Studio|  | - E-Way Bill Hooks  |  | - Biometric Sync   | |
|  +---------------------+  +---------------------+  +---------------------+  +--------------------+ |
+--------------------------------------------------+-------------------------------------------------+
                                                   |
                   +-------------------------------+-------------------------------+
                   v                                                               v
+--------------------------------------+                       +-------------------------------------+
|        DATA & PERSISTENCE TIER       |                       |           EXTERNAL SERVICES         |
|  - Google Cloud Firestore (Live sync)|                       |  - Google Gemini AI API             |
|  - Offline IndexedDB / LocalStorage  |                       |  - Razorpay / Cashfree Payments     |
|  - Cloud Storage for PDF & Invoices  |                       |  - Blue Dart / Delhivery Logistics  |
+--------------------------------------+                       +-------------------------------------+
```

---

## 2. Key Architectural Tenets

1. **Clean Separation of Concerns**: UI components remain pure and presentational; business logic, tax calculations, and external API requests are encapsulated in reusable utility modules and backend endpoints.
2. **Unified Data Ingestion**: All transactional events (e.g. POS sale, online order, appointment booking, support ticket created) publish into a shared customer timeline event stream, providing an authentic 360° view of customer activity.
3. **Graceful Degradation & Offline Tolerance**: The POS, inventory scanner, and task manager function offline via cached state. Upon network reconnection, updates sync to Firestore and trigger background webhook notifications.
4. **Zero-AI-Slop & Deterministic Fallbacks**: AI capabilities (demand forecasting, sentiment scoring, copy generation) are grounded in verified business documents. If the Gemini API experiences network timeouts, deterministic heuristic models immediately provide accurate fallbacks so operations never halt.
5. **Multi-Tenancy & Multi-Branch Architecture**: Every database document carries a `tenantId` (business organization) and optional `branchId` (e.g. `mumbai-bkc`, `delhi-cp`, `geneva-salon`, `bengaluru-tech`), enabling instant multi-location filtering with zero data leakage.
