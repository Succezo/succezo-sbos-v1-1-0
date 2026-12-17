# Integration Catalog: Unified AI Business OS

---

## 1. Indian Payments & Banking Gateways

| Provider | Protocol / SDK | Purpose | Configuration Parameters | Sandbox / Test Available |
|----------|---------------|---------|--------------------------|---------------------------|
| **Razorpay** | REST API v1 + Checkout JS | Credit/Debit Cards, Netbanking, UPI, Wallets | `keyId`, `keySecret`, `webhookSecret` | Yes (Test Mode) |
| **Cashfree** | REST API v2 | Payment Gateway & Instant Payouts | `appId`, `secretKey`, `environment: TEST \| PROD` | Yes |
| **PayU India** | Hosted Checkout | Enterprise payment routing | `merchantKey`, `salt`, `testMode: true` | Yes |
| **Dynamic UPI QR** | NPCI UPI Deep Link / Canvas | Zero-MDR instant mobile payment scanning | `vpa` (VPA handle), `merchantName`, `mcc: 5944` | Yes |
| **Swiss Escrow / Wire**| MT940 / SWIFT XML | High-value settlement (> ₹1 Crore) | `iban`, `swiftBic`, `escrowPartner` | N/A |

---

## 2. Logistics, Shipping & Couriers (India & Global)

| Provider | Purpose | SLA / Capabilities | Integration Type |
|----------|---------|---------------------|------------------|
| **Blue Dart** | Domestic Express Luxury Courier | Apex Door-to-Door, Secure Tamper Seals, OTP Delivery | REST API / AWB generation |
| **Delhivery** | Surface & Air Logistics across 18,500+ Indian pincodes | Same-day pickup, automated NDR management | REST API v3 |
| **Shiprocket** | Multi-carrier aggregation engine | Blended rate calculator, automated label printing | REST API |
| **DTDC** | Nationwide Tier-2/3 reach | Standard document and parcel dispatch | REST API |
| **Brink's Armored** | Armored transport for high-value horology / bullion | Armed escort, vault-to-vault armored custody | Direct EDI / Vault Dispatch |

---

## 3. Communication & Messaging Services

| Provider | Capabilities | Authentication | Trigger Events |
|----------|--------------|----------------|----------------|
| **WhatsApp Cloud API**| Interactive templates, catalog browsing, two-way concierge chat | System User Access Token + Phone Number ID | Order Confirmation, AWB Dispatch, Appointment Reminder, Invoice Share |
| **SMS Gateway (DLT compliant)**| Indian regulatory DLT approved transaction SMS | API Key + Entity ID + Header ID | OTP login, Delivery OTP, Critical alerts |
| **Transactional SMTP**| Luxury HTML invoices, contracts, proposals | TLS SMTP Port 587 / SendGrid / Amazon SES | Billing PDF, Monthly Statement, Payslip |

---

## 4. Cloud Workspaces & Enterprise Productivity

| Suite | Capabilities | Auth Flow |
|-------|--------------|-----------|
| **Google Workspace** | Sync appointments to Google Calendar; archive invoices and documents to Google Drive | Google OAuth 2.0 (Client-side token pass) |
| **Microsoft 365** | Sync meetings to Outlook Calendar; backup customer records to OneDrive | Microsoft Graph API OAuth 2.0 |
| **Biometric Devices** | Pull staff clock-in / clock-out logs from fingerprint/facial recognition scanners (ZKTeco, Essl) | REST / WebSocket LAN Listener |
