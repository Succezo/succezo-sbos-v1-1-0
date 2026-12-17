import { createStandardDomainModule } from '../_shared/createDomainModule';
import { COMMERCE_ORDERS_CONTRACT } from './contract';
import { createCommerceOrdersController } from './controller';
import { commerceOrdersManifest } from './manifest';
import { CommerceOrdersRepository, createCommerceOrdersRepository } from './repository';
import { CommerceOrdersService, createCommerceOrdersService } from './service';

export const commerceOrdersModule = createStandardDomainModule({
  manifest: commerceOrdersManifest,
  createRouter: createCommerceOrdersController,
  healthCheck: async (ctx) => createCommerceOrdersService(ctx).getHealthTelemetry(),
});

export {
  commerceOrdersManifest,
  COMMERCE_ORDERS_CONTRACT,
  CommerceOrdersRepository,
  createCommerceOrdersRepository,
  CommerceOrdersService,
  createCommerceOrdersService,
};
