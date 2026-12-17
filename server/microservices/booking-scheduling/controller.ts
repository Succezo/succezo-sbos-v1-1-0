import crypto from 'crypto';
import { Router } from 'express';
import { persistence } from '../../persistence';
import { executeGovernedCapability } from '../../capabilities';
import { getOAuthConnectionStatus, pickAllowedFields } from '../../security';
import { crossModuleEventBus } from '../../services/crossModuleEventBus';
import { isValidEmail, sanitizeTrimmedString } from '../../../src/utils/fieldValidation';
import type { ModuleRuntimeContext } from '../../platform/registry/types';
import { createBookingSchedulingService } from './service';

export interface BookingBranchConfig {
  id: string;
  name: string;
  city: string;
  address: string;
  timezone: string;
  active: boolean;
}

export interface BookingServiceOption {
  id: string;
  title: string;
  category: string;
  description: string;
  durationMinutes: number;
  feeINR: number;
  depositPercent: number;
  mode: 'virtual' | 'in_person' | 'hybrid';
  active: boolean;
}

export interface BookingResourceHost {
  id: string;
  name: string;
  role: string;
  branchIds: string[];
  active: boolean;
}

export interface BookingIntakeQuestion {
  key: string;
  label: string;
  type: 'text' | 'select' | 'checkbox';
  required: boolean;
  options?: string[];
}

export interface BookingEngineConfig {
  id: string;
  tenantId: string;
  widgetKicker: string;
  widgetHeadline: string;
  widgetSubheadline: string;
  primaryCtaLabel: string;
  branches: BookingBranchConfig[];
  services: BookingServiceOption[];
  hosts: BookingResourceHost[];
  schedule: {
    workingDays: number[]; // 0=Sun..6=Sat
    openTime: string; // HH:mm
    closeTime: string; // HH:mm
    slotIntervalMinutes: number;
    bufferMinutes: number;
    minAdvanceHours: number;
    maxBookingHorizonDays: number;
    cancellationWindowHours: number;
    autoConfirm: boolean;
    enableVirtualLinks: boolean;
    defaultMeetingPlatform: 'google_meet' | 'teams';
  };
  intakeQuestions: BookingIntakeQuestion[];
  updatedBy: string;
  updatedAt: string;
  [key: string]: unknown;
}

