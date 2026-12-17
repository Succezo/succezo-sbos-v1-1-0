import type { NextFunction, Request, Response } from 'express';
import { platformEnv } from '../config/env';
import { ModuleOwnershipViolationError } from '../infrastructure/repository';

export class AppError extends Error {
  public readonly statusCode: number;
  public readonly code: string;
  public readonly details?: Record<string, unknown>;

  constructor(
    message: string,
    statusCode = 500,
    code = 'INTERNAL_ERROR',
    details?: Record<string, unknown>
  ) {
    super(message);
    this.name = 'AppError';
    this.statusCode = statusCode;
    this.code = code;
    this.details = details;
  }
}

export class ValidationError extends AppError {
  constructor(message: string, details?: Record<string, unknown>) {
    super(message, 400, 'VALIDATION_ERROR', details);
    this.name = 'ValidationError';
  }
}

export class UnauthorizedError extends AppError {
  constructor(message = 'Authentication required.') {
    super(message, 401, 'UNAUTHORIZED');
    this.name = 'UnauthorizedError';
  }
}

export class ForbiddenError extends AppError {
  constructor(message = 'Access denied.', details?: Record<string, unknown>) {
    super(message, 403, 'FORBIDDEN', details);
    this.name = 'ForbiddenError';
  }
}

export class NotFoundError extends AppError {
  constructor(message = 'Resource not found.') {
    super(message, 404, 'NOT_FOUND');
    this.name = 'NotFoundError';
  }
}

export class ConflictError extends AppError {
  constructor(message: string, details?: Record<string, unknown>) {
    super(message, 409, 'CONFLICT', details);
    this.name = 'ConflictError';
  }
}

export class ModuleUnavailableError extends AppError {
  constructor(moduleId: string, state: string) {
    super(
      `Microservice module '${moduleId}' is currently unavailable (state: ${state}).`,
      503,
      'MODULE_INACTIVE',
      { moduleId, state }
    );
    this.name = 'ModuleUnavailableError';
  }
}

export function createStandardErrorHandler() {
  return (err: unknown, req: Request, res: Response, _next: NextFunction) => {
    if (res.headersSent) return _next(err);
    const correlationId = req.correlationId || 'unknown';

    if (err instanceof ModuleOwnershipViolationError) {
      return res.status(err.statusCode).json({
        ok: false,
        code: err.code,
        error: err.message,
        moduleId: err.moduleId,
        requestedBucket: err.requestedBucket,
        correlationId,
      });
    }

    if (err instanceof AppError) {
      return res.status(err.statusCode).json({
        ok: false,
        code: err.code,
        error: err.message,
        ...(err.details ? { details: err.details } : {}),
        correlationId,
      });
    }

    if ((err as { status?: number })?.status === 413) {
      return res.status(413).json({ ok: false, code: 'PAYLOAD_TOO_LARGE', error: 'Request payload is too large.', correlationId });
    }
    // Handle malformed JSON body parser errors cleanly
    const anyErr = err as { status?: number; type?: string; message?: string };
    if (anyErr?.type === 'entity.parse.failed' || anyErr?.status === 400) {
      return res.status(400).json({
        ok: false,
        code: 'INVALID_JSON_PAYLOAD',
        error: 'Malformed JSON request payload.',
        correlationId,
      });
    }

    req.requestLogger?.error('Unhandled API exception', {
      error: anyErr?.message || String(err),
      path: req.originalUrl,
    });

    return res.status(500).json({
      ok: false,
      code: 'INTERNAL_SERVER_ERROR',
      error: platformEnv.isProduction
        ? 'An unexpected internal error occurred.'
        : anyErr?.message || 'An unexpected internal error occurred.',
      correlationId,
    });
  };
}
