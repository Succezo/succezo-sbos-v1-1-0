# India Localization & Statutory Compliance Architecture

The platform provides complete first-class support for Indian taxation, statutory employee benefits, transport regulations, and digital payment infrastructure.

---

## 1. Goods & Services Tax (GST) Architecture

### GSTIN & State Code Validation
- 15-digit alphanumeric format validation: `\d{2}[A-Z]{5}\d{4}[A-Z]{1}[1-9A-Z]{1}Z[0-9A-Z]{1}`.
- First 2 digits represent State Code (e.g. `27` for Maharashtra, `07` for Delhi, `29` for Karnataka).

### Intra-State vs. Inter-State Tax Determination
- **Intra-State Supply** (Origin State Code == Destination State Code):
  - CGST: Half of GST Rate (e.g., 9% for 18% slab)
  - SGST: Half of GST Rate (e.g., 9% for 18% slab)
- **Inter-State Supply** (Origin State Code != Destination State Code):
  - IGST: Full GST Rate (e.g., 18% slab)

### HSN & SAC Classification Master
- **HSN (Harmonized System of Nomenclature)** for physical goods (e.g., `91012100` for Luxury Wristwatches, `84715000` for Compute Servers).
- **SAC (Services Accounting Code)** for professional services (e.g., `998311` for IT consulting, `998719` for Haute Horology restoration & maintenance).

### e-Way Bill Thresholds
- Automated alert and document flag for inter-state consignments exceeding ₹50,000 declared value (mandating Rule 138 of CGST Rules).

---

## 2. Indian Statutory Payroll & HRMS Compliance

### 1. Employees' Provident Fund (EPF)
- Governed by the Employees' Provident Funds and Miscellaneous Provisions Act, 1952.
- **Employee Contribution**: 12% of Basic + Dearness Allowance (DA).
- **Employer Contribution**: 12% total (split into 8.33% EPS capped at ₹15,000 statutory wage ceiling and 3.67% EPF + admin charges).

### 2. Employees' State Insurance (ESI)
- Governed by the ESI Act, 1948.
- Applicable to employees whose gross monthly wages are <= ₹21,000.
- **Employee Contribution**: 0.75% of Gross Wages.
- **Employer Contribution**: 3.25% of Gross Wages.

### 3. Professional Tax (PT)
- State-specific monthly slabs. Example (Maharashtra):
  - Gross monthly salary > ₹10,000: ₹200/month (₹300 in February).
- Karnataka: ₹200/month for salary >= ₹15,000.

### 4. Tax Deducted at Source (TDS under Section 192)
- Income tax deduction based on employee's chosen regime (New vs Old Tax Regime) divided into 12 monthly installments with Form 16 generator readiness.

---

## 3. Digital Payments, Banking & Communications

### UPI (Unified Payments Interface) Deep Linking & Dynamic QR
- Dynamic NPCI-compliant QR code payload:
  `upi://pay?pa={vpa}&pn={merchantName}&am={amount}&cu=INR&tn={orderNumber}&mc=5944`
- Instant scanning via PhonePe, Google Pay, Paytm, BHIM, Cred, and mobile banking apps.

### Rupee Currency Formatting
- Standard Indian Numbering System:
  - Thousands: `1,000`
  - Lakhs: `1,00,000`
  - Crores: `1,00,00,000`
- Formatted via:
  ```ts
  export function formatINR(val: number): string {
    return '₹' + Number(val || 0).toLocaleString('en-IN', {
      maximumFractionDigits: 2,
      minimumFractionDigits: 0
    });
  }
  ```
