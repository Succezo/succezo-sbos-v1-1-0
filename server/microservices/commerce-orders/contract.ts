import type { MicroserviceContractDescriptor, StandardServiceHealth } from '../_shared/standardServiceBase';
import { commerceOrdersManifest } from './manifest';

export const COMMERCE_ORDERS_CONTRACT: MicroserviceContractDescriptor = {
  moduleId: commerceOrdersManifest.id,
  apiVersion: commerceOrdersManifest.contract.apiVersion,
  contractVersion: commerceOrdersManifest.contract.contractVersion,
  mountPrefixes: commerceOrdersManifest.contract.mountPrefixes,
  rootMounts: commerceOrdersManifest.contract.rootMounts,
  ownedBuckets: commerceOrdersManifest.ownedBuckets,
  publishedEvents: commerceOrdersManifest.contract.publishedEvents,
  consumedEvents: commerceOrdersManifest.contract.consumedEvents,
};

export interface ICommerceOrdersService {
  readonly moduleId: string;
  readonly version: string;
  getHealthTelemetry(): Promise<StandardServiceHealth>;
}
