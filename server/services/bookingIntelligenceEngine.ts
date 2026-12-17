/**
 * Booking Intelligence & Scheduling Engine (`booking` #05)
 * ----------------------------------------------------------------------------
 * Pure deterministic scheduling engine supporting any industry booking workflow
 * (staff consultations, clinic rooms, restaurant tables, fitness/training classes,
 * equipment rentals, and multi-branch services):
 * - Constraint-based resource allocation
 * - Staff skill & service compatibility checks
 * - Opening hours, breaks, blackout dates & capacity/overbooking enforcement
 * - Demand-aware slot suggestions & utilization classification
 * - Temporary hold expiry filtering
 * - Cancellation risk indicator scoring
 * - Waitlist auto-fill candidate ranking
 * - Recurring schedule expansion (daily, weekly, biweekly, monthly)
 * - External calendar conflict detection
 * - Safe embeddable widget snippet generation
 */

export type BookingResourceType = 'staff' | 'room' | 'table' | 'class' | 'equipment';

export interface BookingResource {
  id: string;
  tenantId: string;
  name: string;
  type: BookingResourceType;
  roleOrLabel: string;
  branchIds: string[];
  skills: string[];
  capacity: number; // 1 for 1:1 staff, 6 for table, 15 for class, etc.
  workingDays: number[]; // 0=Sun..6=Sat
  shiftStart: string; // HH:mm
  shiftEnd: string; // HH:mm
  breakStart?: string;
  breakEnd?: string;
  active: boolean;
}

