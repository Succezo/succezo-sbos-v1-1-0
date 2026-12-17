# Security, Privacy & Compliance Architecture

---

## 1. Threat Modeling & Defense-in-Depth

The Business OS handles high-value commercial transactions, patron identities, and proprietary enterprise records. Security controls are enforced at every layer:

### Network & Transport Layer
- **Strict HTTPS / TLS 1.3**: All traffic encrypted in transit.
- **Security Headers Middleware**:
  - `X-Content-Type-Options: nosniff`: Prevents MIME-confusion attacks.
  - `X-Frame-Options: SAMEORIGIN`: Prevents cross-origin clickjacking while enabling AI Studio preview.
  - `X-XSS-Protection: 1; mode=block`: Legacy browser reflection mitigation.
  - `Referrer-Policy: strict-origin-when-cross-origin`: Protects sensitive URL query parameters from leaking.
  - `Permissions-Policy: camera=(), microphone=(), geolocation=(self)`: Hardware isolation.

### Application & API Layer
- **RBAC Authentication Guard**: Role validation (`superadmin`, `admin`, `agency`, `staff`, `client`) before executing privileged mutations.
- **Input Validation & Sanitization**: Strict JSON schema checks to mitigate injection and prototype pollution.
- **Rate Limiting**: Throttling on AI endpoints and search queries to prevent Denial of Service.

---

## 2. Data Privacy & Statutory Compliance

### Indian Digital Personal Data Protection Act (DPDP Act, 2023)
- **Notice & Consent**: Explicit consent captured before dispatching promotional marketing sequences.
- **Right to Erasure**: Admin feature to permanently purge or anonymize customer personal identifiers upon verified request.
- **Data Minimization**: Field technician and employee records store only mandatory tax identifiers (PAN/Aadhaar masked with only last 4 digits visible).

### Financial & Audit Trail Integrity
- **Tamper-Evident Logs**: Every invoice status update, price modification, and role elevation writes an immutable timestamped log event.
- **Tax Record Retention**: Historical invoices, dispatch slips, and payroll records preserved for minimum 6-year statutory audit compliance under Indian GST and Income Tax laws.
