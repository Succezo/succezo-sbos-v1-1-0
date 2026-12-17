import { BaseMicroserviceRepository } from '../_shared/standardServiceBase';
import type { ModuleRuntimeContext } from '../../platform/registry/types';

export class CommerceOrdersRepository extends BaseMicroserviceRepository {
  constructor(ctx: ModuleRuntimeContext) {
    super(ctx);
  }
}

export function createCommerceOrdersRepository(ctx: ModuleRuntimeContext): CommerceOrdersRepository {
  return new CommerceOrdersRepository(ctx);
}
