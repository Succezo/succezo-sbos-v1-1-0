import { createStandardDomainModule } from '../_shared/createDomainModule';
import { CRM_ENGAGEMENT_CONTRACT } from './contract';
import { createCrmEngagementController } from './controller';
import { crmEngagementManifest } from './manifest';
import { CrmEngagementRepository, createCrmEngagementRepository } from './repository';
import { CrmEngagementService, createCrmEngagementService } from './service';

export const crmEngagementModule = createStandardDomainModule({
  manifest: crmEngagementManifest,
  createRouter: createCrmEngagementController,
  healthCheck: async (ctx) => createCrmEngagementService(ctx).getHealthTelemetry(),
});

export {
  crmEngagementManifest,
  CRM_ENGAGEMENT_CONTRACT,
  CrmEngagementRepository,
  createCrmEngagementRepository,
  CrmEngagementService,
  createCrmEngagementService,
};
