import { BaseMicroserviceRepository } from '../_shared/standardServiceBase';
import type { ModuleRuntimeContext } from '../../platform/registry/types';

export class EcommerceStorefrontRepository extends BaseMicroserviceRepository {
  constructor(ctx: ModuleRuntimeContext) {
    super(ctx);
  }
}

export function createEcommerceStorefrontRepository(ctx: ModuleRuntimeContext): EcommerceStorefrontRepository {
  return new EcommerceStorefrontRepository(ctx);
}
