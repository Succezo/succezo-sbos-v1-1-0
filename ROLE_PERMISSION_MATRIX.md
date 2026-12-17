# Role-Based Access Control (RBAC) Permission Matrix

The application enforces a 5-tier hierarchical permission model across all 25 modules.

---

## 1. Role Definitions

1. **Superadmin (Owner / Promoter)**: Unrestricted access to financial reports, system configuration, staff salaries, API keys, branch management, and audit logs.
2. **Admin (General Manager / Branch Head)**: Operations management, inventory transfers, order fulfillment, staff rosters, and customer CRM.
3. **Agency (Marketing Partner)**: Access restricted to Campaign Studio, Social Media Calendar, Content CMS, and anonymized conversion analytics.
4. **Staff (Sales Concierge / Technician)**: Day-to-day operations: creating orders, POS counter checkout, viewing assigned leads, executing appointments, logging task timesheets, and answering support tickets.
5. **Client (External Patron)**: Self-service access to past orders, warranty vault, appointments, and support requests.

---

## 2. Granular Permission Grid

| Module Domain | Superadmin | Admin | Agency | Staff | Client |
|---------------|:----------:|:-----:|:------:|:-----:|:------:|
| **Executive Overview & P&L** | Full (Read/Write) | Read-Only | Denied | Denied | Denied |
| **Website CMS & Templates** | Full | Full | Full | Read-Only | Public View |
| **Storefront & Catalog** | Full | Full | Edit Copy | Read-Only | Read / Order |
| **POS Scanner & Counter** | Full | Full | Denied | Checkout | Denied |
| **Inventory & Warehouse** | Full | Full | Denied | View / Decrement | Denied |
| **Supplier POs & Analytics** | Full | Full | Denied | Denied | Denied |
| **Customer CRM 360** | Full | Full | Anonymized | Assigned Only | Own Profile |
| **Sales Pipeline & Deals** | Full | Full | View Leads | Assigned Only | Denied |
| **Campaigns & Drip Studio** | Full | Full | Full | View Only | Denied |
| **Appointments & Bookings** | Full | Full | Denied | Assigned Only | Book / View Own |
| **Billing & Invoicing Studio**| Full | Full | Denied | Create & Print | View Own |
| **Projects & Task Board** | Full | Full | Assigned | Assigned Only | Denied |
| **HRMS & Indian Payroll** | Full | View Roster | Denied | View Own Slip | Denied |
| **Customer Support Helpdesk**| Full | Full | Denied | Answer Tickets | Submit Ticket |
| **AI Demand Forecasting** | Full | Full | Denied | Denied | Denied |
| **Integrations & API Hub** | Full | View Status | Denied | Denied | Denied |
| **Audit Logs & Security** | Full | Read-Only | Denied | Denied | Denied |
