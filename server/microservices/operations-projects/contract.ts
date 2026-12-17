import type { MicroserviceContractDescriptor, StandardServiceHealth } from '../_shared/standardServiceBase';
import { operationsProjectsManifest } from './manifest';

export const OPERATIONS_PROJECTS_CONTRACT: MicroserviceContractDescriptor = {
  moduleId: operationsProjectsManifest.id,
  apiVersion: operationsProjectsManifest.contract.apiVersion,
  contractVersion: operationsProjectsManifest.contract.contractVersion,
  mountPrefixes: operationsProjectsManifest.contract.mountPrefixes,
  rootMounts: operationsProjectsManifest.contract.rootMounts,
  ownedBuckets: operationsProjectsManifest.ownedBuckets,
  publishedEvents: operationsProjectsManifest.contract.publishedEvents,
  consumedEvents: operationsProjectsManifest.contract.consumedEvents,
};

export interface IOperationsProjectsService {
  readonly moduleId: string;
  readonly version: string;
  getHealthTelemetry(): Promise<StandardServiceHealth>;
}
