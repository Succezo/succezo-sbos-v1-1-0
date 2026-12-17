import { createStandardDomainModule } from '../_shared/createDomainModule';
import { BOOKING_SCHEDULING_CONTRACT } from './contract';
import { createBookingSchedulingController } from './controller';
import { bookingSchedulingManifest } from './manifest';
import { BookingSchedulingRepository, createBookingSchedulingRepository } from './repository';
import { BookingSchedulingService, createBookingSchedulingService } from './service';

export const bookingSchedulingModule = createStandardDomainModule({
  manifest: bookingSchedulingManifest,
  createRouter: createBookingSchedulingController,
  healthCheck: async (ctx) => createBookingSchedulingService(ctx).getHealthTelemetry(),
});

export {
  bookingSchedulingManifest,
  BOOKING_SCHEDULING_CONTRACT,
  BookingSchedulingRepository,
  createBookingSchedulingRepository,
  BookingSchedulingService,
  createBookingSchedulingService,
};
