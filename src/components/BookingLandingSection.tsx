import React, { useEffect, useMemo, useState } from 'react';
import {
  Calendar,
  CheckCircle2,
  Clock,
  MapPin,
  RefreshCw,
  SlidersHorizontal,
  User,
  Video,
} from 'lucide-react';
import { BrandingConfig, LandingBlockCustomization } from '../types';
import {
  bookingClient,
  BookingEngineConfigDto,
} from '../platform/experienceClients';
import { resolveBlockCustomization } from '../utils/landingBlockEngine';

interface BookingLandingSectionProps {
  branding: BrandingConfig;
  blockCustomization?: LandingBlockCustomization;
  canCustomize?: boolean;
  onOpenBookingStudio?: () => void;
}

const FALLBACK_BOOKING_CONFIG: BookingEngineConfigDto = {
  id: 'booking-cfg-fallback',
  tenantId: 'default-workspace',
  widgetKicker: 'Live Online Booking & Resource Scheduler',
  widgetHeadline: 'Reserve a Consultation, Service Slot or Site Visit',
  widgetSubheadline:
    'Pick a branch, service package, specialist, and conflict-checked live time slot with instant confirmation.',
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
  ],
  hosts: [
    {
      id: 'host-kavita',
      name: 'Kavita Sharma (Account Lead)',
      role: 'Senior Solutions Lead',
      branchIds: ['mumbai-bkc', 'bengaluru-hq'],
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
    { key: 'company_name', label: 'Business / Organization Name', type: 'text', required: false },
  ],
  updatedBy: 'default',
  updatedAt: new Date().toISOString(),
};

function getNextWorkingDateIso(): string {
  const d = new Date();
  d.setDate(d.getDate() + 1);
  if (d.getDay() === 0) d.setDate(d.getDate() + 1);
  return d.toISOString().split('T')[0];
}

