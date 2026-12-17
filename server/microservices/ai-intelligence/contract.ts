import type { MicroserviceContractDescriptor, StandardServiceHealth } from '../_shared/standardServiceBase';
import { aiIntelligenceManifest } from './manifest';

export const AI_INTELLIGENCE_CONTRACT: MicroserviceContractDescriptor = {
  moduleId: aiIntelligenceManifest.id,
  apiVersion: aiIntelligenceManifest.contract.apiVersion,
  contractVersion: aiIntelligenceManifest.contract.contractVersion,
  mountPrefixes: aiIntelligenceManifest.contract.mountPrefixes,
  rootMounts: aiIntelligenceManifest.contract.rootMounts,
  ownedBuckets: aiIntelligenceManifest.ownedBuckets,
  publishedEvents: aiIntelligenceManifest.contract.publishedEvents,
  consumedEvents: aiIntelligenceManifest.contract.consumedEvents,
};

export interface IAiIntelligenceService {
  readonly moduleId: string;
  readonly version: string;
  getHealthTelemetry(): Promise<StandardServiceHealth>;
}
