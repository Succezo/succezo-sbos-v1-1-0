import { BaseMicroserviceRepository } from '../_shared/standardServiceBase';
import type { ModuleRuntimeContext } from '../../platform/registry/types';

export class OperationsProjectsRepository extends BaseMicroserviceRepository {
  constructor(ctx: ModuleRuntimeContext) {
    super(ctx);
  }
}

export function createOperationsProjectsRepository(ctx: ModuleRuntimeContext): OperationsProjectsRepository {
  return new OperationsProjectsRepository(ctx);
}
