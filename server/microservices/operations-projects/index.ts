import { createStandardDomainModule } from '../_shared/createDomainModule';
import { OPERATIONS_PROJECTS_CONTRACT } from './contract';
import { createOperationsProjectsController } from './controller';
import { operationsProjectsManifest } from './manifest';
import { OperationsProjectsRepository, createOperationsProjectsRepository } from './repository';
import { OperationsProjectsService, createOperationsProjectsService } from './service';

export const operationsProjectsModule = createStandardDomainModule({
  manifest: operationsProjectsManifest,
  createRouter: createOperationsProjectsController,
  healthCheck: async (ctx) => createOperationsProjectsService(ctx).getHealthTelemetry(),
});

export {
  operationsProjectsManifest,
  OPERATIONS_PROJECTS_CONTRACT,
  OperationsProjectsRepository,
  createOperationsProjectsRepository,
  OperationsProjectsService,
  createOperationsProjectsService,
};
