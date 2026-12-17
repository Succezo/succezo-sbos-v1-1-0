import { BaseMicroserviceService } from '../_shared/standardServiceBase';
import type { ModuleRuntimeContext } from '../../platform/registry/types';
import type { IAccountingFinanceService } from './contract';
import { AccountingFinanceRepository, createAccountingFinanceRepository } from './repository';

export class AccountingFinanceService
  extends BaseMicroserviceService<AccountingFinanceRepository>
  implements IAccountingFinanceService
{
  constructor(ctx: ModuleRuntimeContext, repository = createAccountingFinanceRepository(ctx)) {
    super(ctx, repository);
  }
}

export function createAccountingFinanceService(ctx: ModuleRuntimeContext): AccountingFinanceService {
  return new AccountingFinanceService(ctx);
}