export function buildDefaultBookingConfig(tenantId: string): BookingEngineConfig {
  return {
    id: `booking-cfg-${tenantId}`,
    tenantId,
    widgetKicker: 'Live Online Booking & Resource Scheduler',
    widgetHeadline: 'Reserve a Consultation, Service Slot or Site Visit',
    widgetSubheadline:
      'Pick a branch, service package, specialist, and conflict-checked live time slot with instant confirmation and calendar invite.',
    primaryCtaLabel: 'Confirm Reservation',
    branches: [
      {
        id: 'mumbai-bkc',
        name: 'Mumbai BKC Flagship Hub',
        city: 'Mumbai',
        address: 'Bandra Kurla Complex, Tower B, Mumbai',
        timezone: 'Asia/Kolkata',
        active: true,
      },
      {
        id: 'delhi-cp',
        name: 'New Delhi Connaught Suite',
        city: 'New Delhi',
        address: 'Connaught Place, Block C, New Delhi',
        timezone: 'Asia/Kolkata',
        active: true,
      },
      {
        id: 'bengaluru-hq',
        name: 'Bengaluru Indiranagar Studio',
        city: 'Bengaluru',
        address: '100 Feet Road, Indiranagar, Bengaluru',
        timezone: 'Asia/Kolkata',
        active: true,
      },
    ],
    services: [
      {
        id: 'svc-strategy-consult',
        title: 'Strategy & Operations Consultation',
        category: 'Advisory',
        description: 'End-to-end business workflow assessment, module setup, and ROI roadmap.',
        durationMinutes: 60,
        feeINR: 2500,
        depositPercent: 0,
        mode: 'hybrid',
        active: true,
      },
      {
        id: 'svc-product-demo',
        title: 'Live Product Walkthrough & Technical Demo',
        category: 'Demo',
        description: 'Interactive showcase of storefront, POS, booking, and enterprise analytics.',
        durationMinutes: 45,
        feeINR: 0,
        depositPercent: 0,
        mode: 'virtual',
        active: true,
      },
      {
        id: 'svc-onboarding-audit',
        title: 'Multi-Branch Deployment & GST Setup Session',
        category: 'Implementation',
        description: 'Hands-on configuration of branches, Chart of Accounts, taxes, and RBAC.',
        durationMinutes: 90,
        feeINR: 5000,
        depositPercent: 25,
        mode: 'hybrid',
        active: true,
      },
    ],
    hosts: [
      {
        id: 'host-kavita',
        name: 'Kavita Sharma (Account Lead)',
        role: 'Senior Solutions Lead',
        branchIds: ['mumbai-bkc', 'delhi-cp', 'bengaluru-hq'],
        active: true,
      },
      {
        id: 'host-arjun',
        name: 'Arjun Mehta (Operations Architect)',
        role: 'Enterprise Implementation',
        branchIds: ['bengaluru-hq', 'mumbai-bkc'],
        active: true,
      },
      {
        id: 'host-rohan',
        name: 'Rohan Deshmukh (Client Advisor)',
        role: 'Commercial Specialist',
        branchIds: ['mumbai-bkc', 'delhi-cp'],
        active: true,
      },
    ],
    schedule: {
      workingDays: [1, 2, 3, 4, 5, 6],
      openTime: '09:30',
      closeTime: '18:30',
      slotIntervalMinutes: 30,
      bufferMinutes: 15,
      minAdvanceHours: 2,
      maxBookingHorizonDays: 60,
      cancellationWindowHours: 12,
      autoConfirm: true,
      enableVirtualLinks: true,
      defaultMeetingPlatform: 'google_meet',
    },
    intakeQuestions: [
      {
        key: 'company_name',
        label: 'Business / Organization Name',
        type: 'text',
        required: false,
      },
      {
        key: 'team_size',
        label: 'Team Size',
        type: 'select',
        required: false,
        options: ['Solo Founder', '2–10 Staff', '11–50 Staff', '50+ Enterprise'],
      },
    ],
    updatedBy: 'system-default',
    updatedAt: new Date().toISOString(),
  };
}

function getTenantBookingConfig(ctx: ModuleRuntimeContext, tenantId: string): BookingEngineConfig {
  const existing = ctx.repository.get<BookingEngineConfig>(
    'bookingConfigs',
    tenantId,
    `booking-cfg-${tenantId}`
  );
  const defaults = buildDefaultBookingConfig(tenantId);
  if (!existing) return defaults;
  return {
    ...defaults,
    ...existing,
    schedule: { ...defaults.schedule, ...(existing.schedule || {}) },
    branches:
      Array.isArray(existing.branches) && existing.branches.length > 0
        ? existing.branches
        : defaults.branches,
    services:
      Array.isArray(existing.services) && existing.services.length > 0
        ? existing.services
        : defaults.services,
    hosts:
      Array.isArray(existing.hosts) && existing.hosts.length > 0 ? existing.hosts : defaults.hosts,
    intakeQuestions: Array.isArray(existing.intakeQuestions)
      ? existing.intakeQuestions
      : defaults.intakeQuestions,
  };
}

function parseTimeToMinutes(hhmm: string, fallback: number): number {
  const match = /^(\d{1,2}):(\d{2})$/.exec(String(hhmm || '').trim());
  if (!match) return fallback;
  const h = Number(match[1]);
  const m = Number(match[2]);
  if (h < 0 || h > 23 || m < 0 || m > 59) return fallback;
  return h * 60 + m;
}

function formatMinutesToTime(total: number): string {
  const h = Math.floor(total / 60);
  const m = total % 60;
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
}

