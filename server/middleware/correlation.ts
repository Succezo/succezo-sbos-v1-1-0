import crypto from 'crypto';
import type { NextFunction, Request, Response } from 'express';
import { platformLogger, type ILogger } from '../infrastructure/logger';

declare global {
  namespace Express {
    interface Request {
      correlationId?: string;
      requestLogger?: ILogger;
      requestStartedAt?: number;
    }
  }
}

const CORRELATION_ID_REGEX = /^[a-zA-Z0-9._-]{4,96}$/;

export function createCorrelationMiddleware() {
  return (req: Request, res: Response, next: NextFunction) => {
    const incoming = String(req.headers['x-correlation-id'] || '').trim();
    const correlationId = CORRELATION_ID_REGEX.test(incoming)
      ? incoming
      : `req-${Date.now().toString(36)}-${crypto.randomBytes(4).toString('hex')}`;

    req.correlationId = correlationId;
    req.requestStartedAt = Date.now();
    req.requestLogger = platformLogger.child({
      correlationId,
      tenantId: typeof req.headers['x-tenant-id'] === 'string' ? req.headers['x-tenant-id'] : undefined,
    });

    res.setHeader('X-Correlation-Id', correlationId);

    res.on('finish', () => {
      if (!req.path.startsWith('/api')) return;
      const durationMs = Date.now() - (req.requestStartedAt || Date.now());
      const level = res.statusCode >= 500 ? 'error' : res.statusCode >= 400 ? 'warn' : 'info';
      req.requestLogger?.[level]('API request completed', {
        method: req.method,
        path: req.originalUrl,
        statusCode: res.statusCode,
        durationMs,
        tenantId: req.tenantId || 'default-workspace',
      });
    });

    return next();
  };
}
