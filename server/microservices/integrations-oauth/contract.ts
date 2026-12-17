import type { MicroserviceContractDescriptor, StandardServiceHealth } from '../_shared/standardServiceBase';
import { integrationsOauthManifest } from './manifest';

export const INTEGRATIONS_OAUTH_CONTRACT: MicroserviceContractDescriptor = {
  moduleId: integrationsOauthManifest.id,
  apiVersion: integrationsOauthManifest.contract.apiVersion,
  contractVersion: integrationsOauthManifest.contract.contractVersion,
  mountPrefixes: integrationsOauthManifest.contract.mountPrefixes,
  rootMounts: integrationsOauthManifest.contract.rootMounts,
  ownedBuckets: integrationsOauthManifest.ownedBuckets,
  publishedEvents: integrationsOauthManifest.contract.publishedEvents,
  consumedEvents: integrationsOauthManifest.contract.consumedEvents,
};

export interface IIntegrationsOauthService {
  readonly moduleId: string;
  readonly version: string;
  getHealthTelemetry(): Promise<StandardServiceHealth>;
}
