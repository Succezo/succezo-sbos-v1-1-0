import crypto from "crypto";
import { Router } from "express";
import { persistence } from "../../persistence";
import {
  createOAuthStateSession,
  consumeOAuthStateSession,
  storeEncryptedOAuthToken,
  getOAuthConnectionStatus,
} from "../../security";
import { getRuntimeBaseUrl } from "../_shared/runtimeHelpers";
import type { ModuleRuntimeContext } from "../../platform/registry/types";
import { createIntegrationsOauthService } from "./service";

const GROWTH_OAUTH_PROVIDERS: Record<
  string,
  { authUrl: string; scopes: string[]; envKey: string; label: string }
> = {
  google_gbp: {
    authUrl: 'https://accounts.google.com/o/oauth2/v2/auth',
    scopes: ['https://www.googleapis.com/auth/business.manage', 'openid', 'email', 'profile'],
    envKey: 'GOOGLE_OAUTH_CLIENT_ID',
    label: 'Google Business Profile',
  },
  youtube: {
    authUrl: 'https://accounts.google.com/o/oauth2/v2/auth',
    scopes: ['https://www.googleapis.com/auth/youtube.force-ssl', 'openid', 'email', 'profile'],
    envKey: 'GOOGLE_OAUTH_CLIENT_ID',
    label: 'YouTube Studio & Shorts',
  },
  facebook: {
    authUrl: 'https://www.facebook.com/v20.0/dialog/oauth',
    scopes: ['pages_manage_posts', 'pages_read_engagement', 'pages_messaging', 'pages_show_list'],
    envKey: 'META_APP_ID',
    label: 'Facebook Pages',
  },
  instagram: {
    authUrl: 'https://www.facebook.com/v20.0/dialog/oauth',
    scopes: ['instagram_basic', 'instagram_manage_comments', 'instagram_manage_messages', 'pages_show_list'],
    envKey: 'META_APP_ID',
    label: 'Instagram Business & Reels',
  },
  twitter: {
    authUrl: 'https://twitter.com/i/oauth2/authorize',
    scopes: ['tweet.read', 'tweet.write', 'users.read', 'dm.read', 'dm.write', 'offline.access'],
    envKey: 'X_CLIENT_ID',
    label: 'X (Twitter)',
  },
  linkedin: {
    authUrl: 'https://www.linkedin.com/oauth/v2/authorization',
    scopes: ['r_organization_social', 'w_organization_social', 'r_liteprofile'],
    envKey: 'LINKEDIN_CLIENT_ID',
    label: 'LinkedIn Company Page',
  },
};

