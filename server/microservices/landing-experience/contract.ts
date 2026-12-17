import type { MicroserviceContractDescriptor, StandardServiceHealth } from '../_shared/standardServiceBase';
import { landingExperienceManifest } from './manifest';

export const LANDING_EXPERIENCE_CONTRACT: MicroserviceContractDescriptor = {
  moduleId: landingExperienceManifest.id,
  apiVersion: landingExperienceManifest.contract.apiVersion,
  contractVersion: landingExperienceManifest.contract.contractVersion,
  mountPrefixes: landingExperienceManifest.contract.mountPrefixes,
  rootMounts: landingExperienceManifest.contract.rootMounts,
  ownedBuckets: landingExperienceManifest.ownedBuckets,
  publishedEvents: landingExperienceManifest.contract.publishedEvents,
  consumedEvents: landingExperienceManifest.contract.consumedEvents,
};

export interface ILandingExperienceService {
  readonly moduleId: string;
  readonly version: string;
  getHealthTelemetry(): Promise<StandardServiceHealth>;
}
