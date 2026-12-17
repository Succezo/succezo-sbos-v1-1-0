import crypto from 'crypto';
import { Router } from 'express';
import { persistence, TenantScopedRecord } from '../persistence';
import { requireModuleEntitlement } from './moduleEntitlementService';
import { crossModuleEventBus } from './crossModuleEventBus';
import { buildDefaultBookingConfig, BookingEngineConfig } from '../microservices/booking-scheduling/controller';
import {
  allocateOptimalResource,
  BookingExternalCalendarEvent,
  BookingPolicyConfig,
  BookingReservation,
  BookingResource,
  BookingResourceType,
  BookingScheduleRules,
  BookingServiceDefinition,
  BookingTempHold,
  BookingWaitlistEntry,
  buildWidgetEmbedSnippets,
  computeAvailabilityAndDemand,
  detectExternalCalendarConflicts,
  evaluateCancellationRisk,
  evaluateCapacityAndOverbooking,
  findBestWaitlistCandidate,
  formatMinutesToTime,
  generateRecurringSlotDates,
  isHoldCurrentlyActive,
  parseTimeToMinutes,
  validateResourceServiceCompatibility,
} from './bookingIntelligenceEngine';

// ---------------------------------------------------------------------------
// Strict Domain Isolation Contract (#05 Booking)
// ---------------------------------------------------------------------------

export const BOOKING_ISOLATION_CONTRACT = {
  serviceId: 'booking',
  blueprintNumber: '05',
  serviceName: 'Universal Booking, Availability & Resource Scheduling Engine',
  ownsData: [
    'bookingConfigs',
    'bookingResources',
    'bookingOperations',
    'appointments',
    'calendarSyncConfigs',
  ],
  submodules: [
    'booking.availability',
    'booking.lifecycle',
    'booking.waitlist_checkin',
    'booking.public_widgets',
  ],
  crossModuleHandoffs: [
    {
      targetModule: 'hospitality',
      eventType: 'booking.reservation.confirmed',
      direction: 'outbound',
      purpose: 'Triggers room/stay readiness & housekeeping assignment upon stay reservation confirmation',
    },
  ],
} as const;

// ---------------------------------------------------------------------------
// Additional Domain Types stored in `bookingOperations`
// ---------------------------------------------------------------------------

export interface BookingReminderRecord {
  id: string;
  bookingId: string;
  confirmationCode: string;
  customerName: string;
  customerContact: string;
  channel: 'email' | 'sms' | 'whatsapp' | 'push';
  offsetHours: number;
  scheduledFor: string;
  status: 'scheduled' | 'sent' | 'failed';
  sentAt?: string;
  messagePreview: string;
}

export interface BookingPublicPageConfig {
  id: string;
  slug: string;
  title: string;
  subtitle: string;
  industryPreset: 'consulting' | 'clinic' | 'salon' | 'restaurant' | 'classes' | 'equipment';
  accentHex: string;
  branchIds: string[];
  serviceIds: string[];
  requireDepositOnline: boolean;
  published: boolean;
  updatedAt: string;
}

export interface BookingEmbedWidgetConfig {
  pageSlug: string;
  widgetMode: 'inline' | 'popup' | 'floating_button';
  themeMode: 'light' | 'dark' | 'auto';
  accentHex: string;
  defaultBranchId: string;
  defaultServiceId: string;
  allowedDomains: string[];
  showDemandBadges: boolean;
  allowWaitlistSignup: boolean;
}

interface BookingOpWrapper<T = unknown> extends TenantScopedRecord {
  kind:
    | 'service_def'
    | 'policy'
    | 'blackout'
    | 'temp_hold'
    | 'waitlist'
    | 'reminder'
    | 'ext_calendar_event'
    | 'public_page'
    | 'embed_widget'
    | 'autofill_log';
  data: T;
}

// Per-tenant synchronous concurrency lock guard (eliminates race windows on overlapping writes)
const tenantReservationLocks = new Set<string>();

function withTenantConcurrencyLock<T>(
  tenantId: string,
  fn: () => T
): { locked: true; result: T } | { locked: false } {
  if (tenantReservationLocks.has(tenantId)) {
    return { locked: false };
  }
  tenantReservationLocks.add(tenantId);
  try {
    return { locked: true, result: fn() };
  } finally {
    tenantReservationLocks.delete(tenantId);
  }
}

// ---------------------------------------------------------------------------
// Persistence Helpers
// ---------------------------------------------------------------------------

function getOrInitBookingConfig(tenantId: string): BookingEngineConfig {
  const existing = persistence.getInTenant<BookingEngineConfig>(
    'bookingConfigs',
    tenantId,
    `booking-cfg-${tenantId}`
  );
  if (existing) return existing;
  const fresh = buildDefaultBookingConfig(tenantId);
  persistence.upsertInTenant('bookingConfigs', fresh);
  return fresh;
}

function listOpsByKind<T>(tenantId: string, kind: BookingOpWrapper['kind']): T[] {
  return persistence
    .listByTenant<BookingOpWrapper<T>>('bookingOperations', tenantId)
    .filter((r) => r.kind === kind)
    .map((r) => r.data);
}

function getSingletonOp<T>(tenantId: string, kind: BookingOpWrapper['kind']): T | null {
  const rec = persistence.getInTenant<BookingOpWrapper<T>>(
    'bookingOperations',
    tenantId,
    `bop-${kind}-${tenantId}`
  );
  return rec ? rec.data : null;
}

function upsertSingletonOp<T>(tenantId: string, kind: BookingOpWrapper['kind'], data: T): T {
  persistence.upsertInTenant<BookingOpWrapper<T>>('bookingOperations', {
    id: `bop-${kind}-${tenantId}`,
    tenantId,
    kind,
    data,
    updatedAt: new Date().toISOString(),
  });
  return data;
}

function upsertListOp<T extends { id: string }>(
  tenantId: string,
  kind: BookingOpWrapper['kind'],
  item: T
): T {
  persistence.upsertInTenant<BookingOpWrapper<T>>('bookingOperations', {
    id: item.id,
    tenantId,
    kind,
    data: item,
    updatedAt: new Date().toISOString(),
  });
  return item;
}

function deleteOp(tenantId: string, id: string): boolean {
  return persistence.deleteInTenant('bookingOperations', tenantId, id);
}

function listTenantReservations(tenantId: string): BookingReservation[] {
  const raw = persistence.listByTenant<TenantScopedRecord>('appointments', tenantId);
  return raw.map((a) => normalizeAppointmentToReservation(tenantId, a));
}

function normalizeAppointmentToReservation(
  tenantId: string,
  raw: TenantScopedRecord
): BookingReservation {
  const now = new Date().toISOString();
  const fee = Number(raw.estimatedFeeINR || 0);
  const depReq = Number(raw.depositRequiredINR || 0);
  const depPaid = Number(raw.depositPaidINR || 0);
  const depStatus = (raw.depositStatus as BookingReservation['depositStatus']) || (depReq > 0 ? (depPaid >= depReq ? 'paid' : 'pending') : 'none');

  return {
    id: String(raw.id),
    tenantId,
    confirmationCode: String(
      raw.confirmationCode || `BK-${String(raw.id).slice(-6).toUpperCase()}`
    ),
    branchId: String(raw.branchId || 'mumbai-bkc'),
    serviceId: String(raw.serviceId || 'svc-strategy-consult'),
    serviceTitle: String(raw.serviceTitle || 'Consultation Session'),
    resourceId: String(raw.resourceId || 'res-staff-kavita'),
    resourceName: String(raw.resourceName || raw.assignedStaffName || 'Kavita Sharma (Account Lead)'),
    resourceType: (raw.resourceType as BookingResourceType) || 'staff',
    customerName: String(raw.customerName || 'Guest Customer'),
    customerEmail: String(raw.customerEmail || ''),
    customerPhone: String(raw.customerPhone || ''),
    appointmentDate: String(raw.appointmentDate || now.slice(0, 10)),
    appointmentTime: String(raw.appointmentTime || '11:00'),
    serviceDurationMinutes: Math.max(15, Number(raw.serviceDurationMinutes || 45)),
    partySize: Math.max(1, Number(raw.partySize || 1)),
    status: (raw.status as BookingReservation['status']) || 'confirmed',
    estimatedFeeINR: fee,
    depositRequiredINR: depReq,
    depositPaidINR: depPaid,
    depositStatus: depStatus,
    paymentRecoveryToken: typeof raw.paymentRecoveryToken === 'string' ? raw.paymentRecoveryToken : undefined,
    paymentInterruptedReason:
      typeof raw.paymentInterruptedReason === 'string' ? raw.paymentInterruptedReason : undefined,
    paymentRecoveryExpiresAt:
      typeof raw.paymentRecoveryExpiresAt === 'string' ? raw.paymentRecoveryExpiresAt : undefined,
    recurringSeriesId: typeof raw.recurringSeriesId === 'string' ? raw.recurringSeriesId : undefined,
    recurringIndex: typeof raw.recurringIndex === 'number' ? raw.recurringIndex : undefined,
    rescheduleCount: Number(raw.rescheduleCount || 0),
    checkedInAt: typeof raw.checkedInAt === 'string' ? raw.checkedInAt : undefined,
    arrivalNotes: typeof raw.arrivalNotes === 'string' ? raw.arrivalNotes : undefined,
    noShowMarkedAt: typeof raw.noShowMarkedAt === 'string' ? raw.noShowMarkedAt : undefined,
    cancellationReason: typeof raw.cancellationReason === 'string' ? raw.cancellationReason : undefined,
    cancelledAt: typeof raw.cancelledAt === 'string' ? raw.cancelledAt : undefined,
    assignedStaffName: String(raw.assignedStaffName || raw.resourceName || 'Kavita Sharma (Account Lead)'),
    meetingProvider: typeof raw.meetingProvider === 'string' ? raw.meetingProvider : 'google_meet',
    meetingLink: typeof raw.meetingLink === 'string' ? raw.meetingLink : '',
    notes: typeof raw.notes === 'string' ? raw.notes : '',
    version: Math.max(1, Number(raw.version || 1)),
    createdAt: String(raw.createdAt || now),
    updatedAt: String(raw.updatedAt || now),
  };
}

function saveReservation(tenantId: string, booking: BookingReservation): BookingReservation {
  persistence.upsertInTenant('appointments', {
    ...booking,
    tenantId,
    assignedStaffName: booking.resourceName,
  });
  return booking;
}

function getScheduleRules(tenantId: string): BookingScheduleRules {
  const cfg = getOrInitBookingConfig(tenantId);
  const blackouts = listOpsByKind<{ id: string; date: string; reason: string }>(tenantId, 'blackout');
  const syncCfg = persistence.getInTenant<{ id: string; tenantId: string; blockedDates?: string[] }>(
    'calendarSyncConfigs',
    tenantId,
    `calsync-${tenantId}`
  );
  const mergedMap = new Map<string, string>();
  for (const b of blackouts) mergedMap.set(b.date, b.reason);
  if (Array.isArray(syncCfg?.blockedDates)) {
    for (const d of syncCfg.blockedDates) {
      if (!mergedMap.has(d)) mergedMap.set(d, 'Calendar blocked date');
    }
  }
  return {
    workingDays: cfg.schedule.workingDays,
    openTime: cfg.schedule.openTime,
    closeTime: cfg.schedule.closeTime,
    slotIntervalMinutes: cfg.schedule.slotIntervalMinutes,
    bufferMinutes: cfg.schedule.bufferMinutes,
    blackoutDates: Array.from(mergedMap.entries())
      .map(([date, reason]) => ({ date, reason }))
      .sort((a, b) => a.date.localeCompare(b.date)),
  };
}

function pruneExpiredHolds(tenantId: string): BookingTempHold[] {
  const holds = listOpsByKind<BookingTempHold>(tenantId, 'temp_hold');
  const nowMs = Date.now();
  return holds.map((h) => {
    if (h.status === 'active' && Date.parse(h.expiresAt) <= nowMs) {
      const expired: BookingTempHold = { ...h, status: 'expired' };
      upsertListOp(tenantId, 'temp_hold', expired);
      return expired;
    }
    return h;
  });
}

// ---------------------------------------------------------------------------
// Idempotent Per-Tenant Seed Data (Universal Multi-Industry Booking Engine)
// ---------------------------------------------------------------------------

