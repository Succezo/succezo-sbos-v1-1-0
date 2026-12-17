export interface SecurityHeaderVerificationOptions {
  /** Reject microservice responses missing or failing HSTS/CSP verification (default: true). */
  strict?: boolean;
  /** Minimum acceptable Strict-Transport-Security max-age in seconds (default: 31536000 / 1 year). */
  minHstsMaxAgeSeconds?: number;
  /** Require includeSubDomains in Strict-Transport-Security (default: true). */
  requireHstsIncludeSubDomains?: boolean;
  /** Require frame-ancestors directive in Content-Security-Policy (default: true). */
  requireFrameAncestors?: boolean;
  /** Permit non-API document CSP directives like 'unsafe-inline' on script-src (default: false). */
  allowDocumentCsp?: boolean;
}

export interface HstsVerificationDetail {
  present: boolean;
  raw: string | null;
  maxAgeSeconds: number | null;
  includeSubDomains: boolean;
  preload: boolean;
  valid: boolean;
}

export interface CspVerificationDetail {
  present: boolean;
  raw: string | null;
  directives: Record<string, string[]>;
  hasDefaultSrc: boolean;
  hasFrameAncestors: boolean;
  hasUnsafeEval: boolean;
  hasWildcardDefaultSrc: boolean;
  valid: boolean;
}

export interface SecurityHeaderCheckResult {
  ok: boolean;
  url: string;
  status: number;
  hsts: HstsVerificationDetail;
  csp: CspVerificationDetail;
  violations: string[];
}

export interface SecurityHeaderVerificationSummary {
  totalVerified: number;
  passed: number;
  failed: number;
  lastVerifiedAt: string | null;
  lastViolation: {
    url: string;
    status: number;
    violations: string[];
    timestamp: string;
  } | null;
}

export class SecurityHeaderVerificationError extends Error {
  readonly code = 'SECURITY_HEADER_VERIFICATION_FAILED' as const;
  readonly url: string;
  readonly status: number;
  readonly violations: string[];
  readonly checkResult: SecurityHeaderCheckResult;

  constructor(result: SecurityHeaderCheckResult) {
    super(
      `Security header verification failed for ${result.url} (HTTP ${result.status}): ${result.violations.join('; ')}`
    );
    this.name = 'SecurityHeaderVerificationError';
    this.url = result.url;
    this.status = result.status;
    this.violations = result.violations;
    this.checkResult = result;
  }
}

const DEFAULT_MIN_HSTS_MAX_AGE = 31_536_000;

const verificationState: SecurityHeaderVerificationSummary = {
  totalVerified: 0,
  passed: 0,
  failed: 0,
  lastVerifiedAt: null,
  lastViolation: null,
};

export function parseCspDirectives(rawCsp: string): Record<string, string[]> {
  const directives: Record<string, string[]> = {};
  const parts = rawCsp
    .split(';')
    .map((segment) => segment.trim())
    .filter(Boolean);

  for (const part of parts) {
    const tokens = part.split(/\s+/).filter(Boolean);
    if (tokens.length === 0) continue;
    const directiveName = tokens[0].toLowerCase();
    // Per CSP spec, first occurrence of a directive wins
    if (!(directiveName in directives)) {
      directives[directiveName] = tokens.slice(1).map((t) => t.toLowerCase());
    }
  }
  return directives;
}

export function isMicroserviceApiTarget(input: RequestInfo | URL): boolean {
  const rawUrl =
    typeof input === 'string'
      ? input
      : input instanceof URL
        ? input.toString()
        : input.url;

  if (!rawUrl) return false;
  if (rawUrl.startsWith('/api/') || rawUrl === '/api') return true;

  try {
    const baseOrigin =
      typeof window !== 'undefined' && window.location?.origin
        ? window.location.origin
        : 'http://localhost:3000';
    const parsed = new URL(rawUrl, baseOrigin);
    if (typeof window !== 'undefined' && window.location?.origin && parsed.origin !== window.location.origin) {
      return false;
    }
    return parsed.pathname === '/api' || parsed.pathname.startsWith('/api/');
  } catch {
    return false;
  }
}

/**
 * Verifies Strict-Transport-Security (HSTS) and Content-Security-Policy (CSP)
 * response headers returned by internal microservices.
 */
