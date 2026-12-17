import { createStandardDomainModule } from '../_shared/createDomainModule';
import { HRMS_PAYROLL_CONTRACT } from './contract';
import { createHrmsPayrollController } from './controller';
import { hrmsPayrollManifest } from './manifest';
import { HrmsPayrollRepository, createHrmsPayrollRepository } from './repository';
import { HrmsPayrollService, createHrmsPayrollService } from './service';

export const hrmsPayrollModule = createStandardDomainModule({
  manifest: hrmsPayrollManifest,
  createRouter: createHrmsPayrollController,
  healthCheck: async (ctx) => createHrmsPayrollService(ctx).getHealthTelemetry(),
});

export {
  hrmsPayrollManifest,
  HRMS_PAYROLL_CONTRACT,
  HrmsPayrollRepository,
  createHrmsPayrollRepository,
  HrmsPayrollService,
  createHrmsPayrollService,
};
