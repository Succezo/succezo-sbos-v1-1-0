import { createStandardDomainModule } from '../_shared/createDomainModule';
import { VERTICALS_ENTERPRISE_CONTRACT } from './contract';
import { createVerticalsEnterpriseController } from './controller';
import { verticalsEnterpriseManifest } from './manifest';
import { VerticalsEnterpriseRepository, createVerticalsEnterpriseRepository } from './repository';
import { VerticalsEnterpriseService, createVerticalsEnterpriseService } from './service';

export const verticalsEnterpriseModule = createStandardDomainModule({
  manifest: verticalsEnterpriseManifest,
  createRouter: createVerticalsEnterpriseController,
  healthCheck: async (ctx) => createVerticalsEnterpriseService(ctx).getHealthTelemetry(),
});

export {
  verticalsEnterpriseManifest,
  VERTICALS_ENTERPRISE_CONTRACT,
  VerticalsEnterpriseRepository,
  createVerticalsEnterpriseRepository,
  VerticalsEnterpriseService,
  createVerticalsEnterpriseService,
};