export function verifyMicroserviceSecurityHeaders(
  response: Pick<Response, 'headers' | 'status' | 'type' | 'url'>,
  requestUrl: string,
  options: SecurityHeaderVerificationOptions = {}
): SecurityHeaderCheckResult {
  const minHstsMaxAge = options.minHstsMaxAgeSeconds ?? DEFAULT_MIN_HSTS_MAX_AGE;
  const requireIncludeSubDomains = options.requireHstsIncludeSubDomains ?? true;
  const requireFrameAncestors = options.requireFrameAncestors ?? true;
  const allowDocumentCsp = options.allowDocumentCsp ?? false;

  const violations: string[] = [];

  // 1. Strict-Transport-Security (HSTS) verification
  const rawHsts = response.headers.get('strict-transport-security');
  let maxAgeSeconds: number | null = null;
  let includeSubDomains = false;
  let preload = false;

  if (!rawHsts || !rawHsts.trim()) {
    violations.push('Missing Strict-Transport-Security (HSTS) header');
  } else {
    const hstsTokens = rawHsts
      .split(';')
      .map((part) => part.trim())
      .filter(Boolean);

    for (const token of hstsTokens) {
      const lower = token.toLowerCase();
      if (lower.startsWith('max-age=')) {
        const numStr = lower.slice('max-age='.length).replace(/^"|"$/g, '').trim();
        if (/^\d+$/.test(numStr)) {
          maxAgeSeconds = Number(numStr);
        }
      } else if (lower === 'includesubdomains') {
        includeSubDomains = true;
      } else if (lower === 'preload') {
        preload = true;
      }
    }

    if (maxAgeSeconds === null || !Number.isFinite(maxAgeSeconds)) {
      violations.push('Invalid Strict-Transport-Security max-age directive');
    } else if (maxAgeSeconds < minHstsMaxAge) {
      violations.push(
        `Weak Strict-Transport-Security max-age (${maxAgeSeconds}s < required ${minHstsMaxAge}s)`
      );
    }

    if (requireIncludeSubDomains && !includeSubDomains) {
      violations.push('Strict-Transport-Security missing required includeSubDomains directive');
    }
  }

  const hstsDetail: HstsVerificationDetail = {
    present: Boolean(rawHsts && rawHsts.trim()),
    raw: rawHsts,
    maxAgeSeconds,
    includeSubDomains,
    preload,
    valid:
      Boolean(rawHsts && rawHsts.trim()) &&
      maxAgeSeconds !== null &&
      maxAgeSeconds >= minHstsMaxAge &&
      (!requireIncludeSubDomains || includeSubDomains),
  };

  // 2. Content-Security-Policy (CSP) verification
  const rawCsp = response.headers.get('content-security-policy');
  let directives: Record<string, string[]> = {};
  let hasDefaultSrc = false;
  let hasFrameAncestors = false;
  let hasUnsafeEval = false;
  let hasWildcardDefaultSrc = false;

  if (!rawCsp || !rawCsp.trim()) {
    violations.push('Missing Content-Security-Policy (CSP) header');
  } else {
    directives = parseCspDirectives(rawCsp);
    const defaultSrcTokens = directives['default-src'] || [];
    const scriptSrcTokens = directives['script-src'] || [];
    const frameAncestorsTokens = directives['frame-ancestors'] || [];

    hasDefaultSrc = defaultSrcTokens.length > 0;
    hasFrameAncestors = frameAncestorsTokens.length > 0;
    hasWildcardDefaultSrc = defaultSrcTokens.includes('*');
    hasUnsafeEval =
      defaultSrcTokens.includes("'unsafe-eval'") || scriptSrcTokens.includes("'unsafe-eval'");

    if (!hasDefaultSrc) {
      violations.push('Content-Security-Policy missing required default-src directive');
    }
    if (hasWildcardDefaultSrc) {
      violations.push("Content-Security-Policy default-src must not allow wildcard '*'");
    }
    if (hasUnsafeEval) {
      violations.push("Content-Security-Policy must not allow 'unsafe-eval'");
    }
    if (!allowDocumentCsp && defaultSrcTokens.includes("'unsafe-inline'")) {
      violations.push("API Content-Security-Policy default-src must not allow 'unsafe-inline'");
    }
    if (requireFrameAncestors && !hasFrameAncestors) {
      violations.push('Content-Security-Policy missing required frame-ancestors directive');
    }
  }

  const cspDetail: CspVerificationDetail = {
    present: Boolean(rawCsp && rawCsp.trim()),
    raw: rawCsp,
    directives,
    hasDefaultSrc,
    hasFrameAncestors,
    hasUnsafeEval,
    hasWildcardDefaultSrc,
    valid:
      Boolean(rawCsp && rawCsp.trim()) &&
      hasDefaultSrc &&
      !hasWildcardDefaultSrc &&
      !hasUnsafeEval &&
      (allowDocumentCsp || !(directives['default-src'] || []).includes("'unsafe-inline'")) &&
      (!requireFrameAncestors || hasFrameAncestors),
  };

  const result: SecurityHeaderCheckResult = {
    ok: violations.length === 0,
    url: requestUrl || response.url || '',
    status: response.status,
    hsts: hstsDetail,
    csp: cspDetail,
    violations,
  };

  const nowIso = new Date().toISOString();
  verificationState.totalVerified += 1;
  verificationState.lastVerifiedAt = nowIso;
  if (result.ok) {
    verificationState.passed += 1;
  } else {
    verificationState.failed += 1;
    verificationState.lastViolation = {
      url: result.url,
      status: result.status,
      violations: [...result.violations],
      timestamp: nowIso,
    };
  }

  return result;
}

export function getSecurityHeaderVerificationSummary(): SecurityHeaderVerificationSummary {
  return {
    totalVerified: verificationState.totalVerified,
    passed: verificationState.passed,
    failed: verificationState.failed,
    lastVerifiedAt: verificationState.lastVerifiedAt,
    lastViolation: verificationState.lastViolation
      ? {
          ...verificationState.lastViolation,
          violations: [...verificationState.lastViolation.violations],
        }
      : null,
  };
}
