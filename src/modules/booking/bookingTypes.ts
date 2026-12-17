export type BookingResourceType = 'staff' | 'room' | 'table' | 'class' | 'equipment';

export interface BookingBranchDto {
  id: string;
  name: string;
  city: string;
  address: string;
  timezone: string;
  active: boolean;
}

export interface BookingResourceDto {
  id: string;
  tenantId: string;
  name: string;
  type: BookingResourceType;
  roleOrLabel: string;
  branchIds: string[];
  skills: string[];
  capacity: number;
  workingDays: number[];
  shiftStart: string;
  shiftEnd: string;
  breakStart?: string;
  breakEnd?: string;
  active: boolean;
}

export interface BookingServiceDto {
  id: string;
  title: string;
  category: string;
  description: string;
  durationMinutes: number;
  feeINR: number;
  depositPercent: number;
  mode: 'virtual' | 'in_person' | 'hybrid';
  requiredResourceTypes: BookingResourceType[];
  requiredSkills: string[];
  minPartySize: number;
  maxPartySize: number;
  active: boolean;
}

export interface BookingScheduleDto {
  workingDays: number[];
  openTime: string;
  closeTime: string;
  slotIntervalMinutes: number;
  bufferMinutes: number;
  blackoutDates: Array<{ date: string; reason: string }>;
}

export interface BookingPolicyDto {
  allowOverbooking: boolean;
  maxOverbookingPercent: number;
  defaultHoldTtlMinutes: number;
  paymentRecoveryGraceMinutes: number;
  cancellationWindowHours: number;
  noShowPenaltyPercent: number;
  autoFillWaitlistOnCancel: boolean;
  reminderOffsetsHours: number[];
}

export interface CancellationRiskDto {
  score: number;
  tier: 'low' | 'medium' | 'high';
  factors: string[];
  recommendedAction: string;
}

export interface BookingReservationDto {
  id: string;
  tenantId: string;
  confirmationCode: string;
  branchId: string;
  serviceId: string;
  serviceTitle: string;
  resourceId: string;
  resourceName: string;
  resourceType: BookingResourceType;
  customerName: string;
  customerEmail: string;
  customerPhone: string;
  appointmentDate: string;
  appointmentTime: string;
  serviceDurationMinutes: number;
  partySize: number;
  status:
    | 'confirmed'
    | 'pending'
    | 'pending_payment'
    | 'checked_in'
    | 'completed'
    | 'cancelled'
    | 'no_show'
    | 'rescheduled';
  estimatedFeeINR: number;
  depositRequiredINR: number;
  depositPaidINR: number;
  depositStatus: 'none' | 'pending' | 'paid' | 'interrupted' | 'refunded' | 'forfeited';
  paymentRecoveryToken?: string;
  paymentInterruptedReason?: string;
  paymentRecoveryExpiresAt?: string;
  recurringSeriesId?: string;
  recurringIndex?: number;
  rescheduleCount: number;
  checkedInAt?: string;
  arrivalNotes?: string;
  noShowMarkedAt?: string;
  cancellationReason?: string;
  cancelledAt?: string;
  assignedStaffName: string;
  meetingProvider?: string;
  notes?: string;
  version: number;
  createdAt: string;
  updatedAt: string;
  cancellationRisk: CancellationRiskDto;
}

export interface BookingHoldDto {
  id: string;
  holdToken: string;
  branchId: string;
  serviceId: string;
  resourceId: string;
  resourceName: string;
  appointmentDate: string;
  appointmentTime: string;
  durationMinutes: number;
  partySize: number;
  customerName: string;
  customerEmail: string;
  status: 'active' | 'converted' | 'expired' | 'released';
  expiresAt: string;
  createdAt: string;
  convertedBookingId?: string;
}

export interface BookingWaitlistDto {
  id: string;
  branchId: string;
  serviceId: string;
  serviceTitle: string;
  preferredResourceId?: string;
  preferredDate: string;
  preferredTimeFrom: string;
  preferredTimeTo: string;
  partySize: number;
  customerName: string;
  customerEmail: string;
  customerPhone: string;
  priority: 'vip' | 'high' | 'normal';
  status: 'waiting' | 'auto_filled' | 'promoted' | 'expired' | 'removed';
  promotedBookingId?: string;
  notes?: string;
  createdAt: string;
  updatedAt: string;
}

export interface BookingReminderDto {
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

export interface BookingExternalEventDto {
  id: string;
  provider: 'google' | 'outlook' | 'ical';
  externalEventId: string;
  resourceId: string;
  resourceName: string;
  title: string;
  date: string;
  startTime: string;
  endTime: string;
  resolutionStatus: 'unresolved' | 'rescheduled_booking' | 'reassigned_resource' | 'overridden' | 'dismissed';
  conflictingBookingId?: string;
  conflictingBookingSummary?: string;
  resolvedAt?: string;
  resolvedNote?: string;
}

export interface BookingPublicPageDto {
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

export interface BookingEmbedWidgetDto {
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

export interface BookingSlotCandidateDto {
  time: string;
  endTime: string;
  available: boolean;
  remainingCapacity: number;
  maxCapacity: number;
  effectiveCeiling: number;
  utilizationPercent: number;
  demandTier: 'off_peak' | 'balanced' | 'high_demand' | 'peak';
  suggestedScore: number;
  suggestionReason: string;
  matchedResources: Array<{
    resourceId: string;
    resourceName: string;
    resourceType: BookingResourceType;
    remainingCapacity: number;
    compatibilityScore: number;
  }>;
  blockedReason?: string;
}

export interface BookingAvailabilityResultDto {
  date: string;
  isClosedOrBlackout: boolean;
  closedReason?: string;
  totalSlots: number;
  availableSlots: number;
  overallOccupancyPercent: number;
  slots: BookingSlotCandidateDto[];
  demandSuggestions: Array<{
    time: string;
    endTime: string;
    demandTier: BookingSlotCandidateDto['demandTier'];
    suggestedScore: number;
    reason: string;
    recommendedResourceName: string;
  }>;
}

export interface BookingOverviewSnapshot {
  tenantId: string;
  isolationContract: {
    serviceId: string;
    blueprintNumber: string;
    serviceName: string;
    ownsData: string[];
    submodules: string[];
    crossModuleHandoffs: Array<{
      targetModule: string;
      eventType: string;
      direction: string;
      purpose: string;
    }>;
  };
  kpis: {
    totalResources: number;
    activeBookings: number;
    activeHolds: number;
    waitlistCount: number;
    highRiskBookings: number;
    interruptedPaymentsCount: number;
    unresolvedCalendarConflicts: number;
    noShowCount: number;
    depositsCollectedINR: number;
  };
  branches: BookingBranchDto[];
  resources: BookingResourceDto[];
  services: BookingServiceDto[];
  schedule: BookingScheduleDto;
  policy: BookingPolicyDto;
  bookings: BookingReservationDto[];
  interruptedPayments: BookingReservationDto[];
  holds: BookingHoldDto[];
  waitlist: BookingWaitlistDto[];
  reminders: BookingReminderDto[];
  externalCalendarEvents: BookingExternalEventDto[];
  publicPages: BookingPublicPageDto[];
  embedWidget: BookingEmbedWidgetDto;
  embedSnippets: {
    publicPageUrl: string;
    iframeSnippet: string;
    scriptSnippet: string;
  };
  autoFillLogs: Array<{
    id: string;
    sourceBookingId: string;
    promotedWaitlistId: string;
    newBookingId: string;
    customerName: string;
    slotLabel: string;
    createdAt: string;
  }>;
  availabilityPreview: BookingAvailabilityResultDto | null;
}
