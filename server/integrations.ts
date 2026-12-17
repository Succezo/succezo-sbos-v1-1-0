import crypto from 'crypto';
import type { IntegrationConnectorHealth } from '../src/types';

export interface GatewayPaymentInitParams {
  gateway: string;
  amount: number;
  currency?: string;
  orderNumber?: string;
  clientEmail?: string;
  vpa?: string;
  merchantName?: string;
}

export async function checkAllIntegrationsHealth(): Promise<{
  checkedAt: string;
  summary: {
    total: number;
    verified: number;
    unconfigured: number;
    sandbox: number;
    configuredCount: number;
    unconfiguredCount: number;
    sandboxCount: number;
    checkedAt: string;
  };
  connectors: IntegrationConnectorHealth[];
}> {
  const checkedAt = new Date().toISOString();
  const connectors: IntegrationConnectorHealth[] = [];

  // 1. Gemini AI
  const geminiKey = process.env.GEMINI_API_KEY || '';
  if (!geminiKey) {
    connectors.push({
      id: 'gemini_ai',
      category: 'AI Engine',
      name: 'Gemini Server-Side Intelligence',
      description: 'Server-side AI concierge, sentiment scoring, and copy generation via @google/genai.',
      status: 'not_configured',
      endpoint: 'https://generativelanguage.googleapis.com',
      missingEnvVars: ['GEMINI_API_KEY'],
      lastCheckedAt: checkedAt,
      detail: 'GEMINI_API_KEY is unset; endpoints fall back to deterministic rule engines.',
    });
  } else {
    let latencyMs: number | undefined;
    let verified = false;
    let detail = 'GEMINI_API_KEY present in server environment.';
    try {
      const start = Date.now();
      const resp = await fetch(
        `https://generativelanguage.googleapis.com/v1beta/models?key=${encodeURIComponent(geminiKey)}`,
        { signal: AbortSignal.timeout(3500) }
      );
      latencyMs = Date.now() - start;
      verified = resp.ok;
      detail = resp.ok
        ? `Live Gemini API reachable (${latencyMs}ms).`
        : `Gemini API responded HTTP ${resp.status}.`;
    } catch (err: any) {
      detail = `Gemini network probe failed: ${err?.message || 'timeout'}`;
    }
    connectors.push({
      id: 'gemini_ai',
      category: 'AI Engine',
      name: 'Gemini Server-Side Intelligence',
      description: 'Server-side AI concierge, sentiment scoring, and copy generation via @google/genai.',
      status: verified ? 'configured_verified' : 'error',
      endpoint: 'https://generativelanguage.googleapis.com',
      missingEnvVars: [],
      lastCheckedAt: checkedAt,
      latencyMs,
      detail,
    });
  }

  // 2. Razorpay
  const rzpId = process.env.RAZORPAY_KEY_ID || '';
  const rzpSecret = process.env.RAZORPAY_KEY_SECRET || '';
  connectors.push({
    id: 'razorpay',
    category: 'Payments',
    name: 'Razorpay & UPI Intent Gateway',
    description: 'Order creation API, UPI QR/deep-link checkout, and webhook signature verification.',
    status: rzpId && rzpSecret ? 'configured_unverified' : 'not_configured',
    endpoint: 'https://api.razorpay.com/v1/orders',
    missingEnvVars: [
      ...(rzpId ? [] : ['RAZORPAY_KEY_ID']),
      ...(rzpSecret ? [] : ['RAZORPAY_KEY_SECRET']),
    ],
    lastCheckedAt: checkedAt,
    detail:
      rzpId && rzpSecret
        ? 'Live/Test Razorpay server credentials loaded; ready for order API creation.'
        : 'BLOCKED: Set RAZORPAY_KEY_ID and RAZORPAY_KEY_SECRET to enable live Razorpay orders.',
  });

  // 3. Cashfree
  const cfId = process.env.CASHFREE_APP_ID || '';
  const cfSecret = process.env.CASHFREE_SECRET_KEY || '';
  connectors.push({
    id: 'cashfree',
    category: 'Payments',
    name: 'Cashfree Payment Gateway',
    description: 'Domestic INR payment sessions and vendor payout settlement.',
    status: cfId && cfSecret ? 'configured_unverified' : 'not_configured',
    endpoint: 'https://api.cashfree.com/pg/orders',
    missingEnvVars: [
      ...(cfId ? [] : ['CASHFREE_APP_ID']),
      ...(cfSecret ? [] : ['CASHFREE_SECRET_KEY']),
    ],
    lastCheckedAt: checkedAt,
    detail:
      cfId && cfSecret
        ? 'Cashfree credentials configured.'
        : 'BLOCKED: Set CASHFREE_APP_ID and CASHFREE_SECRET_KEY to create live sessions.',
  });

  // 4. WhatsApp Cloud API
  const waToken = process.env.WHATSAPP_ACCESS_TOKEN || '';
  const waPhoneId = process.env.WHATSAPP_PHONE_NUMBER_ID || '';
  connectors.push({
    id: 'whatsapp_cloud',
    category: 'Messaging',
    name: 'WhatsApp Cloud API (Meta)',
    description: 'Interactive customer messaging, invoice sharing, and webhook verification.',
    status: waToken && waPhoneId ? 'configured_unverified' : 'not_configured',
    endpoint: 'https://graph.facebook.com/v20.0',
    missingEnvVars: [
      ...(waToken ? [] : ['WHATSAPP_ACCESS_TOKEN']),
      ...(waPhoneId ? [] : ['WHATSAPP_PHONE_NUMBER_ID']),
    ],
    lastCheckedAt: checkedAt,
    detail:
      waToken && waPhoneId
        ? 'Meta WhatsApp Cloud API token loaded.'
        : 'Not configured: outbound dispatches operate in draft/sandbox log mode only.',
  });

  // 5. Blue Dart / Delhivery Logistics
  const shippingKey = process.env.SHIPROCKET_TOKEN || process.env.DELHIVERY_API_TOKEN || process.env.BLUEDART_LICENSE_KEY || '';
  connectors.push({
    id: 'indian_logistics',
    category: 'Logistics',
    name: 'Courier & AWB Dispatch (Shiprocket / Delhivery / Blue Dart)',
    description: 'Real AWB booking and consignment pickup scheduling.',
    status: shippingKey ? 'configured_unverified' : 'sandbox_mode',
    endpoint: 'https://apiv2.shiprocket.in/v1/external',
    missingEnvVars: shippingKey ? [] : ['SHIPROCKET_TOKEN (or DELHIVERY_API_TOKEN)'],
    lastCheckedAt: checkedAt,
    detail: shippingKey
      ? 'Carrier token configured.'
      : 'Sandbox rate estimation & draft AWB numbers only until carrier API credentials are added.',
  });

  // 6. Google Workspace / Business Profile OAuth
  const googleOAuthId = process.env.GOOGLE_OAUTH_CLIENT_ID || '';
  const googleOAuthSecret = process.env.GOOGLE_OAUTH_CLIENT_SECRET || '';
  connectors.push({
    id: 'google_workspace',
    category: 'Cloud Suites',
    name: 'Google OAuth (Business Profile, Calendar, YouTube)',
    description: 'Server-side PKCE OAuth authorization code flow for GBP and Workspace sync.',
    status: googleOAuthId && googleOAuthSecret ? 'configured_unverified' : 'not_configured',
    endpoint: 'https://accounts.google.com/o/oauth2/v2/auth',
    missingEnvVars: [
      ...(googleOAuthId ? [] : ['GOOGLE_OAUTH_CLIENT_ID']),
      ...(googleOAuthSecret ? [] : ['GOOGLE_OAUTH_CLIENT_SECRET']),
    ],
    lastCheckedAt: checkedAt,
    detail:
      googleOAuthId && googleOAuthSecret
        ? 'Google OAuth Client ID and Secret configured for popup PKCE exchange.'
        : 'Set GOOGLE_OAUTH_CLIENT_ID and GOOGLE_OAUTH_CLIENT_SECRET to enable live OAuth.',
  });

  // 7. Biometric Hardware Attendance (Never claim live hardware on cloud server!)
  const bioGatewayUrl = process.env.BIOMETRIC_BRIDGE_URL || '';
  connectors.push({
    id: 'biometric_scanner',
    category: 'Hardware',
    name: 'Biometric Attendance Bridge (ZKTeco / eSSL)',
    description: 'Optional local-network webhook bridge pushing attendance punches into HRMS.',
    status: bioGatewayUrl ? 'configured_unverified' : 'not_configured',
    endpoint: bioGatewayUrl || 'Not configured (Local LAN bridge required)',
    missingEnvVars: bioGatewayUrl ? [] : ['BIOMETRIC_BRIDGE_URL'],
    lastCheckedAt: checkedAt,
    detail: bioGatewayUrl
      ? 'Configured bridge endpoint.'
      : 'BLOCKED / HARDWARE DEPENDENT: Requires local-network bridge agent; not connected from cloud runtime.',
  });

  // 8. Local / Self-Hosted Ollama AI Engine
  const ollamaUrl = (process.env.OLLAMA_BASE_URL || '').replace(/\/+$/, '');
  if (!ollamaUrl) {
    connectors.push({
      id: 'ollama_local_ai',
      category: 'AI Engine',
      name: 'Ollama Local LLM Runner',
      description: 'Privacy-preserving on-premise local inference endpoint for air-gapped or cost-optimized tasks.',
      status: 'not_configured',
      endpoint: 'http://localhost:11434',
      missingEnvVars: ['OLLAMA_BASE_URL'],
      lastCheckedAt: checkedAt,
      detail: 'OLLAMA_BASE_URL unset; local inference standby.',
    });
  } else {
    let latencyMs: number | undefined;
    let reachable = false;
    let detail = `Ollama configured at ${ollamaUrl}.`;
    try {
      const start = Date.now();
      const resp = await fetch(`${ollamaUrl}/api/tags`, { signal: AbortSignal.timeout(2000) });
      latencyMs = Date.now() - start;
      reachable = resp.ok;
      detail = resp.ok ? `Local Ollama endpoint reachable (${latencyMs}ms).` : `Ollama responded HTTP ${resp.status}.`;
    } catch (err: any) {
      detail = `Ollama probe failed: ${err?.message || 'unreachable'}`;
    }
    connectors.push({
      id: 'ollama_local_ai',
      category: 'AI Engine',
      name: 'Ollama Local LLM Runner',
      description: 'Privacy-preserving on-premise local inference endpoint for air-gapped or cost-optimized tasks.',
      status: reachable ? 'configured_verified' : 'error',
      endpoint: ollamaUrl,
      missingEnvVars: [],
      lastCheckedAt: checkedAt,
      latencyMs,
      detail,
    });
  }

  // 9. Microsoft 365 (Entra / Graph)
  const msClientId = process.env.M365_CLIENT_ID || '';
  const msSecret = process.env.M365_CLIENT_SECRET || '';
  connectors.push({
    id: 'microsoft_365',
    category: 'Cloud Suites',
    name: 'Microsoft 365 & Graph API',
    description: 'Entra OAuth integration for Outlook Mail/Calendar, Teams, and OneDrive.',
    status: msClientId && msSecret ? 'configured_unverified' : 'not_configured',
    endpoint: 'https://graph.microsoft.com/v1.0',
    missingEnvVars: [
      ...(msClientId ? [] : ['M365_CLIENT_ID']),
      ...(msSecret ? [] : ['M365_CLIENT_SECRET']),
    ],
    lastCheckedAt: checkedAt,
    detail: msClientId && msSecret ? 'Entra Graph credentials present.' : 'Set M365_CLIENT_ID and M365_CLIENT_SECRET.',
  });

  // 10. Indian SMS / TRAI DLT Provider
  const smsApiKey = process.env.SMS_DLT_API_KEY || '';
  const dltEntityId = process.env.SMS_DLT_ENTITY_ID || '';
  connectors.push({
    id: 'sms_dlt_india',
    category: 'Messaging',
    name: 'SMS Gateway & TRAI DLT Registry',
    description: 'Transactional OTP and approved DLT template SMS delivery.',
    status: smsApiKey && dltEntityId ? 'configured_unverified' : 'not_configured',
    endpoint: process.env.SMS_DLT_ENDPOINT || 'Not configured',
    missingEnvVars: [
      ...(smsApiKey ? [] : ['SMS_DLT_API_KEY']),
      ...(dltEntityId ? [] : ['SMS_DLT_ENTITY_ID']),
    ],
    lastCheckedAt: checkedAt,
    detail: smsApiKey && dltEntityId ? 'DLT credentials configured.' : 'BLOCKED: DLT Entity ID and SMS API key required.',
  });

  // 11. GST / GSP E-Invoice & E-Way Bill
  const gspClientId = process.env.GSP_CLIENT_ID || '';
  const gspSecret = process.env.GSP_CLIENT_SECRET || '';
  connectors.push({
    id: 'gst_gsp_einvoice',
    category: 'Tax & Compliance',
    name: 'GST Suvidha Provider (E-Invoice / E-Way Bill)',
    description: 'Authorized IRP/GSP connector for IRN generation and GST returns reconciliation.',
    status: gspClientId && gspSecret ? 'configured_unverified' : 'not_configured',
    endpoint: 'https://einvoice1.gst.gov.in (via authorized GSP)',
    missingEnvVars: [
      ...(gspClientId ? [] : ['GSP_CLIENT_ID']),
      ...(gspSecret ? [] : ['GSP_CLIENT_SECRET']),
    ],
    lastCheckedAt: checkedAt,
    detail: gspClientId && gspSecret ? 'GSP credentials configured (sandbox/IRP).': 'Not configured: generates local GST JSON export packs only.',
  });

  // 12. CCTV / ONVIF Local Security Gateway
  const cctvGatewayUrl = process.env.CCTV_GATEWAY_URL || '';
  connectors.push({
    id: 'cctv_onvif_gateway',
    category: 'Hardware',
    name: 'CCTV / ONVIF Local RTSP Bridge',
    description: 'Authenticated branch-local bridge for NVR/DVR health and snapshot references.',
    status: cctvGatewayUrl ? 'configured_unverified' : 'not_configured',
    endpoint: cctvGatewayUrl || 'Not configured (Local NVR gateway required)',
    missingEnvVars: cctvGatewayUrl ? [] : ['CCTV_GATEWAY_URL'],
    lastCheckedAt: checkedAt,
    detail: cctvGatewayUrl ? 'Local ONVIF gateway registered.' : 'HARDWARE DEPENDENT: Requires local ONVIF/RTSP bridge agent.',
  });

  const verified = connectors.filter((c) => c.status === 'configured_verified' || c.status === 'configured_unverified').length;
  const unconfigured = connectors.filter((c) => c.status === 'not_configured' || c.status === 'error').length;
  const sandbox = connectors.filter((c) => c.status === 'sandbox_mode').length;

  return {
    checkedAt,
    summary: {
      total: connectors.length,
      verified,
      unconfigured,
      sandbox,
      configuredCount: verified,
      unconfiguredCount: unconfigured,
      sandboxCount: sandbox,
      checkedAt: new Date().toISOString(),
    },
    connectors,
  };
}

