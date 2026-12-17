import { BaseMicroserviceRepository } from '../_shared/standardServiceBase';
import type { ModuleRuntimeContext } from '../../platform/registry/types';

export class LandingExperienceRepository extends BaseMicroserviceRepository {
  constructor(ctx: ModuleRuntimeContext) {
    super(ctx);
  }
}

export function createLandingExperienceRepository(ctx: ModuleRuntimeContext): LandingExperienceRepository {
  return new LandingExperienceRepository(ctx);
}
