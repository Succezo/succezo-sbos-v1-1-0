import { tenantScope } from '../tenantScope';
import type { NextFunction, Request, Response } from 'express';
import { sanitizeTenantId } from '../security';

/**
 * Resolves and sanitizes tenant context before domain handlers execute.
 * Authenticated callers keep their verified tenantId; public endpoints resolve safely to a sanitized ID.
 */
export function createTenantContextMiddleware() {
  return (req: Request, _res: Response, next: NextFunction) => {
    const candidate =
      req.auth?.tenantId ||
      req.serviceAuth?.tenantId ||
      'default-workspace';
    req.tenantId = sanitizeTenantId(candidate);
    return tenantScope.run(req.tenantId, next);
  };
}
