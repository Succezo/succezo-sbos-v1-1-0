import { BaseMicroserviceService } from '../_shared/standardServiceBase';
import type { ModuleRuntimeContext } from '../../platform/registry/types';
import type { IIntegrationsOauthService } from './contract';
import { IntegrationsOauthRepository, createIntegrationsOauthRepository } from './repository';

export class IntegrationsOauthService
  extends BaseMicroserviceService<IntegrationsOauthRepository>
  implements IIntegrationsOauthService
{
  constructor(ctx: ModuleRuntimeContext, repository = createIntegrationsOauthRepository(ctx)) {
    super(ctx, repository);
  }
}

export function createIntegrationsOauthService(ctx: ModuleRuntimeContext): IntegrationsOauthService {
  return new IntegrationsOauthService(ctx);
}
