import { createStandardDomainModule } from '../_shared/createDomainModule';
import { GROWTH_REPUTATION_CONTRACT } from './contract';
import { createGrowthReputationController } from './controller';
import { growthReputationManifest } from './manifest';
import { GrowthReputationRepository, createGrowthReputationRepository } from './repository';
import { GrowthReputationService, createGrowthReputationService } from './service';

export const growthReputationModule = createStandardDomainModule({
  manifest: growthReputationManifest,
  createRouter: createGrowthReputationController,
  healthCheck: async (ctx) => createGrowthReputationService(ctx).getHealthTelemetry(),
});

export {
  growthReputationManifest,
  GROWTH_REPUTATION_CONTRACT,
  GrowthReputationRepository,
  createGrowthReputationRepository,
  GrowthReputationService,
  createGrowthReputationService,
};
