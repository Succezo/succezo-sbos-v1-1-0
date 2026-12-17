import { BaseMicroserviceService } from '../_shared/standardServiceBase';
import type { ModuleRuntimeContext } from '../../platform/registry/types';
import type { IGrowthReputationService } from './contract';
import { GrowthReputationRepository, createGrowthReputationRepository } from './repository';

export class GrowthReputationService
  extends BaseMicroserviceService<GrowthReputationRepository>
  implements IGrowthReputationService
{
  constructor(ctx: ModuleRuntimeContext, repository = createGrowthReputationRepository(ctx)) {
    super(ctx, repository);
  }
}

export function createGrowthReputationService(ctx: ModuleRuntimeContext): GrowthReputationService {
  return new GrowthReputationService(ctx);
}
