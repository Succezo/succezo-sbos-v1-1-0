import { BaseMicroserviceService, type StandardServiceHealth } from '../_shared/standardServiceBase';
import type { ModuleRuntimeContext } from '../../platform/registry/types';
import type { ICorePlatformService } from './contract';
import { CorePlatformRepository, createCorePlatformRepository } from './repository';

export class CorePlatformService
  extends BaseMicroserviceService<CorePlatformRepository>
  implements ICorePlatformService
{
  constructor(ctx: ModuleRuntimeContext, repository = createCorePlatformRepository(ctx)) {
    super(ctx, repository);
  }

  public override async getHealthTelemetry(): Promise<StandardServiceHealth> {
    const dbHealth = await this.repository.getPersistenceHealth();
    return {
      ...(await super.getHealthTelemetry()),
      dbEngine: dbHealth.activeEngine,
      dbProvider: dbHealth.configuredProvider,
    };
  }
}

export function createCorePlatformService(ctx: ModuleRuntimeContext): CorePlatformService {
  return new CorePlatformService(ctx);
}
