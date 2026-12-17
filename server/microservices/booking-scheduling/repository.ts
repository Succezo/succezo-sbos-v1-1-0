import { BaseMicroserviceRepository } from '../_shared/standardServiceBase';
import type { ModuleRuntimeContext } from '../../platform/registry/types';

export class BookingSchedulingRepository extends BaseMicroserviceRepository {
  constructor(ctx: ModuleRuntimeContext) {
    super(ctx);
  }
}

export function createBookingSchedulingRepository(ctx: ModuleRuntimeContext): BookingSchedulingRepository {
  return new BookingSchedulingRepository(ctx);
}