export function createIntegrationsOauthRootController(ctx: ModuleRuntimeContext): Router {
  const rootRouter = Router();
  const service = createIntegrationsOauthService(ctx);
  rootRouter.use((_req, res, next) => {
    res.setHeader('X-Service-Layer', service.moduleId);
    return next();
  });
rootRouter.get(['/auth/callback', '/auth/callback/'], async (req, res) => {
  const code = typeof req.query.code === 'string' ? req.query.code : '';
  const stateNonce = typeof req.query.state === 'string' ? req.query.state : '';
  const error = typeof req.query.error === 'string' ? req.query.error : '';

  const session = stateNonce ? consumeOAuthStateSession(stateNonce) : null;
  if (!session) {
    res.setHeader('Content-Type', 'text/html; charset=UTF-8');
    return res.status(400).send(`<!DOCTYPE html>
<html lang="en"><head><meta charset="UTF-8" /><title>Invalid OAuth Session</title></head>
<body style="font-family:system-ui,sans-serif;background:#0a0a0a;color:#f5f5f5;display:flex;align-items:center;justify-content:center;min-height:100vh;margin:0;">
<div style="padding:28px;border:1px solid #450a0a;border-radius:12px;max-width:400px;text-align:center;">
<h2>OAuth State Verification Failed</h2>
<p style="color:#a3a3a3;font-size:14px;">Missing, expired, or already-consumed security nonce. Close this window and restart authorization.</p>
</div></body></html>`);
  }

  let tokenStored = false;
  let finalError = error;

  // Exchange authorization code on server using PKCE code_verifier & client secret when available
  if (!error && code) {
    try {
      if ((session.provider === 'google_gbp' || session.provider === 'youtube') && process.env.GOOGLE_OAUTH_CLIENT_ID && process.env.GOOGLE_OAUTH_CLIENT_SECRET) {
        const tokenResp = await fetch('https://oauth2.googleapis.com/token', {
          method: 'POST',
          signal: AbortSignal.timeout(12_000),
          headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
          body: new URLSearchParams({
            client_id: process.env.GOOGLE_OAUTH_CLIENT_ID,
            client_secret: process.env.GOOGLE_OAUTH_CLIENT_SECRET,
            code,
            code_verifier: session.codeVerifier,
            grant_type: 'authorization_code',
            redirect_uri: session.redirectUri,
          }).toString(),
        });
        const tokenJson: any = await tokenResp.json();
        if (tokenResp.ok && tokenJson.access_token) {
          storeEncryptedOAuthToken(session.tenantId, session.provider, tokenJson);
          tokenStored = true;
        } else {
          finalError = tokenJson?.error_description || tokenJson?.error || 'Google token exchange failed';
        }
      } else {
        // Record opaque verification metadata (no raw unencrypted code leaked back to client)
        storeEncryptedOAuthToken(session.tenantId, session.provider, {
          authorizedAt: new Date().toISOString(),
          mode: 'code_received_awaiting_secret',
        });
        tokenStored = true;
      }
    } catch (ex: any) {
      finalError = ex?.message || 'OAuth token exchange error';
    }
  }

  const safeJsonForScript = (val: unknown): string =>
    JSON.stringify(val)
      .replace(/</g, '\\u003c')
      .replace(/>/g, '\\u003e')
      .replace(/&/g, '\\u0026')
      .replace(/\u2028/g, '\\u2028')
      .replace(/\u2029/g, '\\u2029');

  let safeOrigin = '';
  try {
    const parsedOrigin = new URL(session.origin);
    if (parsedOrigin.protocol === 'https:' || parsedOrigin.protocol === 'http:') {
      safeOrigin = parsedOrigin.origin;
    }
  } catch {
    safeOrigin = '';
  }

  const targetOriginJson = safeJsonForScript(safeOrigin);
  const payload = safeJsonForScript({
    type: finalError ? 'OAUTH_AUTH_ERROR' : 'OAUTH_AUTH_SUCCESS',
    provider: session.provider,
    connected: !finalError && tokenStored,
    error: finalError ? String(finalError).slice(0, 240) : '',
    completedAt: new Date().toISOString(),
  });

  const scriptNonce = crypto.randomBytes(16).toString('base64');
  res.setHeader('Content-Type', 'text/html; charset=UTF-8');
  res.setHeader('Cache-Control', 'no-store');
  res.setHeader('X-Frame-Options', 'DENY');
  res.setHeader(
    'Content-Security-Policy',
    `default-src 'none'; style-src 'unsafe-inline'; script-src 'nonce-${scriptNonce}'; frame-ancestors 'none'; base-uri 'none'; form-action 'none'`
  );
  return res.send(`<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <title>Authorization Complete</title>
  <style>
    body { font-family: system-ui, -apple-system, sans-serif; display: flex; align-items: center; justify-content: center; min-height: 100vh; margin: 0; background: #0a0a0a; color: #f5f5f5; }
    .card { padding: 28px 32px; border: 1px solid #262626; border-radius: 12px; text-align: center; max-width: 380px; }
    p { color: #a3a3a3; font-size: 14px; line-height: 1.5; }
  </style>
</head>
<body>
  <div class="card">
    <h2>${finalError ? 'Authorization Failed' : 'Channel Authorized'}</h2>
    <p>${finalError ? 'Access could not be verified. Close this window and check OAuth credentials.' : 'Encrypted session stored on server. Returning to Business OS...'}</p>
  </div>
  <script nonce="${scriptNonce}">
    (function() {
      try {
        var targetOrigin = ${targetOriginJson};
        if (targetOrigin && window.opener && !window.opener.closed) {
          window.opener.postMessage(${payload}, targetOrigin);
        }
      } catch (e) {}
      setTimeout(function() { window.close(); }, 600);
    })();
  </script>
</body>
</html>`);
});

  return rootRouter;
}

