import { createStandardDomainModule } from '../_shared/createDomainModule';
import { ACCOUNTING_FINANCE_CONTRACT } from './contract';
import { createAccountingFinanceController } from './controller';
import { accountingFinanceManifest } from './manifest';
import { AccountingFinanceRepository, createAccountingFinanceRepository } from './repository';
import { AccountingFinanceService, createAccountingFinanceService } from './service';

export const accountingFinanceModule = createStandardDomainModule({
  manifest: accountingFinanceManifest,
  createRouter: createAccountingFinanceController,
  healthCheck: async (ctx) => createAccountingFinanceService(ctx).getHealthTelemetry(),
});

export {
  accountingFinanceManifest,
  ACCOUNTING_FINANCE_CONTRACT,
  AccountingFinanceRepository,
  createAccountingFinanceRepository,
  AccountingFinanceService,
  createAccountingFinanceService,
};
