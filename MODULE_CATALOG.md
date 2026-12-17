# Module Catalog: 25 Core Operations Modules

The SEST Unified Business Operating System is structured into 25 interconnected modules designed to operate independently or collaboratively.

---

### Module 01: Overview Executive Dashboard
- **File**: `src/components/AdminDrawer.tsx` & `src/components/BusinessInsightsDashboard.tsx`
- **Purpose**: Single-pane executive view displaying live Gross Merchandise Value (GMV), net profit margins, customer lifetime value, active dispatch count, and inventory health metrics.
- **Key Interconnections**: Pulls live data from E-Commerce, POS, Billing, Support, and Logistics.

### Module 02: Website & Landing Pages CMS
- **File**: `src/components/HeroSection.tsx`, `BentoCapabilities.tsx`, `TemplateSwitcher.tsx`
- **Purpose**: Multi-industry luxury template switcher (SaaS, Real Estate, Horology, Couture, Fine Art) with real-time text, color, typography, and section order editing.
- **Key Interconnections**: Submits leads directly to Module 05 (CRM 360) and displays products from Module 04.

### Module 03: E-Commerce & Digital Storefront
- **File**: `src/components/StorefrontSection.tsx`, `CartDrawer.tsx`
- **Purpose**: Client-facing boutique catalog supporting physical goods, private allocations, and digital downloads with real-time stock checks.
- **Key Interconnections**: Reduces stock in Module 11 (Inventory), creates order in Module 13, and sends confirmation via Module 08 (WhatsApp).

### Module 04: Products & Services Master Catalog
- **File**: `src/data/defaultProducts.ts`, `src/components/PosInventoryMaster.tsx`
- **Purpose**: Centralized SKU catalog managing item title, category, price in INR, HSN/SAC code, variants, and stock levels.
- **Key Interconnections**: Feeds E-Commerce, POS, Billing Invoicing, and Supplier Reordering.

### Module 05: Customers & 360° CRM
- **File**: `src/components/CrmPipelineManager.tsx`, `ClientPortalModal.tsx`
- **Purpose**: Complete relationship record for every customer: timeline of purchases, inquiries, WhatsApp chats, support tickets, and AI sentiment rating.
- **Key Interconnections**: Connects to Sales (Module 06), Billing (Module 15), and Support (Module 20).

### Module 06: Sales Pipeline & Opportunity Tracker
- **File**: `src/components/CrmPipelineManager.tsx`
- **Purpose**: Kanban board for sales deals (`Lead` -> `Discovery` -> `Proposal` -> `Negotiation` -> `Won`) with weighted probability forecasting.
- **Key Interconnections**: Converts won deals into invoices in Module 15 and schedules onboarding in Module 09.

### Module 07: Marketing & Drip Campaign Studio
- **File**: `src/components/MarketingAutomationSuite.tsx`
- **Purpose**: Multi-channel campaign creator (WhatsApp, SMS, Email) with dynamic stage-change drip triggers and luxury HTML templates.
- **Key Interconnections**: Triggers outbound messages via Module 08 and updates timeline in Module 05.

### Module 08: Communication Center (Omnichannel & WhatsApp)
- **File**: `src/components/WhatsAppConciergeModal.tsx`, `SocialMediaManager.tsx`
- **Purpose**: Unified communication hub handling WhatsApp Cloud API messaging, SMS dispatch, automated notifications, and social feeds.
- **Key Interconnections**: Dispatches alerts for Orders, Invoices, Delivery Tracking, and Appointments.

### Module 09: Appointments & Service Booking
- **File**: `src/components/AppointmentsBookingsModule.tsx`
- **Purpose**: Calendar-driven booking system for private salon visits, consultation calls, on-site service appointments, and technician allocation.
- **Key Interconnections**: Creates customer event in Module 05 and links with Google Workspace in Module 24.

### Module 10: Point of Sale (POS) & Counter Operations
- **File**: `src/components/PosInventoryMaster.tsx`
- **Purpose**: High-speed boutique checkout with barcode/QR scanning simulation, cash/card/UPI tender, split payments, and receipt generation.
- **Key Interconnections**: Decrements multi-location inventory (Module 11) and writes tax invoice (Module 15).

### Module 11: Inventory & Multi-Warehouse Management (WMS)
- **File**: `src/components/PosInventoryMaster.tsx`
- **Purpose**: Multi-location stock tracking (Mumbai Vault, Delhi Atelier, Bengaluru Hub, Geneva Vault), batch tracking, expiration dates with FEFO logic, and QR code generator.
- **Key Interconnections**: Feeds AI demand forecasting (Module 22) and triggers reorders in Module 12.

### Module 12: Procurement, Suppliers & Vendor Management
- **File**: `src/components/SupplierDirectory.tsx`
- **Purpose**: Vendor master directory, lead-time tracking, vendor fulfillment reliability scores, cost variance analysis, and purchase order drafting.
- **Key Interconnections**: Receives AI suggested POs from Module 22 and updates warehouse stock in Module 11 upon GRN receipt.

