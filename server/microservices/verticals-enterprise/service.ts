import { BaseMicroserviceService } from '../_shared/standardServiceBase';
import type { ModuleRuntimeContext } from '../../platform/registry/types';
import type { IVerticalsEnterpriseService } from './contract';
import { VerticalsEnterpriseRepository, createVerticalsEnterpriseRepository } from './repository';

export class VerticalsEnterpriseService
  extends BaseMicroserviceService<VerticalsEnterpriseRepository>
  implements IVerticalsEnterpriseService
{
  constructor(ctx: ModuleRuntimeContext, repository = createVerticalsEnterpriseRepository(ctx)) {
    super(ctx, repository);
  }
}

export function createVerticalsEnterpriseService(ctx: ModuleRuntimeContext): VerticalsEnterpriseService {
  return new VerticalsEnterpriseService(ctx);
}
