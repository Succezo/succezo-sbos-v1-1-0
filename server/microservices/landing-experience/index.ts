import { createStandardDomainModule } from '../_shared/createDomainModule';
import { LANDING_EXPERIENCE_CONTRACT } from './contract';
import { createLandingExperienceController } from './controller';
import { landingExperienceManifest } from './manifest';
import { LandingExperienceRepository, createLandingExperienceRepository } from './repository';
import { LandingExperienceService, createLandingExperienceService } from './service';

export const landingExperienceModule = createStandardDomainModule({
  manifest: landingExperienceManifest,
  createRouter: createLandingExperienceController,
  healthCheck: async (ctx) => createLandingExperienceService(ctx).getHealthTelemetry(),
});

export {
  landingExperienceManifest,
  LANDING_EXPERIENCE_CONTRACT,
  LandingExperienceRepository,
  createLandingExperienceRepository,
  LandingExperienceService,
  createLandingExperienceService,
};
