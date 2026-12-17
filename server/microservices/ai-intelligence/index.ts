import { createStandardDomainModule } from '../_shared/createDomainModule';
import { AI_INTELLIGENCE_CONTRACT } from './contract';
import { createAiIntelligenceController } from './controller';
import { aiIntelligenceManifest } from './manifest';
import { AiIntelligenceRepository, createAiIntelligenceRepository } from './repository';
import { AiIntelligenceService, createAiIntelligenceService } from './service';

export const aiIntelligenceModule = createStandardDomainModule({
  manifest: aiIntelligenceManifest,
  createRouter: createAiIntelligenceController,
  healthCheck: async (ctx) => createAiIntelligenceService(ctx).getHealthTelemetry(),
});

export {
  aiIntelligenceManifest,
  AI_INTELLIGENCE_CONTRACT,
  AiIntelligenceRepository,
  createAiIntelligenceRepository,
  AiIntelligenceService,
  createAiIntelligenceService,
};