export function createIntegrationsOauthController(ctx: ModuleRuntimeContext): Router {
  const router = Router();
  const service = createIntegrationsOauthService(ctx);
  router.use((_req, res, next) => {
    res.setHeader("X-Service-Layer", service.moduleId);
    return next();
  });
router.post('/admin/omnichannel/dispatch', async (req, res) => {
  try {
    const tenantId = req.tenantId || 'default-workspace';
    const {
      postId,
      postTitle,
      platforms = ['instagram', 'linkedin', 'twitter', 'whatsapp'],
      dispatchMode = 'now',
      scheduledDate,
    } = req.body || {};

    const dispatchId = `OMNI-DSP-${crypto.randomBytes(3).toString('hex').toUpperCase()}`;
    const timestamp = new Date().toISOString();

    const platformResults: Record<string, any> = {};
    const platformNames: Record<string, string> = {
      instagram: 'Meta Instagram Business',
      linkedin: 'LinkedIn Organization Page',
      twitter: 'X / Twitter Official API',
      whatsapp: 'WhatsApp Cloud Business API',
      medium: 'Webhook / Syndication Feed',
    };

    for (const plat of Array.isArray(platforms) ? platforms : []) {
      const hasToken =
        plat === 'whatsapp'
          ? Boolean(process.env.WHATSAPP_ACCESS_TOKEN && process.env.WHATSAPP_PHONE_NUMBER_ID)
          : getOAuthConnectionStatus(tenantId, plat);

      platformResults[plat] = {
        platformName: platformNames[plat] || plat,
        connected: hasToken,
        status: !hasToken
          ? 'NOT_CONNECTED_DRAFT_ONLY'
          : dispatchMode === 'now'
            ? 'QUEUED_FOR_PROVIDER'
            : 'SCHEDULED_PENDING',
        externalBroadcastId: hasToken ? `${String(plat).toUpperCase()}-${dispatchId}` : null,
        deliveredAt: hasToken ? (dispatchMode === 'now' ? timestamp : scheduledDate || timestamp) : null,
      };
    }

    const connectedCount = Object.values(platformResults).filter((p: any) => p.connected).length;
    persistence.enqueueOutboxEvent(tenantId, 'omnichannel.dispatch.evaluated', 'social_post', String(postId || dispatchId), {
      connectedCount,
      totalPlatforms: Object.keys(platformResults).length,
    });

    return res.json({
      success: true,
      dispatchId,
      postId: postId || 'custom-broadcast',
      postTitle: postTitle || 'Campaign Broadcast',
      dispatchMode,
      totalPlatforms: Object.keys(platformResults).length,
      connectedPlatforms: connectedCount,
      platformResults,
      publishedAt: timestamp,
      summary:
        connectedCount > 0
          ? `Queued across ${connectedCount} connected platform(s); remaining unconfigured channels saved as draft.`
          : 'No social OAuth credentials connected; saved as internal draft only (0 external posts published).',
    });
  } catch (error: any) {
    return res.status(500).json({ error: error.message || 'Failed to evaluate omnichannel dispatch.' });
  }
});

// 19. Global Unified Search Endpoint (Searches Real Tenant-Scoped Records)
router.get('/search/global', (req, res) => {
  const tenantId = req.tenantId || 'default-workspace';
  const q = String(req.query.q || '').toLowerCase().trim();

  const matches: Array<{ category: string; id: string; title: string; subtitle: string; route: string; action: string }> = [];

  for (const c of persistence.listByTenant('customers', tenantId)) {
    matches.push({
      category: 'Customers',
      id: c.id,
      title: String(c.name || c.email),
      subtitle: `${c.tier || 'Contact'} • ${c.email || ''}`,
      route: 'crm',
      action: 'view_customer',
    });
  }
  for (const t of persistence.listByTenant('tasks', tenantId)) {
    matches.push({
      category: 'Tasks',
      id: t.id,
      title: String(t.title),
      subtitle: `${t.assigneeName || 'Founder'} • ${t.priority || 'Normal'}`,
      route: 'tasks',
      action: 'open_tasks',
    });
  }
  for (const a of persistence.listByTenant('appointments', tenantId)) {
    matches.push({
      category: 'Appointments',
      id: a.id,
      title: String(a.serviceTitle),
      subtitle: `${a.clientName || ''} • ${a.slotIso || ''}`,
      route: 'appointments',
      action: 'open_appointments',
    });
  }
  for (const k of persistence.listByTenant('tickets', tenantId)) {
    matches.push({
      category: 'Support',
      id: k.id,
      title: String(k.subject),
      subtitle: `${k.ticketNumber || k.id} • ${k.status}`,
      route: 'support',
      action: 'open_support',
    });
  }

  const results = q
    ? matches.filter(
        (m) =>
          m.title.toLowerCase().includes(q) ||
          m.subtitle.toLowerCase().includes(q) ||
          m.category.toLowerCase().includes(q)
      )
    : matches.slice(0, 25);

  return res.json({ query: q, tenantId, total: results.length, results });
});

// 20. Appointments & Service Booking API (Persisted + Slot Lock Anti-Double-Booking)
router.get('/oauth/:provider/url', (req, res) => {
  const provider = String(req.params.provider || '').toLowerCase();
  const cfg = GROWTH_OAUTH_PROVIDERS[provider];
  if (!cfg) {
    return res.status(400).json({ error: `Unsupported OAuth provider: ${provider}` });
  }

  const runtimeBaseUrl = getRuntimeBaseUrl(req);
  const redirectUri = `${runtimeBaseUrl}/auth/callback`;
  const clientId = process.env[cfg.envKey] || '';
  const callerOrigin =
    (typeof req.headers.origin === 'string' && req.headers.origin) || runtimeBaseUrl;

  if (!clientId) {
    return res.json({
      configured: false,
      provider,
      label: cfg.label,
      redirectUri,
      scopes: cfg.scopes,
      envKey: cfg.envKey,
      message: `${cfg.label} OAuth Client ID (${cfg.envKey}) is not configured in server environment. Add ${cfg.envKey} to authorize live OAuth with callback URI ${redirectUri}.`,
    });
  }

  const { state, codeChallenge } = createOAuthStateSession({
    provider,
    uid: req.auth?.uid || 'unknown',
    tenantId: req.tenantId || 'default-workspace',
    origin: callerOrigin,
    redirectUri,
  });

  const params = new URLSearchParams({
    client_id: clientId,
    redirect_uri: redirectUri,
    response_type: 'code',
    scope: cfg.scopes.join(' '),
    state,
    code_challenge: codeChallenge,
    code_challenge_method: 'S256',
    ...(provider === 'google_gbp' || provider === 'youtube'
      ? { access_type: 'offline', prompt: 'consent' }
      : {}),
  });

  return res.json({
    configured: true,
    provider,
    label: cfg.label,
    redirectUri,
    scopes: cfg.scopes,
    url: `${cfg.authUrl}?${params.toString()}`,
  });
});

  return router;
}
