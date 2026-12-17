import { BaseMicroserviceRepository } from '../_shared/standardServiceBase';
import type { ModuleRuntimeContext } from '../../platform/registry/types';

export class CrmEngagementRepository extends BaseMicroserviceRepository {
  constructor(ctx: ModuleRuntimeContext) {
    super(ctx);
  }
}

export function createCrmEngagementRepository(ctx: ModuleRuntimeContext): CrmEngagementRepository {
  return new CrmEngagementRepository(ctx);
}
