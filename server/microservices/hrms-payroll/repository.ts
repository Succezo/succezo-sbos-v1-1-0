import { BaseMicroserviceRepository } from '../_shared/standardServiceBase';
import type { ModuleRuntimeContext } from '../../platform/registry/types';

export class HrmsPayrollRepository extends BaseMicroserviceRepository {
  constructor(ctx: ModuleRuntimeContext) {
    super(ctx);
  }
}

export function createHrmsPayrollRepository(ctx: ModuleRuntimeContext): HrmsPayrollRepository {
  return new HrmsPayrollRepository(ctx);
}