export const BookingLandingSection: React.FC<BookingLandingSectionProps> = ({
  branding,
  blockCustomization,
  canCustomize = false,
  onOpenBookingStudio,
}) => {
  const [config, setConfig] = useState<BookingEngineConfigDto>(FALLBACK_BOOKING_CONFIG);
  const [selectedBranchId, setSelectedBranchId] = useState<string>('');
  const [selectedServiceId, setSelectedServiceId] = useState<string>('');
  const [selectedHostId, setSelectedHostId] = useState<string>('');
  const [selectedDate, setSelectedDate] = useState<string>(getNextWorkingDateIso());
  const [selectedTime, setSelectedTime] = useState<string>('');
  const [meetingMode, setMeetingMode] = useState<'google_meet' | 'teams' | 'in_person'>('google_meet');

  const [slots, setSlots] = useState<Array<{ time: string; available: boolean; reason?: string }>>([]);
  const [isClosedOrBlocked, setIsClosedOrBlocked] = useState(false);
  const [loadingSlots, setLoadingSlots] = useState(false);

  const [customerName, setCustomerName] = useState('');
  const [customerEmail, setCustomerEmail] = useState('');
  const [customerPhone, setCustomerPhone] = useState('');
  const [notes, setNotes] = useState('');
  const [intakeAnswers, setIntakeAnswers] = useState<Record<string, string | boolean>>({});
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [confirmation, setConfirmation] = useState<{
    code: string;
    serviceTitle: string;
    date: string;
    time: string;
    hostName: string;
    branchName: string;
  } | null>(null);

  useEffect(() => {
    let active = true;
    bookingClient
      .getConfig()
      .then((res) => {
        if (!active || !res?.config) return;
        setConfig(res.config);
        const activeBranches = res.config.branches.filter((b) => b.active);
        const activeServices = res.config.services.filter((s) => s.active);
        const activeHosts = res.config.hosts.filter((h) => h.active);
        setSelectedBranchId((prev) => prev || activeBranches[0]?.id || '');
        setSelectedServiceId((prev) => prev || activeServices[0]?.id || '');
        setSelectedHostId((prev) => prev || activeHosts[0]?.id || '');
        setMeetingMode(res.config.schedule.defaultMeetingPlatform || 'google_meet');
      })
      .catch(() => {
        if (!active) return;
        setSelectedBranchId(FALLBACK_BOOKING_CONFIG.branches[0].id);
        setSelectedServiceId(FALLBACK_BOOKING_CONFIG.services[0].id);
        setSelectedHostId(FALLBACK_BOOKING_CONFIG.hosts[0].id);
      });
    return () => {
      active = false;
    };
  }, []);

  const activeBranches = useMemo(
    () => config.branches.filter((b) => b.active),
    [config.branches]
  );
  const activeServices = useMemo(
    () => config.services.filter((s) => s.active),
    [config.services]
  );
  const availableHosts = useMemo(() => {
    const active = config.hosts.filter((h) => h.active);
    if (!selectedBranchId) return active;
    const matched = active.filter(
      (h) => h.branchIds.length === 0 || h.branchIds.includes(selectedBranchId)
    );
    return matched.length > 0 ? matched : active;
  }, [config.hosts, selectedBranchId]);

  const currentService = useMemo(
    () => activeServices.find((s) => s.id === selectedServiceId) || activeServices[0],
    [activeServices, selectedServiceId]
  );
  const currentHost = useMemo(
    () => availableHosts.find((h) => h.id === selectedHostId) || availableHosts[0],
    [availableHosts, selectedHostId]
  );
  const currentBranch = useMemo(
    () => activeBranches.find((b) => b.id === selectedBranchId) || activeBranches[0],
    [activeBranches, selectedBranchId]
  );

  useEffect(() => {
    if (!selectedDate) return;
    let active = true;
    setLoadingSlots(true);
    bookingClient
      .getAvailability({
        date: selectedDate,
        host: currentHost?.name,
        serviceId: currentService?.id,
      })
      .then((res) => {
        if (!active) return;
        setIsClosedOrBlocked(Boolean(res.isClosedOrBlocked));
        setSlots(res.slots || []);
        const firstOpen = (res.slots || []).find((s) => s.available);
        setSelectedTime((prev) =>
          (res.slots || []).some((s) => s.time === prev && s.available)
            ? prev
            : firstOpen?.time || ''
        );
      })
      .catch(() => {
        if (!active) return;
        setSlots([
          { time: '10:00', available: true },
          { time: '11:30', available: true },
          { time: '14:00', available: true },
          { time: '16:00', available: true },
        ]);
        setSelectedTime('10:00');
      })
      .finally(() => {
        if (active) setLoadingSlots(false);
      });
    return () => {
      active = false;
    };
  }, [selectedDate, currentHost?.name, currentService?.id]);

  const handleSubmitReservation = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    if (!customerName.trim() || (!customerPhone.trim() && !customerEmail.trim())) {
      setErrorMsg('Please enter your full name and a phone number or email address.');
      return;
    }
    if (!selectedTime) {
      setErrorMsg('Please choose an available time slot.');
      return;
    }
    setSubmitting(true);
    try {
      const res = await bookingClient.publicReserve({
        customerName: customerName.trim(),
        customerEmail: customerEmail.trim() || undefined,
        customerPhone: customerPhone.trim() || undefined,
        branchId: currentBranch?.id,
        serviceId: currentService?.id,
        serviceTitle: currentService?.title,
        hostId: currentHost?.id,
        assignedStaffName: currentHost?.name,
        appointmentDate: selectedDate,
        appointmentTime: selectedTime,
        meetingProvider: meetingMode,
        notes: notes.trim() || undefined,
        intakeAnswers,
      });
      setConfirmation({
        code: res.confirmationCode,
        serviceTitle: currentService?.title || 'Consultation',
        date: selectedDate,
        time: selectedTime,
        hostName: currentHost?.name || 'Assigned Specialist',
        branchName: currentBranch?.name || 'Primary Hub',
      });
      setCustomerName('');
      setCustomerEmail('');
      setCustomerPhone('');
      setNotes('');
      setIntakeAnswers({});
      // Refresh slot availability so the newly reserved slot reflects immediately
      const refreshed = await bookingClient
        .getAvailability({
          date: selectedDate,
          host: currentHost?.name,
          serviceId: currentService?.id,
        })
        .catch(() => null);
      if (refreshed?.slots) {
        setSlots(refreshed.slots);
      }
    } catch (err: any) {
      setErrorMsg(err?.message || 'Unable to complete booking. Please choose another slot.');
    } finally {
      setSubmitting(false);
    }
  };

  const blockResolved = resolveBlockCustomization(
    'booking',
    blockCustomization,
    branding,
    branding.themeMode || 'dark'
  );
  const blockCfg = blockResolved.config;

  return (
    <section
      id="booking"
      data-testid="landing-booking-section"
      className={`${blockResolved.paddingClass} border-b border-blue-200/70 dark:border-sky-300/15 bg-transparent relative transition-colors`}
    >
      <div className={`${blockResolved.containerClass} relative z-10`}>
        {/* Section Header */}
        <div className="flex flex-col md:flex-row md:items-end justify-between gap-6 mb-10">
          <div className={blockCfg.textAlign === 'center' ? 'text-center md:text-left' : ''}>
            <div className="sz-kicker mb-2.5 flex items-center gap-1.5">
              <Calendar className="w-3.5 h-3.5 text-[#FF6B1A] dark:text-[#FF8542]" />
              <span>{blockCfg.typography.kickerOverride || config.widgetKicker}</span>
            </div>
            <h2 className="ds-block-heading-override text-3xl sm:text-4xl font-bold font-serif-luxury tracking-tight text-slate-950 dark:text-white">
              {config.widgetHeadline}
            </h2>
            <p className="text-slate-600 dark:text-sky-100/75 text-sm sm:text-base mt-2 max-w-2xl">
              {config.widgetSubheadline}
            </p>
          </div>

          {canCustomize && onOpenBookingStudio && (
            <button
              type="button"
              onClick={onOpenBookingStudio}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-blue-200/80 dark:border-sky-300/25 bg-white/85 dark:bg-[#0b204d]/80 text-xs font-semibold text-slate-800 dark:text-sky-100 hover:border-[#FF6B1A] whitespace-nowrap shrink-0 cursor-pointer"
            >
              <SlidersHorizontal className="w-3.5 h-3.5 text-[#FF6B1A]" />
              Customize Booking Engine
            </button>
          )}
        </div>

        {/* Interactive Two-Column Scheduler */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          {/* Left: Service, Branch, Host & Real-Time Slot Matrix */}
          <div className="lg:col-span-7 p-6 rounded-2xl border border-blue-200/80 dark:border-sky-300/20 bg-white/90 dark:bg-[#0b204d]/80 backdrop-blur-md shadow-sm space-y-5">
            {/* Step 1: Select Service */}
            <div className="space-y-2.5">
              <div className="text-xs font-mono uppercase tracking-wider text-slate-500 dark:text-sky-200/75">
                1. Choose Service Package
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {activeServices.map((svc) => {
                  const selected = currentService?.id === svc.id;
                  return (
                    <button
                      key={svc.id}
                      type="button"
                      onClick={() => setSelectedServiceId(svc.id)}
                      className={`p-3.5 rounded-xl border text-left transition-all cursor-pointer ${
                        selected
                          ? 'border-[#FF6B1A] bg-orange-50/70 dark:bg-[#FF6B1A]/15 shadow-sm'
                          : 'border-blue-200/70 dark:border-sky-300/15 bg-blue-50/30 dark:bg-[#071636]/75 hover:border-[#FF6B1A]/50'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2 text-[11px] font-mono">
                        <span className="text-[#FF6B1A] dark:text-[#FF8542] font-semibold">
                          {svc.category}
                        </span>
                        <span className="text-slate-600 dark:text-sky-200/80 tabular-nums">
                          {svc.durationMinutes} min ·{' '}
                          {svc.feeINR > 0 ? `₹${svc.feeINR.toLocaleString('en-IN')}` : 'Complimentary'}
                        </span>
                      </div>
                      <div className="mt-1 font-semibold text-sm text-slate-950 dark:text-white">
                        {svc.title}
                      </div>
                      <p className="mt-1 text-xs text-slate-600 dark:text-sky-100/75 line-clamp-2">
                        {svc.description}
                      </p>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Step 2: Branch, Specialist & Date */}
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
              <label className="space-y-1">
                <span className="font-mono uppercase tracking-wider text-[11px] text-slate-500 dark:text-sky-200/75 flex items-center gap-1">
                  <MapPin className="w-3 h-3 text-[#FF6B1A]" /> Branch / Hub
                </span>
                <select
                  value={currentBranch?.id || ''}
                  onChange={(e) => setSelectedBranchId(e.target.value)}
                  className="w-full px-3 py-2 rounded-lg border border-blue-200/80 dark:border-sky-300/20 bg-white dark:bg-[#071636] text-slate-900 dark:text-white"
                >
                  {activeBranches.map((b) => (
                    <option key={b.id} value={b.id}>
                      {b.name}
                    </option>
                  ))}
                </select>
              </label>

              <label className="space-y-1">
                <span className="font-mono uppercase tracking-wider text-[11px] text-slate-500 dark:text-sky-200/75 flex items-center gap-1">
                  <User className="w-3 h-3 text-teal-500" /> Specialist
                </span>
                <select
                  value={currentHost?.id || ''}
                  onChange={(e) => setSelectedHostId(e.target.value)}
                  className="w-full px-3 py-2 rounded-lg border border-blue-200/80 dark:border-sky-300/20 bg-white dark:bg-[#071636] text-slate-900 dark:text-white"
                >
                  {availableHosts.map((h) => (
                    <option key={h.id} value={h.id}>
                      {h.name}
                    </option>
                  ))}
                </select>
              </label>

              <label className="space-y-1">
                <span className="font-mono uppercase tracking-wider text-[11px] text-slate-500 dark:text-sky-200/75 flex items-center gap-1">
                  <Calendar className="w-3 h-3 text-[#FF6B1A]" /> Preferred Date
                </span>
                <input
                  type="date"
                  value={selectedDate}
                  onChange={(e) => setSelectedDate(e.target.value)}
                  className="w-full px-3 py-2 rounded-lg border border-blue-200/80 dark:border-sky-300/20 bg-white dark:bg-[#071636] text-slate-900 dark:text-white font-mono"
                />
              </label>
            </div>

            {/* Step 3: Live Conflict-Checked Slots */}
            <div className="space-y-2.5">
              <div className="flex items-center justify-between text-xs">
                <span className="font-mono uppercase tracking-wider text-slate-500 dark:text-sky-200/75 flex items-center gap-1.5">
                  <Clock className="w-3.5 h-3.5 text-teal-500" />
                  Live Available Slots ({selectedDate})
                </span>
                {loadingSlots && (
                  <span className="inline-flex items-center gap-1 text-[11px] text-slate-500 dark:text-sky-200/75">
                    <RefreshCw className="w-3 h-3 animate-spin" /> Checking schedule...
                  </span>
                )}
              </div>

              {isClosedOrBlocked ? (
                <div className="p-4 rounded-xl border border-amber-300/60 dark:border-amber-500/30 bg-amber-50/70 dark:bg-amber-950/30 text-xs text-amber-800 dark:text-amber-200">
                  This date is outside operating days or blocked on the calendar. Please pick another working day.
                </div>
              ) : (
                <div className="grid grid-cols-3 sm:grid-cols-5 gap-2">
                  {slots.map((slot) => {
                    const active = selectedTime === slot.time && slot.available;
                    return (
                      <button
                        key={slot.time}
                        type="button"
                        disabled={!slot.available}
                        onClick={() => setSelectedTime(slot.time)}
                        className={`px-2.5 py-2 rounded-lg font-mono text-xs font-semibold transition-all tabular-nums ${
                          !slot.available
                            ? 'border border-slate-200 dark:border-sky-300/10 bg-slate-100/70 dark:bg-[#071636]/40 text-slate-400 dark:text-sky-200/30 line-through cursor-not-allowed'
                            : active
                              ? 'sz-btn-corenge shadow-sm cursor-pointer'
                              : 'border border-blue-200/80 dark:border-sky-300/20 bg-white/80 dark:bg-[#071636]/80 text-slate-800 dark:text-sky-100 hover:border-[#FF6B1A] cursor-pointer'
                        }`}
                      >
                        {slot.time}
                      </button>
                    );
                  })}
                </div>
              )}
            </div>
          </div>

          {/* Right: Attendee Details, Dynamic Intake Questions & Confirmation */}
          <div className="lg:col-span-5 p-6 rounded-2xl border border-blue-200/80 dark:border-sky-300/20 bg-white/95 dark:bg-[#0b204d]/85 backdrop-blur-md shadow-sm">
            {confirmation ? (
              <div className="space-y-4 py-4">
                <div className="w-12 h-12 rounded-full sz-orb-teal flex items-center justify-center text-white">
                  <CheckCircle2 className="w-6 h-6" />
                </div>
                <div>
                  <div className="sz-kicker">RESERVATION CONFIRMED</div>
                  <h3 className="text-xl font-bold font-serif-luxury text-slate-950 dark:text-white mt-1">
                    Booking Code: {confirmation.code}
                  </h3>
                  <p className="text-xs text-slate-600 dark:text-sky-100/75 mt-1">
                    Your slot is locked with server-side conflict protection and synced to the workspace calendar.
                  </p>
                </div>
                <div className="p-4 rounded-xl border border-blue-200/70 dark:border-sky-300/15 bg-blue-50/40 dark:bg-[#071636]/75 space-y-1.5 text-xs">
                  <div><strong>Service:</strong> {confirmation.serviceTitle}</div>
                  <div><strong>Date &amp; Time:</strong> {confirmation.date} at {confirmation.time}</div>
                  <div><strong>Specialist:</strong> {confirmation.hostName}</div>
                  <div><strong>Hub:</strong> {confirmation.branchName}</div>
                </div>
                <button
                  type="button"
                  onClick={() => setConfirmation(null)}
                  className="sz-btn-corenge w-full py-2.5 rounded-xl text-xs font-bold cursor-pointer"
                >
                  Schedule Another Reservation
                </button>
              </div>
            ) : (
              <form onSubmit={(e) => void handleSubmitReservation(e)} className="space-y-3.5 text-xs">
                <div className="pb-2 border-b border-blue-100/80 dark:border-sky-300/15 flex items-center justify-between">
                  <div>
                    <div className="font-bold text-sm text-slate-950 dark:text-white">
                      2. Confirm Attendee Details
                    </div>
                    <div className="text-[11px] text-slate-500 dark:text-sky-200/75 font-mono">
                      {selectedDate} · {selectedTime || 'Select slot'} · {currentService?.durationMinutes || 45}m
                    </div>
                  </div>
                  <div className="flex items-center gap-1 text-[11px] font-mono text-teal-600 dark:text-teal-300">
                    <Video className="w-3.5 h-3.5" />
                    <span>{meetingMode === 'in_person' ? 'In-Person' : 'Virtual'}</span>
                  </div>
                </div>

                {errorMsg && (
                  <div className="p-2.5 rounded-lg border border-red-300/70 dark:border-red-500/40 bg-red-50/80 dark:bg-red-950/40 text-red-700 dark:text-red-300 text-xs">
                    {errorMsg}
                  </div>
                )}

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <label className="space-y-1">
                    <span className="font-medium text-slate-700 dark:text-sky-100">Full Name *</span>
                    <input
                      type="text"
                      required
                      value={customerName}
                      onChange={(e) => setCustomerName(e.target.value)}
                      placeholder="Your full name"
                      className="w-full px-3 py-2 rounded-lg border border-blue-200/80 dark:border-sky-300/20 bg-white dark:bg-[#071636] text-slate-900 dark:text-white"
                    />
                  </label>
                  <label className="space-y-1">
                    <span className="font-medium text-slate-700 dark:text-sky-100">Phone / WhatsApp *</span>
                    <input
                      type="tel"
                      required
                      value={customerPhone}
                      onChange={(e) => setCustomerPhone(e.target.value)}
                      placeholder="+91 98200 00000"
                      className="w-full px-3 py-2 rounded-lg border border-blue-200/80 dark:border-sky-300/20 bg-white dark:bg-[#071636] text-slate-900 dark:text-white"
                    />
                  </label>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <label className="space-y-1">
                    <span className="font-medium text-slate-700 dark:text-sky-100">Email Address</span>
                    <input
                      type="email"
                      value={customerEmail}
                      onChange={(e) => setCustomerEmail(e.target.value)}
                      placeholder="name@company.com"
                      className="w-full px-3 py-2 rounded-lg border border-blue-200/80 dark:border-sky-300/20 bg-white dark:bg-[#071636] text-slate-900 dark:text-white"
                    />
                  </label>
                  <label className="space-y-1">
                    <span className="font-medium text-slate-700 dark:text-sky-100">Session Format</span>
                    <select
                      value={meetingMode}
                      onChange={(e) => setMeetingMode(e.target.value as any)}
                      className="w-full px-3 py-2 rounded-lg border border-blue-200/80 dark:border-sky-300/20 bg-white dark:bg-[#071636] text-slate-900 dark:text-white"
                    >
                      <option value="google_meet">Google Meet Video</option>
                      <option value="teams">Microsoft Teams</option>
                      <option value="in_person">In-Person Branch Visit</option>
                    </select>
                  </label>
                </div>

                {/* Dynamic Tenant-Customized Intake Questions */}
                {config.intakeQuestions.map((q) => (
                  <label key={q.key} className="block space-y-1">
                    <span className="font-medium text-slate-700 dark:text-sky-100">
                      {q.label} {q.required ? '*' : ''}
                    </span>
                    {q.type === 'select' && q.options && q.options.length > 0 ? (
                      <select
                        required={q.required}
                        value={String(intakeAnswers[q.key] || '')}
                        onChange={(e) =>
                          setIntakeAnswers((prev) => ({ ...prev, [q.key]: e.target.value }))
                        }
                        className="w-full px-3 py-2 rounded-lg border border-blue-200/80 dark:border-sky-300/20 bg-white dark:bg-[#071636] text-slate-900 dark:text-white"
                      >
                        <option value="">Select an option...</option>
                        {q.options.map((opt) => (
                          <option key={opt} value={opt}>
                            {opt}
                          </option>
                        ))}
                      </select>
                    ) : q.type === 'checkbox' ? (
                      <div className="flex items-center gap-2 pt-1">
                        <input
                          type="checkbox"
                          checked={Boolean(intakeAnswers[q.key])}
                          onChange={(e) =>
                            setIntakeAnswers((prev) => ({ ...prev, [q.key]: e.target.checked }))
                          }
                          className="accent-[#FF6B1A]"
                        />
                        <span className="text-slate-600 dark:text-sky-100/80">Yes</span>
                      </div>
                    ) : (
                      <input
                        type="text"
                        required={q.required}
                        value={String(intakeAnswers[q.key] || '')}
                        onChange={(e) =>
                          setIntakeAnswers((prev) => ({ ...prev, [q.key]: e.target.value }))
                        }
                        className="w-full px-3 py-2 rounded-lg border border-blue-200/80 dark:border-sky-300/20 bg-white dark:bg-[#071636] text-slate-900 dark:text-white"
                      />
                    )}
                  </label>
                ))}

                <label className="block space-y-1">
                  <span className="font-medium text-slate-700 dark:text-sky-100">Agenda / Notes</span>
                  <textarea
                    rows={2}
                    value={notes}
                    onChange={(e) => setNotes(e.target.value)}
                    placeholder="Share goals, branch count, or questions ahead of the session..."
                    className="w-full px-3 py-2 rounded-lg border border-blue-200/80 dark:border-sky-300/20 bg-white dark:bg-[#071636] text-slate-900 dark:text-white"
                  />
                </label>

                <button
                  type="submit"
                  disabled={submitting || !selectedTime || isClosedOrBlocked}
                  className="sz-btn-corenge w-full py-2.5 rounded-xl text-xs font-bold disabled:opacity-50 cursor-pointer"
                >
                  {submitting ? 'Locking Time Slot...' : config.primaryCtaLabel}
                </button>
              </form>
            )}
          </div>
        </div>
      </div>
    </section>
  );
};
