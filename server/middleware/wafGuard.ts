import type { NextFunction, Request, Response } from 'express';

export type WafCategory = 'sqli' | 'xss' | 'traversal';

export interface WafMatchResult {
  blocked: boolean;
  ruleId?: string;
  category?: WafCategory;
  target?: string;
}

interface WafRule {
  id: string;
  category: WafCategory;
  pattern: RegExp;
  allowInRichHtml?: boolean;
}

/**
 * Linear-time ingress WAF rules mirroring `/deploy/caddy/waf-rules.caddy` so both the
 * Caddy/Docker edge proxy and direct Express deployments enforce identical SQLi, XSS,
 * and traversal protections.
 */
const WAF_RULES: readonly WafRule[] = [
  {
    id: 'WAF-SQLI-942100',
    category: 'sqli',
    pattern: /\bunion(?:\s+|\/\*[^*]*\*\/)+(?:all\s+)?select\b/i,
  },
  {
    id: 'WAF-SQLI-942101',
    category: 'sqli',
    pattern: /(?:'|"|\b\d+)\s*(?:or|and)\s+(?:\d+\s*=\s*\d+|'[^']{0,40}'\s*=\s*'[^']{0,40}|true\b)/i,
  },
  {
    id: 'WAF-SQLI-942102',
    category: 'sqli',
    pattern: /;\s*(?:drop|delete|truncate|alter|exec|execute|shutdown)\s+(?:table|database|schema|index|view|procedure|xp_)/i,
  },
  {
    id: 'WAF-SQLI-942103',
    category: 'sqli',
    pattern: /\b(?:sleep|benchmark|pg_sleep|extractvalue|updatexml|load_file)\s*\(|\bwaitfor\s+delay\b|\b(?:information_schema|xp_cmdshell|into\s+(?:out|dump)file)\b/i,
  },
  {
    id: 'WAF-XSS-941100',
    category: 'xss',
    pattern: /<\s*\/?\s*(?:script|iframe|object|embed|applet|base)\b/i,
  },
  {
    id: 'WAF-XSS-941101',
    category: 'xss',
    pattern: /(?:javascript|vbscript|livescript)\s*:|data\s*:\s*text\/(?:html|javascript)/i,
  },
  {
    id: 'WAF-XSS-941102',
    category: 'xss',
    pattern: /\bon(?:error|load|click|dblclick|mouseover|mouseenter|focus|blur|input|submit|toggle|animationstart)\s*=/i,
  },
  {
    id: 'WAF-XSS-941103',
    category: 'xss',
    pattern: /(?:document\.(?:cookie|domain|write|location)|window\.location\s*=|\beval\s*\(|String\.fromCharCode\s*\()/i,
  },
  {
    id: 'WAF-XSS-941104',
    category: 'xss',
    pattern: /<\s*svg\b[^>]{0,120}\bon[a-z]{2,18}\s*=/i,
    allowInRichHtml: false,
  },
  {
    id: 'WAF-LFI-930100',
    category: 'traversal',
    pattern: /(?:\.\.[/\\]|%2e%2e|%252e%252e|\/etc\/passwd|\/proc\/self|\/\.(?:env|git|htaccess|htpasswd)\b)/i,
  },
];

const RICH_HTML_FIELD_NAMES = new Set([
  'html',
  'htmlcontent',
  'bodyhtml',
  'templatehtml',
  'emailhtml',
  'markup',
  'richtext',
]);

function safeDecode(raw: string): string {
  try {
    return decodeURIComponent(raw.replace(/\+/g, ' '));
  } catch {
    return raw;
  }
}

export function inspectWafString(
  rawValue: string,
  target: string,
  options?: { richHtmlField?: boolean }
): WafMatchResult {
  if (!rawValue || rawValue.length > 32_768) {
    // Still check first 8KB of oversized strings to avoid skipping attack prefixes
    if (!rawValue) return { blocked: false };
    rawValue = rawValue.slice(0, 8192);
  }
  const candidates = [rawValue];
  if (rawValue.includes('%')) {
    const decoded = safeDecode(rawValue);
    if (decoded !== rawValue) candidates.push(decoded);
  }

  for (const candidate of candidates) {
    for (const rule of WAF_RULES) {
      if (options?.richHtmlField && rule.allowInRichHtml) continue;
      if (rule.pattern.test(candidate)) {
        return {
          blocked: true,
          ruleId: rule.id,
          category: rule.category,
          target,
        };
      }
    }
  }
  return { blocked: false };
}

export function inspectWafPayload(
  value: unknown,
  target = 'body',
  depth = 0,
  fieldKey = ''
): WafMatchResult {
  if (depth > 8 || value === null || value === undefined) {
    return { blocked: false };
  }
  if (typeof value === 'string') {
    const richHtmlField = RICH_HTML_FIELD_NAMES.has(fieldKey.toLowerCase());
    return inspectWafString(value, target, { richHtmlField });
  }
  if (Array.isArray(value)) {
    for (let i = 0; i < Math.min(value.length, 64); i++) {
      const hit = inspectWafPayload(value[i], `${target}[${i}]`, depth + 1, fieldKey);
      if (hit.blocked) return hit;
    }
    return { blocked: false };
  }
  if (typeof value === 'object') {
    const entries = Object.entries(value as Record<string, unknown>);
    for (let i = 0; i < Math.min(entries.length, 128); i++) {
      const [k, v] = entries[i];
      const keyHit = inspectWafString(k, `${target}.key(${k})`);
      if (keyHit.blocked) return keyHit;
      const valHit = inspectWafPayload(v, `${target}.${k}`, depth + 1, k);
      if (valHit.blocked) return valHit;
    }
  }
  return { blocked: false };
}

/**
 * Defense-in-depth Express WAF ingress guard inspecting request path, query string,
 * untrusted headers, and parsed JSON/form bodies for SQLi, XSS, and path traversal.
 */
export function createWafIngressMiddleware() {
  return (req: Request, res: Response, next: NextFunction) => {
    // Allow static dev module paths without unnecessary inspection overhead
    if (req.path.startsWith('/@') || req.path.startsWith('/node_modules/')) {
      return next();
    }

    const edgeVerified = req.headers['x-edge-waf'] === 'caddy-verified';
    res.setHeader('X-WAF-Engine', edgeVerified ? 'caddy+succezo-ingress-waf' : 'succezo-ingress-waf');

    // 1. Inspect raw URL path & query string
    const rawUrl = req.originalUrl || req.url || '';
    const urlHit = inspectWafString(rawUrl, 'url');
    if (urlHit.blocked) {
      res.setHeader('X-WAF-Action', 'block');
      res.setHeader('X-WAF-Rule', urlHit.ruleId || 'WAF-URL');
      return res.status(403).json({
        ok: false,
        code: 'WAF_BLOCKED',
        ruleId: urlHit.ruleId,
        category: urlHit.category,
        error: 'Request blocked by ingress WAF policy.',
        correlationId: req.correlationId,
      });
    }

    // 2. Inspect untrusted headers (User-Agent, Referer)
    const inspectableHeaders: Array<[string, unknown]> = [
      ['user-agent', req.headers['user-agent']],
      ['referer', req.headers.referer],
    ];
    for (const [headerName, headerVal] of inspectableHeaders) {
      if (typeof headerVal === 'string' && headerVal.length > 0) {
        const hdrHit = inspectWafString(headerVal, `header:${headerName}`);
        if (hdrHit.blocked) {
          res.setHeader('X-WAF-Action', 'block');
          res.setHeader('X-WAF-Rule', hdrHit.ruleId || 'WAF-HEADER');
          return res.status(403).json({
            ok: false,
            code: 'WAF_BLOCKED',
            ruleId: hdrHit.ruleId,
            category: hdrHit.category,
            error: 'Request blocked by ingress WAF policy.',
            correlationId: req.correlationId,
          });
        }
      }
    }

    // 3. Inspect parsed query object & API request body
    if (req.query && typeof req.query === 'object') {
      const queryHit = inspectWafPayload(req.query, 'query');
      if (queryHit.blocked) {
        res.setHeader('X-WAF-Action', 'block');
        res.setHeader('X-WAF-Rule', queryHit.ruleId || 'WAF-QUERY');
        return res.status(403).json({
          ok: false,
          code: 'WAF_BLOCKED',
          ruleId: queryHit.ruleId,
          category: queryHit.category,
          error: 'Request blocked by ingress WAF policy.',
          correlationId: req.correlationId,
        });
      }
    }

    if (req.path.startsWith('/api') && req.body && typeof req.body === 'object') {
      const bodyHit = inspectWafPayload(req.body, 'body');
      if (bodyHit.blocked) {
        res.setHeader('X-WAF-Action', 'block');
        res.setHeader('X-WAF-Rule', bodyHit.ruleId || 'WAF-BODY');
        return res.status(403).json({
          ok: false,
          code: 'WAF_BLOCKED',
          ruleId: bodyHit.ruleId,
          category: bodyHit.category,
          error: 'Request blocked by ingress WAF policy.',
          correlationId: req.correlationId,
        });
      }
    }

    res.setHeader('X-WAF-Status', 'clean');
    return next();
  };
}
