import type { MicroserviceModuleManifest } from '../../platform/registry/types';

export const bookingSchedulingManifest: MicroserviceModuleManifest = {
  id: 'booking-scheduling',
  name: 'Booking, Availability & Resource Scheduling Service',
  version: '2.0.0',
  description:
    'Owns customizable branches/locations, bookable services, staff/resource rosters, operating hours, live conflict-checked slot availability, concurrency-locked reservations, public landing-page booking widgets, and two-way calendar sync.',
  domain: 'operations-workflow',
  ownerTeam: 'booking-engineering',
  platformCompatibility: '^2.0.0',
  blueprintModuleIds: ['booking'],
  dependencies: [{ moduleId: 'core-platform', versionRange: '^2.0.0' }],
  permissions: [
    'booking.config.read',
    'booking.config.write',
    'booking.availability.read',
    'booking.appointments.manage',
    'booking.calendar.sync',
  ],
  ownedBuckets: ['bookingConfigs', 'appointments', 'calendarSyncConfigs', 'bookingResources', 'bookingOperations'],
  contract: {
    apiVersion: 'v1',
    contractVersion: '2.0.0',
    mountPrefixes: ['/booking', '/appointments', '/workspace/sync-calendar'],
    publishedEvents: [
      'booking.config.updated',
      'booking.reservation.confirmed',
      'booking.slot.confirmed',
      'booking.reminder.scheduled',
    ],
    consumedEvents: ['crm.lead.qualified'],
  },
  configSchema: [
    {
      key: 'defaultSlotIntervalMinutes',
      type: 'number',
      defaultValue: 30,
      description: 'Default minute interval between bookable start slots.',
    },
    {
      key: 'enforceDoubleBookingLock',
      type: 'boolean',
      defaultValue: true,
      description: 'Block overlapping reservations per host/resource with HTTP 409 conflict checks.',
    },
  ],
};
