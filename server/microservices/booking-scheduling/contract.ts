import type { MicroserviceContractDescriptor, StandardServiceHealth } from '../_shared/standardServiceBase';
import { bookingSchedulingManifest } from './manifest';

export const BOOKING_SCHEDULING_CONTRACT: MicroserviceContractDescriptor = {
  moduleId: bookingSchedulingManifest.id,
  apiVersion: bookingSchedulingManifest.contract.apiVersion,
  contractVersion: bookingSchedulingManifest.contract.contractVersion,
  mountPrefixes: bookingSchedulingManifest.contract.mountPrefixes,
  rootMounts: bookingSchedulingManifest.contract.rootMounts,
  ownedBuckets: bookingSchedulingManifest.ownedBuckets,
  publishedEvents: bookingSchedulingManifest.contract.publishedEvents,
  consumedEvents: bookingSchedulingManifest.contract.consumedEvents,
};

export interface IBookingSchedulingService {
  readonly moduleId: string;
  readonly version: string;
  getHealthTelemetry(): Promise<StandardServiceHealth>;
}