export interface BookingServiceDefinition {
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

export interface BookingPolicyConfig {
  allowOverbooking: boolean;
  maxOverbookingPercent: number; // e.g., 0 when disallowed, up to 25% when allowed
  defaultHoldTtlMinutes: number;
  paymentRecoveryGraceMinutes: number;
  cancellationWindowHours: number;
  noShowPenaltyPercent: number;
  autoFillWaitlistOnCancel: boolean;
  reminderOffsetsHours: number[]; // e.g. [24, 2]
}

export interface BookingScheduleRules {
  workingDays: number[];
  openTime: string;
  closeTime: string;
  slotIntervalMinutes: number;
  bufferMinutes: number;
  blackoutDates: Array<{ date: string; reason: string }>;
}

export interface BookingReservation {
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
  appointmentDate: string; // YYYY-MM-DD
  appointmentTime: string; // HH:mm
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
  meetingLink?: string;
  notes?: string;
  version: number;
  createdAt: string;
  updatedAt: string;
}

export interface BookingTempHold {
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

export interface BookingWaitlistEntry {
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

export interface BookingExternalCalendarEvent {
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
  resolvedAt?: string;
  resolvedNote?: string;
}

export interface BookingSlotCandidate {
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

export interface CancellationRiskAssessment {
  score: number; // 0-100
  tier: 'low' | 'medium' | 'high';
  factors: string[];
  recommendedAction: string;
}

// ---------------------------------------------------------------------------
// Time & Interval Helpers
// ---------------------------------------------------------------------------

export function parseTimeToMinutes(hhmm: string, fallback: number = -1): number {
  const match = /^(\d{1,2}):(\d{2})$/.exec(String(hhmm || '').trim());
  if (!match) return fallback;
  const h = Number(match[1]);
  const m = Number(match[2]);
  if (h < 0 || h > 23 || m < 0 || m > 59) return fallback;
  return h * 60 + m;
}

export function formatMinutesToTime(total: number): string {
  const clamped = Math.max(0, Math.min(23 * 60 + 59, Math.round(total)));
  const h = Math.floor(clamped / 60);
  const m = clamped % 60;
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
}

export function intervalsOverlap(
  aStart: number,
  aEnd: number,
  bStart: number,
  bEnd: number
): boolean {
  return aStart < bEnd && aEnd > bStart;
}

export function isActiveBookingStatus(status: string): boolean {
  return status !== 'cancelled' && status !== 'no_show' && status !== 'rescheduled';
}

export function isHoldCurrentlyActive(hold: BookingTempHold, nowMs: number = Date.now()): boolean {
  return hold.status === 'active' && Date.parse(hold.expiresAt) > nowMs;
}

// ---------------------------------------------------------------------------
// 1. Staff Skill & Service Compatibility Validator
// ---------------------------------------------------------------------------

export function validateResourceServiceCompatibility(params: {
  resource: BookingResource;
  service: BookingServiceDefinition;
  branchId?: string;
  partySize?: number;
}): {
  compatible: boolean;
  score: number;
  missingSkills: string[];
  reasons: string[];
} {
  const { resource, service, branchId, partySize = 1 } = params;
  const reasons: string[] = [];
  const missingSkills: string[] = [];

  if (!resource.active) {
    reasons.push(`Resource "${resource.name}" is inactive.`);
  }
  if (branchId && resource.branchIds.length > 0 && !resource.branchIds.includes(branchId)) {
    reasons.push(`Resource "${resource.name}" is not assigned to branch "${branchId}".`);
  }
  if (
    service.requiredResourceTypes.length > 0 &&
    !service.requiredResourceTypes.includes(resource.type)
  ) {
    reasons.push(
      `Service "${service.title}" requires [${service.requiredResourceTypes.join(', ')}] but "${resource.name}" is type "${resource.type}".`
    );
  }

  const normalizedSkills = new Set(resource.skills.map((s) => s.trim().toLowerCase()));
  for (const reqSkill of service.requiredSkills) {
    if (!normalizedSkills.has(reqSkill.trim().toLowerCase())) {
      missingSkills.push(reqSkill);
    }
  }
  if (missingSkills.length > 0) {
    reasons.push(
      `Resource "${resource.name}" lacks required skill(s): ${missingSkills.join(', ')}.`
    );
  }
  if (partySize > resource.capacity) {
    reasons.push(
      `Requested party size (${partySize}) exceeds resource capacity (${resource.capacity}).`
    );
  }

  const compatible = reasons.length === 0;
  const extraSkillsBonus = Math.min(15, Math.max(0, resource.skills.length - service.requiredSkills.length) * 3);
  const tightCapacityFitBonus =
    resource.capacity >= partySize ? Math.max(0, 15 - (resource.capacity - partySize) * 2) : 0;
  const score = compatible ? Math.min(100, 70 + extraSkillsBonus + tightCapacityFitBonus) : 0;

  return { compatible, score, missingSkills, reasons };
}

// ---------------------------------------------------------------------------
// 2. Capacity & Overbooking Protection Calculator
// ---------------------------------------------------------------------------

export function evaluateCapacityAndOverbooking(params: {
  resource: BookingResource;
  date: string;
  startMinutes: number;
  durationMinutes: number;
  bufferMinutes: number;
  requestedPartySize: number;
  existingBookings: BookingReservation[];
  activeHolds: BookingTempHold[];
  externalEvents: BookingExternalCalendarEvent[];
  policy: BookingPolicyConfig;
  excludeBookingId?: string;
  excludeHoldToken?: string;
  nowMs?: number;
}): {
  allowed: boolean;
  code?: 'CAPACITY_OVERBOOKED' | 'EXTERNAL_CALENDAR_CONFLICT' | 'OUTSIDE_RESOURCE_HOURS' | 'RESOURCE_ON_BREAK';
  reason?: string;
  usedCapacity: number;
  heldCapacity: number;
  baseCapacity: number;
  effectiveCeiling: number;
  remainingCapacity: number;
  isOverbookedZone: boolean;
} {
  const {
    resource,
    date,
    startMinutes,
    durationMinutes,
    bufferMinutes,
    requestedPartySize,
    existingBookings,
    activeHolds,
    externalEvents,
    policy,
    excludeBookingId,
    excludeHoldToken,
    nowMs = Date.now(),
  } = params;

  const endMinutes = startMinutes + durationMinutes;
  const bufferedEnd = endMinutes + Math.max(0, bufferMinutes);

  // Resource day & shift check
  const dayOfWeek = new Date(`${date}T00:00:00Z`).getUTCDay();
  const shiftStart = parseTimeToMinutes(resource.shiftStart, 9 * 60);
  const shiftEnd = parseTimeToMinutes(resource.shiftEnd, 18 * 60);
  if (!resource.workingDays.includes(dayOfWeek) || startMinutes < shiftStart || endMinutes > shiftEnd) {
    return {
      allowed: false,
      code: 'OUTSIDE_RESOURCE_HOURS',
      reason: `Outside "${resource.name}" operating shift (${resource.shiftStart}–${resource.shiftEnd}).`,
      usedCapacity: 0,
      heldCapacity: 0,
      baseCapacity: resource.capacity,
      effectiveCeiling: resource.capacity,
      remainingCapacity: 0,
      isOverbookedZone: false,
    };
  }

  // Break window check
  if (resource.breakStart && resource.breakEnd) {
    const bStart = parseTimeToMinutes(resource.breakStart, -1);
    const bEnd = parseTimeToMinutes(resource.breakEnd, -1);
    if (bStart >= 0 && bEnd > bStart && intervalsOverlap(startMinutes, endMinutes, bStart, bEnd)) {
      return {
        allowed: false,
        code: 'RESOURCE_ON_BREAK',
        reason: `"${resource.name}" has a scheduled break (${resource.breakStart}–${resource.breakEnd}).`,
        usedCapacity: 0,
        heldCapacity: 0,
        baseCapacity: resource.capacity,
        effectiveCeiling: resource.capacity,
        remainingCapacity: 0,
        isOverbookedZone: false,
      };
    }
  }

  // External calendar conflict check (unresolved or not overridden/dismissed)
  const extConflict = externalEvents.find((ev) => {
    if (ev.resourceId !== resource.id || ev.date !== date) return false;
    if (ev.resolutionStatus === 'overridden' || ev.resolutionStatus === 'dismissed') return false;
    const eStart = parseTimeToMinutes(ev.startTime, -1);
    const eEnd = parseTimeToMinutes(ev.endTime, -1);
    if (eStart < 0 || eEnd <= eStart) return false;
    return intervalsOverlap(startMinutes, endMinutes, eStart, eEnd);
  });
  if (extConflict) {
    return {
      allowed: false,
      code: 'EXTERNAL_CALENDAR_CONFLICT',
      reason: `External ${extConflict.provider} calendar block "${extConflict.title}" (${extConflict.startTime}–${extConflict.endTime}).`,
      usedCapacity: resource.capacity,
      heldCapacity: 0,
      baseCapacity: resource.capacity,
      effectiveCeiling: resource.capacity,
      remainingCapacity: 0,
      isOverbookedZone: false,
    };
  }

  // Active overlapping bookings capacity sum
  let usedCapacity = 0;
  for (const b of existingBookings) {
    if (b.id === excludeBookingId) continue;
    if (!isActiveBookingStatus(b.status)) continue;
    if (b.appointmentDate !== date) continue;
    if (b.resourceId !== resource.id && b.assignedStaffName !== resource.name) continue;
    const bStart = parseTimeToMinutes(b.appointmentTime, -1);
    if (bStart < 0) continue;
    const bEnd = bStart + Number(b.serviceDurationMinutes || 45) + Math.max(0, bufferMinutes);
    if (intervalsOverlap(startMinutes, bufferedEnd, bStart, bEnd)) {
      usedCapacity += Math.max(1, Number(b.partySize) || 1);
    }
  }

  // Active non-expired temporary holds capacity sum
  let heldCapacity = 0;
  for (const h of activeHolds) {
    if (excludeHoldToken && h.holdToken === excludeHoldToken) continue;
    if (!isHoldCurrentlyActive(h, nowMs)) continue;
    if (h.appointmentDate !== date || h.resourceId !== resource.id) continue;
    const hStart = parseTimeToMinutes(h.appointmentTime, -1);
    if (hStart < 0) continue;
    const hEnd = hStart + Number(h.durationMinutes || 45) + Math.max(0, bufferMinutes);
    if (intervalsOverlap(startMinutes, bufferedEnd, hStart, hEnd)) {
      heldCapacity += Math.max(1, Number(h.partySize) || 1);
    }
  }

  const baseCapacity = Math.max(1, resource.capacity);
  const overbookExtra = policy.allowOverbooking
    ? Math.floor((baseCapacity * Math.max(0, Math.min(50, policy.maxOverbookingPercent))) / 100)
    : 0;
  const effectiveCeiling = baseCapacity + overbookExtra;
  const totalOccupied = usedCapacity + heldCapacity;
  const remainingCapacity = Math.max(0, effectiveCeiling - totalOccupied);
  const allowed = totalOccupied + requestedPartySize <= effectiveCeiling;
  const isOverbookedZone = totalOccupied + requestedPartySize > baseCapacity && allowed;

  return {
    allowed,
    code: allowed ? undefined : 'CAPACITY_OVERBOOKED',
    reason: allowed
      ? undefined
      : `Overbooking protection blocked request: ${totalOccupied}/${effectiveCeiling} capacity occupied on "${resource.name}" (requested ${requestedPartySize}).`,
    usedCapacity,
    heldCapacity,
    baseCapacity,
    effectiveCeiling,
    remainingCapacity,
    isOverbookedZone,
  };
}

// ---------------------------------------------------------------------------
// 3. Constraint-Based Resource Allocation
// ---------------------------------------------------------------------------

export function allocateOptimalResource(params: {
  resources: BookingResource[];
  service: BookingServiceDefinition;
  branchId: string;
  date: string;
  time: string;
  partySize: number;
  bufferMinutes: number;
  existingBookings: BookingReservation[];
  activeHolds: BookingTempHold[];
  externalEvents: BookingExternalCalendarEvent[];
  policy: BookingPolicyConfig;
  preferredResourceId?: string;
  excludeBookingId?: string;
  excludeHoldToken?: string;
}): {
  allocated: BookingResource | null;
  compatibilityScore: number;
  candidatesEvaluated: number;
  rejectionReasons: string[];
  errorCode?: 'SKILL_OR_RESOURCE_INCOMPATIBLE' | 'CAPACITY_OVERBOOKED' | 'EXTERNAL_CALENDAR_CONFLICT' | 'NO_RESOURCE_AVAILABLE';
} {
  const {
    resources,
    service,
    branchId,
    date,
    time,
    partySize,
    bufferMinutes,
    existingBookings,
    activeHolds,
    externalEvents,
    policy,
    preferredResourceId,
    excludeBookingId,
    excludeHoldToken,
  } = params;

  const startMinutes = parseTimeToMinutes(time, -1);
  if (startMinutes < 0) {
    return {
      allocated: null,
      compatibilityScore: 0,
      candidatesEvaluated: 0,
      rejectionReasons: ['Invalid slot time format (expected HH:mm).'],
      errorCode: 'NO_RESOURCE_AVAILABLE',
    };
  }

  const rejectionReasons: string[] = [];
  const pool = preferredResourceId
    ? resources.filter((r) => r.id === preferredResourceId)
    : resources.filter((r) => r.active);

  if (pool.length === 0) {
    return {
      allocated: null,
      compatibilityScore: 0,
      candidatesEvaluated: 0,
      rejectionReasons: ['No matching active resource found.'],
      errorCode: 'NO_RESOURCE_AVAILABLE',
    };
  }

  let sawSkillMismatch = false;
  let sawOverbooked = false;
  let sawExtConflict = false;

  const scored: Array<{ resource: BookingResource; score: number }> = [];

  for (const res of pool) {
    const compat = validateResourceServiceCompatibility({
      resource: res,
      service,
      branchId,
      partySize,
    });
    if (!compat.compatible) {
      sawSkillMismatch = true;
      rejectionReasons.push(...compat.reasons);
      continue;
    }

    const cap = evaluateCapacityAndOverbooking({
      resource: res,
      date,
      startMinutes,
      durationMinutes: service.durationMinutes,
      bufferMinutes,
      requestedPartySize: partySize,
      existingBookings,
      activeHolds,
      externalEvents,
      policy,
      excludeBookingId,
      excludeHoldToken,
    });
    if (!cap.allowed) {
      if (cap.code === 'CAPACITY_OVERBOOKED') sawOverbooked = true;
      if (cap.code === 'EXTERNAL_CALENDAR_CONFLICT') sawExtConflict = true;
      if (cap.reason) rejectionReasons.push(cap.reason);
      continue;
    }

    // Load balance: prefer resources with fewer bookings today
    const dailyLoad = existingBookings.filter(
      (b) => b.appointmentDate === date && isActiveBookingStatus(b.status) && b.resourceId === res.id
    ).length;
    const balanceScore = Math.max(0, 20 - dailyLoad * 4);
    scored.push({ resource: res, score: compat.score + balanceScore });
  }

  scored.sort((a, b) => b.score - a.score);

  if (scored.length > 0) {
    return {
      allocated: scored[0].resource,
      compatibilityScore: Math.min(100, scored[0].score),
      candidatesEvaluated: pool.length,
      rejectionReasons: [],
    };
  }

  const errorCode = sawSkillMismatch && preferredResourceId
    ? 'SKILL_OR_RESOURCE_INCOMPATIBLE'
    : sawOverbooked
      ? 'CAPACITY_OVERBOOKED'
      : sawExtConflict
        ? 'EXTERNAL_CALENDAR_CONFLICT'
        : sawSkillMismatch
          ? 'SKILL_OR_RESOURCE_INCOMPATIBLE'
          : 'NO_RESOURCE_AVAILABLE';

  return {
    allocated: null,
    compatibilityScore: 0,
    candidatesEvaluated: pool.length,
    rejectionReasons,
    errorCode,
  };
}

// ---------------------------------------------------------------------------
// 4. Availability Search & Demand-Aware Slot Suggestions
// ---------------------------------------------------------------------------

export function computeAvailabilityAndDemand(params: {
  date: string;
  branchId: string;
  service: BookingServiceDefinition;
  resources: BookingResource[];
  schedule: BookingScheduleRules;
  policy: BookingPolicyConfig;
  existingBookings: BookingReservation[];
  activeHolds: BookingTempHold[];
  externalEvents: BookingExternalCalendarEvent[];
  partySize?: number;
  resourceId?: string;
  resourceType?: BookingResourceType | 'all';
}): {
  date: string;
  isClosedOrBlackout: boolean;
  closedReason?: string;
  totalSlots: number;
  availableSlots: number;
  overallOccupancyPercent: number;
  slots: BookingSlotCandidate[];
  demandSuggestions: Array<{
    time: string;
    endTime: string;
    demandTier: BookingSlotCandidate['demandTier'];
    suggestedScore: number;
    reason: string;
    recommendedResourceName: string;
  }>;
} {
  const {
    date,
    branchId,
    service,
    resources,
    schedule,
    policy,
    existingBookings,
    activeHolds,
    externalEvents,
    partySize = 1,
    resourceId,
    resourceType = 'all',
  } = params;

  const blackout = schedule.blackoutDates.find((b) => b.date === date);
  const dayOfWeek = new Date(`${date}T00:00:00Z`).getUTCDay();
  if (blackout) {
    return {
      date,
      isClosedOrBlackout: true,
      closedReason: `Blackout date: ${blackout.reason}`,
      totalSlots: 0,
      availableSlots: 0,
      overallOccupancyPercent: 0,
      slots: [],
      demandSuggestions: [],
    };
  }
  if (!schedule.workingDays.includes(dayOfWeek)) {
    return {
      date,
      isClosedOrBlackout: true,
      closedReason: 'Closed according to weekly operating hours.',
      totalSlots: 0,
      availableSlots: 0,
      overallOccupancyPercent: 0,
      slots: [],
      demandSuggestions: [],
    };
  }

  const eligibleResources = resources.filter((r) => {
    if (!r.active) return false;
    if (resourceId && r.id !== resourceId) return false;
    if (resourceType && resourceType !== 'all' && r.type !== resourceType) return false;
    const compat = validateResourceServiceCompatibility({
      resource: r,
      service,
      branchId,
      partySize,
    });
    return compat.compatible;
  });

  const openMin = parseTimeToMinutes(schedule.openTime, 9 * 60);
  const closeMin = parseTimeToMinutes(schedule.closeTime, 18 * 60);
  const interval = Math.max(15, schedule.slotIntervalMinutes || 30);
  const duration = Math.max(15, service.durationMinutes || 45);
  const buffer = Math.max(0, schedule.bufferMinutes || 0);

  const slots: BookingSlotCandidate[] = [];
  let sumMaxCap = 0;
  let sumUsedCap = 0;

  for (let t = openMin; t + duration <= closeMin; t += interval) {
    const timeStr = formatMinutesToTime(t);
    const endTimeStr = formatMinutesToTime(t + duration);
    let slotMaxCap = 0;
    let slotCeiling = 0;
    let slotUsed = 0;
    let slotRemaining = 0;
    const matchedResources: BookingSlotCandidate['matchedResources'] = [];
    const blockReasons: string[] = [];

    for (const res of eligibleResources) {
      const cap = evaluateCapacityAndOverbooking({
        resource: res,
        date,
        startMinutes: t,
        durationMinutes: duration,
        bufferMinutes: buffer,
        requestedPartySize: partySize,
        existingBookings,
        activeHolds,
        externalEvents,
        policy,
      });
      slotMaxCap += cap.baseCapacity;
      slotCeiling += cap.effectiveCeiling;
      slotUsed += cap.usedCapacity + cap.heldCapacity;
      if (cap.allowed) {
        slotRemaining += cap.remainingCapacity;
        const compat = validateResourceServiceCompatibility({
          resource: res,
          service,
          branchId,
          partySize,
        });
        matchedResources.push({
          resourceId: res.id,
          resourceName: res.name,
          resourceType: res.type,
          remainingCapacity: cap.remainingCapacity,
          compatibilityScore: compat.score,
        });
      } else if (cap.reason) {
        blockReasons.push(cap.reason);
      }
    }

    sumMaxCap += slotMaxCap;
    sumUsedCap += Math.min(slotMaxCap, slotUsed);

    const utilizationPercent =
      slotMaxCap > 0 ? Math.min(100, Math.round((slotUsed / slotMaxCap) * 100)) : 100;
    const hour = Math.floor(t / 60);
    // Demand-aware classification blending live occupancy + prime midday/afternoon curve
    const primeWindowBoost = (hour >= 11 && hour <= 13) || (hour >= 16 && hour <= 18) ? 20 : 0;
    const demandIndex = Math.min(100, utilizationPercent + primeWindowBoost);
    const demandTier: BookingSlotCandidate['demandTier'] =
      utilizationPercent >= 85 || demandIndex >= 85
        ? 'peak'
        : demandIndex >= 60
          ? 'high_demand'
          : demandIndex >= 30
            ? 'balanced'
            : 'off_peak';

    const available = matchedResources.length > 0;
    const bestCompat = matchedResources[0]?.compatibilityScore || 0;
    const suggestedScore = available
      ? Math.max(
          10,
          Math.min(
            99,
            Math.round(
              bestCompat * 0.55 +
                (100 - utilizationPercent) * 0.35 +
                (demandTier === 'off_peak' ? 12 : demandTier === 'balanced' ? 8 : 0)
            )
          )
        )
      : 0;

    const suggestionReason = !available
      ? blockReasons[0] || 'No compatible resource available'
      : demandTier === 'off_peak'
        ? 'Off-peak low-congestion slot · optimal staff availability'
        : demandTier === 'balanced'
          ? 'Balanced demand window · high conversion & fast turnaround'
          : demandTier === 'high_demand'
            ? 'High-demand window · limited remaining capacity'
            : 'Peak occupancy · consider off-peak alternative or waitlist';

    slots.push({
      time: timeStr,
      endTime: endTimeStr,
      available,
      remainingCapacity: slotRemaining,
      maxCapacity: slotMaxCap,
      effectiveCeiling: slotCeiling,
      utilizationPercent,
      demandTier,
      suggestedScore,
      suggestionReason,
      matchedResources: matchedResources.sort((a, b) => b.compatibilityScore - a.compatibilityScore),
      blockedReason: available ? undefined : blockReasons[0] || 'Unavailable',
    });
  }

  const demandSuggestions = slots
    .filter((s) => s.available)
    .sort((a, b) => b.suggestedScore - a.suggestedScore)
    .slice(0, 4)
    .map((s) => ({
      time: s.time,
      endTime: s.endTime,
      demandTier: s.demandTier,
      suggestedScore: s.suggestedScore,
      reason: s.suggestionReason,
      recommendedResourceName: s.matchedResources[0]?.resourceName || 'Auto-Assigned Resource',
    }));

  return {
    date,
    isClosedOrBlackout: false,
    totalSlots: slots.length,
    availableSlots: slots.filter((s) => s.available).length,
    overallOccupancyPercent: sumMaxCap > 0 ? Math.round((sumUsedCap / sumMaxCap) * 100) : 0,
    slots,
    demandSuggestions,
  };
}

// ---------------------------------------------------------------------------
// 5. Cancellation Risk Indicator Engine
// ---------------------------------------------------------------------------

export function evaluateCancellationRisk(params: {
  booking: BookingReservation;
  customerHistoryBookings: BookingReservation[];
}): CancellationRiskAssessment {
  const { booking, customerHistoryBookings } = params;
  let score = 12;
  const factors: string[] = [];

  // Unpaid or interrupted deposit increases risk sharply
  if (booking.depositStatus === 'interrupted') {
    score += 42;
    factors.push('Deposit payment interrupted — customer exited gateway before settlement (+42)');
  } else if (booking.depositRequiredINR > 0 && booking.depositStatus === 'pending') {
    score += 28;
    factors.push(`Required deposit (₹${booking.depositRequiredINR.toLocaleString('en-IN')}) unpaid (+28)`);
  } else if (booking.depositStatus === 'paid') {
    score -= 8;
    factors.push('Deposit paid and secured (-8)');
  }

  // Historical no-shows & cancellations for this customer email/phone
  const pastNoShows = customerHistoryBookings.filter(
    (b) => b.id !== booking.id && b.status === 'no_show'
  ).length;
  const pastCancels = customerHistoryBookings.filter(
    (b) => b.id !== booking.id && b.status === 'cancelled'
  ).length;

  if (pastNoShows > 0) {
    const pts = Math.min(35, pastNoShows * 20);
    score += pts;
    factors.push(`${pastNoShows} prior no-show(s) on customer profile (+${pts})`);
  }
  if (pastCancels > 0) {
    const pts = Math.min(20, pastCancels * 10);
    score += pts;
    factors.push(`${pastCancels} prior cancellation(s) on record (+${pts})`);
  }

  // Repeated reschedules
  if (booking.rescheduleCount >= 1) {
    const pts = Math.min(22, booking.rescheduleCount * 11);
    score += pts;
    factors.push(`Rescheduled ${booking.rescheduleCount} time(s) (+${pts})`);
  }

  // Long lead time (> 14 days out)
  const leadMs = Date.parse(`${booking.appointmentDate}T${booking.appointmentTime}:00Z`) - Date.now();
  const leadDays = Math.floor(leadMs / 86400000);
  if (leadDays > 14) {
    score += 10;
    factors.push(`Booked ${leadDays} days in advance (+10)`);
  }

  // Unconfirmed pending status
  if (booking.status === 'pending' || booking.status === 'pending_payment') {
    score += 15;
    factors.push(`Booking still in ${booking.status} state (+15)`);
  }

  score = Math.max(0, Math.min(100, score));
  const tier: CancellationRiskAssessment['tier'] =
    score >= 60 ? 'high' : score >= 32 ? 'medium' : 'low';

  const recommendedAction =
    booking.depositStatus === 'interrupted'
      ? 'Send one-click payment recovery link immediately before slot grace expires'
      : tier === 'high'
        ? 'Require deposit confirmation and dispatch WhatsApp/SMS reminder 24h & 2h prior'
        : tier === 'medium'
          ? 'Trigger automated 24h confirmation reminder with one-tap confirm link'
          : 'Standard automated reminder schedule sufficient';

  return {
    score,
    tier,
    factors: factors.length > 0 ? factors : ['Low baseline cancellation probability'],
    recommendedAction,
  };
}

// ---------------------------------------------------------------------------
// 6. Waitlist Auto-Fill Matcher
// ---------------------------------------------------------------------------

const WAITLIST_PRIORITY_WEIGHT: Record<BookingWaitlistEntry['priority'], number> = {
  vip: 300,
  high: 200,
  normal: 100,
};

export function findBestWaitlistCandidate(params: {
  waitlist: BookingWaitlistEntry[];
  branchId: string;
  serviceId: string;
  date: string;
  freedTime: string;
  availableCapacity: number;
  resourceId: string;
}): BookingWaitlistEntry | null {
  const { waitlist, branchId, serviceId, date, freedTime, availableCapacity, resourceId } = params;
  const freedMin = parseTimeToMinutes(freedTime, -1);
  if (freedMin < 0) return null;

  const eligible = waitlist.filter((w) => {
    if (w.status !== 'waiting') return false;
    if (w.branchId !== branchId) return false;
    if (w.serviceId !== serviceId) return false;
    if (w.preferredDate !== date) return false;
    if (w.partySize > availableCapacity) return false;
    if (w.preferredResourceId && w.preferredResourceId !== resourceId) return false;
    const fromMin = parseTimeToMinutes(w.preferredTimeFrom, 0);
    const toMin = parseTimeToMinutes(w.preferredTimeTo, 23 * 60 + 59);
    return freedMin >= fromMin && freedMin <= toMin;
  });

  if (eligible.length === 0) return null;

  eligible.sort((a, b) => {
    const pDiff = WAITLIST_PRIORITY_WEIGHT[b.priority] - WAITLIST_PRIORITY_WEIGHT[a.priority];
    if (pDiff !== 0) return pDiff;
    return Date.parse(a.createdAt) - Date.parse(b.createdAt);
  });

  return eligible[0];
}

// ---------------------------------------------------------------------------
// 7. Recurring Slot Date Generator
// ---------------------------------------------------------------------------

export function generateRecurringSlotDates(params: {
  startDate: string; // YYYY-MM-DD
  frequency: 'daily' | 'weekly' | 'biweekly' | 'monthly';
  occurrences: number;
}): string[] {
  const { startDate, frequency, occurrences } = params;
  const count = Math.max(1, Math.min(24, Math.round(occurrences || 1)));
  const base = new Date(`${startDate}T00:00:00Z`);
  if (Number.isNaN(base.getTime())) return [startDate];

  const dates: string[] = [];
  for (let i = 0; i < count; i++) {
    const d = new Date(base.getTime());
    if (frequency === 'daily') {
      d.setUTCDate(base.getUTCDate() + i);
    } else if (frequency === 'weekly') {
      d.setUTCDate(base.getUTCDate() + i * 7);
    } else if (frequency === 'biweekly') {
      d.setUTCDate(base.getUTCDate() + i * 14);
    } else if (frequency === 'monthly') {
      d.setUTCMonth(base.getUTCMonth() + i);
    }
    dates.push(d.toISOString().slice(0, 10));
  }
  return dates;
}

// ---------------------------------------------------------------------------
// 8. External Calendar Conflict Detector
// ---------------------------------------------------------------------------

export function detectExternalCalendarConflicts(params: {
  externalEvents: BookingExternalCalendarEvent[];
  bookings: BookingReservation[];
}): Array<BookingExternalCalendarEvent & { conflictingBookingSummary?: string }> {
  const { externalEvents, bookings } = params;
  return externalEvents.map((ev) => {
    const eStart = parseTimeToMinutes(ev.startTime, -1);
    const eEnd = parseTimeToMinutes(ev.endTime, -1);
    const conflict = bookings.find((b) => {
      if (!isActiveBookingStatus(b.status)) return false;
      if (b.appointmentDate !== ev.date) return false;
      if (b.resourceId !== ev.resourceId && b.assignedStaffName !== ev.resourceName) return false;
      const bStart = parseTimeToMinutes(b.appointmentTime, -1);
      if (bStart < 0 || eStart < 0 || eEnd <= eStart) return false;
      const bEnd = bStart + Number(b.serviceDurationMinutes || 45);
      return intervalsOverlap(bStart, bEnd, eStart, eEnd);
    });
    return {
      ...ev,
      conflictingBookingId: conflict?.id || ev.conflictingBookingId,
      conflictingBookingSummary: conflict
        ? `${conflict.confirmationCode} · ${conflict.customerName} (${conflict.appointmentTime})`
        : undefined,
    };
  });
}

// ---------------------------------------------------------------------------
// 9. Public Booking Page & Embeddable Widget Snippet Builder
// ---------------------------------------------------------------------------

function escapeHtmlAttr(input: string): string {
  return String(input || '')
    .replace(/&/g, '&amp;')
    .replace(/"/g, '&quot;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

export function buildWidgetEmbedSnippets(params: {
  baseOrigin: string;
  tenantId: string;
  pageSlug: string;
  widgetMode: 'inline' | 'popup' | 'floating_button';
  themeMode: 'light' | 'dark' | 'auto';
  accentHex: string;
  defaultBranchId?: string;
  defaultServiceId?: string;
}): {
  publicPageUrl: string;
  iframeSnippet: string;
  scriptSnippet: string;
} {
  const safeOrigin = params.baseOrigin.replace(/\/+$/, '');
  const slug = encodeURIComponent(params.pageSlug || 'book-now');
  const qs = new URLSearchParams({
    tenant: params.tenantId,
    theme: params.themeMode,
    accent: params.accentHex.replace('#', ''),
    ...(params.defaultBranchId ? { branch: params.defaultBranchId } : {}),
    ...(params.defaultServiceId ? { service: params.defaultServiceId } : {}),
  }).toString();

  const publicPageUrl = `${safeOrigin}/book/${slug}?${qs}`;
  const safeUrl = escapeHtmlAttr(publicPageUrl);
  const safeSlug = escapeHtmlAttr(params.pageSlug || 'book-now');
  const safeMode = escapeHtmlAttr(params.widgetMode);
  const safeTheme = escapeHtmlAttr(params.themeMode);
  const safeAccent = escapeHtmlAttr(params.accentHex);

  const iframeSnippet = `<iframe src="${safeUrl}" title="Online Booking Widget" style="width:100%;min-height:680px;border:0;border-radius:12px;" loading="lazy" allow="payment"></iframe>`;

  const scriptSnippet = `<div data-succezo-booking="${safeSlug}" data-mode="${safeMode}" data-theme="${safeTheme}" data-accent="${safeAccent}"></div>\n<script src="${escapeHtmlAttr(safeOrigin)}/embed/booking-widget.js" async></script>`;

  return { publicPageUrl, iframeSnippet, scriptSnippet };
}
