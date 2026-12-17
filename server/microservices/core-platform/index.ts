import { createStandardDomainModule } from '../_shared/createDomainModule';
import { CORE_PLATFORM_CONTRACT } from './contract';
import {
  createCorePlatformController,
  createCorePlatformRootController,
} from './controller';
import { corePlatformManifest } from './manifest';
import { CorePlatformRepository, createCorePlatformRepository } from './repository';
import { CorePlatformService, createCorePlatformService } from './service';

export const corePlatformModule = createStandardDomainModule({
  manifest: corePlatformManifest,
  createRouter: createCorePlatformController,
  createRootRouter: createCorePlatformRootController,
  healthCheck: async (ctx) => createCorePlatformService(ctx).getHealthTelemetry(),
});

export {
  corePlatformManifest,
  CORE_PLATFORM_CONTRACT,
  CorePlatformRepository,
  createCorePlatformRepository,
  CorePlatformService,
  createCorePlatformService,
};
