# Workflow Catalog: Core Automated Business Operations

---

## 1. Omnichannel Order to Fulfillment Lifecycle

```
[Customer Places Order (Web / POS / WhatsApp)]
                 |
                 v
   [Validate Real-Time Inventory & Reserve Stock]
                 |
                 +---> Stock Deficit? ---> [Trigger Urgent Supplier Reorder Alert]
                 |
                 v Stock Confirmed
     [Generate Tax Invoice with GSTIN & HSN breakdown]
                 |
                 +---> Value > ₹50,000? ---> [Trigger Inter-State e-Way Bill Notification]
                 |
                 v
     [Generate Dispatch Slip & Assign Courier (Blue Dart / Delhivery)]
                 |
                 v
     [Transmit Automated AWB & Live Tracking Link via WhatsApp & Email]
                 |
                 v
   [Delivery OTP Verified by Courier Agent -> Status Marked "Fulfilled"]
                 |
                 v
 [Auto-Log Customer Timeline Event & Update Patron Loyalty Tier]
```

---

## 2. Lead Ingestion to Won Deal & Service Onboarding

1. **Lead Captured**: Inbound inquiry submitted via Website Form, WhatsApp Concierge, or In-Store Reception.
2. **Deterministic Scoring**: System scores lead (0-100) based on budget, company prestige, urgency, and past interactions.
3. **Staff Routing**: Lead auto-routed to senior concierge based on territory or product category.
4. **Drip Initiation**: Stage-specific WhatsApp/Email sequence triggered.
5. **Private Salon Appointment**: Client books time slot in Appointments Module. Staff calendar automatically synced.
6. **Deal Won**: Staff marks deal as "Won". System automatically generates proforma invoice or contract deed.

---

## 3. Inventory Stockout Prevention & Automated Procurement (FEFO)

1. **Continuous Velocity Monitor**: Background job evaluates sales velocity over rolling 30, 60, and 90-day intervals.
2. **Expiry & FEFO Check**: Near-expiry batches prioritized for private allocation discounts.
3. **AI Demand Forecast**: Gemini evaluates lead times from Supplier Directory against projected burn rates.
4. **Draft Purchase Order**: System generates draft PO with optimal reorder quantities.
5. **Goods Receipt Note (GRN)**: When shipment arrives at warehouse, barcode scanner verifies lot numbers and updates multi-location stock.

---

## 4. Support Ticket Escalation & Sentiment Recalculation

1. **Ticket Ingestion**: Support issue received via WhatsApp, Email, or Client Portal.
2. **SLA Countdown Active**: Critical issues assigned 2-hour SLA clock; warnings triggered at 50% time elapsed.
3. **AI Response Assistance**: Gemini analyzes ticket context and drafts empathetic, precise resolution.
4. **Ticket Resolved**: Customer rates resolution (1-5 stars).
5. **Sentiment Update**: Client Sentiment Analyzer automatically adjusts customer health score and notifies executive if score drops below threshold.
