import { BaseMicroserviceService } from '../_shared/standardServiceBase';
import type { ModuleRuntimeContext } from '../../platform/registry/types';
import type { IAiIntelligenceService } from './contract';
import { AiIntelligenceRepository, createAiIntelligenceRepository } from './repository';

export class AiIntelligenceService
  extends BaseMicroserviceService<AiIntelligenceRepository>
  implements IAiIntelligenceService
{
  constructor(ctx: ModuleRuntimeContext, repository = createAiIntelligenceRepository(ctx)) {
    super(ctx, repository);
  }
}

export function createAiIntelligenceService(ctx: ModuleRuntimeContext): AiIntelligenceService {
  return new AiIntelligenceService(ctx);
}
