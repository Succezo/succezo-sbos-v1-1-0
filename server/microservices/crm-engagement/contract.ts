import type { MicroserviceContractDescriptor, StandardServiceHealth } from '../_shared/standardServiceBase';
import { crmEngagementManifest } from './manifest';

export const CRM_ENGAGEMENT_CONTRACT: MicroserviceContractDescriptor = {
  moduleId: crmEngagementManifest.id,
  apiVersion: crmEngagementManifest.contract.apiVersion,
  contractVersion: crmEngagementManifest.contract.contractVersion,
  mountPrefixes: crmEngagementManifest.contract.mountPrefixes,
  rootMounts: crmEngagementManifest.contract.rootMounts,
  ownedBuckets: crmEngagementManifest.ownedBuckets,
  publishedEvents: crmEngagementManifest.contract.publishedEvents,
  consumedEvents: crmEngagementManifest.contract.consumedEvents,
};

export interface ICrmEngagementService {
  readonly moduleId: string;
  readonly version: string;
  getHealthTelemetry(): Promise<StandardServiceHealth>;
}
