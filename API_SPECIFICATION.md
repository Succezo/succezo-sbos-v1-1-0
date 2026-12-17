# API Specification: Unified AI Business OS

All API routes run over HTTPS/HTTP via the Express gateway (`server.ts`). JSON is the default payload format.

---

## 1. Unified Search & Command Center

### `GET /api/search/global?q={query}`
Performs high-speed sub-15ms multi-entity search across customers, products, orders, invoices, appointments, tasks, and employees.

**Response**:
```json
{
  "query": "alexander",
  "totalResults": 3,
  "results": [
    {
      "category": "Customers",
      "id": "cust-alexander-01",
      "title": "Lord Alexander Wright",
      "subtitle": "VIP Patron - alexander@wright-holdings.ch",
      "route": "crm",
      "action": "open_profile"
    },
    {
      "category": "Appointments",
      "id": "apt-2026-001",
      "title": "Private Vault Horology Inspection",
      "subtitle": "2026-11-15 14:30 - Mumbai BKC",
      "route": "appointments",
      "action": "view_appointment"
    }
  ]
}
```

---

## 2. Appointments & Service Booking

### `GET /api/appointments`
Returns all scheduled appointments filtered by branch, date range, or staff ID.

### `POST /api/appointments`
Creates a new appointment booking.
**Payload**:
```json
{
  "customerId": "cust-alexander-01",
  "customerName": "Lord Alexander Wright",
  "customerPhone": "+91 98200 44000",
  "customerEmail": "alexander@wright-holdings.ch",
  "serviceTitle": "Private Salon Viewing",
  "serviceDurationMinutes": 60,
  "appointmentDate": "2026-11-20",
  "appointmentTime": "16:00",
  "branchId": "mumbai-bkc",
  "assignedStaffId": "emp-002",
  "assignedStaffName": "Vikram Seth",
  "notes": "Interested in Skeletal Monobloc Titanium"
}
```

### `PATCH /api/appointments/:id`
Updates status (`confirmed`, `in_progress`, `completed`, `cancelled`).

---

## 3. HRMS & Indian Statutory Payroll

### `GET /api/hrms/employees` & `POST /api/hrms/employees`
Lists and persists tenant employee roster records in PostgreSQL / WAL persistence.

### `POST /api/hrms/payroll/calculate`
Calculates complete monthly pay slip with Indian statutory deductions (EPF, ESI, Professional Tax, TDS) and persists the resulting payrun record.

**Request**:
```json
{
  "employeeCode": "SUC-EMP-101",
  "employeeName": "Aditya Vardhan Roy",
  "baseSalary": 185000,
  "hra": 74000,
  "specialAllowance": 25000,
  "daysInMonth": 30,
  "daysWorked": 30,
  "unpaidLeaves": 0,
  "stateForPT": "Maharashtra",
  "tdsDeduction": 18500
}
```

**Response**:
```json
{
  "baseSalary": 185000,
  "hra": 74000,
  "specialAllowance": 25000,
  "grossEarnings": 284000,
  "deductions": {
    "employeeEpf": 21600,
    "employeeEsi": 0,
    "professionalTax": 200,
    "tds": 18500,
    "totalDeductions": 40300
  },
  "employerContributions": {
    "employerEpf": 21600,
    "employerEsi": 0
  },
  "netTakeHomeSalary": 243700,
  "currency": "INR",
  "formattedNet": "₹2,43,700"
}
```

---

## 4. Projects & Agile Task Management

### `GET /api/tasks`
Lists all operational tasks and client deliverables.

### `POST /api/tasks`
Creates a new task or work order.
```json
{
  "title": "Calibrate Breguet Overcoil",
  "description": "Chronometric testing for Production Batch No. 01",
  "assigneeName": "Aditya Vardhan Roy",
  "priority": "Urgent",
  "status": "in_progress",
  "dueDate": "2026-11-14",
  "billable": true,
  "hourlyRateINR": 8500
}
```

### `PATCH /api/tasks/:id/log-time`
Logs time spent on a task.
```json
{ "hours": 3.5, "note": "Verified QA tolerance limits" }
```

---

## 5. Customer Support & Helpdesk

### `GET /api/support/tickets`
Fetches open, in-progress, and resolved support tickets.

### `POST /api/support/tickets`
Creates a new customer support ticket.
```json
{
  "customerId": "cust-alexander-01",
  "customerName": "Lord Alexander Wright",
  "subject": "Request for Certificate Re-issue",
  "priority": "High",
  "channel": "whatsapp",
  "initialMessage": "Please send the digital certificate of origin."
}
```

### `POST /api/support/tickets/:id/reply`
Appends a staff or AI-assisted response to the ticket.
```json
{
  "sender": "staff",
  "authorName": "Kavita Sharma",
  "text": "Your certificate has been validated and attached to your Client Portal."
}
```

---

## 6. LMS, Growth Persistence & Verified Webhooks

- `GET /api/lms/state` & `PUT /api/lms/state`: Hydrates and persists tenant LMS profile, progress, quiz history, gamification streaks, and billing tier state.
- `GET /api/growth/state`: Returns persisted GBP locations, GBP posts, and social media broadcasts.
- `POST /api/webhooks/listener` & `POST /api/webhooks/razorpay`: HMAC-SHA256 verified inbound webhook endpoints.

---

## 7. AI Intelligence Endpoints (Gemini 4 Hydrogen / Hybrid Gateway)

- `GET /api/gemini/status`: Returns active Gemini model (`gemini-4-hydrogen`), Ollama health, and circuit breaker state.
- `POST /api/gemini/chat`: Grounded conversational AI assistant.
- `POST /api/ai/generate-copy` / `POST /api/gemini/generate-copy`: Business copywriter for marketing & sales campaigns.
- `POST /api/gemini/marketing-pitch`: Personalized omnichannel WhatsApp/Email pitch generator.
- `POST /api/crm/client-sentiment`: Mathematical sentiment score and emotional dimensions analysis.
- `POST /api/inventory/ai-forecast`: FEFO stockout risk analysis and suggested purchase orders.
- `POST /api/analytics/business-insights`: Computes `salesTrends`, `carrierVolumes`, `acquisitionSources`, and `cohortLtv` from order/customer records.
