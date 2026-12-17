import { createStandardDomainModule } from '../_shared/createDomainModule';
import { INTEGRATIONS_OAUTH_CONTRACT } from './contract';
import {
  createIntegrationsOauthController,
  createIntegrationsOauthRootController,
} from './controller';
import { integrationsOauthManifest } from './manifest';
import { IntegrationsOauthRepository, createIntegrationsOauthRepository } from './repository';
import { IntegrationsOauthService, createIntegrationsOauthService } from './service';

export const integrationsOauthModule = createStandardDomainModule({
  manifest: integrationsOauthManifest,
  createRouter: createIntegrationsOauthController,
  createRootRouter: createIntegrationsOauthRootController,
  healthCheck: async (ctx) => createIntegrationsOauthService(ctx).getHealthTelemetry(),
});

export {
  integrationsOauthManifest,
  INTEGRATIONS_OAUTH_CONTRACT,
  IntegrationsOauthRepository,
  createIntegrationsOauthRepository,
  IntegrationsOauthService,
  createIntegrationsOauthService,
};
