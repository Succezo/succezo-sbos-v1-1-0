import type { MicroserviceContractDescriptor, StandardServiceHealth } from '../_shared/standardServiceBase';
import { ecommerceStorefrontManifest } from './manifest';

export const ECOMMERCE_STOREFRONT_CONTRACT: MicroserviceContractDescriptor = {
  moduleId: ecommerceStorefrontManifest.id,
  apiVersion: ecommerceStorefrontManifest.contract.apiVersion,
  contractVersion: ecommerceStorefrontManifest.contract.contractVersion,
  mountPrefixes: ecommerceStorefrontManifest.contract.mountPrefixes,
  rootMounts: ecommerceStorefrontManifest.contract.rootMounts,
  ownedBuckets: ecommerceStorefrontManifest.ownedBuckets,
  publishedEvents: ecommerceStorefrontManifest.contract.publishedEvents,
  consumedEvents: ecommerceStorefrontManifest.contract.consumedEvents,
};

export interface IEcommerceStorefrontService {
  readonly moduleId: string;
  readonly version: string;
  getHealthTelemetry(): Promise<StandardServiceHealth>;
}
