import { BaseMicroserviceService } from '../_shared/standardServiceBase';
import type { ModuleRuntimeContext } from '../../platform/registry/types';
import type { ILandingExperienceService } from './contract';
import { LandingExperienceRepository, createLandingExperienceRepository } from './repository';

export class LandingExperienceService
  extends BaseMicroserviceService<LandingExperienceRepository>
  implements ILandingExperienceService
{
  constructor(ctx: ModuleRuntimeContext, repository = createLandingExperienceRepository(ctx)) {
    super(ctx, repository);
  }
}

export function createLandingExperienceService(ctx: ModuleRuntimeContext): LandingExperienceService {
  return new LandingExperienceService(ctx);
}
