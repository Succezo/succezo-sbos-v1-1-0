import { Router } from 'express';
import { universalPlatformRouter } from '../../routes/universalPlatformRouter';
import {
  buildMicroservicesGatewayRouter,
  platformModulesRouter,
} from '../../services/moduleGatewayRouter';
import type { ModuleRuntimeContext } from '../../platform/registry/types';
import { createBlueprintServicesService } from './service';

export function createBlueprintServicesController(ctx: ModuleRuntimeContext): Router {
  const router = Router();
  const service = createBlueprintServicesService(ctx);
  router.use((_req, res, next) => {
    res.setHeader("X-Service-Layer", service.moduleId);
    return next();
  });
  router.use('/platform/modules', platformModulesRouter);
  router.use('/services', buildMicroservicesGatewayRouter());
  router.use('/', universalPlatformRouter);
  return router;
}