export function createBookingSchedulingController(ctx: ModuleRuntimeContext): Router {
  const router = Router();
  const service = createBookingSchedulingService(ctx);
  router.use((_req, res, next) => {
    res.setHeader("X-Service-Layer", service.moduleId);
    return next();
  });

  // ---------------------------------------------------------------------------
  // 1. Booking Engine Customization Config CRUD (/booking/config)
  // ---------------------------------------------------------------------------
  router.get('/booking/config', (req, res) => {
    const tenantId = req.tenantId || req.auth?.tenantId || 'default-workspace';
    return res.json({
      ok: true,
      tenantId,
      config: getTenantBookingConfig(ctx, tenantId),
    });
  });

  router.put('/booking/config', (req, res) => {
    const tenantId = req.tenantId || req.auth?.tenantId || 'default-workspace';
    const actor = req.auth?.email || req.auth?.uid || 'operator';
    const current = getTenantBookingConfig(ctx, tenantId);
    const body = req.body || {};

    const saved: BookingEngineConfig = {
      ...current,
      widgetKicker:
        typeof body.widgetKicker === 'string'
          ? sanitizeTrimmedString(body.widgetKicker, 90)
          : current.widgetKicker,
      widgetHeadline:
        typeof body.widgetHeadline === 'string' && body.widgetHeadline.trim()
          ? sanitizeTrimmedString(body.widgetHeadline, 140)
          : current.widgetHeadline,
      widgetSubheadline:
        typeof body.widgetSubheadline === 'string'
          ? sanitizeTrimmedString(body.widgetSubheadline, 320)
          : current.widgetSubheadline,
      primaryCtaLabel:
        typeof body.primaryCtaLabel === 'string' && body.primaryCtaLabel.trim()
          ? sanitizeTrimmedString(body.primaryCtaLabel, 50)
          : current.primaryCtaLabel,
      branches: Array.isArray(body.branches)
        ? body.branches
            .filter((b: any) => b && typeof b.id === 'string' && typeof b.name === 'string')
            .slice(0, 30)
            .map((b: any) => ({
              id: sanitizeTrimmedString(b.id, 48).toLowerCase().replace(/[^a-z0-9_-]+/g, '-'),
              name: sanitizeTrimmedString(b.name, 90),
              city: sanitizeTrimmedString(b.city || '', 60),
              address: sanitizeTrimmedString(b.address || '', 200),
              timezone: sanitizeTrimmedString(b.timezone || 'Asia/Kolkata', 60),
              active: b.active !== false,
            }))
        : current.branches,
      services: Array.isArray(body.services)
        ? body.services
            .filter((s: any) => s && typeof s.id === 'string' && typeof s.title === 'string')
            .slice(0, 40)
            .map((s: any) => ({
              id: sanitizeTrimmedString(s.id, 48).toLowerCase().replace(/[^a-z0-9_-]+/g, '-'),
              title: sanitizeTrimmedString(s.title, 100),
              category: sanitizeTrimmedString(s.category || 'General', 48),
              description: sanitizeTrimmedString(s.description || '', 240),
              durationMinutes: Math.max(15, Math.min(480, Number(s.durationMinutes || 45))),
              feeINR: Math.max(0, Number(s.feeINR || 0)),
              depositPercent: Math.max(0, Math.min(100, Number(s.depositPercent || 0))),
              mode:
                s.mode === 'virtual' || s.mode === 'in_person' || s.mode === 'hybrid'
                  ? s.mode
                  : 'hybrid',
              active: s.active !== false,
            }))
        : current.services,
      hosts: Array.isArray(body.hosts)
        ? body.hosts
            .filter((h: any) => h && typeof h.id === 'string' && typeof h.name === 'string')
            .slice(0, 50)
            .map((h: any) => ({
              id: sanitizeTrimmedString(h.id, 48).toLowerCase().replace(/[^a-z0-9_-]+/g, '-'),
              name: sanitizeTrimmedString(h.name, 90),
              role: sanitizeTrimmedString(h.role || 'Specialist', 70),
              branchIds: Array.isArray(h.branchIds)
                ? h.branchIds.map((id: unknown) => sanitizeTrimmedString(String(id), 48)).filter(Boolean)
                : [],
              active: h.active !== false,
            }))
        : current.hosts,
      schedule: {
        workingDays: Array.isArray(body.schedule?.workingDays)
          ? body.schedule.workingDays
              .map((d: unknown) => Number(d))
              .filter((d: number) => Number.isInteger(d) && d >= 0 && d <= 6)
          : current.schedule.workingDays,
        openTime:
          typeof body.schedule?.openTime === 'string' && /^\d{2}:\d{2}$/.test(body.schedule.openTime)
            ? body.schedule.openTime
            : current.schedule.openTime,
        closeTime:
          typeof body.schedule?.closeTime === 'string' && /^\d{2}:\d{2}$/.test(body.schedule.closeTime)
            ? body.schedule.closeTime
            : current.schedule.closeTime,
        slotIntervalMinutes: Number.isFinite(Number(body.schedule?.slotIntervalMinutes))
          ? Math.max(15, Math.min(120, Number(body.schedule.slotIntervalMinutes)))
          : current.schedule.slotIntervalMinutes,
        bufferMinutes: Number.isFinite(Number(body.schedule?.bufferMinutes))
          ? Math.max(0, Math.min(120, Number(body.schedule.bufferMinutes)))
          : current.schedule.bufferMinutes,
        minAdvanceHours: Number.isFinite(Number(body.schedule?.minAdvanceHours))
          ? Math.max(0, Math.min(168, Number(body.schedule.minAdvanceHours)))
          : current.schedule.minAdvanceHours,
        maxBookingHorizonDays: Number.isFinite(Number(body.schedule?.maxBookingHorizonDays))
          ? Math.max(1, Math.min(365, Number(body.schedule.maxBookingHorizonDays)))
          : current.schedule.maxBookingHorizonDays,
        cancellationWindowHours: Number.isFinite(Number(body.schedule?.cancellationWindowHours))
          ? Math.max(0, Math.min(168, Number(body.schedule.cancellationWindowHours)))
          : current.schedule.cancellationWindowHours,
        autoConfirm:
          typeof body.schedule?.autoConfirm === 'boolean'
            ? body.schedule.autoConfirm
            : current.schedule.autoConfirm,
        enableVirtualLinks:
          typeof body.schedule?.enableVirtualLinks === 'boolean'
            ? body.schedule.enableVirtualLinks
            : current.schedule.enableVirtualLinks,
        defaultMeetingPlatform:
          body.schedule?.defaultMeetingPlatform === 'teams' ? 'teams' : 'google_meet',
      },
      intakeQuestions: Array.isArray(body.intakeQuestions)
        ? body.intakeQuestions
            .filter((q: any) => q && typeof q.key === 'string' && typeof q.label === 'string')
            .slice(0, 15)
            .map((q: any) => ({
              key: sanitizeTrimmedString(q.key, 48).toLowerCase().replace(/[^a-z0-9_]+/g, '_'),
              label: sanitizeTrimmedString(q.label, 100),
              type: q.type === 'select' || q.type === 'checkbox' ? q.type : 'text',
              required: Boolean(q.required),
              options: Array.isArray(q.options)
                ? q.options.map((o: unknown) => sanitizeTrimmedString(String(o), 60)).filter(Boolean).slice(0, 12)
                : undefined,
            }))
        : current.intakeQuestions,
      updatedBy: actor,
      updatedAt: new Date().toISOString(),
    };

    ctx.repository.upsert('bookingConfigs', saved as any);
    return res.json({ ok: true, config: saved });
  });

  router.post('/booking/config/reset', (req, res) => {
    const tenantId = req.tenantId || req.auth?.tenantId || 'default-workspace';
    const actor = req.auth?.email || req.auth?.uid || 'operator';
    const fresh: BookingEngineConfig = {
      ...buildDefaultBookingConfig(tenantId),
      updatedBy: actor,
      updatedAt: new Date().toISOString(),
    };
    ctx.repository.upsert('bookingConfigs', fresh as any);
    return res.json({ ok: true, config: fresh });
  });

  // ---------------------------------------------------------------------------
  // 2. Real-Time Slot Availability Calculator (/booking/availability)
  // ---------------------------------------------------------------------------
  router.get('/booking/availability', (req, res) => {
    const tenantId = req.tenantId || req.auth?.tenantId || 'default-workspace';
    const config = getTenantBookingConfig(ctx, tenantId);
    const dateStr =
      typeof req.query.date === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(req.query.date)
        ? req.query.date
        : new Date().toISOString().split('T')[0];
    const hostName = typeof req.query.host === 'string' ? req.query.host.trim() : '';
    const serviceId = typeof req.query.serviceId === 'string' ? req.query.serviceId.trim() : '';
    const svc = config.services.find((s) => s.id === serviceId) || config.services[0];
    const durationMin = svc?.durationMinutes || 45;

    const syncCfg = persistence.getInTenant<{ id: string; tenantId: string; blockedDates?: string[] }>(
      'calendarSyncConfigs',
      tenantId,
      `calsync-${tenantId}`
    );
    const blockedDates = Array.isArray(syncCfg?.blockedDates) ? syncCfg.blockedDates : [];
    const dayOfWeek = new Date(`${dateStr}T00:00:00Z`).getUTCDay();

    if (blockedDates.includes(dateStr) || !config.schedule.workingDays.includes(dayOfWeek)) {
      return res.json({
        ok: true,
        date: dateStr,
        isClosedOrBlocked: true,
        durationMinutes: durationMin,
        slots: [],
      });
    }

    const existing = persistence
      .listByTenant<{ id: string; tenantId: string; [key: string]: any }>('appointments', tenantId)
      .filter(
        (a) =>
          a.status !== 'cancelled' &&
          a.appointmentDate === dateStr &&
          (!hostName || a.assignedStaffName === hostName)
      );

    const openMin = parseTimeToMinutes(config.schedule.openTime, 9 * 60 + 30);
    const closeMin = parseTimeToMinutes(config.schedule.closeTime, 18 * 60 + 30);
    const interval = Math.max(15, config.schedule.slotIntervalMinutes || 30);
    const buffer = Math.max(0, config.schedule.bufferMinutes || 0);

    const slots: Array<{ time: string; available: boolean; reason?: string }> = [];
    for (let t = openMin; t + durationMin <= closeMin; t += interval) {
      const slotStart = t;
      const slotEnd = t + durationMin + buffer;
      const conflict = existing.some((a) => {
        const aStart = parseTimeToMinutes(String(a.appointmentTime || ''), -1);
        if (aStart < 0) return false;
        const aEnd = aStart + Number(a.serviceDurationMinutes || 45) + buffer;
        return slotStart < aEnd && slotEnd > aStart;
      });
      slots.push({
        time: formatMinutesToTime(t),
        available: !conflict,
        reason: conflict ? 'Reserved' : undefined,
      });
    }

    return res.json({
      ok: true,
      date: dateStr,
      isClosedOrBlocked: false,
      durationMinutes: durationMin,
      slots,
    });
  });

  // ---------------------------------------------------------------------------
  // 3. Public Landing-Page Reservation Endpoint (/booking/public/reserve)
  // ---------------------------------------------------------------------------
  router.post('/booking/public/reserve', async (req, res) => {
    const tenantId = req.tenantId || req.auth?.tenantId || 'default-workspace';
    const config = getTenantBookingConfig(ctx, tenantId);
    const body = req.body || {};

    const customerName = sanitizeTrimmedString(body.customerName || '', 120);
    const customerEmail = sanitizeTrimmedString(body.customerEmail || '', 160);
    const customerPhone = sanitizeTrimmedString(body.customerPhone || '', 40);
    const dateStr = sanitizeTrimmedString(body.appointmentDate || '', 16);
    const timeStr = sanitizeTrimmedString(body.appointmentTime || '', 16);

    if (!customerName || (!customerPhone && !isValidEmail(customerEmail))) {
      return res.status(400).json({
        ok: false,
        error: 'Customer name and a valid phone number or email are required.',
      });
    }
    if (!/^\d{4}-\d{2}-\d{2}$/.test(dateStr) || !/^\d{2}:\d{2}$/.test(timeStr)) {
      return res.status(400).json({
        ok: false,
        error: 'Valid appointmentDate (YYYY-MM-DD) and appointmentTime (HH:mm) are required.',
      });
    }

    const syncCfg = persistence.getInTenant<{ id: string; tenantId: string; blockedDates?: string[] }>(
      'calendarSyncConfigs',
      tenantId,
      `calsync-${tenantId}`
    );
    if (Array.isArray(syncCfg?.blockedDates) && syncCfg.blockedDates.includes(dateStr)) {
      return res.status(409).json({
        ok: false,
        error: `Date ${dateStr} is blocked on the calendar. Please pick another date.`,
      });
    }

    const svc =
      config.services.find((s) => s.id === body.serviceId || s.title === body.serviceTitle) ||
      config.services[0];
    const branch =
      config.branches.find((b) => b.id === body.branchId) || config.branches[0];
    const host =
      config.hosts.find((h) => h.id === body.hostId || h.name === body.assignedStaffName) ||
      config.hosts[0];

    const slotIso = `${dateStr}T${timeStr}`;
    const locked = persistence.bookAppointmentWithSlotLock({
      tenantId,
      branchId: branch?.id || 'hq',
      resourceId: host?.name || 'Specialist',
      serviceTitle: svc?.title || sanitizeTrimmedString(body.serviceTitle || 'Consultation', 100),
      clientName: customerName,
      clientEmail: customerEmail || customerPhone,
      customerPhone,
      slotIso,
      durationMinutes: Number(svc?.durationMinutes || body.serviceDurationMinutes || 45),
      bufferMinutes: config.schedule.bufferMinutes || 0,
      meetingLink: '',
      meetingProvider:
        body.meetingProvider === 'in_person'
          ? 'in_person'
          : config.schedule.defaultMeetingPlatform,
      notes: sanitizeTrimmedString(body.notes || '', 500),
      estimatedFeeINR: Number(svc?.feeINR || 0),
    });

    if (locked.conflict) {
      return res.status(409).json({
        ok: false,
        error: `Slot conflict: ${timeStr} on ${dateStr} is already reserved for ${host?.name || 'selected host'}.`,
      });
    }

    const confirmationCode = `BK-${dateStr.replace(/-/g, '').slice(2)}-${crypto.randomBytes(2).toString('hex').toUpperCase()}`;

    await crossModuleEventBus.publish({
      tenantId,
      sourceModule: 'booking',
      targetModule: 'hospitality',
      eventType: 'booking.reservation.confirmed',
      summary: `Public reservation ${confirmationCode}: ${customerName} booked ${svc?.title || 'Session'} on ${dateStr} at ${timeStr}`,
      payload: {
        confirmationCode,
        appointmentId: locked.appointment?.id,
        branchId: branch?.id,
        serviceId: svc?.id,
        intakeAnswers: body.intakeAnswers && typeof body.intakeAnswers === 'object' ? body.intakeAnswers : undefined,
      },
      actorUid: customerEmail || 'public-booking-visitor',
    });

    return res.status(201).json({
      ok: true,
      confirmationCode,
      appointment: locked.appointment,
    });
  });

  // ---------------------------------------------------------------------------
  // 4. Authenticated Appointments & Two-Way Calendar Sync CRUD (Moved cleanly from operations-projects)
  // ---------------------------------------------------------------------------
  router.post('/workspace/sync-calendar', async (req, res) => {
    try {
      const tenantId = req.tenantId || 'default-workspace';
      const {
        provider = 'google',
        title,
        attendeeEmail,
        dateTime,
        salonLocation = 'Succezo Online Meeting',
      } = req.body || {};
      const providerKey = provider === 'microsoft' ? 'microsoft_365' : 'google_gbp';
      const hasOAuth = getOAuthConnectionStatus(tenantId, providerKey);
      const eventId = `EVT-WS-${Date.now()}-${crypto.randomBytes(2).toString('hex').toUpperCase()}`;
      const formattedDate = dateTime || new Date(Date.now() + 86400000).toISOString();

      return res.json({
        success: true,
        syncedViaApi: hasOAuth,
        provider,
        eventId,
        title: title || 'Client Consultation Meeting',
        attendeeEmail: attendeeEmail || '',
        location: salonLocation,
        dateTime: formattedDate,
        calendarLink:
          provider === 'google'
            ? `https://calendar.google.com/calendar/render?action=TEMPLATE&text=${encodeURIComponent(
                title || 'Client Consultation Meeting'
              )}&location=${encodeURIComponent(salonLocation)}`
            : `https://outlook.live.com/calendar/0/deeplink/compose?subject=${encodeURIComponent(
                title || 'Client Consultation Meeting'
              )}&location=${encodeURIComponent(salonLocation)}`,
        status: hasOAuth ? 'synchronized_via_oauth' : 'compose_link_draft_only',
        syncedAt: new Date().toISOString(),
      });
    } catch (error: any) {
      return res.status(500).json({ error: error.message || 'Failed to sync with Workspace.' });
    }
  });

  router.get('/appointments', (req, res) => {
    const tenantId = req.tenantId || 'default-workspace';
    const list = persistence.listByTenant('appointments', tenantId);
    return res.json({
      success: true,
      tenantId,
      appointments: list,
    });
  });

  router.post('/appointments', async (req, res) => {
    const tenantId = req.tenantId || 'default-workspace';
    const result = await executeGovernedCapability(
      'appointments.slot.book',
      {
        tenantId,
        actorUid: req.auth?.uid || 'system',
        actorRole: req.auth?.role || 'staff',
        actorType: 'human',
      },
      () => {
        const {
          customerName,
          customerPhone,
          customerEmail,
          serviceTitle,
          appointmentDate,
          appointmentTime,
          serviceDurationMinutes,
          bufferMinutes,
          branchId,
          assignedStaffName,
          meetingLink,
          meetingProvider,
          notes,
          estimatedFeeINR,
        } = req.body || {};
        if (!customerName) {
          throw new Error('Customer name is required.');
        }
        const datePart = appointmentDate || new Date().toISOString().split('T')[0];
        const timePart = appointmentTime || '14:00';
        const slotIso = `${datePart}T${timePart}`;
        const locked = persistence.bookAppointmentWithSlotLock({
          tenantId,
          branchId: branchId || 'hq',
          resourceId: assignedStaffName || 'founder',
          serviceTitle: serviceTitle || 'Consultation Session',
          clientName: String(customerName),
          clientEmail: String(customerEmail || customerPhone || ''),
          customerPhone: String(customerPhone || ''),
          slotIso,
          durationMinutes: Number(serviceDurationMinutes || 45),
          bufferMinutes: Number(bufferMinutes || 0),
          meetingLink: String(meetingLink || ''),
          meetingProvider: String(meetingProvider || 'in_person'),
          notes: String(notes || ''),
          estimatedFeeINR: Number(estimatedFeeINR || 0),
        });
        if (locked.conflict) {
          const err: any = new Error(
            `Slot conflict: ${slotIso} overlaps another reserved slot for ${assignedStaffName || 'founder'}.`
          );
          err.statusCode = 409;
          throw err;
        }
        return {
          success: true,
          appointment: locked.appointment,
        };
      }
    );
    if (!result.ok) {
      return res
        .status((result as any).error?.includes('Slot conflict') ? 409 : (result as any).httpStatus)
        .json({
          error: (result as any).error,
        });
    }
    return res.json(result.data);
  });

  router.patch('/appointments/:id', (req, res) => {
    const tenantId = req.tenantId || 'default-workspace';
    const existing = persistence.getInTenant('appointments', tenantId, req.params.id);
    if (!existing) {
      return res.status(404).json({ error: 'Appointment not found.' });
    }
    const safePatch = pickAllowedFields(req.body, [
      'branchId',
      'customerName',
      'customerPhone',
      'customerEmail',
      'serviceTitle',
      'serviceDurationMinutes',
      'appointmentDate',
      'appointmentTime',
      'assignedStaffId',
      'assignedStaffName',
      'status',
      'notes',
      'estimatedFeeINR',
      'meetingLink',
      'meetingProvider',
    ]);
    const updated = persistence.upsertInTenant('appointments', {
      ...existing,
      ...safePatch,
      id: existing.id,
      tenantId,
    });
    return res.json({ success: true, appointment: updated });
  });

  router.delete('/appointments/:id', (req, res) => {
    const tenantId = req.tenantId || 'default-workspace';
    const deleted = persistence.deleteInTenant('appointments', tenantId, req.params.id);
    if (!deleted) return res.status(404).json({ error: 'Appointment not found.' });
    return res.json({ success: true, deletedId: req.params.id });
  });

  router.get('/appointments/sync-config', (req, res) => {
    const tenantId = req.tenantId || 'default-workspace';
    const cfg = persistence.getInTenant('calendarSyncConfigs', tenantId, `calsync-${tenantId}`);
    return res.json({ success: true, config: cfg });
  });

  router.put('/appointments/sync-config', (req, res) => {
    const tenantId = req.tenantId || 'default-workspace';
    const safeCfg = pickAllowedFields(req.body, [
      'googleConnected',
      'googleAccountEmail',
      'outlookConnected',
      'outlookAccountEmail',
      'autoGenerateMeetingLinks',
      'defaultMeetingPlatform',
      'autoBlockSlotsOnCalendar',
      'bufferMinutesBetweenConsultations',
      'blockedDates',
      'blockedTimeSlots',
      'lastSyncedAt',
    ]);
    const saved = persistence.upsertInTenant('calendarSyncConfigs', {
      ...safeCfg,
      id: `calsync-${tenantId}`,
      tenantId,
    });
    return res.json({ success: true, config: saved });
  });

  return router;
}
