import { BaseMicroserviceRepository } from '../_shared/standardServiceBase';
import type { ModuleRuntimeContext } from '../../platform/registry/types';

export class AiIntelligenceRepository extends BaseMicroserviceRepository {
  constructor(ctx: ModuleRuntimeContext) {
    super(ctx);
  }
}

export function createAiIntelligenceRepository(ctx: ModuleRuntimeContext): AiIntelligenceRepository {
  return new AiIntelligenceRepository(ctx);
}
