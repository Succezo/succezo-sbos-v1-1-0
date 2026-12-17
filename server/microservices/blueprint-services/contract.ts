import type { MicroserviceContractDescriptor, StandardServiceHealth } from '../_shared/standardServiceBase';
import { blueprintServicesManifest } from './manifest';

export const BLUEPRINT_SERVICES_CONTRACT: MicroserviceContractDescriptor = {
  moduleId: blueprintServicesManifest.id,
  apiVersion: blueprintServicesManifest.contract.apiVersion,
  contractVersion: blueprintServicesManifest.contract.contractVersion,
  mountPrefixes: blueprintServicesManifest.contract.mountPrefixes,
  rootMounts: blueprintServicesManifest.contract.rootMounts,
  ownedBuckets: blueprintServicesManifest.ownedBuckets,
  publishedEvents: blueprintServicesManifest.contract.publishedEvents,
  consumedEvents: blueprintServicesManifest.contract.consumedEvents,
};

export interface IBlueprintServicesService {
  readonly moduleId: string;
  readonly version: string;
  getHealthTelemetry(): Promise<StandardServiceHealth>;
}
