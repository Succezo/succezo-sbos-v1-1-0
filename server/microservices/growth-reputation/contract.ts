import type { MicroserviceContractDescriptor, StandardServiceHealth } from '../_shared/standardServiceBase';
import { growthReputationManifest } from './manifest';

export const GROWTH_REPUTATION_CONTRACT: MicroserviceContractDescriptor = {
  moduleId: growthReputationManifest.id,
  apiVersion: growthReputationManifest.contract.apiVersion,
  contractVersion: growthReputationManifest.contract.contractVersion,
  mountPrefixes: growthReputationManifest.contract.mountPrefixes,
  rootMounts: growthReputationManifest.contract.rootMounts,
  ownedBuckets: growthReputationManifest.ownedBuckets,
  publishedEvents: growthReputationManifest.contract.publishedEvents,
  consumedEvents: growthReputationManifest.contract.consumedEvents,
};

export interface IGrowthReputationService {
  readonly moduleId: string;
  readonly version: string;
  getHealthTelemetry(): Promise<StandardServiceHealth>;
}
