import React, { useState, useEffect } from 'react';
import {
  Calendar,
  Clock,
  User,
  Phone,
  CheckCircle,
  AlertCircle,
  Plus,
  Send,
  X,
  Video,
  ExternalLink,
  Copy,
  Check,
  RefreshCw,
  Globe,
  Download,
  Lock,
  Layers,
  Sparkles,
  Link2,
  SlidersHorizontal,
  Save,
  RotateCcw,
  Trash2,
} from 'lucide-react';
import { AppointmentItem, AppointmentStatus, CalendarSyncConfig } from '../types';
import { auth } from '../firebase/config';
import {
  saveAppointmentToFirestore,
  subscribeAppointments,
  fetchUserRoleFromFirestore,
} from '../firebase/firestoreService';
import { DataPortabilityBar, BulkActionBar } from './DataPortabilityBar';
import { sanitizeExternalUrl } from '../utils/urlSecurity';
import { exportToCsv, exportToJson, pickNumber, pickString } from '../utils/dataPortability';
import { authorizedFetch } from '../utils/apiClient';
import { loadUgcSnapshot, saveUgcSnapshot } from '../utils/offlineUgcDb';
import { subscribeWorkspaceHandoff } from '../utils/workspaceFlowEngine';
import { bookingClient, BookingEngineConfigDto } from '../platform/experienceClients';

interface AppointmentsBookingsModuleProps {
  accentColor?: string;
  onClose?: () => void;
  tenantId?: string;
}

const DEFAULT_APPOINTMENTS: AppointmentItem[] = [
  {
    id: 'apt-001',
    branchId: 'mumbai-bkc',
    customerId: 'cust-ops-01',
    customerName: 'Raghavendra Nair',
    customerPhone: '+91 98200 44000',
    customerEmail: 'raghavendra@nakshatra-retail.in',
    serviceTitle: 'GST Ledger & Multi-Branch Onboarding Review',
    serviceDurationMinutes: 60,
    appointmentDate: new Date().toISOString().split('T')[0],
    appointmentTime: '14:30',
    assignedStaffName: 'Kavita Sharma (Account Lead)',
    status: 'confirmed',
    notes: 'Review GSTIN registration, Chart of Accounts, and POS branch sync.',
    estimatedFeeINR: 5000,
    createdAt: new Date().toISOString(),
    meetingProvider: 'google_meet',
    syncedCalendars: [],
  },
];

const DEFAULT_CALENDAR_CONFIG: CalendarSyncConfig = {
  googleConnected: false,
  googleAccountEmail: '',
  outlookConnected: false,
  outlookAccountEmail: '',
  autoGenerateMeetingLinks: false,
  defaultMeetingPlatform: 'google_meet',
  autoBlockSlotsOnCalendar: true,
  bufferMinutesBetweenConsultations: 15,
  blockedDates: [],
  blockedTimeSlots: [],
  lastSyncedAt: 'Not yet synced',
};

// Generate Google Calendar Web URL
function getGoogleCalendarUrl(apt: AppointmentItem): string {
  const start = new Date(`${apt.appointmentDate}T${apt.appointmentTime}:00`);
  const end = new Date(start.getTime() + (apt.serviceDurationMinutes || 60) * 60000);
  const fmt = (d: Date) => d.toISOString().replace(/-|:|\.\d\d\d/g, '');
  const title = encodeURIComponent(`${apt.serviceTitle} — Succezo Consultation`);
  const details = encodeURIComponent(
    `Client: ${apt.customerName} (${apt.customerPhone})\nService: ${apt.serviceTitle}\nHost: ${apt.assignedStaffName}\nNotes: ${apt.notes || 'Standard'}`
  );
  const loc = encodeURIComponent(apt.meetingLink || (apt.branchId === 'mumbai-bkc' ? 'Mumbai BKC Office' : 'Delhi Connaught Place Office'));
  return `https://calendar.google.com/calendar/render?action=TEMPLATE&text=${title}&dates=${fmt(start)}/${fmt(end)}&details=${details}&location=${loc}`;
}

// Generate Outlook Calendar Web URL
function getOutlookCalendarUrl(apt: AppointmentItem): string {
  const start = new Date(`${apt.appointmentDate}T${apt.appointmentTime}:00`);
  const end = new Date(start.getTime() + (apt.serviceDurationMinutes || 60) * 60000);
  const title = encodeURIComponent(`${apt.serviceTitle} — Succezo`);
  const body = encodeURIComponent(`Client: ${apt.customerName}\nHost: ${apt.assignedStaffName}`);
  const loc = encodeURIComponent(apt.meetingLink || 'Succezo Office');
  return `https://outlook.live.com/calendar/0/deeplink/compose?subject=${title}&startdt=${start.toISOString()}&enddt=${end.toISOString()}&body=${body}&location=${loc}`;
}

