import { BaseMicroserviceRepository } from '../_shared/standardServiceBase';
import type { ModuleRuntimeContext } from '../../platform/registry/types';

export class IntegrationsOauthRepository extends BaseMicroserviceRepository {
  constructor(ctx: ModuleRuntimeContext) {
    super(ctx);
  }
}

export function createIntegrationsOauthRepository(ctx: ModuleRuntimeContext): IntegrationsOauthRepository {
  return new IntegrationsOauthRepository(ctx);
}
