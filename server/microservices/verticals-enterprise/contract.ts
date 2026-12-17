import type { MicroserviceContractDescriptor, StandardServiceHealth } from '../_shared/standardServiceBase';
import { verticalsEnterpriseManifest } from './manifest';

export const VERTICALS_ENTERPRISE_CONTRACT: MicroserviceContractDescriptor = {
  moduleId: verticalsEnterpriseManifest.id,
  apiVersion: verticalsEnterpriseManifest.contract.apiVersion,
  contractVersion: verticalsEnterpriseManifest.contract.contractVersion,
  mountPrefixes: verticalsEnterpriseManifest.contract.mountPrefixes,
  rootMounts: verticalsEnterpriseManifest.contract.rootMounts,
  ownedBuckets: verticalsEnterpriseManifest.ownedBuckets,
  publishedEvents: verticalsEnterpriseManifest.contract.publishedEvents,
  consumedEvents: verticalsEnterpriseManifest.contract.consumedEvents,
};

export interface IVerticalsEnterpriseService {
  readonly moduleId: string;
  readonly version: string;
  getHealthTelemetry(): Promise<StandardServiceHealth>;
}
