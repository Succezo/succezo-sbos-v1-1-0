import { BaseMicroserviceRepository } from '../_shared/standardServiceBase';
import type { ModuleRuntimeContext } from '../../platform/registry/types';

export class InventoryProcurementRepository extends BaseMicroserviceRepository {
  constructor(ctx: ModuleRuntimeContext) {
    super(ctx);
  }
}

export function createInventoryProcurementRepository(ctx: ModuleRuntimeContext): InventoryProcurementRepository {
  return new InventoryProcurementRepository(ctx);
}
