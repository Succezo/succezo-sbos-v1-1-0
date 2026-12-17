# Entity-Relationship Diagram (ERD): Unified Business OS

```
+----------------------------------------------------------------------------------------------------+
|                                    BUSINESS OS RELATIONAL SCHEMATIC                                |
+----------------------------------------------------------------------------------------------------+

       +--------------------+ 1
       |      TENANT        |---------------------------------------+
       | (Organization/GST) |                                       |
       +--------------------+                                       |
          | 1           | 1                                         | 1
          |             |                                           |
          v *           v *                                         v *
  +-------------+   +-------------------+                     +---------------+
  |   BRANCH    |   |     EMPLOYEE      |                     |   CUSTOMER    |
  | (Location)  |   | (HRMS & Payroll)  |                     |  (CRM 360)    |
  +-------------+   +-------------------+                     +---------------+
        | 1                   | 1                                   | 1
        |                     |                                     |
        v *                   v *                                   |
  +-------------+   +-------------------+                           |
  |  INVENTORY  |   |   TIMESHEET /     |                           |
  |  (Batches)  |   |   TASK LOG        |                           |
  +-------------+   +-------------------+                           |
        ^                     ^                                     |
        | *                   | *                                   |
        | 1                   |                                     |
  +-------------+             |                                     |
  |   PRODUCT   |             |                                     |
  |  (Catalog)  |             |                                     |
  +-------------+             |                                     |
        | 1                   |                                     |
        v *                   |                                     |
  +-------------+             |                                     |
  | ORDER_ITEM  |             |                                     |
  +-------------+             |                                     |
        ^ *                   |                                     |
        | 1                   |                                     |
  +-------------+ *           |                                     |
  |    ORDER    |-------------+                                     |
  | (Sale / POS)|                                                   |
  +-------------+                                                   |
        | 1                                                         |
        |                                                           |
        |---------------------+                                     |
        v 1                   v *                                   v *
  +-------------+       +-------------------+               +---------------+
  |   INVOICE   |       |    APPOINTMENT    |               | SUPPORT TICKET|
  | (Tax/GSTIN) |       | (Service/Booking) |               |  (Helpdesk)   |
  +-------------+       +-------------------+               +---------------+
        | 1
        v 1
  +-------------+
  |  DISPATCH / |
  |   AWB SLIP  |
  +-------------+
```

---

## Relationship Summary & Foreign Keys

1. **Tenant -> Branches (1 to Many)**: An organization has multiple branches or showrooms (Mumbai, Delhi, Bengaluru, Geneva).
2. **Tenant -> Customers (1 to Many)**: Single customer database accessible across all branches with unified purchase history.
3. **Customer -> Orders (1 to Many)**: Every order (online or POS) links to a `customerId` with aggregated Lifetime Value (LTV).
4. **Customer -> Appointments (1 to Many)**: Scheduled salon viewings and service sessions linked to customer timeline.
5. **Customer -> Support Tickets (1 to Many)**: Customer inquiries with SLA resolution metrics and sentiment history.
6. **Order -> Invoice (1 to 1)**: Each fulfilled order generates an official GST Tax Invoice with HSN breakdown.
7. **Order -> Dispatch / AWB (1 to 1)**: Every physical order generates an AWB consignment with courier tracking (Blue Dart / Delhivery).
8. **Employee -> Tasks (1 to Many)**: Tasks, work orders, and timesheets assign to an employee code for productivity and payroll calculations.
9. **Product -> Inventory Batches (1 to Many)**: Each product SKU tracks multiple manufacturing batches with First-Expiry-First-Out (FEFO) logic across branches.
