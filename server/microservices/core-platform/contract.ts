import type { MicroserviceContractDescriptor, StandardServiceHealth } from '../_shared/standardServiceBase';
import { corePlatformManifest } from './manifest';

export const CORE_PLATFORM_CONTRACT: MicroserviceContractDescriptor = {
  moduleId: corePlatformManifest.id,
  apiVersion: corePlatformManifest.contract.apiVersion,
  contractVersion: corePlatformManifest.contract.contractVersion,
  mountPrefixes: corePlatformManifest.contract.mountPrefixes,
  rootMounts: corePlatformManifest.contract.rootMounts,
  ownedBuckets: corePlatformManifest.ownedBuckets,
  publishedEvents: corePlatformManifest.contract.publishedEvents,
  consumedEvents: corePlatformManifest.contract.consumedEvents,
};

export interface ICorePlatformService {
  readonly moduleId: string;
  readonly version: string;
  getHealthTelemetry(): Promise<StandardServiceHealth>;
}
