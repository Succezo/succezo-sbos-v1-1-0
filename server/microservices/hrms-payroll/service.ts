import { BaseMicroserviceService } from '../_shared/standardServiceBase';
import type { ModuleRuntimeContext } from '../../platform/registry/types';
import type { IHrmsPayrollService } from './contract';
import { HrmsPayrollRepository, createHrmsPayrollRepository } from './repository';

export class HrmsPayrollService
  extends BaseMicroserviceService<HrmsPayrollRepository>
  implements IHrmsPayrollService
{
  constructor(ctx: ModuleRuntimeContext, repository = createHrmsPayrollRepository(ctx)) {
    super(ctx, repository);
  }
}

export function createHrmsPayrollService(ctx: ModuleRuntimeContext): HrmsPayrollService {
  return new HrmsPayrollService(ctx);
}
