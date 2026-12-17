import type { MicroserviceContractDescriptor, StandardServiceHealth } from '../_shared/standardServiceBase';
import { inventoryProcurementManifest } from './manifest';

export const INVENTORY_PROCUREMENT_CONTRACT: MicroserviceContractDescriptor = {
  moduleId: inventoryProcurementManifest.id,
  apiVersion: inventoryProcurementManifest.contract.apiVersion,
  contractVersion: inventoryProcurementManifest.contract.contractVersion,
  mountPrefixes: inventoryProcurementManifest.contract.mountPrefixes,
  rootMounts: inventoryProcurementManifest.contract.rootMounts,
  ownedBuckets: inventoryProcurementManifest.ownedBuckets,
  publishedEvents: inventoryProcurementManifest.contract.publishedEvents,
  consumedEvents: inventoryProcurementManifest.contract.consumedEvents,
};

export interface IInventoryProcurementService {
  readonly moduleId: string;
  readonly version: string;
  getHealthTelemetry(): Promise<StandardServiceHealth>;
}
