import { BaseMicroserviceRepository } from '../_shared/standardServiceBase';
import type { ModuleRuntimeContext } from '../../platform/registry/types';

export class VerticalsEnterpriseRepository extends BaseMicroserviceRepository {
  constructor(ctx: ModuleRuntimeContext) {
    super(ctx);
  }
}

export function createVerticalsEnterpriseRepository(ctx: ModuleRuntimeContext): VerticalsEnterpriseRepository {
  return new VerticalsEnterpriseRepository(ctx);
}