function ensureSeededBookingData(tenantId: string): void {
  const existingPolicy = getSingletonOp<BookingPolicyConfig>(tenantId, 'policy');
  if (existingPolicy) return;

  getOrInitBookingConfig(tenantId);
  const now = new Date();
  const todayStr = now.toISOString().slice(0, 10);
  const tomorrowStr = new Date(now.getTime() + 86400000).toISOString().slice(0, 10);
  const nextWeekStr = new Date(now.getTime() + 7 * 86400000).toISOString().slice(0, 10);
  const holidayStr = new Date(now.getTime() + 18 * 86400000).toISOString().slice(0, 10);
  const isoNow = now.toISOString();

  // 1. Booking Policy (Overbooking Protection, Holds, Reminders, Auto-Fill)
  upsertSingletonOp<BookingPolicyConfig>(tenantId, 'policy', {
    allowOverbooking: false,
    maxOverbookingPercent: 0,
    defaultHoldTtlMinutes: 10,
    paymentRecoveryGraceMinutes: 30,
    cancellationWindowHours: 12,
    noShowPenaltyPercent: 50,
    autoFillWaitlistOnCancel: true,
    reminderOffsetsHours: [24, 2],
  });

  // 2. Universal Resources (Staff, Room, Dining Table, Group Class, Equipment)
  const seedResources: BookingResource[] = [
    {
      id: `res-staff-kavita-${tenantId}`,
      tenantId,
      name: 'Kavita Sharma (Senior Solutions Lead)',
      type: 'staff',
      roleOrLabel: 'Advisory & GST Architecture',
      branchIds: ['mumbai-bkc', 'delhi-cp', 'bengaluru-hq'],
      skills: ['strategy', 'gst_compliance', 'enterprise_onboarding', 'demo'],
      capacity: 1,
      workingDays: [0, 1, 2, 3, 4, 5, 6],
      shiftStart: '09:30',
      shiftEnd: '18:30',
      breakStart: '13:00',
      breakEnd: '13:45',
      active: true,
    },
    {
      id: `res-staff-arjun-${tenantId}`,
      tenantId,
      name: 'Arjun Mehta (Operations Architect)',
      type: 'staff',
      roleOrLabel: 'Technical Implementation',
      branchIds: ['mumbai-bkc', 'bengaluru-hq'],
      skills: ['enterprise_onboarding', 'api_integration', 'demo'],
      capacity: 1,
      workingDays: [0, 1, 2, 3, 4, 5, 6],
      shiftStart: '09:30',
      shiftEnd: '18:30',
      breakStart: '13:30',
      breakEnd: '14:15',
      active: true,
    },
    {
      id: `res-room-exec-${tenantId}`,
      tenantId,
      name: 'Executive Boardroom A (BKC)',
      type: 'room',
      roleOrLabel: 'AV-Equipped Consultation Suite',
      branchIds: ['mumbai-bkc'],
      skills: ['av_conferencing', 'whiteboard', 'private_suite'],
      capacity: 10,
      workingDays: [0, 1, 2, 3, 4, 5, 6],
      shiftStart: '09:00',
      shiftEnd: '19:00',
      active: true,
    },
    {
      id: `res-table-patio-${tenantId}`,
      tenantId,
      name: 'Chef Table #4 (Hospitality Lounge)',
      type: 'table',
      roleOrLabel: '6-Seat Dining / VIP Table',
      branchIds: ['mumbai-bkc', 'bengaluru-hq'],
      skills: ['dining_service', 'vip_hosting'],
      capacity: 6,
      workingDays: [0, 1, 2, 3, 4, 5, 6],
      shiftStart: '09:30',
      shiftEnd: '21:30',
      active: true,
    },
    {
      id: `res-class-studio-${tenantId}`,
      tenantId,
      name: 'Masterclass Studio Bay 1',
      type: 'class',
      roleOrLabel: '12-Seat Group Workshop / Training',
      branchIds: ['mumbai-bkc', 'bengaluru-hq', 'delhi-cp'],
      skills: ['group_training', 'workshop_host'],
      capacity: 12,
      workingDays: [0, 1, 2, 3, 4, 5, 6],
      shiftStart: '09:30',
      shiftEnd: '18:30',
      active: true,
    },
  ];
  seedResources.forEach((r) => persistence.upsertInTenant('bookingResources', r));

  // 3. Universal Service Definitions with Skill & Resource Constraints
  const seedServices: BookingServiceDefinition[] = [
    {
      id: 'svc-strategy-consult',
      title: 'Strategy & GST Architecture Consultation',
      category: 'Advisory',
      description: '1-on-1 deep dive requiring certified strategy & GST specialist.',
      durationMinutes: 60,
      feeINR: 3000,
      depositPercent: 30,
      mode: 'hybrid',
      requiredResourceTypes: ['staff'],
      requiredSkills: ['strategy', 'gst_compliance'],
      minPartySize: 1,
      maxPartySize: 1,
      active: true,
    },
    {
      id: 'svc-onboarding-audit',
      title: 'Technical Integration & Implementation Session',
      category: 'Implementation',
      description: 'Hands-on multi-branch deployment & API architecture session.',
      durationMinutes: 60,
      feeINR: 5000,
      depositPercent: 25,
      mode: 'hybrid',
      requiredResourceTypes: ['staff'],
      requiredSkills: ['enterprise_onboarding', 'api_integration'],
      minPartySize: 1,
      maxPartySize: 1,
      active: true,
    },
    {
      id: 'svc-boardroom-session',
      title: 'Executive Boardroom Reservation',
      category: 'Spaces & Rooms',
      description: 'Private AV-enabled boardroom for client workshops or reviews.',
      durationMinutes: 60,
      feeINR: 4000,
      depositPercent: 50,
      mode: 'in_person',
      requiredResourceTypes: ['room'],
      requiredSkills: ['av_conferencing'],
      minPartySize: 1,
      maxPartySize: 10,
      active: true,
    },
    {
      id: 'svc-vip-table',
      title: 'VIP Dining / Hospitality Table Booking',
      category: 'Dining & Tables',
      description: 'Reserved lounge table with capacity-controlled seating.',
      durationMinutes: 90,
      feeINR: 2000,
      depositPercent: 25,
      mode: 'in_person',
      requiredResourceTypes: ['table'],
      requiredSkills: ['dining_service'],
      minPartySize: 1,
      maxPartySize: 6,
      active: true,
    },
    {
      id: 'svc-group-masterclass',
      title: 'Operations Excellence Group Masterclass',
      category: 'Classes & Workshops',
      description: 'Shared 12-seat interactive workshop with live capacity tracking.',
      durationMinutes: 60,
      feeINR: 1500,
      depositPercent: 20,
      mode: 'in_person',
      requiredResourceTypes: ['class'],
      requiredSkills: ['group_training'],
      minPartySize: 1,
      maxPartySize: 12,
      active: true,
    },
  ];
  seedServices.forEach((s) => upsertListOp(tenantId, 'service_def', s));

  // 4. Blackout Date
  upsertListOp(tenantId, 'blackout', {
    id: `blk-${tenantId}-1`,
    date: holidayStr,
    reason: 'Annual Maintenance & Statutory Holiday Closure',
  });

  // 5. Seed Reservations (Confirmed, Interrupted Payment Flow, High-Risk Pending, Group Class Seats)
  const seedBookings: BookingReservation[] = [
    {
      id: `bk-${tenantId}-1`,
      tenantId,
      confirmationCode: 'BK-5001',
      branchId: 'mumbai-bkc',
      serviceId: 'svc-strategy-consult',
      serviceTitle: 'Strategy & GST Architecture Consultation',
      resourceId: seedResources[0].id,
      resourceName: seedResources[0].name,
      resourceType: 'staff',
      customerName: 'Raghavendra Nair',
      customerEmail: 'raghavendra@nakshatra-retail.in',
      customerPhone: '+91 98200 44000',
      appointmentDate: tomorrowStr,
      appointmentTime: '10:00',
      serviceDurationMinutes: 60,
      partySize: 1,
      status: 'confirmed',
      estimatedFeeINR: 3000,
      depositRequiredINR: 900,
      depositPaidINR: 900,
      depositStatus: 'paid',
      rescheduleCount: 0,
      assignedStaffName: seedResources[0].name,
      meetingProvider: 'google_meet',
      meetingLink: 'https://meet.google.com/bk-5001-demo',
      notes: 'Multi-branch GST setup & chart of accounts review.',
      version: 1,
      createdAt: isoNow,
      updatedAt: isoNow,
    },
    {
      id: `bk-${tenantId}-2`,
      tenantId,
      confirmationCode: 'BK-5002',
      branchId: 'mumbai-bkc',
      serviceId: 'svc-onboarding-audit',
      serviceTitle: 'Technical Integration & Implementation Session',
      resourceId: seedResources[1].id,
      resourceName: seedResources[1].name,
      resourceType: 'staff',
      customerName: 'Priya Deshmukh',
      customerEmail: 'priya@sahyadri-logistics.in',
      customerPhone: '+91 98112 77341',
      appointmentDate: tomorrowStr,
      appointmentTime: '11:30',
      serviceDurationMinutes: 60,
      partySize: 1,
      status: 'pending_payment',
      estimatedFeeINR: 5000,
      depositRequiredINR: 1250,
      depositPaidINR: 0,
      depositStatus: 'interrupted',
      paymentRecoveryToken: `PAYREC-${crypto.randomBytes(3).toString('hex').toUpperCase()}`,
      paymentInterruptedReason: 'UPI 3DS authentication timed out before callback completion',
      paymentRecoveryExpiresAt: new Date(Date.now() + 30 * 60000).toISOString(),
      rescheduleCount: 1,
      assignedStaffName: seedResources[1].name,
      meetingProvider: 'google_meet',
      notes: 'Webhook & ERP integration architecture.',
      version: 1,
      createdAt: isoNow,
      updatedAt: isoNow,
    },
    {
      id: `bk-${tenantId}-3`,
      tenantId,
      confirmationCode: 'BK-5003',
      branchId: 'mumbai-bkc',
      serviceId: 'svc-group-masterclass',
      serviceTitle: 'Operations Excellence Group Masterclass',
      resourceId: seedResources[4].id,
      resourceName: seedResources[4].name,
      resourceType: 'class',
      customerName: 'Coromandel Ops Team',
      customerEmail: 'training@coromandel.in',
      customerPhone: '+91 98450 11890',
      appointmentDate: tomorrowStr,
      appointmentTime: '15:00',
      serviceDurationMinutes: 60,
      partySize: 8,
      status: 'confirmed',
      estimatedFeeINR: 12000,
      depositRequiredINR: 2400,
      depositPaidINR: 2400,
      depositStatus: 'paid',
      rescheduleCount: 0,
      assignedStaffName: seedResources[4].name,
      meetingProvider: 'in_person',
      notes: '8 team leads attending studio masterclass.',
      version: 1,
      createdAt: isoNow,
      updatedAt: isoNow,
    },
    {
      id: `bk-${tenantId}-4`,
      tenantId,
      confirmationCode: 'BK-5004',
      branchId: 'mumbai-bkc',
      serviceId: 'svc-strategy-consult',
      serviceTitle: 'Strategy & GST Architecture Consultation',
      resourceId: seedResources[0].id,
      resourceName: seedResources[0].name,
      resourceType: 'staff',
      customerName: 'Vikramjit Gill',
      customerEmail: 'vikram@gill-traders.in',
      customerPhone: '+91 98100 55412',
      appointmentDate: todayStr,
      appointmentTime: '16:00',
      serviceDurationMinutes: 60,
      partySize: 1,
      status: 'no_show',
      estimatedFeeINR: 3000,
      depositRequiredINR: 900,
      depositPaidINR: 900,
      depositStatus: 'forfeited',
      noShowMarkedAt: isoNow,
      rescheduleCount: 0,
      assignedStaffName: seedResources[0].name,
      meetingProvider: 'in_person',
      notes: 'Missed afternoon slot without notice.',
      version: 1,
      createdAt: isoNow,
      updatedAt: isoNow,
    },
  ];
  seedBookings.forEach((b) => saveReservation(tenantId, b));

  // 6. Seed Waitlist Entries (one matching BK-5001 so cancelling BK-5001 triggers live Waitlist Auto-Fill!)
  const seedWaitlist: BookingWaitlistEntry[] = [
    {
      id: `wl-${tenantId}-1`,
      branchId: 'mumbai-bkc',
      serviceId: 'svc-strategy-consult',
      serviceTitle: 'Strategy & GST Architecture Consultation',
      preferredResourceId: seedResources[0].id,
      preferredDate: tomorrowStr,
      preferredTimeFrom: '09:30',
      preferredTimeTo: '12:00',
      partySize: 1,
      customerName: 'Meenakshi Sundaram',
      customerEmail: 'meenakshi@kaveri-precision.in',
      customerPhone: '+91 98401 33490',
      priority: 'vip',
      status: 'waiting',
      notes: 'VIP client waiting for morning slot with Kavita Sharma.',
      createdAt: isoNow,
      updatedAt: isoNow,
    },
    {
      id: `wl-${tenantId}-2`,
      branchId: 'mumbai-bkc',
      serviceId: 'svc-group-masterclass',
      serviceTitle: 'Operations Excellence Group Masterclass',
      preferredDate: nextWeekStr,
      preferredTimeFrom: '14:00',
      preferredTimeTo: '17:00',
      partySize: 4,
      customerName: 'Deccan Manufacturing Guild',
      customerEmail: 'ops@deccan-guild.in',
      customerPhone: '+91 97410 88210',
      priority: 'high',
      status: 'waiting',
      notes: '4 seats requested if afternoon session opens.',
      createdAt: isoNow,
      updatedAt: isoNow,
    },
  ];
  seedWaitlist.forEach((w) => upsertListOp(tenantId, 'waitlist', w));

  // 7. Seed Temporary Hold
  upsertListOp<BookingTempHold>(tenantId, 'temp_hold', {
    id: `hold-${tenantId}-1`,
    holdToken: `HLD-${crypto.randomBytes(3).toString('hex').toUpperCase()}`,
    branchId: 'mumbai-bkc',
    serviceId: 'svc-boardroom-session',
    resourceId: seedResources[2].id,
    resourceName: seedResources[2].name,
    appointmentDate: tomorrowStr,
    appointmentTime: '14:00',
    durationMinutes: 60,
    partySize: 6,
    customerName: 'Ananya Kulkarni',
    customerEmail: 'ananya@indus-ventures.in',
    status: 'active',
    expiresAt: new Date(Date.now() + 10 * 60000).toISOString(),
    createdAt: isoNow,
  });

  // 8. Seed Automated Reminders Queue
  const seedReminders: BookingReminderRecord[] = [
    {
      id: `rem-${tenantId}-1`,
      bookingId: seedBookings[0].id,
      confirmationCode: seedBookings[0].confirmationCode,
      customerName: seedBookings[0].customerName,
      customerContact: seedBookings[0].customerEmail,
      channel: 'email',
      offsetHours: 24,
      scheduledFor: isoNow,
      status: 'sent',
      sentAt: isoNow,
      messagePreview: `Reminder: ${seedBookings[0].serviceTitle} tomorrow at ${seedBookings[0].appointmentTime} (${seedBookings[0].confirmationCode}).`,
    },
    {
      id: `rem-${tenantId}-2`,
      bookingId: seedBookings[0].id,
      confirmationCode: seedBookings[0].confirmationCode,
      customerName: seedBookings[0].customerName,
      customerContact: seedBookings[0].customerPhone,
      channel: 'whatsapp',
      offsetHours: 2,
      scheduledFor: new Date(Date.now() + 18 * 3600000).toISOString(),
      status: 'scheduled',
      messagePreview: `2h check-in alert for ${seedBookings[0].customerName} — tap to confirm arrival.`,
    },
  ];
  seedReminders.forEach((r) => upsertListOp(tenantId, 'reminder', r));

  // 9. Seed External Calendar Sync Conflict Event (overlaps BK-5001 on Kavita's calendar!)
  upsertListOp<BookingExternalCalendarEvent>(tenantId, 'ext_calendar_event', {
    id: `ext-${tenantId}-1`,
    provider: 'google',
    externalEventId: 'gcal_992014_board_sync',
    resourceId: seedResources[0].id,
    resourceName: seedResources[0].name,
    title: 'Quarterly Partner Briefing (Google Calendar)',
    date: tomorrowStr,
    startTime: '10:15',
    endTime: '11:00',
    resolutionStatus: 'unresolved',
    conflictingBookingId: seedBookings[0].id,
  });

  // 10. Seed Public Booking Page & Embeddable Widget
  upsertListOp<BookingPublicPageConfig>(tenantId, 'public_page', {
    id: `page-${tenantId}-1`,
    slug: 'enterprise-consultations',
    title: 'Book a Specialist Consultation or Boardroom Session',
    subtitle: 'Real-time availability with automatic skill matching, instant deposit checkout, and calendar invites.',
    industryPreset: 'consulting',
    accentHex: '#FF6B1A',
    branchIds: ['mumbai-bkc', 'bengaluru-hq', 'delhi-cp'],
    serviceIds: seedServices.map((s) => s.id),
    requireDepositOnline: true,
    published: true,
    updatedAt: isoNow,
  });

  upsertSingletonOp<BookingEmbedWidgetConfig>(tenantId, 'embed_widget', {
    pageSlug: 'enterprise-consultations',
    widgetMode: 'inline',
    themeMode: 'auto',
    accentHex: '#FF6B1A',
    defaultBranchId: 'mumbai-bkc',
    defaultServiceId: 'svc-strategy-consult',
    allowedDomains: ['succezo.in', 'app.succezo.in'],
    showDemandBadges: true,
    allowWaitlistSignup: true,
  });
}