export async function initializeIndianGatewayOrder(params: GatewayPaymentInitParams) {
  const transactionId = `TXN-IN-${crypto.randomBytes(4).toString('hex').toUpperCase()}`;
  const timestamp = new Date().toISOString();
  const amount = Number(params.amount);

  if (!Number.isFinite(amount) || amount <= 0) {
    return {
      httpStatus: 400,
      body: { success: false, error: 'Positive finite amount is required.' },
    };
  }

  if (params.gateway === 'razorpay') {
    const keyId = process.env.RAZORPAY_KEY_ID || '';
    const keySecret = process.env.RAZORPAY_KEY_SECRET || '';
    if (!keyId || !keySecret) {
      return {
        httpStatus: 503,
        body: {
          success: false,
          configured: false,
          gateway: 'razorpay',
          status: 'BLOCKED_MISSING_CREDENTIALS',
          missingEnvVars: ['RAZORPAY_KEY_ID', 'RAZORPAY_KEY_SECRET'],
          error: 'Razorpay credentials are not configured on the server.',
        },
      };
    }

    const authHeader = 'Basic ' + Buffer.from(`${keyId}:${keySecret}`).toString('base64');
    const resp = await fetch('https://api.razorpay.com/v1/orders', {
      method: 'POST',
      signal: AbortSignal.timeout(12_000),
      headers: {
        Authorization: authHeader,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        amount: Math.round(amount * 100), // paise
        currency: params.currency || 'INR',
        receipt: params.orderNumber || transactionId,
      }),
    });

    const data: any = await resp.json();
    if (!resp.ok) {
      return {
        httpStatus: resp.status,
        body: {
          success: false,
          gateway: 'razorpay',
          error: data?.error?.description || 'Razorpay order creation rejected.',
        },
      };
    }

    return {
      httpStatus: 200,
      body: {
        success: true,
        configured: true,
        gateway: 'razorpay',
        transactionId,
        orderId: data.id,
        amount,
        currency: data.currency || 'INR',
        key: keyId,
        timestamp,
      },
    };
  }

  if (params.gateway === 'cashfree') {
    const appId = process.env.CASHFREE_APP_ID || '';
    const secretKey = process.env.CASHFREE_SECRET_KEY || '';
    if (!appId || !secretKey) {
      return {
        httpStatus: 503,
        body: {
          success: false,
          configured: false,
          gateway: 'cashfree',
          status: 'BLOCKED_MISSING_CREDENTIALS',
          missingEnvVars: ['CASHFREE_APP_ID', 'CASHFREE_SECRET_KEY'],
          error: 'Cashfree credentials are not configured on the server.',
        },
      };
    }

    return {
      httpStatus: 503,
      body: {
        success: false,
        status: 'PROVIDER_ORDER_NOT_CREATED',
        error: 'Cashfree order creation requires a verified provider adapter.',
        configured: true,
        gateway: 'cashfree',
        transactionId,
        amount,
        currency: params.currency || 'INR',
        environment: process.env.CASHFREE_ENV || 'SANDBOX',
        timestamp,
      },
    };
  }

  if (params.gateway === 'payu') {
    const merchantKey = process.env.PAYU_MERCHANT_KEY || '';
    const salt = process.env.PAYU_MERCHANT_SALT || '';
    if (!merchantKey || !salt) {
      return {
        httpStatus: 503,
        body: {
          success: false,
          configured: false,
          gateway: 'payu',
          status: 'BLOCKED_MISSING_CREDENTIALS',
          missingEnvVars: ['PAYU_MERCHANT_KEY', 'PAYU_MERCHANT_SALT'],
          error: 'PayU credentials are not configured on the server.',
        },
      };
    }

    const hashStr = `${merchantKey}|${transactionId}|${amount.toFixed(2)}|Order ${
      params.orderNumber || transactionId
    }|Client|${params.clientEmail || ''}|||||||||||${salt}`;
    const hash = crypto.createHash('sha512').update(hashStr).digest('hex');

    return {
      httpStatus: 200,
      body: {
        success: true,
        configured: true,
        gateway: 'payu',
        transactionId,
        hash,
        merchantKey,
        amount,
        timestamp,
      },
    };
  }

  // Standard NPCI UPI Intent URI (uses tenant/merchant configured VPA rather than hardcoded demo VPA)
  const vpa = (params.vpa || process.env.MERCHANT_UPI_VPA || '').trim();
  if (!vpa) {
    return {
      httpStatus: 400,
      body: {
        success: false,
        configured: false,
        gateway: 'upi_qr',
        status: 'BLOCKED_MISSING_MERCHANT_VPA',
        error: 'Configure merchant UPI VPA in Business Setup Profile or MERCHANT_UPI_VPA.',
      },
    };
  }

  const merchantName = (params.merchantName || 'Succezo Business OS').trim();
  const upiUri = `upi://pay?pa=${encodeURIComponent(vpa)}&pn=${encodeURIComponent(
    merchantName
  )}&am=${amount.toFixed(2)}&cu=INR&tn=${encodeURIComponent(`Mandate ${params.orderNumber || transactionId}`)}`;

  return {
    httpStatus: 200,
    body: {
      success: true,
      configured: true,
      gateway: 'upi_qr',
      status: 'pending_customer_scan',
      transactionId,
      vpa,
      amount,
      currency: 'INR',
      upiUri,
      timestamp,
      instructions: 'Scan with any UPI app and verify UTR/reference before marking Paid.',
    },
  };
}
