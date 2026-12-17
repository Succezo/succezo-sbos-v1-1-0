import { BaseMicroserviceService } from '../_shared/standardServiceBase';
import type { ModuleRuntimeContext } from '../../platform/registry/types';
import type { ICommerceOrdersService } from './contract';
import { CommerceOrdersRepository, createCommerceOrdersRepository } from './repository';

export class CommerceOrdersService
  extends BaseMicroserviceService<CommerceOrdersRepository>
  implements ICommerceOrdersService
{
  constructor(ctx: ModuleRuntimeContext, repository = createCommerceOrdersRepository(ctx)) {
    super(ctx, repository);
  }
}

export function createCommerceOrdersService(ctx: ModuleRuntimeContext): CommerceOrdersService {
  return new CommerceOrdersService(ctx);
}