// ---------------------------------------------------------------------------
// Overview Snapshot Builder
// ---------------------------------------------------------------------------

export function getBookingOverviewSnapshot(tenantId: string, origin: string = 'https://app.succezo.in') {
  ensureSeededBookingData(tenantId);
  const config = getOrInitBookingConfig(tenantId);
  const resources = persistence.listByTenant<BookingResource>('bookingResources', tenantId);
  const services = listOpsByKind<BookingServiceDefinition>(tenantId, 'service_def');
  const policy = getSingletonOp<BookingPolicyConfig>(tenantId, 'policy')!;
  const schedule = getScheduleRules(tenantId);
  const bookings = listTenantReservations(tenantId).sort(
    (a, b) =>
      `${a.appointmentDate}T${a.appointmentTime}`.localeCompare(
        `${b.appointmentDate}T${b.appointmentTime}`
      )
  );
  const holds = pruneExpiredHolds(tenantId);
  const waitlist = listOpsByKind<BookingWaitlistEntry>(tenantId, 'waitlist').sort(
    (a, b) => Date.parse(b.updatedAt) - Date.parse(a.updatedAt)
  );
  const reminders = listOpsByKind<BookingReminderRecord>(tenantId, 'reminder').sort(
    (a, b) => Date.parse(b.scheduledFor) - Date.parse(a.scheduledFor)
  );
  const rawExternal = listOpsByKind<BookingExternalCalendarEvent>(tenantId, 'ext_calendar_event');
  const externalCalendarEvents = detectExternalCalendarConflicts({
    externalEvents: rawExternal,
    bookings,
  });
  const publicPages = listOpsByKind<BookingPublicPageConfig>(tenantId, 'public_page');
  const embedWidget = getSingletonOp<BookingEmbedWidgetConfig>(tenantId, 'embed_widget')!;
  const embedSnippets = buildWidgetEmbedSnippets({
    baseOrigin: origin,
    tenantId,
    pageSlug: embedWidget.pageSlug,
    widgetMode: embedWidget.widgetMode,
    themeMode: embedWidget.themeMode,
    accentHex: embedWidget.accentHex,
    defaultBranchId: embedWidget.defaultBranchId,
    defaultServiceId: embedWidget.defaultServiceId,
  });
  const autoFillLogs = listOpsByKind<{
    id: string;
    sourceBookingId: string;
    promotedWaitlistId: string;
    newBookingId: string;
    customerName: string;
    slotLabel: string;
    createdAt: string;
  }>(tenantId, 'autofill_log').sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt));

  // Attach deterministic cancellation risk indicator to every booking
  const bookingsWithRisk = bookings.map((b) => {
    const history = bookings.filter(
      (x) =>
        (b.customerEmail && x.customerEmail.toLowerCase() === b.customerEmail.toLowerCase()) ||
        (b.customerPhone && x.customerPhone === b.customerPhone)
    );
    return {
      ...b,
      cancellationRisk: evaluateCancellationRisk({
        booking: b,
        customerHistoryBookings: history,
      }),
    };
  });

  // Live availability preview for tomorrow (first active service & branch)
  const previewDate = new Date(Date.now() + 86400000).toISOString().slice(0, 10);
  const availabilityPreview = services[0]
    ? computeAvailabilityAndDemand({
        date: previewDate,
        branchId: config.branches[0]?.id || 'mumbai-bkc',
        service: services[0],
        resources,
        schedule,
        policy,
        existingBookings: bookings,
        activeHolds: holds,
        externalEvents: externalCalendarEvents,
        partySize: 1,
      })
    : null;

  const activeBookings = bookingsWithRisk.filter(
    (b) => b.status === 'confirmed' || b.status === 'pending' || b.status === 'pending_payment' || b.status === 'checked_in'
  );
  const interruptedPayments = bookingsWithRisk.filter(
    (b) => b.depositStatus === 'interrupted' || b.status === 'pending_payment'
  );
  const depositsCollectedINR = bookingsWithRisk.reduce(
    (sum, b) => sum + (b.depositStatus === 'paid' || b.depositStatus === 'forfeited' ? b.depositPaidINR : 0),
    0
  );

  return {
    isolationContract: BOOKING_ISOLATION_CONTRACT,
    kpis: {
      totalResources: resources.filter((r) => r.active).length,
      activeBookings: activeBookings.length,
      activeHolds: holds.filter((h) => isHoldCurrentlyActive(h)).length,
      waitlistCount: waitlist.filter((w) => w.status === 'waiting').length,
      highRiskBookings: activeBookings.filter((b) => b.cancellationRisk.tier === 'high').length,
      interruptedPaymentsCount: interruptedPayments.length,
      unresolvedCalendarConflicts: externalCalendarEvents.filter(
        (e) => e.resolutionStatus === 'unresolved' && e.conflictingBookingId
      ).length,
      noShowCount: bookingsWithRisk.filter((b) => b.status === 'no_show').length,
      depositsCollectedINR,
    },
    branches: config.branches,
    resources,
    services,
    schedule,
    policy,
    bookings: bookingsWithRisk,
    interruptedPayments,
    holds,
    waitlist,
    reminders,
    externalCalendarEvents,
    publicPages,
    embedWidget,
    embedSnippets,
    autoFillLogs,
    availabilityPreview,
  };
}

// ---------------------------------------------------------------------------
// Internal Helper: Trigger Waitlist Auto-Fill When Slot Opens Up
// ---------------------------------------------------------------------------

function maybeTriggerWaitlistAutoFill(params: {
  tenantId: string;
  vacatedBooking: BookingReservation;
  policy: BookingPolicyConfig;
  resources: BookingResource[];
  services: BookingServiceDefinition[];
}): {
  triggered: boolean;
  promotedWaitlist?: BookingWaitlistEntry;
  createdBooking?: BookingReservation;
} {
  const { tenantId, vacatedBooking, policy, resources, services } = params;
  if (!policy.autoFillWaitlistOnCancel) return { triggered: false };

  const waitlist = listOpsByKind<BookingWaitlistEntry>(tenantId, 'waitlist');
  const candidate = findBestWaitlistCandidate({
    waitlist,
    branchId: vacatedBooking.branchId,
    serviceId: vacatedBooking.serviceId,
    date: vacatedBooking.appointmentDate,
    freedTime: vacatedBooking.appointmentTime,
    availableCapacity: vacatedBooking.partySize,
    resourceId: vacatedBooking.resourceId,
  });
  if (!candidate) return { triggered: false };

  const service = services.find((s) => s.id === candidate.serviceId);
  const resource = resources.find((r) => r.id === vacatedBooking.resourceId);
  if (!service || !resource) return { triggered: false };

  const now = new Date().toISOString();
  const depositRequiredINR = Math.round(
    (service.feeINR * candidate.partySize * service.depositPercent) / 100
  );
  const newBooking: BookingReservation = {
    id: `bk-${crypto.randomBytes(4).toString('hex')}`,
    tenantId,
    confirmationCode: `BK-AF-${crypto.randomBytes(2).toString('hex').toUpperCase()}`,
    branchId: candidate.branchId,
    serviceId: service.id,
    serviceTitle: service.title,
    resourceId: resource.id,
    resourceName: resource.name,
    resourceType: resource.type,
    customerName: candidate.customerName,
    customerEmail: candidate.customerEmail,
    customerPhone: candidate.customerPhone,
    appointmentDate: vacatedBooking.appointmentDate,
    appointmentTime: vacatedBooking.appointmentTime,
    serviceDurationMinutes: service.durationMinutes,
    partySize: candidate.partySize,
    status: 'confirmed',
    estimatedFeeINR: service.feeINR * candidate.partySize,
    depositRequiredINR,
    depositPaidINR: 0,
    depositStatus: depositRequiredINR > 0 ? 'pending' : 'none',
    rescheduleCount: 0,
    assignedStaffName: resource.name,
    meetingProvider: service.mode === 'in_person' ? 'in_person' : 'google_meet',
    notes: `Auto-filled from waitlist (${candidate.priority.toUpperCase()} priority) after ${vacatedBooking.confirmationCode} opened up.`,
    version: 1,
    createdAt: now,
    updatedAt: now,
  };
  saveReservation(tenantId, newBooking);

  const updatedWait: BookingWaitlistEntry = {
    ...candidate,
    status: 'auto_filled',
    promotedBookingId: newBooking.id,
    updatedAt: now,
  };
  upsertListOp(tenantId, 'waitlist', updatedWait);

  upsertListOp(tenantId, 'autofill_log', {
    id: `af-${crypto.randomBytes(4).toString('hex')}`,
    sourceBookingId: vacatedBooking.id,
    promotedWaitlistId: candidate.id,
    newBookingId: newBooking.id,
    customerName: candidate.customerName,
    slotLabel: `${vacatedBooking.appointmentDate} ${vacatedBooking.appointmentTime} · ${resource.name}`,
    createdAt: now,
  });

  // Schedule auto-fill notification reminder
  upsertListOp<BookingReminderRecord>(tenantId, 'reminder', {
    id: `rem-${crypto.randomBytes(4).toString('hex')}`,
    bookingId: newBooking.id,
    confirmationCode: newBooking.confirmationCode,
    customerName: newBooking.customerName,
    customerContact: newBooking.customerEmail || newBooking.customerPhone,
    channel: 'email',
    offsetHours: 0,
    scheduledFor: now,
    status: 'sent',
    sentAt: now,
    messagePreview: `Good news ${newBooking.customerName}! Waitlist auto-fill confirmed your slot on ${newBooking.appointmentDate} at ${newBooking.appointmentTime}.`,
  });

  return {
    triggered: true,
    promotedWaitlist: updatedWait,
    createdBooking: newBooking,
  };
}