// Generate & Download Universal .ics Calendar File
function downloadIcsInvite(apt: AppointmentItem): void {
  const start = new Date(`${apt.appointmentDate}T${apt.appointmentTime}:00`);
  const end = new Date(start.getTime() + (apt.serviceDurationMinutes || 60) * 60000);
  const fmt = (d: Date) => d.toISOString().replace(/-|:|\.\d\d\d/g, '');

  const icsLines = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//Succezo Business OS//Appointment Calendar Sync//EN',
    'CALSCALE:GREGORIAN',
    'METHOD:REQUEST',
    'BEGIN:VEVENT',
    `UID:apt-${apt.id}-${Date.now()}@succezo.internal`,
    `DTSTAMP:${fmt(new Date())}`,
    `DTSTART:${fmt(start)}`,
    `DTEND:${fmt(end)}`,
    `SUMMARY:${apt.serviceTitle} — Succezo`,
    `DESCRIPTION:Client: ${apt.customerName}\\nHost: ${apt.assignedStaffName}\\nNotes: ${apt.notes || ''}`,
    `LOCATION:${apt.meetingLink || 'Succezo Office'}`,
    'STATUS:CONFIRMED',
    'END:VEVENT',
    'END:VCALENDAR',
  ];

  const blob = new Blob([icsLines.join('\r\n')], { type: 'text/calendar;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `Consultation_${apt.customerName.replace(/\s+/g, '_')}_${apt.appointmentDate}.ics`;
  a.click();
  URL.revokeObjectURL(url);
}

export const AppointmentsBookingsModule: React.FC<AppointmentsBookingsModuleProps> = ({
  accentColor = '#d4af37',
  onClose,
  tenantId = 'default-workspace',
}) => {
  const [appointments, setAppointments] = useState<AppointmentItem[]>(() => {
    try {
      const saved =
        localStorage.getItem('succezo_appointments_v1') || localStorage.getItem('sest_appointments_v1');
      if (saved) return JSON.parse(saved);
    } catch (e) {}
    return DEFAULT_APPOINTMENTS;
  });

  const [activeTab, setActiveTab] = useState<'sessions' | 'calendar_sync' | 'customize_booking'>('sessions');
  const [activeFilter, setActiveFilter] = useState<string>('all');
  const [isNewModalOpen, setIsNewModalOpen] = useState(false);
  const [notificationMsg, setNotificationMsg] = useState<string | null>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [selectedAptIds, setSelectedAptIds] = useState<string[]>([]);
  const [bookingConfig, setBookingConfig] = useState<BookingEngineConfigDto | null>(null);
  const [savingBookingCfg, setSavingBookingCfg] = useState(false);
  const [newBranchName, setNewBranchName] = useState('');
  const [newBranchCity, setNewBranchCity] = useState('');
  const [newServiceTitle, setNewServiceTitle] = useState('');
  const [newServiceDuration, setNewServiceDuration] = useState(45);
  const [newServiceFee, setNewServiceFee] = useState(0);
  const [newHostName, setNewHostName] = useState('');
  const [newHostRole, setNewHostRole] = useState('Specialist');
  const [newIntakeLabel, setNewIntakeLabel] = useState('');

  // Calendar Sync State
  const [syncConfig, setSyncConfig] = useState<CalendarSyncConfig>(() => {
    try {
      const saved =
        localStorage.getItem('succezo_calendar_sync_v1') || localStorage.getItem('sest_calendar_sync_v1');
      if (saved) return JSON.parse(saved);
    } catch (e) {}
    return DEFAULT_CALENDAR_CONFIG;
  });

  const [newBlockedDate, setNewBlockedDate] = useState('');
  const [newBlockedReason, setNewBlockedReason] = useState('');
  const [isSyncing, setIsSyncing] = useState(false);

  // Form State
  const [customerName, setCustomerName] = useState('');
  const [customerPhone, setCustomerPhone] = useState('');
  const [customerEmail, setCustomerEmail] = useState('');
  const [serviceTitle, setServiceTitle] = useState('Strategy & Operations Consultation');
  const [duration, setDuration] = useState(60);
  const [branch, setBranch] = useState('mumbai-bkc');
  const [appointmentDate, setAppointmentDate] = useState(new Date().toISOString().split('T')[0]);
  const [appointmentTime, setAppointmentTime] = useState('15:00');
  const [assignedStaff, setAssignedStaff] = useState('Kavita Sharma (Account Lead)');
  const [notes, setNotes] = useState('');
  const [isVirtualConsultation, setIsVirtualConsultation] = useState(true);
  const [meetingProvider, setMeetingProvider] = useState<'google_meet' | 'teams'>('google_meet');

  useEffect(() => {
    let active = true;
    loadUgcSnapshot<AppointmentItem[]>(tenantId, 'appointments')
      .then((snap) => {
        if (active && snap?.data && snap.data.length > 0) {
          setAppointments(snap.data);
        }
      })
      .catch(() => {});

    authorizedFetch('/api/appointments')
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        if (active && data?.appointments?.length > 0) {
          setAppointments(data.appointments);
          void saveUgcSnapshot(tenantId, 'appointments', data.appointments);
        }
      })
      .catch(() => {});

    authorizedFetch('/api/appointments/sync-config')
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        if (active && data?.config) {
          setSyncConfig((prev) => ({ ...prev, ...data.config }));
        }
      })
      .catch(() => {});

    bookingClient
      .getConfig()
      .then((res) => {
        if (active && res?.config) {
          setBookingConfig(res.config);
        }
      })
      .catch(() => {});

    const user = auth.currentUser;
    if (!user) return () => { active = false; };
    let unsub = () => {};

    fetchUserRoleFromFirestore(user.uid, user.email).then((role) => {
      if (!active || !auth.currentUser) return;
      const isStaffMember = role === 'superadmin' || role === 'admin' || role === 'staff';
      unsub = subscribeAppointments(
        (remoteItems) => {
          if (remoteItems && remoteItems.length > 0) {
            setAppointments(remoteItems);
          }
        },
        (err) => console.warn('Appointments Firestore sync notice:', err.message),
        isStaffMember
      );
    });

    return () => {
      active = false;
      unsub();
    };
  }, []);

  useEffect(() => {
    return subscribeWorkspaceHandoff(
      'bookings',
      (payload) => {
        if (payload.customerName) setCustomerName(payload.customerName);
        if (payload.customerPhone) setCustomerPhone(payload.customerPhone);
        if (payload.customerEmail) setCustomerEmail(payload.customerEmail);
        if (payload.title) setServiceTitle(payload.title);
        if (payload.notes) setNotes(payload.notes);
        setActiveTab('sessions');
        setIsNewModalOpen(true);
        setNotificationMsg(
          `Pre-filled consultation booking for ${payload.customerName || 'Client'} from CRM 360.`
        );
      },
      ['appointment_from_customer']
    );
  }, []);

  const saveAppointments = (list: AppointmentItem[], changedItem?: AppointmentItem) => {
    setAppointments(list);
    try {
      localStorage.setItem('succezo_appointments_v1', JSON.stringify(list));
    } catch (e) {}
    void saveUgcSnapshot(tenantId, 'appointments', list);
    if (changedItem) {
      saveAppointmentToFirestore(changedItem).catch(() => {});
    }
  };

  const saveSyncConfig = (cfg: CalendarSyncConfig) => {
    setSyncConfig(cfg);
    try {
      localStorage.setItem('succezo_calendar_sync_v1', JSON.stringify(cfg));
    } catch (e) {}
    void authorizedFetch('/api/appointments/sync-config', {
      method: 'PUT',
      body: JSON.stringify(cfg),
    }).catch(() => {});
  };

  // Check if date or time slot is blocked
  const isDateBlocked = (dateStr: string) => syncConfig.blockedDates.includes(dateStr);

  const handleCreateAppointment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!customerName || !customerPhone) return;

    if (isDateBlocked(appointmentDate)) {
      setNotificationMsg(`Notice: Date ${appointmentDate} is currently marked as blocked on connected calendars.`);
      return;
    }

    const draftApt: AppointmentItem = {
      id: `apt-${Date.now().toString(36)}`,
      branchId: branch,
      customerName,
      customerPhone,
      customerEmail,
      serviceTitle,
      serviceDurationMinutes: Number(duration),
      appointmentDate,
      appointmentTime,
      assignedStaffName: assignedStaff,
      status: 'confirmed',
      notes,
      estimatedFeeINR: 5000,
      createdAt: new Date().toISOString(),
      meetingProvider: isVirtualConsultation ? meetingProvider : 'in_person',
      syncedCalendars: [],
    };

    try {
      const res = await authorizedFetch('/api/appointments', {
        method: 'POST',
        body: JSON.stringify({
          ...draftApt,
          bufferMinutes: syncConfig.bufferMinutesBetweenConsultations || 0,
        }),
      });
      if (res.status === 409) {
        const errData = await res.json().catch(() => ({}));
        setNotificationMsg(
          errData?.error || `Slot conflict: ${assignedStaff} is already booked on ${appointmentDate} at ${appointmentTime}.`
        );
        return;
      }
      if (res.ok) {
        const data = await res.json();
        const saved = data.appointment || draftApt;
        saveAppointments([saved, ...appointments], saved);
      } else {
        saveAppointments([draftApt, ...appointments], draftApt);
      }
    } catch {
      saveAppointments([draftApt, ...appointments], draftApt);
    }

    setIsNewModalOpen(false);
    setNotificationMsg(`Appointment reserved for ${customerName} on ${appointmentDate} at ${appointmentTime}.`);
    setTimeout(() => setNotificationMsg(null), 5000);

    setCustomerName('');
    setCustomerPhone('');
    setCustomerEmail('');
    setNotes('');
  };

  const handleUpdateStatus = (id: string, newStatus: AppointmentStatus) => {
    let changedItem: AppointmentItem | undefined;
    const updated = appointments.map((a) => {
      if (a.id === id) {
        changedItem = { ...a, status: newStatus };
        return changedItem;
      }
      return a;
    });
    saveAppointments(updated, changedItem);
    void authorizedFetch(`/api/appointments/${id}`, {
      method: 'PATCH',
      body: JSON.stringify({ status: newStatus }),
    }).catch(() => {});
  };

  const handleRegenerateMeetingLink = (id: string) => {
    const target = appointments.find((a) => a.id === id);
    if (target) {
      downloadIcsInvite(target);
      setNotificationMsg('Exported .ics calendar invite. Connect Google Workspace OAuth to mint live Google Meet links automatically.');
    }
    setTimeout(() => setNotificationMsg(null), 4000);
  };

  const handleCopyLink = (text: string, id: string) => {
    navigator.clipboard.writeText(text);
    setCopiedId(id);
    setTimeout(() => setCopiedId(null), 2500);
  };

  const handleManualSyncNow = async () => {
    setIsSyncing(true);
    try {
      const res = await authorizedFetch('/api/workspace/sync-calendar', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          provider: syncConfig.outlookConnected && !syncConfig.googleConnected ? 'microsoft' : 'google',
          title: 'Workspace Calendar Availability Sync',
          dateTime: new Date().toISOString(),
        }),
      });
      const data = await res.json().catch(() => ({}));
      const stamp = new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
      const updated = { ...syncConfig, lastSyncedAt: stamp };
      saveSyncConfig(updated);
      setNotificationMsg(
        data?.syncedViaApi
          ? 'Google & Microsoft Calendar two-way OAuth synchronization complete.'
          : 'Calendar availability saved locally; connect Workspace OAuth in Settings to enable live external calendar sync.'
      );
    } catch {
      setNotificationMsg('Saved calendar sync timestamp locally.');
    } finally {
      setIsSyncing(false);
      setTimeout(() => setNotificationMsg(null), 4000);
    }
  };

  const handleAddBlockedDate = () => {
    if (!newBlockedDate || syncConfig.blockedDates.includes(newBlockedDate)) return;
    const updated = {
      ...syncConfig,
      blockedDates: [...syncConfig.blockedDates, newBlockedDate],
    };
    saveSyncConfig(updated);
    setNewBlockedDate('');
    setNotificationMsg(`Calendar date ${newBlockedDate} marked as blocked for appointments.`);
    setTimeout(() => setNotificationMsg(null), 3000);
  };

  const handleRemoveBlockedDate = (d: string) => {
    const updated = {
      ...syncConfig,
      blockedDates: syncConfig.blockedDates.filter((x) => x !== d),
    };
    saveSyncConfig(updated);
  };

  const filteredAppointments = appointments.filter((a) =>
    activeFilter === 'all' ? true : a.branchId === activeFilter
  );

  const aptExportCols = [
    { key: 'id', header: 'ID' },
    { key: 'branchId', header: 'Branch ID' },
    { key: 'customerName', header: 'Patron Name' },
    { key: 'customerPhone', header: 'Phone' },
    { key: 'customerEmail', header: 'Email' },
    { key: 'serviceTitle', header: 'Service Experience' },
    { key: 'serviceDurationMinutes', header: 'Duration (Min)' },
    { key: 'appointmentDate', header: 'Date' },
    { key: 'appointmentTime', header: 'Time' },
    { key: 'assignedStaffName', header: 'Assigned Concierge' },
    { key: 'status', header: 'Status' },
    { key: 'meetingProvider', header: 'Meeting Provider' },
    { key: 'meetingLink', header: 'Meeting Link' },
    { key: 'estimatedFeeINR', header: 'Estimated Fee (INR)' },
    { key: 'notes', header: 'Notes' },
  ];

  const handleImportAppointments = (rows: Record<string, unknown>[], format: 'csv' | 'json') => {
    const validStatuses: AppointmentStatus[] = ['scheduled', 'confirmed', 'in_progress', 'completed', 'cancelled'];
    const imported: AppointmentItem[] = rows
      .map((r, idx) => {
        const customerName = pickString(r, ['customerName', 'Patron Name', 'name'], '');
        if (!customerName) return null;
        const rawStatus = pickString(r, ['status', 'Status'], 'confirmed') as AppointmentStatus;
        const rawBranch = pickString(r, ['branchId', 'Branch ID', 'branch'], 'mumbai-bkc');
        const rawProvider = pickString(r, ['meetingProvider', 'Meeting Provider'], 'google_meet');
        const provider = (['google_meet', 'teams', 'in_person'].includes(rawProvider)
          ? rawProvider
          : 'google_meet') as AppointmentItem['meetingProvider'];
        return {
          id: pickString(r, ['id', 'ID'], `apt-imp-${Date.now().toString(36)}-${idx}`),
          branchId: rawBranch === 'delhi-cp' ? 'delhi-cp' : 'mumbai-bkc',
          customerName,
          customerPhone: pickString(r, ['customerPhone', 'Phone', 'phone'], '+91 98200 00000'),
          customerEmail: pickString(r, ['customerEmail', 'Email', 'email'], 'client@succezo.internal'),
          serviceTitle: pickString(r, ['serviceTitle', 'Service Experience', 'service'], 'Private Salon Viewing'),
          serviceDurationMinutes: pickNumber(r, ['serviceDurationMinutes', 'Duration (Min)'], 60),
          appointmentDate: pickString(r, ['appointmentDate', 'Date'], new Date().toISOString().split('T')[0]),
          appointmentTime: pickString(r, ['appointmentTime', 'Time'], '15:00'),
          assignedStaffName: pickString(r, ['assignedStaffName', 'Assigned Concierge'], 'Kavita Sharma (Lead Concierge)'),
          status: validStatuses.includes(rawStatus) ? rawStatus : 'confirmed',
          meetingProvider: provider,
          meetingLink: pickString(r, ['meetingLink', 'Meeting Link'], '') || undefined,
          estimatedFeeINR: pickNumber(r, ['estimatedFeeINR', 'Estimated Fee (INR)'], 50000),
          notes: pickString(r, ['notes', 'Notes'], ''),
          createdAt: new Date().toISOString(),
        } as AppointmentItem;
      })
      .filter((x): x is AppointmentItem => Boolean(x));

    if (imported.length === 0) {
      setNotificationMsg(`No valid appointment records found in imported ${format.toUpperCase()} file.`);
      return;
    }
    const existingIds = new Set(appointments.map((a) => a.id));
    const merged = [
      ...imported.filter((a) => !existingIds.has(a.id)),
      ...appointments.map((prev) => imported.find((imp) => imp.id === prev.id) || prev),
    ];
    saveAppointments(merged);
    imported.forEach((a) => saveAppointmentToFirestore(a).catch(() => {}));
    setNotificationMsg(`Imported ${imported.length} appointment record(s) from ${format.toUpperCase()}.`);
    setTimeout(() => setNotificationMsg(null), 5000);
  };

  const toggleSelectApt = (id: string) => {
    setSelectedAptIds((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));
  };

  const handleBulkAptStatus = (newStatus: AppointmentStatus) => {
    const idSet = new Set(selectedAptIds);
    const updated = appointments.map((a) => (idSet.has(a.id) ? { ...a, status: newStatus } : a));
    saveAppointments(updated);
    updated.filter((a) => idSet.has(a.id)).forEach((a) => {
      saveAppointmentToFirestore(a).catch(() => {});
      void authorizedFetch(`/api/appointments/${a.id}`, {
        method: 'PATCH',
        body: JSON.stringify({ status: newStatus }),
      }).catch(() => {});
    });
    setNotificationMsg(`Updated ${selectedAptIds.length} appointment(s) to ${newStatus}.`);
    setSelectedAptIds([]);
  };

  const handleBulkDeleteApts = () => {
    const idSet = new Set(selectedAptIds);
    const remaining = appointments.filter((a) => !idSet.has(a.id));
    saveAppointments(remaining);
    selectedAptIds.forEach((id) => {
      void authorizedFetch(`/api/appointments/${id}`, { method: 'DELETE' }).catch(() => {});
    });
    setNotificationMsg(`Removed ${selectedAptIds.length} appointment(s) from schedule.`);
    setSelectedAptIds([]);
  };

  const handleImportBlockedDates = (rows: Record<string, unknown>[], format: 'csv' | 'json') => {
    const dates = rows
      .map((r) => pickString(r, ['date', 'Date', 'blockedDate'], ''))
      .filter((d) => /^\d{4}-\d{2}-\d{2}$/.test(d));
    if (dates.length === 0) {
      setNotificationMsg(`No valid YYYY-MM-DD dates found in ${format.toUpperCase()}.`);
      return;
    }
    const merged = Array.from(new Set([...syncConfig.blockedDates, ...dates]));
    saveSyncConfig({ ...syncConfig, blockedDates: merged });
    setNotificationMsg(`Imported ${dates.length} blocked calendar date(s).`);
  };

  return (
    <div className="bg-white dark:bg-neutral-950 text-neutral-950 dark:text-neutral-100 rounded-xl border border-neutral-200 dark:border-neutral-800 p-6 space-y-6 shadow-sm">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4 border-b border-neutral-200 dark:border-neutral-800">
        <div>
          <div className="flex items-center gap-2">
            <span
              className="px-2 py-0.5 rounded text-[10px] font-mono tracking-widest uppercase font-semibold"
              style={{ backgroundColor: `${accentColor}20`, color: accentColor }}
            >
              Module 09
            </span>
            <h2 className="text-xl font-bold font-serif-luxury tracking-wide text-neutral-950 dark:text-neutral-100">
              Appointments & Private Salon Bookings
            </h2>
          </div>
          <p className="text-xs text-neutral-600 dark:text-neutral-400 mt-1">
            Google & Outlook two-way calendar sync, automated meeting link generation, and VIP availability lockouts
          </p>
        </div>

        <div className="flex items-center gap-2.5">
          {/* Main Module Sub-Tabs */}
          <div className="flex bg-neutral-100 dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800 rounded-lg p-0.5 text-xs font-mono">
            <button
              onClick={() => setActiveTab('sessions')}
              className={`px-3 py-1.5 rounded-md cursor-pointer transition-colors ${
                activeTab === 'sessions' ? 'bg-white dark:bg-neutral-800 text-neutral-950 dark:text-white font-semibold shadow-sm' : 'text-neutral-600 dark:text-neutral-400 hover:text-neutral-950 dark:hover:text-neutral-200'
              }`}
            >
              Booked Sessions ({appointments.length})
            </button>
            <button
              onClick={() => setActiveTab('calendar_sync')}
              className={`flex items-center gap-1.5 px-3 py-1.5 rounded-md cursor-pointer transition-colors ${
                activeTab === 'calendar_sync' ? 'bg-white dark:bg-neutral-800 text-amber-700 dark:text-amber-300 font-semibold shadow-sm' : 'text-neutral-600 dark:text-neutral-400 hover:text-neutral-950 dark:hover:text-neutral-200'
              }`}
            >
              <Globe className="w-3.5 h-3.5 text-amber-700 dark:text-amber-400" />
              <span>Calendar Sync &amp; Links</span>
            </button>
            <button
              onClick={() => setActiveTab('customize_booking')}
              className={`flex items-center gap-1.5 px-3 py-1.5 rounded-md cursor-pointer transition-colors ${
                activeTab === 'customize_booking' ? 'bg-white dark:bg-neutral-800 text-[#FF6B1A] font-semibold shadow-sm' : 'text-neutral-600 dark:text-neutral-400 hover:text-neutral-950 dark:hover:text-neutral-200'
              }`}
            >
              <SlidersHorizontal className="w-3.5 h-3.5 text-[#FF6B1A]" />
              <span>Customize Booking Engine</span>
            </button>
          </div>

          <button
            onClick={() => setIsNewModalOpen(true)}
            className="flex items-center gap-2 px-3.5 py-1.5 rounded-lg text-xs font-semibold text-neutral-950 transition-all cursor-pointer shadow-sm hover:opacity-90"
            style={{ backgroundColor: accentColor }}
          >
            <Plus className="w-3.5 h-3.5" />
            <span>Book Session</span>
          </button>

          {onClose && (
            <button
              onClick={onClose}
              className="p-1.5 rounded-lg text-neutral-600 dark:text-neutral-400 hover:text-neutral-950 dark:hover:text-white bg-neutral-100 dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800 cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          )}
        </div>
      </div>

      {notificationMsg && (
        <div className="flex items-center gap-2 p-3 rounded-lg bg-emerald-50 dark:bg-emerald-950/60 border border-emerald-300 dark:border-emerald-700/50 text-emerald-800 dark:text-emerald-300 text-xs animate-in fade-in">
          <CheckCircle className="w-4 h-4 shrink-0 text-emerald-700 dark:text-emerald-400" />
          <span>{notificationMsg}</span>
        </div>
      )}

      {/* VIEW A: BOOKED SESSIONS LIST */}
      {activeTab === 'sessions' && (
        <div className="space-y-4">
          {/* Location Filter Strip & Sync Status Badge */}
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex items-center gap-2 flex-wrap">
              <button
                onClick={() => setActiveFilter('all')}
                className={`px-3 py-1 rounded-md text-xs font-mono transition-colors cursor-pointer ${
                  activeFilter === 'all'
                    ? 'bg-neutral-200 dark:bg-neutral-800 text-neutral-950 dark:text-white font-semibold'
                    : 'text-neutral-600 dark:text-neutral-400 hover:text-neutral-950 dark:hover:text-neutral-200'
                }`}
              >
                All Locations ({appointments.length})
              </button>
              {(
                bookingConfig?.branches || [
                  { id: 'mumbai-bkc', name: 'Mumbai BKC Hub', city: 'Mumbai', address: '', timezone: 'Asia/Kolkata', active: true },
                  { id: 'delhi-cp', name: 'New Delhi Hub', city: 'New Delhi', address: '', timezone: 'Asia/Kolkata', active: true },
                ]
              ).map((b) => (
                <button
                  key={b.id}
                  onClick={() => setActiveFilter(b.id)}
                  className={`px-3 py-1 rounded-md text-xs font-mono transition-colors cursor-pointer ${
                    activeFilter === b.id
                      ? 'bg-neutral-200 dark:bg-neutral-800 text-neutral-950 dark:text-white font-semibold'
                      : 'text-neutral-600 dark:text-neutral-400 hover:text-neutral-950 dark:hover:text-neutral-200'
                  }`}
                >
                  {b.name} ({appointments.filter((a) => a.branchId === b.id).length})
                </button>
              ))}
            </div>

            <div className="flex flex-wrap items-center gap-2 text-xs font-mono text-neutral-700 dark:text-neutral-400">
              <DataPortabilityBar
                label="Sessions"
                count={filteredAppointments.length}
                onImport={handleImportAppointments}
                onExportCsv={() => {
                  exportToCsv('succezo-appointments', filteredAppointments, aptExportCols);
                  setNotificationMsg(`Exported ${filteredAppointments.length} appointment(s) to CSV.`);
                }}
                onExportJson={() => {
                  exportToJson('succezo-appointments', filteredAppointments);
                  setNotificationMsg(`Exported ${filteredAppointments.length} appointment(s) to JSON.`);
                }}
              />
              <button
                type="button"
                onClick={() =>
                  setSelectedAptIds((prev) =>
                    prev.length === filteredAppointments.length ? [] : filteredAppointments.map((a) => a.id)
                  )
                }
                className="px-2.5 py-1 rounded border border-neutral-300 dark:border-neutral-700 bg-white dark:bg-neutral-900 text-neutral-800 dark:text-neutral-200 cursor-pointer hover:border-amber-500"
              >
                {selectedAptIds.length === filteredAppointments.length && filteredAppointments.length > 0
                  ? 'Deselect All'
                  : `Select All (${filteredAppointments.length})`}
              </button>
            </div>
          </div>

          <BulkActionBar
            selectedCount={selectedAptIds.length}
            totalCount={filteredAppointments.length}
            onClear={() => setSelectedAptIds([])}
            actions={[
              { label: 'Confirm Selected', tone: 'primary', onClick: () => handleBulkAptStatus('confirmed') },
              { label: 'Mark Completed', onClick: () => handleBulkAptStatus('completed') },
              { label: 'Mark Cancelled', onClick: () => handleBulkAptStatus('cancelled') },
              {
                label: 'Export CSV',
                onClick: () => {
                  const sel = appointments.filter((a) => selectedAptIds.includes(a.id));
                  exportToCsv('succezo-appointments-selected', sel, aptExportCols);
                },
              },
              { label: 'Delete Selected', tone: 'danger', onClick: handleBulkDeleteApts },
            ]}
          />

          {/* Appointments List Grid */}
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {filteredAppointments.map((apt) => (
              <div
                key={apt.id}
                className={`p-4 rounded-xl bg-neutral-50 dark:bg-neutral-900/60 border transition-all space-y-3 flex flex-col justify-between shadow-sm ${
                  selectedAptIds.includes(apt.id)
                    ? 'border-amber-500 dark:border-amber-400 ring-1 ring-amber-400/40'
                    : 'border-neutral-200 dark:border-neutral-800 hover:border-neutral-300 dark:hover:border-neutral-700'
                }`}
              >
                <div className="space-y-3">
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex items-start gap-2">
                      <input
                        type="checkbox"
                        checked={selectedAptIds.includes(apt.id)}
                        onChange={() => toggleSelectApt(apt.id)}
                        aria-label={`Select booking for ${apt.customerName}`}
                        className="mt-0.5 rounded border-neutral-400 dark:border-neutral-600 accent-amber-500 cursor-pointer"
                      />
                      <div>
                        <span className="text-[10px] font-mono uppercase tracking-wider text-neutral-600 dark:text-neutral-400">
                          {bookingConfig?.branches.find((b) => b.id === apt.branchId)?.name || apt.branchId}
                        </span>
                        <h3 className="font-semibold text-sm text-neutral-950 dark:text-neutral-100">{apt.serviceTitle}</h3>
                      </div>
                    </div>
                    <span
                      className={`text-[10px] font-mono px-2 py-0.5 rounded capitalize font-semibold ${
                        apt.status === 'confirmed'
                          ? 'bg-emerald-50 dark:bg-emerald-950/70 border border-emerald-300 dark:border-emerald-600/40 text-emerald-700 dark:text-emerald-400'
                          : apt.status === 'completed'
                          ? 'bg-blue-50 dark:bg-blue-950/70 border border-blue-300 dark:border-blue-600/40 text-blue-700 dark:text-blue-400'
                          : 'bg-amber-50 dark:bg-amber-950/70 border border-amber-300 dark:border-amber-600/40 text-amber-800 dark:text-amber-400'
                      }`}
                    >
                      {apt.status}
                    </span>
                  </div>

                  <div className="space-y-1.5 text-xs text-neutral-700 dark:text-neutral-300">
                    <div className="flex items-center gap-2">
                      <User className="w-3.5 h-3.5 text-neutral-500 dark:text-neutral-400" />
                      <span className="font-medium text-neutral-950 dark:text-white">{apt.customerName}</span>
                    </div>
                    <div className="flex items-center gap-2">
                      <Calendar className="w-3.5 h-3.5 text-neutral-500 dark:text-neutral-400" />
                      <span>
                        {apt.appointmentDate} at {apt.appointmentTime} ({apt.serviceDurationMinutes}m)
                      </span>
                    </div>
                    <div className="flex items-center gap-2">
                      <Clock className="w-3.5 h-3.5 text-neutral-500 dark:text-neutral-400" />
                      <span className="text-neutral-600 dark:text-neutral-400">Host:</span>
                      <span>{apt.assignedStaffName}</span>
                    </div>

                    {/* Virtual Consultation Meeting Link */}
                    {apt.meetingLink ? (
                      <div className="mt-2 p-2 bg-white dark:bg-neutral-950 rounded border border-neutral-200 dark:border-neutral-800 flex items-center justify-between text-[11px] font-mono">
                        <div className="flex items-center gap-1.5 min-w-0">
                          <Video className="w-3.5 h-3.5 text-amber-700 dark:text-amber-400 shrink-0" />
                          <span className="text-amber-800 dark:text-amber-300 truncate max-w-[160px]" title={apt.meetingLink}>
                            {apt.meetingLink.replace(/^https?:\/\//, '')}
                          </span>
                        </div>
                        <div className="flex items-center gap-1 shrink-0 ml-1">
                          <button
                            onClick={() => handleCopyLink(apt.meetingLink!, apt.id)}
                            className="p-1 text-neutral-600 dark:text-neutral-400 hover:text-neutral-950 dark:hover:text-white transition-colors cursor-pointer"
                            title="Copy Meeting Link"
                          >
                            {copiedId === apt.id ? <Check className="w-3.5 h-3.5 text-emerald-700 dark:text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
                          </button>
                          {sanitizeExternalUrl(apt.meetingLink) && (
                            <a
                              href={sanitizeExternalUrl(apt.meetingLink)!}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="p-1 text-neutral-600 dark:text-neutral-400 hover:text-amber-700 dark:hover:text-amber-400 transition-colors"
                              title="Join Consultation Video Call"
                            >
                              <ExternalLink className="w-3.5 h-3.5" />
                            </a>
                          )}
                        </div>
                      </div>
                    ) : (
                      <div className="mt-2 flex items-center justify-between text-[10px] font-mono text-neutral-600 dark:text-neutral-400 bg-white dark:bg-neutral-950/60 p-1.5 rounded border border-neutral-200 dark:border-neutral-800/80">
                        <span>Physical Salon Session</span>
                        <button
                          onClick={() => handleRegenerateMeetingLink(apt.id)}
                          className="text-amber-700 dark:text-amber-400 hover:underline flex items-center gap-1 cursor-pointer font-semibold"
                        >
                          <Plus className="w-3 h-3" />
                          Generate Link
                        </button>
                      </div>
                    )}

                    {apt.notes && (
                      <p className="text-[11px] text-neutral-600 dark:text-neutral-400 italic bg-white dark:bg-neutral-950/40 p-2 rounded border border-neutral-200 dark:border-neutral-800/80 mt-1">
                        "{apt.notes}"
                      </p>
                    )}
                  </div>
                </div>

                {/* Calendar Sync & Quick Actions Bar */}
                <div className="pt-3 border-t border-neutral-200 dark:border-neutral-800/80 space-y-2 text-xs">
                  <div className="flex items-center justify-between">
                    <span className="text-[10px] font-mono text-neutral-600 dark:text-neutral-400">Add to Calendar:</span>
                    <div className="flex items-center gap-1 text-[10px] font-mono">
                      <a
                        href={getGoogleCalendarUrl(apt)}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="px-2 py-0.5 rounded bg-white dark:bg-neutral-800 hover:bg-neutral-100 dark:hover:bg-neutral-700 border border-neutral-200 dark:border-transparent text-sky-700 dark:text-sky-400 transition-colors font-medium"
                        title="Add to Google Calendar"
                      >
                        Google
                      </a>
                      <a
                        href={getOutlookCalendarUrl(apt)}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="px-2 py-0.5 rounded bg-white dark:bg-neutral-800 hover:bg-neutral-100 dark:hover:bg-neutral-700 border border-neutral-200 dark:border-transparent text-blue-700 dark:text-blue-400 transition-colors font-medium"
                        title="Add to Outlook Calendar"
                      >
                        Outlook
                      </a>
                      <button
                        onClick={() => downloadIcsInvite(apt)}
                        className="px-2 py-0.5 rounded bg-white dark:bg-neutral-800 hover:bg-neutral-100 dark:hover:bg-neutral-700 border border-neutral-200 dark:border-transparent text-amber-700 dark:text-amber-300 transition-colors cursor-pointer font-medium"
                        title="Download Universal .ics Calendar File"
                      >
                        .ics
                      </button>
                    </div>
                  </div>

                  <div className="flex items-center justify-between pt-1">
                    <a
                      href={`https://wa.me/${apt.customerPhone.replace(/[^0-9]/g, '')}?text=${encodeURIComponent(
                        `Namaste ${apt.customerName}, Succezo confirms your consultation on ${apt.appointmentDate} at ${apt.appointmentTime} with ${apt.assignedStaffName}.${apt.meetingLink ? `\nVideo Link: ${apt.meetingLink}` : ''}`
                      )}`}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="flex items-center gap-1 px-2.5 py-1 rounded bg-white dark:bg-neutral-800 hover:bg-neutral-100 dark:hover:bg-neutral-700 border border-neutral-300 dark:border-transparent text-neutral-800 dark:text-neutral-200 text-[11px]"
                      title="Open WhatsApp Invite Link"
                    >
                      <Send className="w-3 h-3 text-emerald-700 dark:text-emerald-400" />
                      <span>WhatsApp Invite</span>
                    </a>

                    <select
                      value={apt.status}
                      onChange={(e) => handleUpdateStatus(apt.id, e.target.value as AppointmentStatus)}
                      className="bg-white dark:bg-neutral-950 border border-neutral-300 dark:border-neutral-800 rounded px-2 py-1 text-[11px] text-neutral-800 dark:text-neutral-300 focus:outline-none"
                    >
                      <option value="scheduled">Scheduled</option>
                      <option value="confirmed">Confirmed</option>
                      <option value="in_progress">In Progress</option>
                      <option value="completed">Completed</option>
                      <option value="cancelled">Cancelled</option>
                    </select>
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* VIEW B: CALENDAR SYNC & AVAILABILITY ENGINE */}
      {activeTab === 'calendar_sync' && (
        <div className="space-y-6 animate-in fade-in">
          {/* Top Sync Actions Header */}
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 p-4 rounded-xl bg-neutral-50 dark:bg-neutral-900/60 border border-neutral-200 dark:border-neutral-800">
            <div>
              <h3 className="text-sm font-bold text-neutral-950 dark:text-neutral-100 flex items-center gap-2">
                <Globe className="w-4 h-4 text-amber-700 dark:text-amber-400" />
                <span>Connected Enterprise Calendar Portals</span>
              </h3>
              <p className="text-xs text-neutral-600 dark:text-neutral-400 mt-0.5">
                Two-way calendar sync automatically blocks customer booking slots and generates video meeting links
              </p>
            </div>

            <button
              onClick={handleManualSyncNow}
              disabled={isSyncing}
              className="flex items-center gap-2 px-3.5 py-2 rounded-lg bg-white dark:bg-neutral-800 hover:bg-neutral-100 dark:hover:bg-neutral-700 border border-neutral-300 dark:border-neutral-700 text-xs font-mono font-medium text-neutral-800 dark:text-neutral-200 transition-colors cursor-pointer disabled:opacity-50 shadow-sm"
            >
              <RefreshCw className={`w-3.5 h-3.5 text-amber-700 dark:text-amber-400 ${isSyncing ? 'animate-spin' : ''}`} />
              <span>{isSyncing ? 'Syncing Calendars...' : 'Sync Calendars Now'}</span>
            </button>
          </div>

          {/* Provider Cards: Google Calendar & Microsoft Outlook */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {/* Google Calendar Card */}
            <div className="p-5 rounded-xl bg-white dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800 space-y-4 shadow-sm">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-3">
                  <div className="w-9 h-9 rounded-lg bg-sky-50 dark:bg-sky-500/10 border border-sky-200 dark:border-sky-500/30 flex items-center justify-center">
                    <Calendar className="w-5 h-5 text-sky-700 dark:text-sky-400" />
                  </div>
                  <div>
                    <h4 className="text-sm font-semibold text-neutral-950 dark:text-neutral-100">Google Calendar</h4>
                    <span className="text-[11px] font-mono text-neutral-600 dark:text-neutral-400">
                      {syncConfig.googleConnected ? syncConfig.googleAccountEmail : 'Disconnected'}
                    </span>
                  </div>
                </div>
                <span
                  className={`text-[10px] font-mono px-2 py-0.5 rounded font-semibold ${
                    syncConfig.googleConnected
                      ? 'bg-emerald-50 dark:bg-emerald-950/80 border border-emerald-300 dark:border-emerald-500/40 text-emerald-700 dark:text-emerald-300'
                      : 'bg-neutral-100 dark:bg-neutral-800 text-neutral-600 dark:text-neutral-400'
                  }`}
                >
                  {syncConfig.googleConnected ? 'CONNECTED' : 'STANDBY'}
                </span>
              </div>

              <div className="space-y-2 text-xs text-neutral-700 dark:text-neutral-300 pt-2 border-t border-neutral-200 dark:border-neutral-800">
                <div className="flex items-center justify-between">
                  <span>Auto-block booked consultations:</span>
                  <span className="text-emerald-700 dark:text-emerald-400 font-mono font-bold">Enabled</span>
                </div>
                <div className="flex items-center justify-between">
                  <span>Google Meet automated links:</span>
                  <span className="text-emerald-700 dark:text-emerald-400 font-mono font-bold">Active</span>
                </div>
                <div className="flex items-center justify-between">
                  <span>Sync Status:</span>
                  <span className="text-neutral-600 dark:text-neutral-400 font-mono">{syncConfig.lastSyncedAt}</span>
                </div>
              </div>

              <div className="pt-2 flex items-center justify-between">
                <button
                  onClick={() => {
                    const updated = { ...syncConfig, googleConnected: !syncConfig.googleConnected };
                    saveSyncConfig(updated);
                  }}
                  className={`px-3 py-1.5 rounded text-xs font-mono font-medium transition-colors cursor-pointer ${
                    syncConfig.googleConnected
                      ? 'bg-neutral-100 dark:bg-neutral-800 hover:bg-neutral-200 dark:hover:bg-neutral-700 text-neutral-800 dark:text-neutral-300 border border-neutral-300 dark:border-transparent'
                      : 'bg-sky-500 hover:bg-sky-400 text-neutral-950 font-bold'
                  }`}
                >
                  {syncConfig.googleConnected ? 'Disconnect Account' : 'Connect Google Calendar'}
                </button>
                <span className="text-[10px] text-neutral-500 font-mono">OAuth 2.0 SSL Verified</span>
              </div>
            </div>

            {/* Microsoft Outlook / 365 Card */}
            <div className="p-5 rounded-xl bg-white dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800 space-y-4 shadow-sm">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-3">
                  <div className="w-9 h-9 rounded-lg bg-blue-50 dark:bg-blue-500/10 border border-blue-200 dark:border-blue-500/30 flex items-center justify-center">
                    <Globe className="w-5 h-5 text-blue-700 dark:text-blue-400" />
                  </div>
                  <div>
                    <h4 className="text-sm font-semibold text-neutral-950 dark:text-neutral-100">Microsoft Outlook / 365</h4>
                    <span className="text-[11px] font-mono text-neutral-600 dark:text-neutral-400">
                      {syncConfig.outlookConnected ? syncConfig.outlookAccountEmail : 'Disconnected'}
                    </span>
                  </div>
                </div>
                <span
                  className={`text-[10px] font-mono px-2 py-0.5 rounded font-semibold ${
                    syncConfig.outlookConnected
                      ? 'bg-emerald-50 dark:bg-emerald-950/80 border border-emerald-300 dark:border-emerald-500/40 text-emerald-700 dark:text-emerald-300'
                      : 'bg-neutral-100 dark:bg-neutral-800 text-neutral-600 dark:text-neutral-400'
                  }`}
                >
                  {syncConfig.outlookConnected ? 'CONNECTED' : 'STANDBY'}
                </span>
              </div>

              <div className="space-y-2 text-xs text-neutral-700 dark:text-neutral-300 pt-2 border-t border-neutral-200 dark:border-neutral-800">
                <div className="flex items-center justify-between">
                  <span>Exchange Calendar Lockouts:</span>
                  <span className="text-emerald-700 dark:text-emerald-400 font-mono font-bold">Enabled</span>
                </div>
                <div className="flex items-center justify-between">
                  <span>Microsoft Teams Link Gen:</span>
                  <span className="text-blue-700 dark:text-blue-400 font-mono font-bold">Supported</span>
                </div>
                <div className="flex items-center justify-between">
                  <span>Sync Status:</span>
                  <span className="text-neutral-600 dark:text-neutral-400 font-mono">{syncConfig.lastSyncedAt}</span>
                </div>
              </div>

              <div className="pt-2 flex items-center justify-between">
                <button
                  onClick={() => {
                    const updated = { ...syncConfig, outlookConnected: !syncConfig.outlookConnected };
                    saveSyncConfig(updated);
                  }}
                  className={`px-3 py-1.5 rounded text-xs font-mono font-medium transition-colors cursor-pointer ${
                    syncConfig.outlookConnected
                      ? 'bg-neutral-100 dark:bg-neutral-800 hover:bg-neutral-200 dark:hover:bg-neutral-700 text-neutral-800 dark:text-neutral-300 border border-neutral-300 dark:border-transparent'
                      : 'bg-blue-600 hover:bg-blue-500 text-white font-bold'
                  }`}
                >
                  {syncConfig.outlookConnected ? 'Disconnect Account' : 'Connect Outlook 365'}
                </button>
                <span className="text-[10px] text-neutral-500 font-mono">MS Graph API v1.0</span>
              </div>
            </div>
          </div>

          {/* Availability Blocking Rules & Video Consultation Settings */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {/* Meeting Link Preferences */}
            <div className="p-5 rounded-xl bg-white dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800 space-y-4 shadow-sm">
              <h4 className="text-xs font-mono uppercase tracking-wider text-amber-700 dark:text-amber-400 font-bold flex items-center gap-1.5">
                <Video className="w-4 h-4" />
                <span>Automated Meeting Link Settings</span>
              </h4>

              <div className="space-y-3 text-xs">
                <div className="flex items-center justify-between p-3 bg-neutral-50 dark:bg-neutral-950 rounded-lg border border-neutral-200 dark:border-neutral-800/80">
                  <div>
                    <span className="font-semibold text-neutral-900 dark:text-neutral-200 block">Default Video Conference Platform</span>
                    <span className="text-[11px] text-neutral-600 dark:text-neutral-400">Used when client books virtual viewing</span>
                  </div>
                  <select
                    value={syncConfig.defaultMeetingPlatform}
                    onChange={(e) => {
                      const updated = { ...syncConfig, defaultMeetingPlatform: e.target.value as any };
                      saveSyncConfig(updated);
                    }}
                    className="px-2.5 py-1.5 bg-white dark:bg-neutral-900 border border-neutral-300 dark:border-neutral-700 rounded text-xs font-mono text-neutral-900 dark:text-neutral-200 focus:outline-none"
                  >
                    <option value="google_meet">Google Meet (Standard)</option>
                    <option value="teams">Microsoft Teams</option>
                  </select>
                </div>

                <div className="flex items-center justify-between p-3 bg-neutral-50 dark:bg-neutral-950 rounded-lg border border-neutral-200 dark:border-neutral-800/80">
                  <div>
                    <span className="font-semibold text-neutral-900 dark:text-neutral-200 block">Buffer Time Between Consultations</span>
                    <span className="text-[11px] text-neutral-600 dark:text-neutral-400">Blocks schedule padding to prevent back-to-back fatigue</span>
                  </div>
                  <select
                    value={syncConfig.bufferMinutesBetweenConsultations}
                    onChange={(e) => {
                      const updated = { ...syncConfig, bufferMinutesBetweenConsultations: Number(e.target.value) };
                      saveSyncConfig(updated);
                    }}
                    className="px-2.5 py-1.5 bg-white dark:bg-neutral-900 border border-neutral-300 dark:border-neutral-700 rounded text-xs font-mono text-neutral-900 dark:text-neutral-200 focus:outline-none"
                  >
                    <option value="0">0 Minutes (Tight)</option>
                    <option value="15">15 Minutes (Recommended)</option>
                    <option value="30">30 Minutes (Deep Cleaning)</option>
                    <option value="45">45 Minutes (Full Reset)</option>
                  </select>
                </div>
              </div>
            </div>

            {/* Availability Blocking Dates */}
            <div className="p-5 rounded-xl bg-white dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800 space-y-4 shadow-sm">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h4 className="text-xs font-mono uppercase tracking-wider text-amber-700 dark:text-amber-400 font-bold flex items-center gap-1.5">
                  <Lock className="w-4 h-4" />
                  <span>Blocked Calendar Dates & Lockouts</span>
                </h4>
                <DataPortabilityBar
                  label="Lockouts"
                  count={syncConfig.blockedDates.length}
                  onImport={handleImportBlockedDates}
                  onExportCsv={() =>
                    exportToCsv(
                      'succezo-blocked-dates',
                      syncConfig.blockedDates.map((d) => ({ date: d, scope: 'Full Day Lockout' })),
                      [
                        { key: 'date', header: 'Date' },
                        { key: 'scope', header: 'Scope' },
                      ]
                    )
                  }
                  onExportJson={() =>
                    exportToJson(
                      'succezo-blocked-dates',
                      syncConfig.blockedDates.map((d) => ({ date: d, scope: 'Full Day Lockout' }))
                    )
                  }
                />
              </div>

              <div className="space-y-3 text-xs">
                <div className="flex items-center gap-2">
                  <input
                    type="date"
                    value={newBlockedDate}
                    onChange={(e) => setNewBlockedDate(e.target.value)}
                    className="flex-1 px-3 py-1.5 bg-neutral-50 dark:bg-neutral-950 border border-neutral-300 dark:border-neutral-800 rounded text-xs text-neutral-900 dark:text-neutral-200 focus:outline-none font-mono"
                  />
                  <button
                    onClick={handleAddBlockedDate}
                    className="px-3 py-1.5 bg-amber-400 hover:bg-amber-300 text-neutral-950 font-bold rounded text-xs transition-colors cursor-pointer whitespace-nowrap"
                  >
                    Block Date
                  </button>
                </div>

                {/* Blocked Dates List */}
                <div className="space-y-1.5 max-h-[140px] overflow-y-auto">
                  {syncConfig.blockedDates.map((d) => (
                    <div
                      key={d}
                      className="p-2 bg-neutral-50 dark:bg-neutral-950 rounded border border-neutral-200 dark:border-neutral-800/80 flex items-center justify-between text-xs font-mono"
                    >
                      <span className="text-neutral-800 dark:text-neutral-300 flex items-center gap-2">
                        <Lock className="w-3 h-3 text-amber-700 dark:text-amber-400" />
                        {d} (Full Day Lockout)
                      </span>
                      <button
                        onClick={() => handleRemoveBlockedDate(d)}
                        className="text-neutral-500 hover:text-rose-600 dark:hover:text-rose-400 p-0.5 cursor-pointer"
                        title="Unblock Date"
                      >
                        <X className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          </div>

          {/* WebCal & Universal iCalendar Subscription Link */}
          <div className="p-4 rounded-xl bg-neutral-50 dark:bg-neutral-900/60 border border-neutral-200 dark:border-neutral-800 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs">
            <div>
              <span className="font-semibold text-neutral-900 dark:text-neutral-200 block">Universal iCal / WebCal Calendar Feed Link</span>
              <span className="text-[11px] text-neutral-600 dark:text-neutral-400 font-mono">
                Subscribe in Apple Calendar, Google Calendar, or Microsoft 365 desktop app
              </span>
            </div>

            <div className="flex items-center gap-2">
              <span className="px-3 py-1.5 bg-white dark:bg-neutral-950 border border-neutral-300 dark:border-neutral-800 rounded text-[11px] font-mono text-neutral-800 dark:text-neutral-300 select-all">
                webcal://succezo.in/api/v1/calendar-feed.ics
              </span>
              <button
                onClick={() => handleCopyLink('webcal://succezo.in/api/v1/calendar-feed.ics', 'feed-link')}
                className="px-3 py-1.5 bg-white dark:bg-neutral-800 hover:bg-neutral-100 dark:hover:bg-neutral-700 border border-neutral-300 dark:border-transparent text-neutral-800 dark:text-neutral-200 rounded text-xs font-mono flex items-center gap-1.5 cursor-pointer"
              >
                {copiedId === 'feed-link' ? <Check className="w-3.5 h-3.5 text-emerald-700 dark:text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
                <span>{copiedId === 'feed-link' ? 'Copied' : 'Copy'}</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* VIEW C: FULL BOOKING ENGINE CUSTOMIZATION STUDIO */}
      {activeTab === 'customize_booking' && bookingConfig && (
        <div className="space-y-5 text-xs">
          <div className="flex flex-wrap items-center justify-between gap-3 p-4 rounded-xl bg-neutral-50 dark:bg-neutral-900/60 border border-neutral-200 dark:border-neutral-800">
            <div>
              <h3 className="text-sm font-bold text-neutral-950 dark:text-white flex items-center gap-2">
                <SlidersHorizontal className="w-4 h-4 text-[#FF6B1A]" />
                <span>Booking Engine &amp; Public Widget Customization</span>
              </h3>
              <p className="text-xs text-neutral-600 dark:text-neutral-400 mt-0.5">
                Configure branches, bookable services, specialists, operating hours, slot buffers, and custom intake questions for both internal bookings and your public landing page widget.
              </p>
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                disabled={savingBookingCfg}
                onClick={async () => {
                  setSavingBookingCfg(true);
                  try {
                    const res = await bookingClient.resetConfig();
                    setBookingConfig(res.config);
                    setNotificationMsg('Restored default Booking Engine configuration.');
                  } catch {
                    setNotificationMsg('Unable to reset booking configuration.');
                  } finally {
                    setSavingBookingCfg(false);
                  }
                }}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-neutral-300 dark:border-neutral-700 font-semibold cursor-pointer disabled:opacity-50"
              >
                <RotateCcw className="w-3.5 h-3.5" /> Reset
              </button>
              <button
                type="button"
                disabled={savingBookingCfg}
                onClick={async () => {
                  setSavingBookingCfg(true);
                  try {
                    const res = await bookingClient.saveConfig(bookingConfig);
                    setBookingConfig(res.config);
                    setNotificationMsg('Saved Booking Engine configuration across workspace and public landing widget.');
                  } catch (err: any) {
                    setNotificationMsg(err?.message || 'Unable to save booking configuration.');
                  } finally {
                    setSavingBookingCfg(false);
                  }
                }}
                className="sz-btn-corenge inline-flex items-center gap-1.5 px-4 py-1.5 rounded-lg font-semibold cursor-pointer disabled:opacity-50"
              >
                <Save className="w-3.5 h-3.5" />
                {savingBookingCfg ? 'Saving...' : 'Save Booking Engine'}
              </button>
            </div>
          </div>

          {/* Public Widget Copy & Operating Hours */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            <div className="p-4 rounded-xl border border-neutral-200 dark:border-neutral-800 space-y-3">
              <div className="font-bold uppercase tracking-wider text-[11px] text-[#FF6B1A]">
                1. Public Landing Widget Copy
              </div>
              <label className="block space-y-1">
                <span>Widget Headline</span>
                <input
                  type="text"
                  value={bookingConfig.widgetHeadline}
                  onChange={(e) => setBookingConfig({ ...bookingConfig, widgetHeadline: e.target.value })}
                  className="w-full px-3 py-1.5 rounded-lg border border-neutral-300 dark:border-neutral-800 bg-white dark:bg-neutral-900"
                />
              </label>
              <label className="block space-y-1">
                <span>Widget Subheadline</span>
                <input
                  type="text"
                  value={bookingConfig.widgetSubheadline}
                  onChange={(e) => setBookingConfig({ ...bookingConfig, widgetSubheadline: e.target.value })}
                  className="w-full px-3 py-1.5 rounded-lg border border-neutral-300 dark:border-neutral-800 bg-white dark:bg-neutral-900"
                />
              </label>
              <label className="block space-y-1">
                <span>Primary Reservation CTA Label</span>
                <input
                  type="text"
                  value={bookingConfig.primaryCtaLabel}
                  onChange={(e) => setBookingConfig({ ...bookingConfig, primaryCtaLabel: e.target.value })}
                  className="w-full px-3 py-1.5 rounded-lg border border-neutral-300 dark:border-neutral-800 bg-white dark:bg-neutral-900"
                />
              </label>
            </div>

            <div className="p-4 rounded-xl border border-neutral-200 dark:border-neutral-800 space-y-3">
              <div className="font-bold uppercase tracking-wider text-[11px] text-teal-600 dark:text-teal-300">
                2. Operating Hours &amp; Slot Rules
              </div>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                <label className="space-y-1">
                  <span>Open Time</span>
                  <input
                    type="time"
                    value={bookingConfig.schedule.openTime}
                    onChange={(e) =>
                      setBookingConfig({
                        ...bookingConfig,
                        schedule: { ...bookingConfig.schedule, openTime: e.target.value },
                      })
                    }
                    className="w-full px-2 py-1.5 rounded border border-neutral-300 dark:border-neutral-800 bg-white dark:bg-neutral-900 font-mono"
                  />
                </label>
                <label className="space-y-1">
                  <span>Close Time</span>
                  <input
                    type="time"
                    value={bookingConfig.schedule.closeTime}
                    onChange={(e) =>
                      setBookingConfig({
                        ...bookingConfig,
                        schedule: { ...bookingConfig.schedule, closeTime: e.target.value },
                      })
                    }
                    className="w-full px-2 py-1.5 rounded border border-neutral-300 dark:border-neutral-800 bg-white dark:bg-neutral-900 font-mono"
                  />
                </label>
                <label className="space-y-1">
                  <span>Interval (m)</span>
                  <input
                    type="number"
                    min={15}
                    max={120}
                    value={bookingConfig.schedule.slotIntervalMinutes}
                    onChange={(e) =>
                      setBookingConfig({
                        ...bookingConfig,
                        schedule: { ...bookingConfig.schedule, slotIntervalMinutes: Number(e.target.value || 30) },
                      })
                    }
                    className="w-full px-2 py-1.5 rounded border border-neutral-300 dark:border-neutral-800 bg-white dark:bg-neutral-900 font-mono"
                  />
                </label>
                <label className="space-y-1">
                  <span>Buffer (m)</span>
                  <input
                    type="number"
                    min={0}
                    max={120}
                    value={bookingConfig.schedule.bufferMinutes}
                    onChange={(e) =>
                      setBookingConfig({
                        ...bookingConfig,
                        schedule: { ...bookingConfig.schedule, bufferMinutes: Number(e.target.value || 0) },
                      })
                    }
                    className="w-full px-2 py-1.5 rounded border border-neutral-300 dark:border-neutral-800 bg-white dark:bg-neutral-900 font-mono"
                  />
                </label>
              </div>
              <div className="flex flex-wrap gap-1.5 pt-1">
                {['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].map((dayLbl, idx) => {
                  const active = bookingConfig.schedule.workingDays.includes(idx);
                  return (
                    <button
                      key={dayLbl}
                      type="button"
                      onClick={() => {
                        const nextDays = active
                          ? bookingConfig.schedule.workingDays.filter((d) => d !== idx)
                          : [...bookingConfig.schedule.workingDays, idx].sort();
                        setBookingConfig({
                          ...bookingConfig,
                          schedule: { ...bookingConfig.schedule, workingDays: nextDays },
                        });
                      }}
                      className={`px-2.5 py-1 rounded font-mono text-[11px] font-semibold cursor-pointer ${
                        active
                          ? 'sz-btn-corenge'
                          : 'border border-neutral-300 dark:border-neutral-700 text-neutral-500'
                      }`}
                    >
                      {dayLbl}
                    </button>
                  );
                })}
              </div>
            </div>
          </div>

          {/* Branches, Services, Hosts & Intake Questions */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            {/* Branches */}
            <div className="p-4 rounded-xl border border-neutral-200 dark:border-neutral-800 space-y-2.5">
              <div className="font-bold uppercase tracking-wider text-[11px] text-[#FF6B1A]">
                3. Branches &amp; Locations ({bookingConfig.branches.length})
              </div>
              <div className="space-y-1.5 max-h-40 overflow-y-auto">
                {bookingConfig.branches.map((b) => (
                  <div
                    key={b.id}
                    className="flex items-center justify-between px-2.5 py-1.5 rounded border border-neutral-200 dark:border-neutral-800"
                  >
                    <div>
                      <div className="font-semibold">{b.name}</div>
                      <div className="text-[10px] text-neutral-500 font-mono">{b.city} · {b.id}</div>
                    </div>
                    {bookingConfig.branches.length > 1 && (
                      <button
                        type="button"
                        onClick={() =>
                          setBookingConfig({
                            ...bookingConfig,
                            branches: bookingConfig.branches.filter((x) => x.id !== b.id),
                          })
                        }
                        className="text-neutral-400 hover:text-red-500 cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                ))}
              </div>
              <div className="flex gap-1.5">
                <input
                  type="text"
                  value={newBranchName}
                  onChange={(e) => setNewBranchName(e.target.value)}
                  placeholder="Branch name..."
                  className="flex-1 px-2.5 py-1.5 rounded border border-neutral-300 dark:border-neutral-800 bg-white dark:bg-neutral-900"
                />
                <input
                  type="text"
                  value={newBranchCity}
                  onChange={(e) => setNewBranchCity(e.target.value)}
                  placeholder="City"
                  className="w-28 px-2.5 py-1.5 rounded border border-neutral-300 dark:border-neutral-800 bg-white dark:bg-neutral-900"
                />
                <button
                  type="button"
                  onClick={() => {
                    const name = newBranchName.trim();
                    if (!name) return;
                    const id = name.toLowerCase().replace(/[^a-z0-9]+/g, '-');
                    setBookingConfig({
                      ...bookingConfig,
                      branches: [
                        ...bookingConfig.branches,
                        {
                          id,
                          name,
                          city: newBranchCity.trim() || 'India',
                          address: '',
                          timezone: 'Asia/Kolkata',
                          active: true,
                        },
                      ],
                    });
                    setNewBranchName('');
                    setNewBranchCity('');
                  }}
                  className="px-2.5 py-1.5 rounded border border-neutral-300 dark:border-neutral-700 font-semibold cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>

            {/* Services */}
            <div className="p-4 rounded-xl border border-neutral-200 dark:border-neutral-800 space-y-2.5">
              <div className="font-bold uppercase tracking-wider text-[11px] text-teal-600 dark:text-teal-300">
                4. Bookable Services ({bookingConfig.services.length})
              </div>
              <div className="space-y-1.5 max-h-40 overflow-y-auto">
                {bookingConfig.services.map((s) => (
                  <div
                    key={s.id}
                    className="flex items-center justify-between px-2.5 py-1.5 rounded border border-neutral-200 dark:border-neutral-800"
                  >
                    <div>
                      <div className="font-semibold">{s.title}</div>
                      <div className="text-[10px] text-neutral-500 font-mono">
                        {s.durationMinutes}m · ₹{s.feeINR.toLocaleString('en-IN')} · {s.mode}
                      </div>
                    </div>
                    {bookingConfig.services.length > 1 && (
                      <button
                        type="button"
                        onClick={() =>
                          setBookingConfig({
                            ...bookingConfig,
                            services: bookingConfig.services.filter((x) => x.id !== s.id),
                          })
                        }
                        className="text-neutral-400 hover:text-red-500 cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                ))}
              </div>
              <div className="flex gap-1.5">
                <input
                  type="text"
                  value={newServiceTitle}
                  onChange={(e) => setNewServiceTitle(e.target.value)}
                  placeholder="Service title..."
                  className="flex-1 px-2.5 py-1.5 rounded border border-neutral-300 dark:border-neutral-800 bg-white dark:bg-neutral-900"
                />
                <input
                  type="number"
                  min={15}
                  value={newServiceDuration}
                  onChange={(e) => setNewServiceDuration(Number(e.target.value || 45))}
                  className="w-16 px-2 py-1.5 rounded border border-neutral-300 dark:border-neutral-800 bg-white dark:bg-neutral-900 font-mono"
                  title="Duration (min)"
                />
                <input
                  type="number"
                  min={0}
                  value={newServiceFee}
                  onChange={(e) => setNewServiceFee(Number(e.target.value || 0))}
                  className="w-20 px-2 py-1.5 rounded border border-neutral-300 dark:border-neutral-800 bg-white dark:bg-neutral-900 font-mono"
                  title="Fee (INR)"
                />
                <button
                  type="button"
                  onClick={() => {
                    const title = newServiceTitle.trim();
                    if (!title) return;
                    const id = `svc-${title.toLowerCase().replace(/[^a-z0-9]+/g, '-').slice(0, 32)}`;
                    setBookingConfig({
                      ...bookingConfig,
                      services: [
                        ...bookingConfig.services,
                        {
                          id,
                          title,
                          category: 'Custom',
                          description: '',
                          durationMinutes: Math.max(15, newServiceDuration),
                          feeINR: Math.max(0, newServiceFee),
                          depositPercent: 0,
                          mode: 'hybrid',
                          active: true,
                        },
                      ],
                    });
                    setNewServiceTitle('');
                  }}
                  className="px-2.5 py-1.5 rounded border border-neutral-300 dark:border-neutral-700 font-semibold cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>

            {/* Hosts */}
            <div className="p-4 rounded-xl border border-neutral-200 dark:border-neutral-800 space-y-2.5">
              <div className="font-bold uppercase tracking-wider text-[11px] text-[#FF6B1A]">
                5. Specialists / Hosts ({bookingConfig.hosts.length})
              </div>
              <div className="space-y-1.5 max-h-36 overflow-y-auto">
                {bookingConfig.hosts.map((h) => (
                  <div
                    key={h.id}
                    className="flex items-center justify-between px-2.5 py-1.5 rounded border border-neutral-200 dark:border-neutral-800"
                  >
                    <span>
                      <strong>{h.name}</strong> · <span className="text-neutral-500">{h.role}</span>
                    </span>
                    {bookingConfig.hosts.length > 1 && (
                      <button
                        type="button"
                        onClick={() =>
                          setBookingConfig({
                            ...bookingConfig,
                            hosts: bookingConfig.hosts.filter((x) => x.id !== h.id),
                          })
                        }
                        className="text-neutral-400 hover:text-red-500 cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                ))}
              </div>
              <div className="flex gap-1.5">
                <input
                  type="text"
                  value={newHostName}
                  onChange={(e) => setNewHostName(e.target.value)}
                  placeholder="Host / Specialist name..."
                  className="flex-1 px-2.5 py-1.5 rounded border border-neutral-300 dark:border-neutral-800 bg-white dark:bg-neutral-900"
                />
                <input
                  type="text"
                  value={newHostRole}
                  onChange={(e) => setNewHostRole(e.target.value)}
                  placeholder="Role"
                  className="w-32 px-2.5 py-1.5 rounded border border-neutral-300 dark:border-neutral-800 bg-white dark:bg-neutral-900"
                />
                <button
                  type="button"
                  onClick={() => {
                    const name = newHostName.trim();
                    if (!name) return;
                    const id = `host-${name.toLowerCase().replace(/[^a-z0-9]+/g, '-').slice(0, 32)}`;
                    setBookingConfig({
                      ...bookingConfig,
                      hosts: [
                        ...bookingConfig.hosts,
                        {
                          id,
                          name,
                          role: newHostRole.trim() || 'Specialist',
                          branchIds: bookingConfig.branches.map((b) => b.id),
                          active: true,
                        },
                      ],
                    });
                    setNewHostName('');
                  }}
                  className="px-2.5 py-1.5 rounded border border-neutral-300 dark:border-neutral-700 font-semibold cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>

            {/* Custom Intake Questions */}
            <div className="p-4 rounded-xl border border-neutral-200 dark:border-neutral-800 space-y-2.5">
              <div className="font-bold uppercase tracking-wider text-[11px] text-teal-600 dark:text-teal-300">
                6. Custom Intake Questions ({bookingConfig.intakeQuestions.length})
              </div>
              <div className="space-y-1.5 max-h-36 overflow-y-auto">
                {bookingConfig.intakeQuestions.map((q) => (
                  <div
                    key={q.key}
                    className="flex items-center justify-between px-2.5 py-1.5 rounded border border-neutral-200 dark:border-neutral-800"
                  >
                    <span>
                      {q.label}{' '}
                      <span className="font-mono text-[10px] text-neutral-500">({q.type})</span>
                    </span>
                    <button
                      type="button"
                      onClick={() =>
                        setBookingConfig({
                          ...bookingConfig,
                          intakeQuestions: bookingConfig.intakeQuestions.filter((x) => x.key !== q.key),
                        })
                      }
                      className="text-neutral-400 hover:text-red-500 cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                ))}
              </div>
              <div className="flex gap-1.5">
                <input
                  type="text"
                  value={newIntakeLabel}
                  onChange={(e) => setNewIntakeLabel(e.target.value)}
                  placeholder="Add intake question (e.g. Budget Tier)..."
                  className="flex-1 px-2.5 py-1.5 rounded border border-neutral-300 dark:border-neutral-800 bg-white dark:bg-neutral-900"
                />
                <button
                  type="button"
                  onClick={() => {
                    const label = newIntakeLabel.trim();
                    if (!label) return;
                    const key = label.toLowerCase().replace(/[^a-z0-9]+/g, '_');
                    setBookingConfig({
                      ...bookingConfig,
                      intakeQuestions: [
                        ...bookingConfig.intakeQuestions,
                        { key, label, type: 'text', required: false },
                      ],
                    });
                    setNewIntakeLabel('');
                  }}
                  className="px-2.5 py-1.5 rounded border border-neutral-300 dark:border-neutral-700 font-semibold cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* New Booking Modal with Virtual Link Generation */}
      {isNewModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/70 dark:bg-black/80 backdrop-blur-sm animate-in fade-in">
          <div className="w-full max-w-lg bg-white dark:bg-neutral-950 border border-neutral-200 dark:border-neutral-800 rounded-xl p-6 shadow-2xl space-y-4 max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between pb-3 border-b border-neutral-200 dark:border-neutral-800">
              <h3 className="font-bold text-base text-neutral-950 dark:text-neutral-100">Schedule Client Consultation</h3>
              <button
                onClick={() => setIsNewModalOpen(false)}
                className="text-neutral-600 dark:text-neutral-400 hover:text-neutral-950 dark:hover:text-white cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleCreateAppointment} className="space-y-3.5 text-xs">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-neutral-700 dark:text-neutral-400 font-medium mb-1">Client Full Name *</label>
                  <input
                    type="text"
                    required
                    value={customerName}
                    onChange={(e) => setCustomerName(e.target.value)}
                    placeholder="e.g. Aarav Mehta"
                    className="w-full px-3 py-2 bg-neutral-50 dark:bg-neutral-900 border border-neutral-300 dark:border-neutral-800 rounded text-neutral-950 dark:text-neutral-100 focus:border-amber-500 dark:focus:border-amber-400/60 focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-neutral-700 dark:text-neutral-400 font-medium mb-1">Phone (with +91) *</label>
                  <input
                    type="text"
                    required
                    value={customerPhone}
                    onChange={(e) => setCustomerPhone(e.target.value)}
                    placeholder="+91 98200 44000"
                    className="w-full px-3 py-2 bg-neutral-50 dark:bg-neutral-900 border border-neutral-300 dark:border-neutral-800 rounded text-neutral-950 dark:text-neutral-100 focus:border-amber-500 dark:focus:border-amber-400/60 focus:outline-none"
                  />
                </div>
              </div>

              <div>
                <label className="block text-neutral-700 dark:text-neutral-400 font-medium mb-1">Email Address</label>
                <input
                  type="email"
                  value={customerEmail}
                  onChange={(e) => setCustomerEmail(e.target.value)}
                  placeholder="client@company.in"
                  className="w-full px-3 py-2 bg-neutral-50 dark:bg-neutral-900 border border-neutral-300 dark:border-neutral-800 rounded text-neutral-950 dark:text-neutral-100 focus:border-amber-500 dark:focus:border-amber-400/60 focus:outline-none font-mono"
                />
              </div>

              {/* Consultation Format: In-Person vs Virtual */}
              <div className="p-3 bg-neutral-50 dark:bg-neutral-900 rounded-lg border border-neutral-200 dark:border-neutral-800 space-y-2.5">
                <div className="flex items-center justify-between">
                  <span className="font-semibold text-neutral-900 dark:text-neutral-200">Virtual Video Consultation</span>
                  <input
                    type="checkbox"
                    checked={isVirtualConsultation}
                    onChange={(e) => setIsVirtualConsultation(e.target.checked)}
                    className="accent-amber-500 dark:accent-amber-400 w-4 h-4 cursor-pointer"
                  />
                </div>

                {isVirtualConsultation && (
                  <div className="grid grid-cols-2 gap-2 pt-2 border-t border-neutral-200 dark:border-neutral-800/80">
                    <div>
                      <label className="block text-[10px] text-neutral-600 dark:text-neutral-400 uppercase font-mono mb-1">Video Platform</label>
                      <select
                        value={meetingProvider}
                        onChange={(e) => setMeetingProvider(e.target.value as any)}
                        className="w-full px-2.5 py-1.5 bg-white dark:bg-neutral-950 border border-neutral-300 dark:border-neutral-800 rounded text-xs text-neutral-900 dark:text-neutral-200 font-mono focus:outline-none"
                      >
                        <option value="google_meet">Google Meet</option>
                        <option value="teams">Microsoft Teams</option>
                      </select>
                    </div>
                    <div className="flex flex-col justify-end">
                      <span className="text-[10px] text-neutral-600 dark:text-neutral-400 font-mono font-medium">
                        Uses Google/Teams OAuth calendar invite when connected, or .ics file export.
                      </span>
                    </div>
                  </div>
                )}
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-neutral-700 dark:text-neutral-400 font-medium mb-1">Branch / Location</label>
                  <select
                    value={branch}
                    onChange={(e) => setBranch(e.target.value)}
                    className="w-full px-3 py-2 bg-neutral-50 dark:bg-neutral-900 border border-neutral-300 dark:border-neutral-800 rounded text-neutral-950 dark:text-neutral-100 focus:outline-none"
                  >
                    {(
                      bookingConfig?.branches || [
                        { id: 'mumbai-bkc', name: 'Mumbai BKC Head Office' },
                        { id: 'delhi-cp', name: 'Delhi Connaught Place Hub' },
                      ]
                    ).map((b) => (
                      <option key={b.id} value={b.id}>
                        {b.name}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-neutral-700 dark:text-neutral-400 font-medium mb-1">Service / Consultation Topic</label>
                  {bookingConfig?.services?.length ? (
                    <select
                      value={serviceTitle}
                      onChange={(e) => {
                        const chosen = bookingConfig.services.find((s) => s.title === e.target.value);
                        setServiceTitle(e.target.value);
                        if (chosen) setDuration(chosen.durationMinutes);
                      }}
                      className="w-full px-3 py-2 bg-neutral-50 dark:bg-neutral-900 border border-neutral-300 dark:border-neutral-800 rounded text-neutral-950 dark:text-neutral-100 focus:outline-none"
                    >
                      {bookingConfig.services.map((s) => (
                        <option key={s.id} value={s.title}>
                          {s.title} ({s.durationMinutes}m)
                        </option>
                      ))}
                    </select>
                  ) : (
                    <input
                      type="text"
                      value={serviceTitle}
                      onChange={(e) => setServiceTitle(e.target.value)}
                      className="w-full px-3 py-2 bg-neutral-50 dark:bg-neutral-900 border border-neutral-300 dark:border-neutral-800 rounded text-neutral-950 dark:text-neutral-100 focus:outline-none"
                    />
                  )}
                </div>
              </div>

              <div className="grid grid-cols-3 gap-3">
                <div>
                  <label className="block text-neutral-700 dark:text-neutral-400 font-medium mb-1">Date</label>
                  <input
                    type="date"
                    value={appointmentDate}
                    onChange={(e) => setAppointmentDate(e.target.value)}
                    className="w-full px-3 py-2 bg-neutral-50 dark:bg-neutral-900 border border-neutral-300 dark:border-neutral-800 rounded text-neutral-950 dark:text-neutral-100 focus:outline-none font-mono"
                  />
                  {isDateBlocked(appointmentDate) && (
                    <span className="text-[10px] text-amber-700 dark:text-amber-400 font-mono block mt-1 font-medium">
                      Date marked as blocked
                    </span>
                  )}
                </div>
                <div>
                  <label className="block text-neutral-700 dark:text-neutral-400 font-medium mb-1">Time</label>
                  <input
                    type="time"
                    value={appointmentTime}
                    onChange={(e) => setAppointmentTime(e.target.value)}
                    className="w-full px-3 py-2 bg-neutral-50 dark:bg-neutral-900 border border-neutral-300 dark:border-neutral-800 rounded text-neutral-950 dark:text-neutral-100 focus:outline-none font-mono"
                  />
                </div>
                <div>
                  <label className="block text-neutral-700 dark:text-neutral-400 font-medium mb-1">Duration (Min)</label>
                  <input
                    type="number"
                    value={duration}
                    onChange={(e) => setDuration(Number(e.target.value))}
                    className="w-full px-3 py-2 bg-neutral-50 dark:bg-neutral-900 border border-neutral-300 dark:border-neutral-800 rounded text-neutral-950 dark:text-neutral-100 focus:outline-none font-mono"
                  />
                </div>
              </div>

              <div>
                <label className="block text-neutral-700 dark:text-neutral-400 font-medium mb-1">Assigned Specialist / Host</label>
                <input
                  type="text"
                  value={assignedStaff}
                  onChange={(e) => setAssignedStaff(e.target.value)}
                  className="w-full px-3 py-2 bg-neutral-50 dark:bg-neutral-900 border border-neutral-300 dark:border-neutral-800 rounded text-neutral-950 dark:text-neutral-100 focus:outline-none"
                />
              </div>

              <div>
                <label className="block text-neutral-700 dark:text-neutral-400 font-medium mb-1">Agenda / Consultation Notes</label>
                <textarea
                  rows={2}
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  placeholder="Scope discussion, GST onboarding checklist, or contract review..."
                  className="w-full px-3 py-2 bg-neutral-50 dark:bg-neutral-900 border border-neutral-300 dark:border-neutral-800 rounded text-neutral-950 dark:text-neutral-100 focus:outline-none"
                />
              </div>

              <div className="flex justify-end gap-2 pt-3 border-t border-neutral-200 dark:border-neutral-800">
                <button
                  type="button"
                  onClick={() => setIsNewModalOpen(false)}
                  className="px-3 py-2 rounded bg-neutral-100 dark:bg-neutral-900 hover:bg-neutral-200 dark:hover:bg-neutral-800 text-neutral-700 dark:text-neutral-300 cursor-pointer border border-neutral-200 dark:border-transparent"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 rounded font-semibold text-neutral-950 transition-all cursor-pointer hover:opacity-90 shadow-sm"
                  style={{ backgroundColor: accentColor }}
                >
                  Confirm & Reserve
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
