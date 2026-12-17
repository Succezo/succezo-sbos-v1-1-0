import { createStandardDomainModule } from '../_shared/createDomainModule';
import { INVENTORY_PROCUREMENT_CONTRACT } from './contract';
import { createInventoryProcurementController } from './controller';
import { inventoryProcurementManifest } from './manifest';
import { InventoryProcurementRepository, createInventoryProcurementRepository } from './repository';
import { InventoryProcurementService, createInventoryProcurementService } from './service';

export const inventoryProcurementModule = createStandardDomainModule({
  manifest: inventoryProcurementManifest,
  createRouter: createInventoryProcurementController,
  healthCheck: async (ctx) => createInventoryProcurementService(ctx).getHealthTelemetry(),
});

export {
  inventoryProcurementManifest,
  INVENTORY_PROCUREMENT_CONTRACT,
  InventoryProcurementRepository,
  createInventoryProcurementRepository,
  InventoryProcurementService,
  createInventoryProcurementService,
};
