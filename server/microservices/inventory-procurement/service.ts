import { BaseMicroserviceService } from '../_shared/standardServiceBase';
import type { ModuleRuntimeContext } from '../../platform/registry/types';
import type { IInventoryProcurementService } from './contract';
import { InventoryProcurementRepository, createInventoryProcurementRepository } from './repository';

export class InventoryProcurementService
  extends BaseMicroserviceService<InventoryProcurementRepository>
  implements IInventoryProcurementService
{
  constructor(ctx: ModuleRuntimeContext, repository = createInventoryProcurementRepository(ctx)) {
    super(ctx, repository);
  }
}

export function createInventoryProcurementService(ctx: ModuleRuntimeContext): InventoryProcurementService {
  return new InventoryProcurementService(ctx);
}
