import { BaseMicroserviceRepository } from '../_shared/standardServiceBase';
import type { ModuleRuntimeContext } from '../../platform/registry/types';

export class CorePlatformRepository extends BaseMicroserviceRepository {
  constructor(ctx: ModuleRuntimeContext) {
    super(ctx);
  }
}

export function createCorePlatformRepository(ctx: ModuleRuntimeContext): CorePlatformRepository {
  return new CorePlatformRepository(ctx);
}
