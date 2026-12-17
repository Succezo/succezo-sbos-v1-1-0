import { BaseMicroserviceService } from '../_shared/standardServiceBase';
import type { ModuleRuntimeContext } from '../../platform/registry/types';
import type { IBlueprintServicesService } from './contract';
import { BlueprintServicesRepository, createBlueprintServicesRepository } from './repository';

export class BlueprintServicesService
  extends BaseMicroserviceService<BlueprintServicesRepository>
  implements IBlueprintServicesService
{
  constructor(ctx: ModuleRuntimeContext, repository = createBlueprintServicesRepository(ctx)) {
    super(ctx, repository);
  }
}

export function createBlueprintServicesService(ctx: ModuleRuntimeContext): BlueprintServicesService {
  return new BlueprintServicesService(ctx);
}
