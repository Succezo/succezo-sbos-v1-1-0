import { createStandardDomainModule } from '../_shared/createDomainModule';
import { BLUEPRINT_SERVICES_CONTRACT } from './contract';
import { createBlueprintServicesController } from './controller';
import { blueprintServicesManifest } from './manifest';
import { BlueprintServicesRepository, createBlueprintServicesRepository } from './repository';
import { BlueprintServicesService, createBlueprintServicesService } from './service';

export const blueprintServicesModule = createStandardDomainModule({
  manifest: blueprintServicesManifest,
  createRouter: createBlueprintServicesController,
  healthCheck: async (ctx) => createBlueprintServicesService(ctx).getHealthTelemetry(),
});

export {
  blueprintServicesManifest,
  BLUEPRINT_SERVICES_CONTRACT,
  BlueprintServicesRepository,
  createBlueprintServicesRepository,
  BlueprintServicesService,
  createBlueprintServicesService,
};
