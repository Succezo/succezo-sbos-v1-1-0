import { BaseMicroserviceRepository } from '../_shared/standardServiceBase';
import type { ModuleRuntimeContext } from '../../platform/registry/types';

export class GrowthReputationRepository extends BaseMicroserviceRepository {
  constructor(ctx: ModuleRuntimeContext) {
    super(ctx);
  }
}

export function createGrowthReputationRepository(ctx: ModuleRuntimeContext): GrowthReputationRepository {
  return new GrowthReputationRepository(ctx);
}
