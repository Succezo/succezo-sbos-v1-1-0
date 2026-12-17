import { createStandardDomainModule } from '../_shared/createDomainModule';
import { ECOMMERCE_STOREFRONT_CONTRACT } from './contract';
import { createEcommerceStorefrontController } from './controller';
import { ecommerceStorefrontManifest } from './manifest';
import { EcommerceStorefrontRepository, createEcommerceStorefrontRepository } from './repository';
import { EcommerceStorefrontService, createEcommerceStorefrontService } from './service';

export const ecommerceStorefrontModule = createStandardDomainModule({
  manifest: ecommerceStorefrontManifest,
  createRouter: createEcommerceStorefrontController,
  healthCheck: async (ctx) => createEcommerceStorefrontService(ctx).getHealthTelemetry(),
});

export {
  ecommerceStorefrontManifest,
  ECOMMERCE_STOREFRONT_CONTRACT,
  EcommerceStorefrontRepository,
  createEcommerceStorefrontRepository,
  EcommerceStorefrontService,
  createEcommerceStorefrontService,
};
