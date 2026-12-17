import { BaseMicroserviceRepository } from '../_shared/standardServiceBase';
import type { ModuleRuntimeContext } from '../../platform/registry/types';

export class BlueprintServicesRepository extends BaseMicroserviceRepository {
  constructor(ctx: ModuleRuntimeContext) {
    super(ctx);
  }
}

export function createBlueprintServicesRepository(ctx: ModuleRuntimeContext): BlueprintServicesRepository {
  return new BlueprintServicesRepository(ctx);
}
