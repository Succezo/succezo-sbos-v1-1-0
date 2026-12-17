import type { NextFunction, Request, Response } from 'express';

const FORBIDDEN_KEYS = new Set(['__proto__', 'constructor', 'prototype']);

/**
 * Recursively strips prototype-pollution keys and null bytes from untrusted JSON payloads,
 * query parameters, and route parameters without mutating legitimate business data.
 */
export function sanitizeUntrustedValue(value: unknown, depth = 0): unknown {
  if (depth > 16 || value === null || value === undefined) return value;

  if (typeof value === 'string') {
    return value.includes('\0') ? value.replace(/\0/g, '') : value;
  }

  if (Array.isArray(value)) {
    return value.map((item) => sanitizeUntrustedValue(item, depth + 1));
  }

  if (typeof value === 'object') {
    const clean: Record<string, unknown> = {};
    for (const [key, val] of Object.entries(value as Record<string, unknown>)) {
      if (FORBIDDEN_KEYS.has(key)) continue;
      clean[key] = sanitizeUntrustedValue(val, depth + 1);
    }
    return clean;
  }

  return value;
}

export function createInputSanitizerMiddleware() {
  return (req: Request, _res: Response, next: NextFunction) => {
    if (req.body && typeof req.body === 'object') {
      req.body = sanitizeUntrustedValue(req.body);
    }
    if (req.query && typeof req.query === 'object') {
      Object.defineProperty(req, 'query', {
        configurable: true,
        value: sanitizeUntrustedValue(req.query),
      });
    }
    if (req.params && typeof req.params === 'object') {
      for (const key of Object.keys(req.params)) {
        if (FORBIDDEN_KEYS.has(key)) continue;
        if (typeof req.params[key] === 'string') {
          req.params[key] = req.params[key].replace(/\0/g, '');
        }
      }
    }
    return next();
  };
}
