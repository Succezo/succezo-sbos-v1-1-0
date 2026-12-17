import { BaseMicroserviceService } from '../_shared/standardServiceBase';
import type { ModuleRuntimeContext } from '../../platform/registry/types';
import type { IOperationsProjectsService } from './contract';
import { OperationsProjectsRepository, createOperationsProjectsRepository } from './repository';

export class OperationsProjectsService
  extends BaseMicroserviceService<OperationsProjectsRepository>
  implements IOperationsProjectsService
{
  constructor(ctx: ModuleRuntimeContext, repository = createOperationsProjectsRepository(ctx)) {
    super(ctx, repository);
  }
}

export function createOperationsProjectsService(ctx: ModuleRuntimeContext): OperationsProjectsService {
  return new OperationsProjectsService(ctx);
}
