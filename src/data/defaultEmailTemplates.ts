import { EmailCampaignTemplate } from '../types';

export const DEFAULT_EMAIL_TEMPLATES: EmailCampaignTemplate[] = [
  {
    id: 'tmpl-salon-invitation',
    name: 'Executive Client Onboarding Invitation',
    category: 'invitation',
    subject: 'Succezo Business OS — Executive Onboarding Invitation for {{client_name}}',
    previewText: 'Your workspace briefing and regional hub pass for Bengaluru MG Road / Mumbai BKC are ready.',
    author: 'Arjun Mehta (Solutions Lead)',
    updatedAt: '2026-11-06',
    variables: ['client_name', 'company', 'vip_tier', 'exclusive_pass', 'concierge_name'],
    htmlContent: `<!DOCTYPE html>
<html>
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>Succezo Business OS Onboarding</title>
  <style>
    body { margin: 0; padding: 0; background-color: #0a0a0a; font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif; color: #e5e5e5; }
    .container { max-width: 600px; margin: 0 auto; background-color: #121212; border: 1px solid #262626; border-radius: 8px; overflow: hidden; }
    .header { padding: 36px 32px 24px; text-align: center; border-bottom: 1px solid #1f1f1f; background: linear-gradient(180deg, #171717 0%, #121212 100%); }
    .brand { font-size: 11px; font-family: monospace; letter-spacing: 0.25em; color: #d4af37; text-transform: uppercase; margin-bottom: 8px; }
    .title { font-size: 22px; font-weight: 600; color: #f5f5f5; margin: 0; letter-spacing: -0.02em; }
    .content { padding: 32px; font-size: 14px; line-height: 1.65; color: #a3a3a3; }
    .greeting { font-size: 16px; color: #ffffff; font-weight: 500; margin-bottom: 16px; }
    .pass-card { background: #171717; border: 1px solid #332b17; border-left: 3px solid #d4af37; padding: 20px; border-radius: 6px; margin: 24px 0; }
    .pass-title { font-size: 10px; font-family: monospace; color: #d4af37; text-transform: uppercase; letter-spacing: 0.15em; }
    .pass-code { font-size: 18px; font-family: monospace; font-weight: 700; color: #ffffff; margin-top: 4px; letter-spacing: 0.05em; }
    .pass-meta { font-size: 11px; color: #737373; margin-top: 8px; font-family: monospace; }
    .btn-container { text-align: center; margin: 32px 0 16px; }
    .btn { display: inline-block; background-color: #d4af37; color: #0a0a0a; text-decoration: none; font-size: 13px; font-weight: 600; padding: 12px 28px; border-radius: 4px; letter-spacing: 0.02em; }
    .footer { padding: 24px 32px; border-top: 1px solid #1f1f1f; text-align: center; font-size: 11px; color: #525252; font-family: monospace; }
  </style>
</head>
<body>
  <table width="100%" cellpadding="0" cellspacing="0" style="padding: 24px 0;">
    <tr>
      <td align="center">
        <div class="container">
          <div class="header">
            <div class="brand">Succezo Business OS · Enterprise Operations</div>
            <h1 class="title">Executive Workspace Onboarding</h1>
          </div>
          <div class="content">
            <div class="greeting">Hello {{client_name}},</div>
            <p>Thank you for choosing Succezo Business OS for {{company}}. Your {{vip_tier}} workspace credentials grant priority onboarding across POS, GST billing, inventory, and workflow automation.</p>
            <p>Our engineering and implementation specialists are ready to walk through your multi-branch catalog, statutory payroll rules, and AI gateway configuration.</p>
            
            <div class="pass-card">
              <div class="pass-title">Workspace Access Pass</div>
              <div class="pass-code">{{exclusive_pass}}</div>
              <div class="pass-meta">Assigned to: {{client_name}} · Account Tier: {{vip_tier}}</div>
            </div>

            <p>Your dedicated account manager, {{concierge_name}}, will coordinate your onboarding session and hardware setup.</p>

            <div class="btn-container">
              <a href="https://succezo.app/rsvp" class="btn">Confirm Onboarding Session</a>
            </div>
          </div>
          <div class="footer">
            SUCCEZO BUSINESS OS · BENGALURU &amp; MUMBAI HUBS<br>
            ENTERPRISE OPERATIONS · TLS &amp; ROLE-BASED ACCESS CONTROL
          </div>
        </div>
      </td>
    </tr>
  </table>
</body>
</html>`,
  },
  {
    id: 'tmpl-vault-escrow',
    name: 'GST Tax Invoice & Settlement Confirmation',
    category: 'escrow',
    subject: 'GST Settlement & Dispatch Confirmation — {{client_name}}',
    previewText: 'Official order settlement summary and insured logistics dispatch confirmation.',
    author: 'Rohan Deshmukh (Finance Ops)',
    updatedAt: '2026-11-05',
    variables: ['client_name', 'deal_value', 'exclusive_pass', 'product_interest'],
    htmlContent: `<!DOCTYPE html>
<html>
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>GST Settlement Confirmation</title>
  <style>
    body { margin: 0; padding: 0; background-color: #0a0a0a; font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif; color: #e5e5e5; }
    .container { max-width: 600px; margin: 0 auto; background-color: #121212; border: 1px solid #2e2617; border-radius: 8px; overflow: hidden; }
    .header { padding: 32px; border-bottom: 1px solid #262626; background: #141310; }
    .seal { display: inline-block; border: 1px solid #d4af37; color: #d4af37; padding: 4px 10px; font-size: 10px; font-family: monospace; letter-spacing: 0.15em; text-transform: uppercase; border-radius: 3px; }
    .title { font-size: 20px; font-weight: 700; color: #ffffff; margin-top: 12px; }
    .content { padding: 32px; font-size: 13px; line-height: 1.7; color: #a3a3a3; }
    .deed-box { background: #171614; border: 1px solid #332d1e; border-radius: 6px; padding: 20px; margin: 20px 0; font-family: monospace; font-size: 12px; }
    .deed-row { display: flex; justify-content: space-between; padding: 6px 0; border-bottom: 1px solid #242017; }
    .deed-label { color: #737373; }
    .deed-value { color: #f5f5f5; font-weight: 600; }
    .wire-inst { background: #0f172a; border: 1px solid #1e293b; padding: 16px; border-radius: 6px; font-size: 12px; color: #94a3b8; margin: 20px 0; font-family: monospace; }
    .footer { padding: 20px 32px; background: #0d0d0d; border-top: 1px solid #1f1f1f; font-size: 10px; font-family: monospace; color: #525252; text-align: center; }
  </style>
</head>
<body>
  <table width="100%" cellpadding="0" cellspacing="0" style="padding: 24px 0;">
    <tr>
      <td align="center">
        <div class="container">
          <div class="header">
            <span class="seal">Verified Settlement Advice</span>
            <div class="title">GST Invoice &amp; Dispatch Confirmation</div>
          </div>
          <div class="content">
            <p>Dear {{client_name}},</p>
            <p>We confirm the commercial order and settlement schedule governing your subscription/hardware order for <strong>{{product_interest}}</strong>.</p>
            
            <div class="deed-box">
              <div class="deed-row"><span class="deed-label">REFERENCE ID:</span><span class="deed-value">{{exclusive_pass}}</span></div>
              <div class="deed-row"><span class="deed-label">CLIENT ACCOUNT:</span><span class="deed-value">{{client_name}}</span></div>
              <div class="deed-row"><span class="deed-label">ORDER VALUE:</span><span class="deed-value" style="color: #4ade80;">₹ {{deal_value}}</span></div>
              <div class="deed-row" style="border-bottom: none;"><span class="deed-label">LOGISTICS PARTNER:</span><span class="deed-value">Blue Dart Express / Insured Air</span></div>
            </div>

            <div class="wire-inst">
              <strong>NEFT / RTGS SETTLEMENT DETAILS:</strong><br>
              Bank: HDFC Bank Commercial Branch, Mumbai<br>
              Account: 50200049811234 · IFSC: HDFC0000060<br>
              Reference: {{exclusive_pass}}
            </div>

            <p>Upon payment confirmation, your GST-compliant tax invoice and tracking AWB will be issued automatically.</p>
          </div>
          <div class="footer">
            SUCCEZO WORKSPACE INDIA PVT LTD · GSTIN COMPLIANT LEDGER
          </div>
        </div>
      </td>
    </tr>
  </table>
</body>
</html>`,
  },
  {
    id: 'tmpl-monograph-drop',
    name: 'Succezo POS & Inventory Release Notes',
    category: 'monograph',
    subject: 'Release Brief: Multi-Branch POS Terminal & Auto-Reorder Engine',
    previewText: 'Technical overview of offline IndexedDB queueing, barcode scanning, and GST e-invoicing.',
    author: 'Vikram Rao (Product Engineering)',
    updatedAt: '2026-11-04',
    variables: ['client_name', 'product_interest', 'concierge_name'],
    htmlContent: `<!DOCTYPE html>
<html>
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>Succezo Product Brief</title>
  <style>
    body { margin: 0; padding: 0; background-color: #0a0a0a; font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif; color: #e5e5e5; }
    .container { max-width: 600px; margin: 0 auto; background-color: #121212; border: 1px solid #262626; border-radius: 8px; overflow: hidden; }
    .hero-img { width: 100%; height: 240px; object-fit: cover; border-bottom: 1px solid #262626; }
    .content { padding: 32px; font-size: 14px; line-height: 1.65; color: #a3a3a3; }
    .title { font-size: 22px; font-weight: 700; color: #ffffff; margin-bottom: 8px; }
    .subtitle { font-size: 12px; color: #d4af37; font-family: monospace; text-transform: uppercase; letter-spacing: 0.15em; margin-bottom: 20px; }
    .spec-card { background: #171717; border: 1px solid #262626; padding: 12px 16px; border-radius: 6px; }
    .spec-label { font-size: 10px; font-family: monospace; color: #737373; text-transform: uppercase; }
    .spec-val { font-size: 13px; font-weight: 600; color: #ffffff; margin-top: 4px; }
    .btn { display: inline-block; background: #d4af37; color: #0a0a0a; text-decoration: none; font-size: 13px; font-weight: 600; padding: 12px 24px; border-radius: 4px; }
    .footer { padding: 24px; text-align: center; font-size: 11px; color: #525252; font-family: monospace; border-top: 1px solid #1f1f1f; }
  </style>
</head>
<body>
  <table width="100%" cellpadding="0" cellspacing="0" style="padding: 24px 0;">
    <tr>
      <td align="center">
        <div class="container">
          <img src="https://images.unsplash.com/photo-1556742049-0cfed4f6a45d?auto=format&fit=crop&w=800&q=80" alt="Succezo POS Terminal" class="hero-img">
          <div class="content">
            <div class="subtitle">Succezo Platform · Technical Brief</div>
            <h1 class="title">{{product_interest}}</h1>
            <p>Hello {{client_name}},</p>
            <p>We are pleased to share the technical brief for <strong>{{product_interest}}</strong>, engineered for multi-store retail counters, automated GST tax slabs, and instant offline-resilient checkout sync.</p>

            <table width="100%" cellpadding="0" cellspacing="0" style="margin: 20px 0;">
              <tr>
                <td width="50%" style="padding-right: 6px;">
                  <div class="spec-card">
                    <div class="spec-label">OFFLINE SYNC</div>
                    <div class="spec-val">IndexedDB WAL Queue</div>
                  </div>
                </td>
                <td width="50%" style="padding-left: 6px;">
                  <div class="spec-card">
                    <div class="spec-label">TAX COMPLIANCE</div>
                    <div class="spec-val">CGST / SGST / IGST Auto</div>
                  </div>
                </td>
              </tr>
              <tr>
                <td width="50%" style="padding-right: 6px; padding-top: 10px;">
                  <div class="spec-card">
                    <div class="spec-label">LEDGER ENGINE</div>
                    <div class="spec-val">Double-Entry Balanced</div>
                  </div>
                </td>
                <td width="50%" style="padding-left: 6px; padding-top: 10px;">
                  <div class="spec-card">
                    <div class="spec-label">AVAILABILITY</div>
                    <div class="spec-val">Immediate Deployment</div>
                  </div>
                </td>
              </tr>
            </table>

            <p>Reach out to {{concierge_name}} to schedule a live multi-warehouse demonstration for your team.</p>

            <div style="text-align: center; margin-top: 28px;">
              <a href="https://succezo.app/catalog" class="btn">Explore Catalog &amp; Plans</a>
            </div>
          </div>
          <div class="footer">
            SUCCEZO BUSINESS OS · BENGALURU &amp; MUMBAI OPERATIONS
          </div>
        </div>
      </td>
    </tr>
  </table>
</body>
</html>`,
  },
  {
    id: 'tmpl-sovereign-cloud',
    name: 'Edge Cloud Cluster Infrastructure Spec',
    category: 'announcement',
    subject: 'Hybrid Edge & AI Gateway Architecture: Technical Brief',
    previewText: 'Self-hostable PostgreSQL, Firebase Firestore, and Ollama/Gemini AI gateway overview.',
    author: 'Marcus Vance (Principal Systems Eng)',
    updatedAt: '2026-11-03',
    variables: ['client_name', 'company'],
    htmlContent: `<!DOCTYPE html>
<html>
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>Succezo Cloud Architecture</title>
  <style>
    body { margin: 0; padding: 0; background-color: #0b0f19; font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, monospace; color: #e2e8f0; }
    .container { max-width: 600px; margin: 0 auto; background-color: #0f172a; border: 1px solid #1e293b; border-radius: 8px; overflow: hidden; }
    .header { padding: 32px; background: #020617; border-bottom: 1px solid #1e293b; }
    .badge { color: #38bdf8; font-size: 11px; letter-spacing: 0.1em; text-transform: uppercase; }
    .title { font-size: 20px; font-weight: 700; color: #f8fafc; margin-top: 8px; }
    .content { padding: 32px; font-size: 13px; line-height: 1.7; color: #94a3b8; }
    .code-box { background: #020617; border: 1px solid #1e293b; padding: 16px; border-radius: 6px; font-size: 12px; color: #38bdf8; margin: 20px 0; }
    .btn { display: inline-block; background-color: #38bdf8; color: #020617; font-weight: 600; font-size: 13px; padding: 12px 24px; text-decoration: none; border-radius: 4px; }
    .footer { padding: 24px; border-top: 1px solid #1e293b; font-size: 11px; color: #64748b; text-align: center; }
  </style>
</head>
<body>
  <table width="100%" cellpadding="0" cellspacing="0" style="padding: 24px 0;">
    <tr>
      <td align="center">
        <div class="container">
          <div class="header">
            <span class="badge">Self-Hostable &amp; Managed Cloud · Hybrid Persistence</span>
            <div class="title">Succezo Business OS Cloud Stack</div>
          </div>
          <div class="content">
            <p>Hello {{client_name}} &amp; Engineering Team at {{company}},</p>
            <p>We enclose the deployment architecture brief for the <strong>Succezo Enterprise Compute Stack</strong>. Supports PostgreSQL Drizzle, Cloud Firestore, or hybrid local-first persistence.</p>

            <div class="code-box">
              SYSTEM CAPABILITIES:<br>
              &gt; Persistence: PostgreSQL (Drizzle) / Firestore / WAL<br>
              &gt; AI Gateway: Local Ollama + Cloud Gemini<br>
              &gt; Encryption: TLS 1.3 + RBAC Staff Tokens<br>
              &gt; Uptime Target: 99.99% Multi-Region Ready
            </div>

            <p>Deployment lead time for your dedicated cluster environment is under 30 minutes via Docker or managed cloud.</p>

            <div style="text-align: center; margin-top: 28px;">
              <a href="https://succezo.app/compute" class="btn">Schedule Architecture Demo</a>
            </div>
          </div>
          <div class="footer">
            SOC2 READY · ISO 27001 ALIGNED · SUCCEZO INFRASTRUCTURE
          </div>
        </div>
      </td>
    </tr>
  </table>
</body>
</html>`,
  },
];
