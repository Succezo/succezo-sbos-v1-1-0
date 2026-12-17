import { BaseMicroserviceService } from '../_shared/standardServiceBase';
import type { ModuleRuntimeContext } from '../../platform/registry/types';
import type { ICrmEngagementService } from './contract';
import { CrmEngagementRepository, createCrmEngagementRepository } from './repository';

export class CrmEngagementService
  extends BaseMicroserviceService<CrmEngagementRepository>
  implements ICrmEngagementService
{
  constructor(ctx: ModuleRuntimeContext, repository = createCrmEngagementRepository(ctx)) {
    super(ctx, repository);
  }
}

export function createCrmEngagementService(ctx: ModuleRuntimeContext): CrmEngagementService {
  return new CrmEngagementService(ctx);
}
