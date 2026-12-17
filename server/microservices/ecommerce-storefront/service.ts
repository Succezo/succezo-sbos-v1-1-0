import { BaseMicroserviceService } from '../_shared/standardServiceBase';
import type { ModuleRuntimeContext } from '../../platform/registry/types';
import type { IEcommerceStorefrontService } from './contract';
import { EcommerceStorefrontRepository, createEcommerceStorefrontRepository } from './repository';

export class EcommerceStorefrontService
  extends BaseMicroserviceService<EcommerceStorefrontRepository>
  implements IEcommerceStorefrontService
{
  constructor(ctx: ModuleRuntimeContext, repository = createEcommerceStorefrontRepository(ctx)) {
    super(ctx, repository);
  }
}

export function createEcommerceStorefrontService(ctx: ModuleRuntimeContext): EcommerceStorefrontService {
  return new EcommerceStorefrontService(ctx);
}