// ---------------------------------------------------------------------------
// Express Sub-Router (`/api/services/booking/*`)
// ---------------------------------------------------------------------------

export function attachBookingMicroserviceRoutes(router: Router): void {
  router.get('/overview', (req, res) => {
    const tenantId = req.tenantId || req.auth?.tenantId || 'default-workspace';
    const proto = req.headers['x-forwarded-proto'] || req.protocol || 'https';
    const host = req.headers.host || 'app.succezo.in';
    const origin = `${proto}://${host}`;
    return res.json({
      ok: true,
      tenantId,
      ...getBookingOverviewSnapshot(tenantId, origin),
    });
  });

  // =========================================================================
  // Submodule 1: Availability Search, Resources, Calendars, Opening Hours & Policies (`booking.availability`)
  // =========================================================================
  router.get(
    '/availability/search',
    requireModuleEntitlement('booking', 'booking.availability'),
    (req, res) => {
      const tenantId = req.tenantId || req.auth?.tenantId || 'default-workspace';
      ensureSeededBookingData(tenantId);
      const config = getOrInitBookingConfig(tenantId);
      const resources = persistence.listByTenant<BookingResource>('bookingResources', tenantId);
      const services = listOpsByKind<BookingServiceDefinition>(tenantId, 'service_def');
      const policy = getSingletonOp<BookingPolicyConfig>(tenantId, 'policy')!;
      const schedule = getScheduleRules(tenantId);
      const bookings = listTenantReservations(tenantId);
      const holds = pruneExpiredHolds(tenantId);
      const externalEvents = listOpsByKind<BookingExternalCalendarEvent>(tenantId, 'ext_calendar_event');

      const date =
        typeof req.query.date === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(req.query.date)
          ? req.query.date
          : new Date(Date.now() + 86400000).toISOString().slice(0, 10);
      const branchId =
        typeof req.query.branchId === 'string' && req.query.branchId.trim()
          ? req.query.branchId.trim()
          : config.branches[0]?.id || 'mumbai-bkc';
      const serviceId = typeof req.query.serviceId === 'string' ? req.query.serviceId.trim() : '';
      const service = services.find((s) => s.id === serviceId) || services[0];
      if (!service) return res.status(404).json({ error: 'No bookable services configured.' });

      const resourceId =
        typeof req.query.resourceId === 'string' && req.query.resourceId.trim()
          ? req.query.resourceId.trim()
          : undefined;
      const resourceType =
        typeof req.query.resourceType === 'string'
          ? (req.query.resourceType as BookingResourceType | 'all')
          : 'all';
      const partySize = Math.max(1, Number(req.query.partySize) || 1);

      const result = computeAvailabilityAndDemand({
        date,
        branchId,
        service,
        resources,
        schedule,
        policy,
        existingBookings: bookings,
        activeHolds: holds,
        externalEvents,
        partySize,
        resourceId,
        resourceType,
      });

      return res.json({
        ok: true,
        branchId,
        serviceId: service.id,
        serviceTitle: service.title,
        partySize,
        ...result,
      });
    }
  );

  router.post(
    '/availability/resources',
    requireModuleEntitlement('booking', 'booking.availability'),
    (req, res) => {
      const tenantId = req.tenantId || req.auth?.tenantId || 'default-workspace';
      ensureSeededBookingData(tenantId);
      const body = req.body || {};
      const name = String(body.name || '').trim();
      if (!name) return res.status(400).json({ error: 'Resource name is required.' });
      const validTypes: BookingResourceType[] = ['staff', 'room', 'table', 'class', 'equipment'];
      const type: BookingResourceType = validTypes.includes(body.type) ? body.type : 'staff';
      const resource: BookingResource = {
        id: `res-${type}-${crypto.randomBytes(4).toString('hex')}`,
        tenantId,
        name,
        type,
        roleOrLabel: String(body.roleOrLabel || `${type} resource`).trim(),
        branchIds:
          Array.isArray(body.branchIds) && body.branchIds.length > 0
            ? body.branchIds.map(String)
            : ['mumbai-bkc'],
        skills: Array.isArray(body.skills)
          ? body.skills.map((s: unknown) => String(s).trim()).filter(Boolean)
          : [],
        capacity: Math.max(1, Math.min(500, Math.round(Number(body.capacity) || 1))),
        workingDays:
          Array.isArray(body.workingDays) && body.workingDays.length > 0
            ? body.workingDays.map(Number)
            : [1, 2, 3, 4, 5, 6],
        shiftStart: String(body.shiftStart || '09:30'),
        shiftEnd: String(body.shiftEnd || '18:30'),
        breakStart: typeof body.breakStart === 'string' && body.breakStart ? body.breakStart : undefined,
        breakEnd: typeof body.breakEnd === 'string' && body.breakEnd ? body.breakEnd : undefined,
        active: body.active !== false,
      };
      persistence.upsertInTenant('bookingResources', resource);
      return res.status(201).json({ ok: true, resource });
    }
  );

  router.patch(
    '/availability/resources/:resourceId',
    requireModuleEntitlement('booking', 'booking.availability'),
    (req, res) => {
      const tenantId = req.tenantId || req.auth?.tenantId || 'default-workspace';
      ensureSeededBookingData(tenantId);
      const existing = persistence.getInTenant<BookingResource>(
        'bookingResources',
        tenantId,
        String(req.params.resourceId || '')
      );
      if (!existing) return res.status(404).json({ error: 'Resource not found.' });
      const body = req.body || {};
      const updated: BookingResource = {
        ...existing,
        name: typeof body.name === 'string' && body.name.trim() ? body.name.trim() : existing.name,
        capacity:
          typeof body.capacity === 'number'
            ? Math.max(1, Math.min(500, Math.round(body.capacity)))
            : existing.capacity,
        skills: Array.isArray(body.skills)
          ? body.skills.map((s: unknown) => String(s).trim()).filter(Boolean)
          : existing.skills,
        shiftStart: typeof body.shiftStart === 'string' ? body.shiftStart : existing.shiftStart,
        shiftEnd: typeof body.shiftEnd === 'string' ? body.shiftEnd : existing.shiftEnd,
        active: typeof body.active === 'boolean' ? body.active : existing.active,
      };
      persistence.upsertInTenant('bookingResources', updated);
      return res.json({ ok: true, resource: updated });
    }
  );

  router.post(
    '/availability/services',
    requireModuleEntitlement('booking', 'booking.availability'),
    (req, res) => {
      const tenantId = req.tenantId || req.auth?.tenantId || 'default-workspace';
      ensureSeededBookingData(tenantId);
      const body = req.body || {};
      const title = String(body.title || '').trim();
      if (!title) return res.status(400).json({ error: 'Service title is required.' });
      const svc: BookingServiceDefinition = {
        id: `svc-${crypto.randomBytes(4).toString('hex')}`,
        title,
        category: String(body.category || 'General').trim(),
        description: String(body.description || '').trim(),
        durationMinutes: Math.max(15, Math.min(480, Number(body.durationMinutes) || 60)),
        feeINR: Math.max(0, Number(body.feeINR) || 0),
        depositPercent: Math.max(0, Math.min(100, Number(body.depositPercent) || 0)),
        mode: ['virtual', 'in_person', 'hybrid'].includes(body.mode) ? body.mode : 'hybrid',
        requiredResourceTypes:
          Array.isArray(body.requiredResourceTypes) && body.requiredResourceTypes.length > 0
            ? body.requiredResourceTypes
            : ['staff'],
        requiredSkills: Array.isArray(body.requiredSkills)
          ? body.requiredSkills.map((s: unknown) => String(s).trim()).filter(Boolean)
          : [],
        minPartySize: Math.max(1, Number(body.minPartySize) || 1),
        maxPartySize: Math.max(1, Number(body.maxPartySize) || 1),
        active: true,
      };
      upsertListOp(tenantId, 'service_def', svc);
      return res.status(201).json({ ok: true, service: svc });
    }
  );

  router.put(
    '/availability/opening-hours',
    requireModuleEntitlement('booking', 'booking.availability'),
    (req, res) => {
      const tenantId = req.tenantId || req.auth?.tenantId || 'default-workspace';
      ensureSeededBookingData(tenantId);
      const cfg = getOrInitBookingConfig(tenantId);
      const body = req.body || {};
      const nextCfg: BookingEngineConfig = {
        ...cfg,
        schedule: {
          ...cfg.schedule,
          workingDays: Array.isArray(body.workingDays) ? body.workingDays.map(Number) : cfg.schedule.workingDays,
          openTime: typeof body.openTime === 'string' ? body.openTime : cfg.schedule.openTime,
          closeTime: typeof body.closeTime === 'string' ? body.closeTime : cfg.schedule.closeTime,
          slotIntervalMinutes:
            typeof body.slotIntervalMinutes === 'number'
              ? Math.max(15, Math.min(120, body.slotIntervalMinutes))
              : cfg.schedule.slotIntervalMinutes,
          bufferMinutes:
            typeof body.bufferMinutes === 'number'
              ? Math.max(0, Math.min(120, body.bufferMinutes))
              : cfg.schedule.bufferMinutes,
        },
        updatedBy: req.auth?.email || req.auth?.uid || 'operator',
        updatedAt: new Date().toISOString(),
      };
      persistence.upsertInTenant('bookingConfigs', nextCfg);

      if (body.addBlackout && typeof body.addBlackout.date === 'string') {
        const bDate = String(body.addBlackout.date).trim();
        if (/^\d{4}-\d{2}-\d{2}$/.test(bDate)) {
          upsertListOp(tenantId, 'blackout', {
            id: `blk-${tenantId}-${bDate}`,
            date: bDate,
            reason: String(body.addBlackout.reason || 'Closed / Blackout Date').trim(),
          });
        }
      }
      if (typeof body.removeBlackoutDate === 'string') {
        const list = listOpsByKind<{ id: string; date: string; reason: string }>(tenantId, 'blackout');
        for (const item of list.filter((x) => x.date === body.removeBlackoutDate)) {
          deleteOp(tenantId, item.id);
        }
      }

      // Keep calendarSyncConfigs.blockedDates synced with public booking widget!
      const schedule = getScheduleRules(tenantId);
      const existingSync = persistence.getInTenant<TenantScopedRecord>(
        'calendarSyncConfigs',
        tenantId,
        `calsync-${tenantId}`
      );
      persistence.upsertInTenant('calendarSyncConfigs', {
        ...(existingSync || {}),
        id: `calsync-${tenantId}`,
        tenantId,
        blockedDates: schedule.blackoutDates.map((b) => b.date),
      });

      return res.json({ ok: true, schedule });
    }
  );

  router.put(
    '/availability/policy',
    requireModuleEntitlement('booking', 'booking.availability'),
    (req, res) => {
      const tenantId = req.tenantId || req.auth?.tenantId || 'default-workspace';
      ensureSeededBookingData(tenantId);
      const current = getSingletonOp<BookingPolicyConfig>(tenantId, 'policy')!;
      const body = req.body || {};
      const updated: BookingPolicyConfig = {
        ...current,
        allowOverbooking:
          typeof body.allowOverbooking === 'boolean' ? body.allowOverbooking : current.allowOverbooking,
        maxOverbookingPercent:
          typeof body.maxOverbookingPercent === 'number'
            ? Math.max(0, Math.min(50, body.maxOverbookingPercent))
            : current.maxOverbookingPercent,
        defaultHoldTtlMinutes:
          typeof body.defaultHoldTtlMinutes === 'number'
            ? Math.max(1, Math.min(60, body.defaultHoldTtlMinutes))
            : current.defaultHoldTtlMinutes,
        paymentRecoveryGraceMinutes:
          typeof body.paymentRecoveryGraceMinutes === 'number'
            ? Math.max(5, Math.min(180, body.paymentRecoveryGraceMinutes))
            : current.paymentRecoveryGraceMinutes,
        cancellationWindowHours:
          typeof body.cancellationWindowHours === 'number'
            ? Math.max(0, Math.min(168, body.cancellationWindowHours))
            : current.cancellationWindowHours,
        noShowPenaltyPercent:
          typeof body.noShowPenaltyPercent === 'number'
            ? Math.max(0, Math.min(100, body.noShowPenaltyPercent))
            : current.noShowPenaltyPercent,
        autoFillWaitlistOnCancel:
          typeof body.autoFillWaitlistOnCancel === 'boolean'
            ? body.autoFillWaitlistOnCancel
            : current.autoFillWaitlistOnCancel,
        reminderOffsetsHours: Array.isArray(body.reminderOffsetsHours)
          ? body.reminderOffsetsHours.map((h: unknown) => Math.max(1, Number(h) || 2))
          : current.reminderOffsetsHours,
      };
      upsertSingletonOp(tenantId, 'policy', updated);
      return res.json({ ok: true, policy: updated });
    }
  );

  // =========================================================================
  // Submodule 2: Reservations, Holds, Recurring Slots, Deposits, Reschedule, Cancel & Concurrency (`booking.lifecycle`)
  // =========================================================================

  // Create Temporary Reservation Hold (with TTL expiry)
  router.post(
    '/reservations/holds',
    requireModuleEntitlement('booking', 'booking.lifecycle'),
    (req, res) => {
      const tenantId = req.tenantId || req.auth?.tenantId || 'default-workspace';
      ensureSeededBookingData(tenantId);
      const body = req.body || {};
      const date = String(body.appointmentDate || '').trim();
      const time = String(body.appointmentTime || '').trim();
      const serviceId = String(body.serviceId || '').trim();
      const branchId = String(body.branchId || 'mumbai-bkc').trim();
      const partySize = Math.max(1, Number(body.partySize) || 1);

      if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || !/^\d{2}:\d{2}$/.test(time)) {
        return res.status(400).json({ error: 'Valid appointmentDate (YYYY-MM-DD) and appointmentTime (HH:mm) are required.' });
      }

      const lockRes = withTenantConcurrencyLock(tenantId, () => {
        const resources = persistence.listByTenant<BookingResource>('bookingResources', tenantId);
        const services = listOpsByKind<BookingServiceDefinition>(tenantId, 'service_def');
        const policy = getSingletonOp<BookingPolicyConfig>(tenantId, 'policy')!;
        const schedule = getScheduleRules(tenantId);
        const bookings = listTenantReservations(tenantId);
        const holds = pruneExpiredHolds(tenantId);
        const externalEvents = listOpsByKind<BookingExternalCalendarEvent>(tenantId, 'ext_calendar_event');
        const service = services.find((s) => s.id === serviceId) || services[0];
        if (!service) return { status: 404, payload: { error: 'Service not found.' } };

        const alloc = allocateOptimalResource({
          resources,
          service,
          branchId,
          date,
          time,
          partySize,
          bufferMinutes: schedule.bufferMinutes,
          existingBookings: bookings,
          activeHolds: holds,
          externalEvents,
          policy,
          preferredResourceId: typeof body.resourceId === 'string' && body.resourceId ? body.resourceId : undefined,
        });
        if (!alloc.allocated) {
          const code = alloc.errorCode || 'NO_RESOURCE_AVAILABLE';
          return {
            status: code === 'SKILL_OR_RESOURCE_INCOMPATIBLE' ? 422 : 409,
            payload: { code, error: alloc.rejectionReasons[0] || 'Slot cannot be held.', reasons: alloc.rejectionReasons },
          };
        }

        const ttlSeconds =
          typeof body.ttlSeconds === 'number'
            ? Math.max(1, Math.min(3600, body.ttlSeconds))
            : policy.defaultHoldTtlMinutes * 60;
        const expiresAt =
          body.forceExpired === true
            ? new Date(Date.now() - 5000).toISOString()
            : new Date(Date.now() + ttlSeconds * 1000).toISOString();

        const hold: BookingTempHold = {
          id: `hold-${crypto.randomBytes(4).toString('hex')}`,
          holdToken: `HLD-${crypto.randomBytes(4).toString('hex').toUpperCase()}`,
          branchId,
          serviceId: service.id,
          resourceId: alloc.allocated.id,
          resourceName: alloc.allocated.name,
          appointmentDate: date,
          appointmentTime: time,
          durationMinutes: service.durationMinutes,
          partySize,
          customerName: String(body.customerName || 'Prospective Customer').trim(),
          customerEmail: String(body.customerEmail || '').trim(),
          status: 'active',
          expiresAt,
          createdAt: new Date().toISOString(),
        };
        upsertListOp(tenantId, 'temp_hold', hold);
        return { status: 201, payload: { ok: true, hold, allocationScore: alloc.compatibilityScore } };
      });

      if (!lockRes.locked) {
        return res.status(409).json({
          code: 'CONCURRENCY_LOCK_BUSY',
          error: 'Another reservation lock is currently in progress. Please retry.',
        });
      }
      return res.status(lockRes.result.status).json(lockRes.result.payload);
    }
  );

  // Convert Temporary Hold -> Confirmed Reservation (enforces 410 HOLD_EXPIRED)
  router.post(
    '/reservations/holds/:holdToken/convert',
    requireModuleEntitlement('booking', 'booking.lifecycle'),
    (req, res) => {
      const tenantId = req.tenantId || req.auth?.tenantId || 'default-workspace';
      ensureSeededBookingData(tenantId);
      const holds = pruneExpiredHolds(tenantId);
      const hold = holds.find((h) => h.holdToken === req.params.holdToken || h.id === req.params.holdToken);
      if (!hold) return res.status(404).json({ error: 'Temporary hold not found.' });
      if (hold.status === 'expired' || Date.parse(hold.expiresAt) <= Date.now()) {
        if (hold.status !== 'expired') {
          upsertListOp(tenantId, 'temp_hold', { ...hold, status: 'expired' });
        }
        return res.status(410).json({
          code: 'HOLD_EXPIRED',
          error: `Temporary hold ${hold.holdToken} expired at ${hold.expiresAt}. Capacity has been released.`,
        });
      }
      if (hold.status !== 'active') {
        return res.status(409).json({ error: `Hold ${hold.holdToken} is already ${hold.status}.` });
      }

      const services = listOpsByKind<BookingServiceDefinition>(tenantId, 'service_def');
      const resources = persistence.listByTenant<BookingResource>('bookingResources', tenantId);
      const service = services.find((s) => s.id === hold.serviceId) || services[0];
      const resource = resources.find((r) => r.id === hold.resourceId);
      if (!service || !resource) return res.status(404).json({ error: 'Held service or resource unavailable.' });

      const now = new Date().toISOString();
      const depositRequiredINR = Math.round(
        (service.feeINR * hold.partySize * service.depositPercent) / 100
      );
      const payDepositNow = req.body?.payDepositNow !== false;
      const booking: BookingReservation = {
        id: `bk-${crypto.randomBytes(4).toString('hex')}`,
        tenantId,
        confirmationCode: `BK-${crypto.randomBytes(2).toString('hex').toUpperCase()}`,
        branchId: hold.branchId,
        serviceId: service.id,
        serviceTitle: service.title,
        resourceId: resource.id,
        resourceName: resource.name,
        resourceType: resource.type,
        customerName: String(req.body?.customerName || hold.customerName || 'Guest Customer').trim(),
        customerEmail: String(req.body?.customerEmail || hold.customerEmail || '').trim(),
        customerPhone: String(req.body?.customerPhone || '').trim(),
        appointmentDate: hold.appointmentDate,
        appointmentTime: hold.appointmentTime,
        serviceDurationMinutes: hold.durationMinutes,
        partySize: hold.partySize,
        status: 'confirmed',
        estimatedFeeINR: service.feeINR * hold.partySize,
        depositRequiredINR,
        depositPaidINR: payDepositNow ? depositRequiredINR : 0,
        depositStatus: depositRequiredINR > 0 ? (payDepositNow ? 'paid' : 'pending') : 'none',
        rescheduleCount: 0,
        assignedStaffName: resource.name,
        meetingProvider: service.mode === 'in_person' ? 'in_person' : 'google_meet',
        notes: `Converted from temporary hold ${hold.holdToken}.`,
        version: 1,
        createdAt: now,
        updatedAt: now,
      };
      saveReservation(tenantId, booking);
      const convertedHold: BookingTempHold = {
        ...hold,
        status: 'converted',
        convertedBookingId: booking.id,
      };
      upsertListOp(tenantId, 'temp_hold', convertedHold);

      return res.status(201).json({ ok: true, booking, hold: convertedHold });
    }
  );

  router.delete(
    '/reservations/holds/:holdToken',
    requireModuleEntitlement('booking', 'booking.lifecycle'),
    (req, res) => {
      const tenantId = req.tenantId || req.auth?.tenantId || 'default-workspace';
      const holds = listOpsByKind<BookingTempHold>(tenantId, 'temp_hold');
      const hold = holds.find((h) => h.holdToken === req.params.holdToken || h.id === req.params.holdToken);
      if (!hold) return res.status(404).json({ error: 'Hold not found.' });
      const released: BookingTempHold = { ...hold, status: 'released' };
      upsertListOp(tenantId, 'temp_hold', released);
      return res.json({ ok: true, hold: released });
    }
  );

  // Create Booking (Single or Recurring Series) with Concurrency Protection, Skill Compatibility, Overbooking Guard & Interrupted Payment Support
  router.post(
    '/reservations',
    requireModuleEntitlement('booking', 'booking.lifecycle'),
    async (req, res) => {
      const tenantId = req.tenantId || req.auth?.tenantId || 'default-workspace';
      ensureSeededBookingData(tenantId);
      const body = req.body || {};

      // Idempotency / duplicate-submit concurrency protection
      const idempotencyKey =
        (typeof req.headers['idempotency-key'] === 'string' && req.headers['idempotency-key'].trim()) ||
        (typeof body.idempotencyKey === 'string' && body.idempotencyKey.trim()) ||
        '';
      if (idempotencyKey) {
        const cached = persistence.checkIdempotency(tenantId, 'booking.reservation.create', idempotencyKey);
        if (cached) {
          return res.status(cached.status).json({ ...(cached.body as object), idempotentReplay: true });
        }
      }

      const customerName = String(body.customerName || '').trim();
      const appointmentDate = String(body.appointmentDate || '').trim();
      const appointmentTime = String(body.appointmentTime || '').trim();
      if (!customerName || !/^\d{4}-\d{2}-\d{2}$/.test(appointmentDate) || !/^\d{2}:\d{2}$/.test(appointmentTime)) {
        return res.status(400).json({
          error: 'customerName, appointmentDate (YYYY-MM-DD), and appointmentTime (HH:mm) are required.',
        });
      }

      const branchId = String(body.branchId || 'mumbai-bkc').trim();
      const serviceId = String(body.serviceId || '').trim();
      const partySize = Math.max(1, Number(body.partySize) || 1);
      const preferredResourceId =
        typeof body.resourceId === 'string' && body.resourceId.trim() ? body.resourceId.trim() : undefined;

      const recurrence = body.recurrence && typeof body.recurrence === 'object' ? body.recurrence : null;
      const dates = recurrence
        ? generateRecurringSlotDates({
            startDate: appointmentDate,
            frequency: ['daily', 'weekly', 'biweekly', 'monthly'].includes(recurrence.frequency)
              ? recurrence.frequency
              : 'weekly',
            occurrences: Math.max(1, Math.min(12, Number(recurrence.occurrences) || 3)),
          })
        : [appointmentDate];

      const lockOutcome = withTenantConcurrencyLock(tenantId, () => {
        const resources = persistence.listByTenant<BookingResource>('bookingResources', tenantId);
        const services = listOpsByKind<BookingServiceDefinition>(tenantId, 'service_def');
        const policy = getSingletonOp<BookingPolicyConfig>(tenantId, 'policy')!;
        const schedule = getScheduleRules(tenantId);
        const externalEvents = listOpsByKind<BookingExternalCalendarEvent>(tenantId, 'ext_calendar_event');
        const holds = pruneExpiredHolds(tenantId);
        const existingBookings = listTenantReservations(tenantId);

        const service = services.find((s) => s.id === serviceId) || services[0];
        if (!service) return { status: 404, payload: { error: 'Service not found.' } };

        const seriesId = dates.length > 1 ? `SER-${crypto.randomBytes(3).toString('hex').toUpperCase()}` : undefined;
        const created: BookingReservation[] = [];
        const skippedOccurrences: Array<{ date: string; reason: string }> = [];

        for (let idx = 0; idx < dates.length; idx++) {
          const dStr = dates[idx];
          const blackout = schedule.blackoutDates.find((b) => b.date === dStr);
          if (blackout) {
            if (dates.length === 1) {
              return {
                status: 409,
                payload: { code: 'BLACKOUT_DATE', error: `Date ${dStr} is blocked: ${blackout.reason}` },
              };
            }
            skippedOccurrences.push({ date: dStr, reason: `Blackout date: ${blackout.reason}` });
            continue;
          }

          const alloc = allocateOptimalResource({
            resources,
            service,
            branchId,
            date: dStr,
            time: appointmentTime,
            partySize,
            bufferMinutes: schedule.bufferMinutes,
            existingBookings: [...existingBookings, ...created],
            activeHolds: holds,
            externalEvents,
            policy,
            preferredResourceId,
            excludeHoldToken: typeof body.holdToken === 'string' ? body.holdToken : undefined,
          });

          if (!alloc.allocated) {
            if (dates.length === 1) {
              const code = alloc.errorCode || 'NO_RESOURCE_AVAILABLE';
              return {
                status: code === 'SKILL_OR_RESOURCE_INCOMPATIBLE' ? 422 : 409,
                payload: {
                  code,
                  error: alloc.rejectionReasons[0] || 'No compatible resource or capacity available.',
                  reasons: alloc.rejectionReasons,
                },
              };
            }
            skippedOccurrences.push({
              date: dStr,
              reason: alloc.rejectionReasons[0] || 'Slot conflict',
            });
            continue;
          }

          const now = new Date().toISOString();
          const estimatedFeeINR = service.feeINR * partySize;
          const depositRequiredINR = Math.round((estimatedFeeINR * service.depositPercent) / 100);
          const simulateInterrupt = Boolean(body.simulatePaymentInterruption);
          const payDepositNow = Boolean(body.payDepositNow) && !simulateInterrupt;

          const booking: BookingReservation = {
            id: `bk-${crypto.randomBytes(4).toString('hex')}`,
            tenantId,
            confirmationCode: `BK-${dStr.replace(/-/g, '').slice(2)}-${crypto.randomBytes(2).toString('hex').toUpperCase()}`,
            branchId,
            serviceId: service.id,
            serviceTitle: service.title,
            resourceId: alloc.allocated.id,
            resourceName: alloc.allocated.name,
            resourceType: alloc.allocated.type,
            customerName,
            customerEmail: String(body.customerEmail || '').trim(),
            customerPhone: String(body.customerPhone || '').trim(),
            appointmentDate: dStr,
            appointmentTime,
            serviceDurationMinutes: service.durationMinutes,
            partySize,
            status: simulateInterrupt ? 'pending_payment' : 'confirmed',
            estimatedFeeINR,
            depositRequiredINR,
            depositPaidINR: payDepositNow ? depositRequiredINR : 0,
            depositStatus: simulateInterrupt
              ? 'interrupted'
              : depositRequiredINR > 0
                ? payDepositNow
                  ? 'paid'
                  : 'pending'
                : 'none',
            paymentRecoveryToken: simulateInterrupt
              ? `PAYREC-${crypto.randomBytes(3).toString('hex').toUpperCase()}`
              : undefined,
            paymentInterruptedReason: simulateInterrupt
              ? String(body.interruptionReason || 'Payment gateway session interrupted prior to capture')
              : undefined,
            paymentRecoveryExpiresAt: simulateInterrupt
              ? new Date(Date.now() + policy.paymentRecoveryGraceMinutes * 60000).toISOString()
              : undefined,
            recurringSeriesId: seriesId,
            recurringIndex: seriesId ? idx + 1 : undefined,
            rescheduleCount: 0,
            assignedStaffName: alloc.allocated.name,
            meetingProvider: service.mode === 'in_person' ? 'in_person' : 'google_meet',
            notes: String(body.notes || '').trim(),
            version: 1,
            createdAt: now,
            updatedAt: now,
          };
          saveReservation(tenantId, booking);
          created.push(booking);

          // Auto-schedule reminders per policy
          for (const offsetHours of policy.reminderOffsetsHours.slice(0, 2)) {
            upsertListOp<BookingReminderRecord>(tenantId, 'reminder', {
              id: `rem-${crypto.randomBytes(4).toString('hex')}`,
              bookingId: booking.id,
              confirmationCode: booking.confirmationCode,
              customerName: booking.customerName,
              customerContact: booking.customerEmail || booking.customerPhone || 'on-file',
              channel: offsetHours >= 12 ? 'email' : 'sms',
              offsetHours,
              scheduledFor: now,
              status: 'scheduled',
              messagePreview: `Reminder (${offsetHours}h prior): ${booking.serviceTitle} on ${booking.appointmentDate} at ${booking.appointmentTime}.`,
            });
          }
        }

        if (created.length === 0) {
          return {
            status: 409,
            payload: {
              code: 'NO_OCCURRENCES_AVAILABLE',
              error: 'No recurring occurrences could be scheduled due to conflicts.',
              skippedOccurrences,
            },
          };
        }

        return {
          status: 201,
          payload: {
            ok: true,
            booking: created[0],
            bookings: created,
            recurringSeriesId: seriesId,
            skippedOccurrences,
          },
        };
      });

      if (!lockOutcome.locked) {
        return res.status(409).json({
          code: 'CONCURRENCY_LOCK_BUSY',
          error: 'Concurrent booking write in progress. Please retry.',
        });
      }

      if (lockOutcome.result.status === 201 && lockOutcome.result.payload.booking) {
        const b = lockOutcome.result.payload.booking as BookingReservation;
        await crossModuleEventBus.publish({
          tenantId,
          sourceModule: 'booking',
          targetModule: 'hospitality',
          eventType: 'booking.reservation.confirmed',
          summary: `Reservation ${b.confirmationCode} (${b.customerName} · ${b.serviceTitle}) confirmed on ${b.appointmentDate} ${b.appointmentTime}`,
          payload: {
            bookingId: b.id,
            confirmationCode: b.confirmationCode,
            resourceId: b.resourceId,
            resourceType: b.resourceType,
            partySize: b.partySize,
          },
          idempotencyKey: `bk-ev-${tenantId}-${b.id}`,
          actorUid: req.auth?.email || req.auth?.uid || 'booking-operator',
        });
      }

      if (idempotencyKey && lockOutcome.result.status < 500) {
        persistence.saveIdempotency(
          tenantId,
          'booking.reservation.create',
          idempotencyKey,
          lockOutcome.result.status,
          lockOutcome.result.payload
        );
      }

      return res.status(lockOutcome.result.status).json(lockOutcome.result.payload);
    }
  );

  // Booking Modification with Optimistic Concurrency Check (`expectedVersion`)
  router.patch(
    '/reservations/:bookingId',
    requireModuleEntitlement('booking', 'booking.lifecycle'),
    (req, res) => {
      const tenantId = req.tenantId || req.auth?.tenantId || 'default-workspace';
      ensureSeededBookingData(tenantId);
      const raw = persistence.getInTenant<TenantScopedRecord>('appointments', tenantId, String(req.params.bookingId || ''));
      if (!raw) return res.status(404).json({ error: 'Booking not found.' });
      const existing = normalizeAppointmentToReservation(tenantId, raw);
      const body = req.body || {};

      // Optimistic Concurrency Protection
      if (typeof body.expectedVersion === 'number' && body.expectedVersion !== existing.version) {
        return res.status(409).json({
          code: 'CONCURRENCY_CONFLICT',
          error: `Stale version ${body.expectedVersion}; current booking version is ${existing.version}. Refresh before saving.`,
          currentVersion: existing.version,
        });
      }

      const resources = persistence.listByTenant<BookingResource>('bookingResources', tenantId);
      const services = listOpsByKind<BookingServiceDefinition>(tenantId, 'service_def');
      const policy = getSingletonOp<BookingPolicyConfig>(tenantId, 'policy')!;
      const schedule = getScheduleRules(tenantId);
      const bookings = listTenantReservations(tenantId);
      const holds = pruneExpiredHolds(tenantId);
      const externalEvents = listOpsByKind<BookingExternalCalendarEvent>(tenantId, 'ext_calendar_event');

      const nextPartySize =
        typeof body.partySize === 'number' ? Math.max(1, Math.round(body.partySize)) : existing.partySize;
      const nextResourceId =
        typeof body.resourceId === 'string' && body.resourceId.trim() ? body.resourceId.trim() : existing.resourceId;
      const service = services.find((s) => s.id === existing.serviceId) || services[0];
      const resource = resources.find((r) => r.id === nextResourceId);

      if (resource && service) {
        const compat = validateResourceServiceCompatibility({
          resource,
          service,
          branchId: existing.branchId,
          partySize: nextPartySize,
        });
        if (!compat.compatible) {
          return res.status(422).json({
            code: 'SKILL_OR_RESOURCE_INCOMPATIBLE',
            error: compat.reasons[0],
            missingSkills: compat.missingSkills,
          });
        }
        const cap = evaluateCapacityAndOverbooking({
          resource,
          date: existing.appointmentDate,
          startMinutes: parseTimeToMinutes(existing.appointmentTime, 600),
          durationMinutes: existing.serviceDurationMinutes,
          bufferMinutes: schedule.bufferMinutes,
          requestedPartySize: nextPartySize,
          existingBookings: bookings,
          activeHolds: holds,
          externalEvents,
          policy,
          excludeBookingId: existing.id,
        });
        if (!cap.allowed) {
          return res.status(409).json({
            code: cap.code || 'CAPACITY_OVERBOOKED',
            error: cap.reason || 'Capacity limit exceeded.',
          });
        }
      }

      const updated: BookingReservation = {
        ...existing,
        customerName:
          typeof body.customerName === 'string' && body.customerName.trim()
            ? body.customerName.trim()
            : existing.customerName,
        customerPhone: typeof body.customerPhone === 'string' ? body.customerPhone.trim() : existing.customerPhone,
        customerEmail: typeof body.customerEmail === 'string' ? body.customerEmail.trim() : existing.customerEmail,
        notes: typeof body.notes === 'string' ? body.notes.trim() : existing.notes,
        partySize: nextPartySize,
        resourceId: resource ? resource.id : existing.resourceId,
        resourceName: resource ? resource.name : existing.resourceName,
        resourceType: resource ? resource.type : existing.resourceType,
        assignedStaffName: resource ? resource.name : existing.assignedStaffName,
        estimatedFeeINR: service ? service.feeINR * nextPartySize : existing.estimatedFeeINR,
        version: existing.version + 1,
        updatedAt: new Date().toISOString(),
      };
      saveReservation(tenantId, updated);
      return res.json({ ok: true, booking: updated });
    }
  );

  // Rescheduling -> Validates New Slot/Resource + Optionally Auto-Fills Vacated Slot
  router.post(
    '/reservations/:bookingId/reschedule',
    requireModuleEntitlement('booking', 'booking.lifecycle'),
    (req, res) => {
      const tenantId = req.tenantId || req.auth?.tenantId || 'default-workspace';
      ensureSeededBookingData(tenantId);
      const raw = persistence.getInTenant<TenantScopedRecord>('appointments', tenantId, String(req.params.bookingId || ''));
      if (!raw) return res.status(404).json({ error: 'Booking not found.' });
      const existing = normalizeAppointmentToReservation(tenantId, raw);

      const newDate = String(req.body?.appointmentDate || '').trim();
      const newTime = String(req.body?.appointmentTime || '').trim();
      if (!/^\d{4}-\d{2}-\d{2}$/.test(newDate) || !/^\d{2}:\d{2}$/.test(newTime)) {
        return res.status(400).json({ error: 'Valid appointmentDate and appointmentTime are required.' });
      }

      const resources = persistence.listByTenant<BookingResource>('bookingResources', tenantId);
      const services = listOpsByKind<BookingServiceDefinition>(tenantId, 'service_def');
      const policy = getSingletonOp<BookingPolicyConfig>(tenantId, 'policy')!;
      const schedule = getScheduleRules(tenantId);
      const bookings = listTenantReservations(tenantId);
      const holds = pruneExpiredHolds(tenantId);
      const externalEvents = listOpsByKind<BookingExternalCalendarEvent>(tenantId, 'ext_calendar_event');
      const service = services.find((s) => s.id === existing.serviceId) || services[0];

      const alloc = allocateOptimalResource({
        resources,
        service,
        branchId: existing.branchId,
        date: newDate,
        time: newTime,
        partySize: existing.partySize,
        bufferMinutes: schedule.bufferMinutes,
        existingBookings: bookings,
        activeHolds: holds,
        externalEvents,
        policy,
        preferredResourceId:
          typeof req.body?.resourceId === 'string' && req.body.resourceId.trim()
            ? req.body.resourceId.trim()
            : existing.resourceId,
        excludeBookingId: existing.id,
      });

      if (!alloc.allocated) {
        const code = alloc.errorCode || 'CAPACITY_OVERBOOKED';
        return res.status(code === 'SKILL_OR_RESOURCE_INCOMPATIBLE' ? 422 : 409).json({
          code,
          error: alloc.rejectionReasons[0] || 'Target reschedule slot is unavailable.',
        });
      }

      const vacatedSnapshot = { ...existing };
      const updated: BookingReservation = {
        ...existing,
        appointmentDate: newDate,
        appointmentTime: newTime,
        resourceId: alloc.allocated.id,
        resourceName: alloc.allocated.name,
        assignedStaffName: alloc.allocated.name,
        rescheduleCount: existing.rescheduleCount + 1,
        notes: req.body?.reason
          ? `${existing.notes ? `${existing.notes} | ` : ''}Rescheduled: ${String(req.body.reason)}`
          : existing.notes,
        version: existing.version + 1,
        updatedAt: new Date().toISOString(),
      };
      saveReservation(tenantId, updated);

      const autoFill = maybeTriggerWaitlistAutoFill({
        tenantId,
        vacatedBooking: vacatedSnapshot,
        policy,
        resources,
        services,
      });

      return res.json({ ok: true, booking: updated, waitlistAutoFill: autoFill });
    }
  );

  // Cancellation Management + Policy Refund/Forfeit + Automatic Waitlist Auto-Fill!
  router.post(
    '/reservations/:bookingId/cancel',
    requireModuleEntitlement('booking', 'booking.lifecycle'),
    (req, res) => {
      const tenantId = req.tenantId || req.auth?.tenantId || 'default-workspace';
      ensureSeededBookingData(tenantId);
      const raw = persistence.getInTenant<TenantScopedRecord>('appointments', tenantId, String(req.params.bookingId || ''));
      if (!raw) return res.status(404).json({ error: 'Booking not found.' });
      const existing = normalizeAppointmentToReservation(tenantId, raw);

      const resources = persistence.listByTenant<BookingResource>('bookingResources', tenantId);
      const services = listOpsByKind<BookingServiceDefinition>(tenantId, 'service_def');
      const policy = getSingletonOp<BookingPolicyConfig>(tenantId, 'policy')!;
      const now = new Date().toISOString();

      const slotMs = Date.parse(`${existing.appointmentDate}T${existing.appointmentTime}:00Z`);
      const hoursUntilSlot = (slotMs - Date.now()) / 3600000;
      const withinFreeWindow = hoursUntilSlot >= policy.cancellationWindowHours;
      const nextDepositStatus: BookingReservation['depositStatus'] =
        existing.depositStatus === 'paid'
          ? withinFreeWindow
            ? 'refunded'
            : 'forfeited'
          : existing.depositStatus;

      const updated: BookingReservation = {
        ...existing,
        status: 'cancelled',
        depositStatus: nextDepositStatus,
        cancellationReason: String(req.body?.reason || 'Cancelled by customer/operator').trim(),
        cancelledAt: now,
        version: existing.version + 1,
        updatedAt: now,
      };
      saveReservation(tenantId, updated);

      const autoFill = maybeTriggerWaitlistAutoFill({
        tenantId,
        vacatedBooking: existing,
        policy,
        resources,
        services,
      });

      return res.json({
        ok: true,
        booking: updated,
        depositOutcome: withinFreeWindow ? 'eligible_for_full_refund' : 'late_cancellation_policy_applied',
        waitlistAutoFill: autoFill,
      });
    }
  );

  // Deposit Management & Recovery of Interrupted Payment Flows
  router.post(
    '/reservations/:bookingId/deposit',
    requireModuleEntitlement('booking', 'booking.lifecycle'),
    (req, res) => {
      const tenantId = req.tenantId || req.auth?.tenantId || 'default-workspace';
      ensureSeededBookingData(tenantId);
      const raw = persistence.getInTenant<TenantScopedRecord>('appointments', tenantId, String(req.params.bookingId || ''));
      if (!raw) return res.status(404).json({ error: 'Booking not found.' });
      const existing = normalizeAppointmentToReservation(tenantId, raw);
      const policy = getSingletonOp<BookingPolicyConfig>(tenantId, 'policy')!;
      const action = String(req.body?.action || 'collect');
      const now = new Date().toISOString();

      const updated: BookingReservation = { ...existing, version: existing.version + 1, updatedAt: now };

      if (action === 'simulate_interruption') {
        updated.status = 'pending_payment';
        updated.depositStatus = 'interrupted';
        updated.paymentRecoveryToken = `PAYREC-${crypto.randomBytes(3).toString('hex').toUpperCase()}`;
        updated.paymentInterruptedReason = String(
          req.body?.reason || 'Customer closed 3DS authentication window before settlement'
        );
        updated.paymentRecoveryExpiresAt = new Date(
          Date.now() + policy.paymentRecoveryGraceMinutes * 60000
        ).toISOString();
      } else if (action === 'recover' || action === 'collect') {
        if (
          action === 'recover' &&
          existing.paymentRecoveryToken &&
          req.body?.recoveryToken &&
          req.body.recoveryToken !== existing.paymentRecoveryToken
        ) {
          return res.status(400).json({ error: 'Invalid payment recovery token.' });
        }
        const amount =
          typeof req.body?.amountINR === 'number' && req.body.amountINR > 0
            ? req.body.amountINR
            : existing.depositRequiredINR || Math.round(existing.estimatedFeeINR * 0.25);
        updated.depositRequiredINR = Math.max(existing.depositRequiredINR, amount);
        updated.depositPaidINR = updated.depositRequiredINR;
        updated.depositStatus = 'paid';
        updated.status = 'confirmed';
        updated.paymentInterruptedReason = undefined;
        updated.paymentRecoveryExpiresAt = undefined;
      } else if (action === 'refund') {
        updated.depositStatus = 'refunded';
      } else {
        return res.status(400).json({ error: 'Action must be collect, recover, simulate_interruption, or refund.' });
      }

      saveReservation(tenantId, updated);
      return res.json({ ok: true, booking: updated });
    }
  );

  // =========================================================================
  // Submodule 3: Waitlist, Auto-Fill, Reminders, Check-In & No-Shows (`booking.waitlist_checkin`)
  // =========================================================================
  router.post(
    '/waitlist',
    requireModuleEntitlement('booking', 'booking.waitlist_checkin'),
    (req, res) => {
      const tenantId = req.tenantId || req.auth?.tenantId || 'default-workspace';
      ensureSeededBookingData(tenantId);
      const body = req.body || {};
      const customerName = String(body.customerName || '').trim();
      const preferredDate = String(body.preferredDate || '').trim();
      if (!customerName || !/^\d{4}-\d{2}-\d{2}$/.test(preferredDate)) {
        return res.status(400).json({ error: 'customerName and preferredDate (YYYY-MM-DD) are required.' });
      }
      const services = listOpsByKind<BookingServiceDefinition>(tenantId, 'service_def');
      const service = services.find((s) => s.id === body.serviceId) || services[0];
      const now = new Date().toISOString();
      const entry: BookingWaitlistEntry = {
        id: `wl-${crypto.randomBytes(4).toString('hex')}`,
        branchId: String(body.branchId || 'mumbai-bkc'),
        serviceId: service.id,
        serviceTitle: service.title,
        preferredResourceId:
          typeof body.preferredResourceId === 'string' && body.preferredResourceId.trim()
            ? body.preferredResourceId.trim()
            : undefined,
        preferredDate,
        preferredTimeFrom: String(body.preferredTimeFrom || '09:30'),
        preferredTimeTo: String(body.preferredTimeTo || '18:00'),
        partySize: Math.max(1, Number(body.partySize) || 1),
        customerName,
        customerEmail: String(body.customerEmail || '').trim(),
        customerPhone: String(body.customerPhone || '').trim(),
        priority: ['vip', 'high', 'normal'].includes(body.priority) ? body.priority : 'normal',
        status: 'waiting',
        notes: String(body.notes || '').trim(),
        createdAt: now,
        updatedAt: now,
      };
      upsertListOp(tenantId, 'waitlist', entry);
      return res.status(201).json({ ok: true, entry });
    }
  );

  router.post(
    '/waitlist/:waitlistId/promote',
    requireModuleEntitlement('booking', 'booking.waitlist_checkin'),
    (req, res) => {
      const tenantId = req.tenantId || req.auth?.tenantId || 'default-workspace';
      ensureSeededBookingData(tenantId);
      const list = listOpsByKind<BookingWaitlistEntry>(tenantId, 'waitlist');
      const entry = list.find((w) => w.id === req.params.waitlistId);
      if (!entry) return res.status(404).json({ error: 'Waitlist entry not found.' });

      const resources = persistence.listByTenant<BookingResource>('bookingResources', tenantId);
      const services = listOpsByKind<BookingServiceDefinition>(tenantId, 'service_def');
      const policy = getSingletonOp<BookingPolicyConfig>(tenantId, 'policy')!;
      const schedule = getScheduleRules(tenantId);
      const bookings = listTenantReservations(tenantId);
      const holds = pruneExpiredHolds(tenantId);
      const externalEvents = listOpsByKind<BookingExternalCalendarEvent>(tenantId, 'ext_calendar_event');
      const service = services.find((s) => s.id === entry.serviceId) || services[0];
      const targetTime = String(req.body?.appointmentTime || entry.preferredTimeFrom || '11:00');

      const alloc = allocateOptimalResource({
        resources,
        service,
        branchId: entry.branchId,
        date: entry.preferredDate,
        time: targetTime,
        partySize: entry.partySize,
        bufferMinutes: schedule.bufferMinutes,
        existingBookings: bookings,
        activeHolds: holds,
        externalEvents,
        policy,
        preferredResourceId: entry.preferredResourceId,
      });

      if (!alloc.allocated) {
        return res.status(409).json({
          code: alloc.errorCode || 'NO_RESOURCE_AVAILABLE',
          error: alloc.rejectionReasons[0] || 'No available slot to promote waitlist entry.',
        });
      }

      const now = new Date().toISOString();
      const depositRequiredINR = Math.round(
        (service.feeINR * entry.partySize * service.depositPercent) / 100
      );
      const booking: BookingReservation = {
        id: `bk-${crypto.randomBytes(4).toString('hex')}`,
        tenantId,
        confirmationCode: `BK-WL-${crypto.randomBytes(2).toString('hex').toUpperCase()}`,
        branchId: entry.branchId,
        serviceId: service.id,
        serviceTitle: service.title,
        resourceId: alloc.allocated.id,
        resourceName: alloc.allocated.name,
        resourceType: alloc.allocated.type,
        customerName: entry.customerName,
        customerEmail: entry.customerEmail,
        customerPhone: entry.customerPhone,
        appointmentDate: entry.preferredDate,
        appointmentTime: targetTime,
        serviceDurationMinutes: service.durationMinutes,
        partySize: entry.partySize,
        status: 'confirmed',
        estimatedFeeINR: service.feeINR * entry.partySize,
        depositRequiredINR,
        depositPaidINR: 0,
        depositStatus: depositRequiredINR > 0 ? 'pending' : 'none',
        rescheduleCount: 0,
        assignedStaffName: alloc.allocated.name,
        meetingProvider: service.mode === 'in_person' ? 'in_person' : 'google_meet',
        notes: 'Promoted manually from waitlist.',
        version: 1,
        createdAt: now,
        updatedAt: now,
      };
      saveReservation(tenantId, booking);

      const updated: BookingWaitlistEntry = {
        ...entry,
        status: 'promoted',
        promotedBookingId: booking.id,
        updatedAt: now,
      };
      upsertListOp(tenantId, 'waitlist', updated);
      return res.status(201).json({ ok: true, entry: updated, booking });
    }
  );

  router.delete(
    '/waitlist/:waitlistId',
    requireModuleEntitlement('booking', 'booking.waitlist_checkin'),
    (req, res) => {
      const tenantId = req.tenantId || req.auth?.tenantId || 'default-workspace';
      deleteOp(tenantId, String(req.params.waitlistId || ''));
      return res.json({ ok: true, deletedId: req.params.waitlistId });
    }
  );

  // Reminder Management (dispatch individual or all scheduled reminders)
  router.post(
    '/reminders/dispatch',
    requireModuleEntitlement('booking', 'booking.waitlist_checkin'),
    (req, res) => {
      const tenantId = req.tenantId || req.auth?.tenantId || 'default-workspace';
      ensureSeededBookingData(tenantId);
      const now = new Date().toISOString();

      if (req.body?.bookingId) {
        const raw = persistence.getInTenant<TenantScopedRecord>(
          'appointments',
          tenantId,
          String(req.body.bookingId)
        );
        if (!raw) return res.status(404).json({ error: 'Booking not found.' });
        const b = normalizeAppointmentToReservation(tenantId, raw);
        const channel: BookingReminderRecord['channel'] = ['email', 'sms', 'whatsapp', 'push'].includes(
          req.body.channel
        )
          ? req.body.channel
          : 'whatsapp';
        const rem: BookingReminderRecord = {
          id: `rem-${crypto.randomBytes(4).toString('hex')}`,
          bookingId: b.id,
          confirmationCode: b.confirmationCode,
          customerName: b.customerName,
          customerContact: b.customerEmail || b.customerPhone || 'customer-on-file',
          channel,
          offsetHours: Number(req.body.offsetHours) || 2,
          scheduledFor: now,
          status: 'sent',
          sentAt: now,
          messagePreview:
            String(req.body.message || '').trim() ||
            `Appointment reminder for ${b.customerName}: ${b.serviceTitle} on ${b.appointmentDate} at ${b.appointmentTime} (${b.confirmationCode}).`,
        };
        upsertListOp(tenantId, 'reminder', rem);
        return res.status(201).json({ ok: true, dispatchedCount: 1, reminder: rem });
      }

      const list = listOpsByKind<BookingReminderRecord>(tenantId, 'reminder');
      let dispatchedCount = 0;
      for (const r of list) {
        if (r.status === 'scheduled') {
          upsertListOp<BookingReminderRecord>(tenantId, 'reminder', {
            ...r,
            status: 'sent',
            sentAt: now,
          });
          dispatchedCount++;
        }
      }
      return res.json({ ok: true, dispatchedCount });
    }
  );

  // Check-in & Attendance Tracking
  router.post(
    '/reservations/:bookingId/check-in',
    requireModuleEntitlement('booking', 'booking.waitlist_checkin'),
    (req, res) => {
      const tenantId = req.tenantId || req.auth?.tenantId || 'default-workspace';
      ensureSeededBookingData(tenantId);
      const raw = persistence.getInTenant<TenantScopedRecord>('appointments', tenantId, String(req.params.bookingId || ''));
      if (!raw) return res.status(404).json({ error: 'Booking not found.' });
      const existing = normalizeAppointmentToReservation(tenantId, raw);
      const now = new Date().toISOString();
      const markCompleted = Boolean(req.body?.markCompleted);
      const updated: BookingReservation = {
        ...existing,
        status: markCompleted ? 'completed' : 'checked_in',
        checkedInAt: existing.checkedInAt || now,
        arrivalNotes:
          typeof req.body?.arrivalNotes === 'string'
            ? req.body.arrivalNotes.trim()
            : existing.arrivalNotes || 'Arrived on time',
        version: existing.version + 1,
        updatedAt: now,
      };
      saveReservation(tenantId, updated);
      return res.json({ ok: true, booking: updated });
    }
  );

  // No-Show Management (applies penalty/deposit forfeiture & feeds risk engine)
  router.post(
    '/reservations/:bookingId/no-show',
    requireModuleEntitlement('booking', 'booking.waitlist_checkin'),
    (req, res) => {
      const tenantId = req.tenantId || req.auth?.tenantId || 'default-workspace';
      ensureSeededBookingData(tenantId);
      const raw = persistence.getInTenant<TenantScopedRecord>('appointments', tenantId, String(req.params.bookingId || ''));
      if (!raw) return res.status(404).json({ error: 'Booking not found.' });
      const existing = normalizeAppointmentToReservation(tenantId, raw);
      const policy = getSingletonOp<BookingPolicyConfig>(tenantId, 'policy')!;
      const now = new Date().toISOString();
      const penaltyINR = Math.round((existing.estimatedFeeINR * policy.noShowPenaltyPercent) / 100);

      const updated: BookingReservation = {
        ...existing,
        status: 'no_show',
        noShowMarkedAt: now,
        depositStatus: existing.depositStatus === 'paid' ? 'forfeited' : existing.depositStatus,
        notes: `${existing.notes ? `${existing.notes} | ` : ''}Marked no-show (policy fee ₹${penaltyINR.toLocaleString('en-IN')}).`,
        version: existing.version + 1,
        updatedAt: now,
      };
      saveReservation(tenantId, updated);
      return res.json({ ok: true, booking: updated, penaltyINR });
    }
  );

  // =========================================================================
  // Submodule 4: Public Booking Pages, Embeddable Widgets & Calendar Sync Conflict Resolution (`booking.public_widgets`)
  // =========================================================================
  router.post(
    '/widgets/pages',
    requireModuleEntitlement('booking', 'booking.public_widgets'),
    (req, res) => {
      const tenantId = req.tenantId || req.auth?.tenantId || 'default-workspace';
      ensureSeededBookingData(tenantId);
      const body = req.body || {};
      const title = String(body.title || '').trim();
      const slug = String(body.slug || '')
        .trim()
        .toLowerCase()
        .replace(/[^a-z0-9-]+/g, '-');
      if (!title || !slug) return res.status(400).json({ error: 'Page title and slug are required.' });
      const page: BookingPublicPageConfig = {
        id: typeof body.id === 'string' && body.id ? body.id : `page-${crypto.randomBytes(4).toString('hex')}`,
        slug,
        title,
        subtitle: String(body.subtitle || 'Book online with live slot availability.').trim(),
        industryPreset: ['consulting', 'clinic', 'salon', 'restaurant', 'classes', 'equipment'].includes(
          body.industryPreset
        )
          ? body.industryPreset
          : 'consulting',
        accentHex: /^#[0-9a-fA-F]{6}$/.test(String(body.accentHex || '')) ? String(body.accentHex) : '#FF6B1A',
        branchIds: Array.isArray(body.branchIds) && body.branchIds.length > 0 ? body.branchIds.map(String) : ['mumbai-bkc'],
        serviceIds: Array.isArray(body.serviceIds) ? body.serviceIds.map(String) : [],
        requireDepositOnline: Boolean(body.requireDepositOnline),
        published: body.published !== false,
        updatedAt: new Date().toISOString(),
      };
      upsertListOp(tenantId, 'public_page', page);
      return res.status(201).json({ ok: true, page });
    }
  );

  router.put(
    '/widgets/embed',
    requireModuleEntitlement('booking', 'booking.public_widgets'),
    (req, res) => {
      const tenantId = req.tenantId || req.auth?.tenantId || 'default-workspace';
      ensureSeededBookingData(tenantId);
      const current = getSingletonOp<BookingEmbedWidgetConfig>(tenantId, 'embed_widget')!;
      const body = req.body || {};
      const updated: BookingEmbedWidgetConfig = {
        ...current,
        pageSlug:
          typeof body.pageSlug === 'string' && body.pageSlug.trim() ? body.pageSlug.trim() : current.pageSlug,
        widgetMode: ['inline', 'popup', 'floating_button'].includes(body.widgetMode)
          ? body.widgetMode
          : current.widgetMode,
        themeMode: ['light', 'dark', 'auto'].includes(body.themeMode) ? body.themeMode : current.themeMode,
        accentHex: /^#[0-9a-fA-F]{6}$/.test(String(body.accentHex || ''))
          ? String(body.accentHex)
          : current.accentHex,
        defaultBranchId:
          typeof body.defaultBranchId === 'string' ? body.defaultBranchId : current.defaultBranchId,
        defaultServiceId:
          typeof body.defaultServiceId === 'string' ? body.defaultServiceId : current.defaultServiceId,
        allowedDomains: Array.isArray(body.allowedDomains)
          ? body.allowedDomains.map((d: unknown) => String(d).trim()).filter(Boolean)
          : current.allowedDomains,
        showDemandBadges:
          typeof body.showDemandBadges === 'boolean' ? body.showDemandBadges : current.showDemandBadges,
        allowWaitlistSignup:
          typeof body.allowWaitlistSignup === 'boolean'
            ? body.allowWaitlistSignup
            : current.allowWaitlistSignup,
      };
      upsertSingletonOp(tenantId, 'embed_widget', updated);
      const proto = req.headers['x-forwarded-proto'] || req.protocol || 'https';
      const host = req.headers.host || 'app.succezo.in';
      const snippets = buildWidgetEmbedSnippets({
        baseOrigin: `${proto}://${host}`,
        tenantId,
        pageSlug: updated.pageSlug,
        widgetMode: updated.widgetMode,
        themeMode: updated.themeMode,
        accentHex: updated.accentHex,
        defaultBranchId: updated.defaultBranchId,
        defaultServiceId: updated.defaultServiceId,
      });
      return res.json({ ok: true, embedWidget: updated, embedSnippets: snippets });
    }
  );

  // Import External Calendar Event (for two-way sync & conflict detection)
  router.post(
    '/widgets/calendar-sync/events',
    requireModuleEntitlement('booking', 'booking.public_widgets'),
    (req, res) => {
      const tenantId = req.tenantId || req.auth?.tenantId || 'default-workspace';
      ensureSeededBookingData(tenantId);
      const body = req.body || {};
      const resources = persistence.listByTenant<BookingResource>('bookingResources', tenantId);
      const resource = resources.find((r) => r.id === body.resourceId) || resources[0];
      if (!resource) return res.status(404).json({ error: 'Target resource not found.' });
      const date = String(body.date || new Date(Date.now() + 86400000).toISOString().slice(0, 10));
      const startTime = String(body.startTime || '10:00');
      const endTime = String(body.endTime || '11:00');
      const ev: BookingExternalCalendarEvent = {
        id: `ext-${crypto.randomBytes(4).toString('hex')}`,
        provider: ['google', 'outlook', 'ical'].includes(body.provider) ? body.provider : 'google',
        externalEventId: `ext_evt_${crypto.randomBytes(3).toString('hex')}`,
        resourceId: resource.id,
        resourceName: resource.name,
        title: String(body.title || 'External Busy Block').trim(),
        date,
        startTime,
        endTime,
        resolutionStatus: 'unresolved',
      };
      upsertListOp(tenantId, 'ext_calendar_event', ev);
      const enriched = detectExternalCalendarConflicts({
        externalEvents: [ev],
        bookings: listTenantReservations(tenantId),
      })[0];
      return res.status(201).json({ ok: true, event: enriched });
    }
  );

  // Resolve Calendar Sync Conflict (`reschedule_booking | reassign_resource | override_external | dismiss`)
  router.post(
    '/widgets/calendar-sync/conflicts/:eventId/resolve',
    requireModuleEntitlement('booking', 'booking.public_widgets'),
    (req, res) => {
      const tenantId = req.tenantId || req.auth?.tenantId || 'default-workspace';
      ensureSeededBookingData(tenantId);
      const rawEvents = listOpsByKind<BookingExternalCalendarEvent>(tenantId, 'ext_calendar_event');
      const existingEv = rawEvents.find((e) => e.id === req.params.eventId);
      if (!existingEv) return res.status(404).json({ error: 'External calendar event not found.' });

      const resolution = String(req.body?.resolution || 'override_external');
      const bookings = listTenantReservations(tenantId);
      const enrichedEv = detectExternalCalendarConflicts({
        externalEvents: [existingEv],
        bookings,
      })[0];
      const conflictingBooking = enrichedEv.conflictingBookingId
        ? bookings.find((b) => b.id === enrichedEv.conflictingBookingId)
        : undefined;

      const now = new Date().toISOString();
      let updatedBooking: BookingReservation | undefined;
      let nextStatus: BookingExternalCalendarEvent['resolutionStatus'] = 'overridden';
      let note = 'External block overridden by booking policy.';

      if (resolution === 'reschedule_booking' && conflictingBooking) {
        const currentStart = parseTimeToMinutes(conflictingBooking.appointmentTime, 600);
        const suggestedTime =
          typeof req.body?.newTime === 'string' && /^\d{2}:\d{2}$/.test(req.body.newTime)
            ? req.body.newTime
            : formatMinutesToTime(currentStart + 60);
        updatedBooking = {
          ...conflictingBooking,
          appointmentTime: suggestedTime,
          rescheduleCount: conflictingBooking.rescheduleCount + 1,
          notes: `${conflictingBooking.notes ? `${conflictingBooking.notes} | ` : ''}Auto-shifted to ${suggestedTime} to resolve ${existingEv.provider} calendar conflict.`,
          version: conflictingBooking.version + 1,
          updatedAt: now,
        };
        saveReservation(tenantId, updatedBooking);
        nextStatus = 'rescheduled_booking';
        note = `Booking ${updatedBooking.confirmationCode} shifted to ${suggestedTime}.`;
      } else if (resolution === 'reassign_resource' && conflictingBooking) {
        const resources = persistence.listByTenant<BookingResource>('bookingResources', tenantId);
        const services = listOpsByKind<BookingServiceDefinition>(tenantId, 'service_def');
        const svc = services.find((s) => s.id === conflictingBooking.serviceId) || services[0];
        const alt = resources.find(
          (r) =>
            r.id !== conflictingBooking.resourceId &&
            r.active &&
            r.type === conflictingBooking.resourceType &&
            validateResourceServiceCompatibility({
              resource: r,
              service: svc,
              branchId: conflictingBooking.branchId,
              partySize: conflictingBooking.partySize,
            }).compatible
        );
        if (!alt) {
          return res.status(409).json({
            error: 'No compatible alternate resource available to reassign this booking.',
          });
        }
        updatedBooking = {
          ...conflictingBooking,
          resourceId: alt.id,
          resourceName: alt.name,
          assignedStaffName: alt.name,
          version: conflictingBooking.version + 1,
          updatedAt: now,
        };
        saveReservation(tenantId, updatedBooking);
        nextStatus = 'reassigned_resource';
        note = `Reassigned ${updatedBooking.confirmationCode} to ${alt.name}.`;
      } else if (resolution === 'dismiss') {
        nextStatus = 'dismissed';
        note = 'Conflict dismissed by operator.';
      } else {
        nextStatus = 'overridden';
        note = 'External busy block overridden; internal reservation retained.';
      }

      const updatedEv: BookingExternalCalendarEvent = {
        ...existingEv,
        resolutionStatus: nextStatus,
        resolvedAt: now,
        resolvedNote: note,
      };
      upsertListOp(tenantId, 'ext_calendar_event', updatedEv);

      return res.json({
        ok: true,
        event: updatedEv,
        updatedBooking,
      });
    }
  );
}
