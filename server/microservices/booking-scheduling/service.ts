import { BaseMicroserviceService } from '../_shared/standardServiceBase';
import type { ModuleRuntimeContext } from '../../platform/registry/types';
import type { IBookingSchedulingService } from './contract';
import { BookingSchedulingRepository, createBookingSchedulingRepository } from './repository';

export class BookingSchedulingService
  extends BaseMicroserviceService<BookingSchedulingRepository>
  implements IBookingSchedulingService
{
  constructor(ctx: ModuleRuntimeContext, repository = createBookingSchedulingRepository(ctx)) {
    super(ctx, repository);
  }
}

export function createBookingSchedulingService(ctx: ModuleRuntimeContext): BookingSchedulingService {
  return new BookingSchedulingService(ctx);
}