### Module 13: Orders, Fulfillment & Logistics
- **File**: `src/components/DispatchSlipModal.tsx`
- **Purpose**: Order processing workflow, packing slip generation, courier integration with Blue Dart & Delhivery, AWB tracking, and e-Way Bill triggers.
- **Key Interconnections**: Pushes tracking numbers to Customer Portal (Module 05) and WhatsApp (Module 08).

### Module 14: Payments & Financial Management
- **File**: `src/types.ts` (`PaymentGatewaysConfig`) & `server.ts`
- **Purpose**: Multi-gateway payment router supporting Razorpay, Cashfree, PayU, Dynamic UPI QR codes, wire escrow, and automated settlement logs.
- **Key Interconnections**: Updates invoice payment status in Module 15.

### Module 15: Billing, Invoicing & Quotations Studio
- **File**: `src/components/BillingInvoicingStudio.tsx`
- **Purpose**: India GST-compliant Tax Invoice, Proforma, and Quotation creator. Features HSN/SAC codes, CGST/SGST/IGST breakdown, thermal receipt mode, A4 luxury mode, and direct PDF/WhatsApp sharing.
- **Key Interconnections**: Generated automatically by POS (Module 10) or E-Commerce (Module 03).

### Module 16: Projects & Agile Task Management
- **File**: `src/components/ProjectTaskTracker.tsx`
- **Purpose**: Kanban board for operational tasks, internal projects, milestone deadlines, assignee tracking, and billable timesheets.
- **Key Interconnections**: Links tasks to Customer Accounts (Module 05) and Staff Attendance (Module 18).

### Module 17: Field Operations & Geofencing Radar
- **File**: `src/components/CrmGeofencingRadar.tsx`
- **Purpose**: Radar visualization tracking proximity of high-tier patrons and field technician dispatch locations with visit verification.
- **Key Interconnections**: Linked to Customer CRM (Module 05) and Appointments (Module 09).

### Module 18: HRMS & Indian Statutory Payroll
- **File**: `src/components/HrmsPayrollModule.tsx`
- **Purpose**: Employee directory, attendance logging, and Indian statutory payroll calculator incorporating Basic, HRA, EPF (12%), ESI (0.75%/3.25%), Professional Tax (PT), and TDS deductions with printable salary slips.
- **Key Interconnections**: Connects staff profiles to RBAC permissions in Module 25.

### Module 19: Document Vault & Legal Repository
- **File**: `src/components/ClientPortalModal.tsx`
- **Purpose**: Encrypted repository for business documents: GST registration certificates, PAN cards, customer bilateral NDAs, warranty deeds, and trade licenses.
- **Key Interconnections**: Linked to Customer 360 (Module 05) and Vendor Master (Module 12).

### Module 20: Customer Support Helpdesk & SLA Console
- **File**: `src/components/CustomerSupportDesk.tsx`
- **Purpose**: Ticketing console with ticket priority, SLA timers, customer conversation thread, internal notes, and AI response assistant.
- **Key Interconnections**: Logs ticket resolution into Customer Profile (Module 05) and triggers sentiment recalculation (Module 22).

### Module 21: Chatbot & Grounded Knowledgebase
- **File**: `src/components/AiConciergeModal.tsx` & `server.ts`
- **Purpose**: 24/7 AI conversational concierge grounded in official business facts, warranty terms, and locations. Provides instant answers to patrons and internal staff.
- **Key Interconnections**: Grounds knowledge from Module 19 and creates leads in Module 05.

### Module 22: AI Intelligence & Demand Forecasting Suite
- **File**: `server.ts` (`/api/gemini/*`, `/api/crm/client-sentiment`, `/api/inventory/ai-forecast`)
- **Purpose**: High-speed AI endpoints providing sales copy generation, personalized WhatsApp pitches, inventory stockout risk forecasting, and customer sentiment health scoring.
- **Key Interconnections**: Powers recommendations across Inventory, CRM, Marketing, and Support.

### Module 23: Business Analytics, D3 & Recharts Visualization
- **File**: `src/components/D3RevenueVelocityChart.tsx`, `RbacDataVisualizationPanel.tsx`
- **Purpose**: High-fidelity charts visualizing monthly revenue velocity, order growth curves, lead source distribution, cohort LTV, and courier volume allocation.
- **Key Interconnections**: Aggregates data from POS, E-Commerce, Logistics, and CRM.

### Module 24: Centralized Integrations Hub
- **File**: `src/components/IntegrationHub.tsx`
- **Purpose**: Centralized connectivity control board displaying status, API credentials, and webhook test tools for WhatsApp Cloud, Razorpay, Cashfree, Blue Dart, Google Workspace, and Biometric scanners.
- **Key Interconnections**: Orchestrates external connectivity for Modules 08, 13, 14, and 18.

### Module 25: Administration, RBAC & Multi-Branch Settings
- **File**: `src/components/RbacPortalModal.tsx`
- **Purpose**: 5-tier role-based access control (`Superadmin`, `Admin`, `Agency`, `Staff`, `Client`), tenant configuration, and multi-branch context selector (Mumbai, Delhi, Bengaluru, Geneva).
- **Key Interconnections**: Controls security and visibility for every module across the platform.
