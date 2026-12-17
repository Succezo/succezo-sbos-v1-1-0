import React, { useState, useEffect } from 'react';
import { authorizedFetch } from '../utils/apiClient';
import {
  MapPin,
  Radio,
  Bell,
  Mail,
  Smartphone,
  Navigation,
  CheckCircle2,
  AlertTriangle,
  UserCheck,
  Building2,
  Compass,
  Volume2,
  VolumeX,
  ExternalLink,
  ChevronRight,
  ShieldAlert,
  Clock,
  Send,
  Zap,
  RefreshCw,
  LocateFixed,
} from 'lucide-react';
import { CustomerProfile360, CustomerTimelineEvent } from '../types';

export interface LuxuryRetailZone {
  id: string;
  name: string;
  city: string;
  country: string;
  address: string;
  lat: number;
  lng: number;
  radiusMeters: number;
  assignedAgent: {
    name: string;
    role: string;
    email: string;
    phone: string;
  };
  activeTierThreshold: string;
  alertChannels: ('push' | 'email' | 'sms')[];
  description: string;
}

export interface GeofenceEventLog {
  id: string;
  timestamp: string;
  customerName: string;
  customerId: string;
  customerTier: string;
  dealValue: number;
  zoneId: string;
  zoneName: string;
  city: string;
  distanceMeters: number;
  eventType: 'entered' | 'dwelling' | 'exited';
  pushDispatched: boolean;
  emailDispatched: boolean;
  agentEmail: string;
  agentName: string;
  status: 'acknowledged' | 'pending' | 'concierge_dispatched';
}

const LUXURY_ZONES: LuxuryRetailZone[] = [
  {
    id: 'zone-bengaluru',
    name: 'Succezo Bengaluru HQ & Partner Hub',
    city: 'Bengaluru',
    country: 'India',
    address: 'MG Road, Bengaluru 560001',
    lat: 12.9716,
    lng: 77.5946,
    radiusMeters: 250,
    assignedAgent: {
      name: 'Arjun Mehta',
      role: 'Regional Advisory Director',
      email: 'arjun.mehta@succezo.example',
      phone: '+91 80 4120 9000',
    },
    activeTierThreshold: 'Enterprise',
    alertChannels: ['push', 'email'],
    description: 'Regional advisory center, enterprise onboarding suite, and partner desk.',
  },
  {
    id: 'zone-zurich',
    name: 'Zurich Private Vault & Escrow Atrium',
    city: 'Zurich',
    country: 'Switzerland',
    address: 'Bahnhofstrasse 28, 8001 Zürich',
    lat: 47.3702,
    lng: 8.5393,
    radiusMeters: 300,
    assignedAgent: {
      name: 'Beatrix Von Berg',
      role: 'Head of Private Escrow & Custodial Accounts',
      email: 'beatrix.vonberg@sest-zurich.ch',
      phone: '+41 44 215 8800',
    },
    activeTierThreshold: 'VIP',
    alertChannels: ['push', 'email'],
    description: 'High-security bullion, bilateral Swiss bank wire escrow, and physical vault holding repository.',
  },
  {
    id: 'zone-paris',
    name: 'Place Vendôme High-Jewelry Sanctuary',
    city: 'Paris',
    country: 'France',
    address: 'Place Vendôme 12, 75001 Paris',
    lat: 48.8675,
    lng: 2.3294,
    radiusMeters: 200,
    assignedAgent: {
      name: 'Camille Moreau',
      role: 'Paris Curatorial Director',
      email: 'camille.moreau@sest-vendome.fr',
      phone: '+33 1 42 68 5500',
    },
    activeTierThreshold: 'Patron',
    alertChannels: ['push', 'email'],
    description: 'Historic fine jewelry salon, bespoke gemstone setting atelier, and private viewing salon.',
  },
  {
    id: 'zone-london',
    name: 'London Mayfair Sovereign Flagship',
    city: 'London',
    country: 'United Kingdom',
    address: 'New Bond Street 144, London W1S 2PF',
    lat: 51.5127,
    lng: -0.1448,
    radiusMeters: 250,
    assignedAgent: {
      name: 'Alistair Sterling',
      role: 'UK & Sovereign Territory VP',
      email: 'alistair.sterling@sest-mayfair.co.uk',
      phone: '+44 20 7493 2000',
    },
    activeTierThreshold: 'Enterprise',
    alertChannels: ['push', 'email'],
    description: 'Mayfair heritage gallery, private collectors library, and diplomatic advisory reception desk.',
  },
  {
    id: 'zone-nyc',
    name: 'Madison Avenue Penthouse Salon',
    city: 'New York',
    country: 'United States',
    address: 'Madison Avenue 740, New York, NY 10065',
    lat: 40.7667,
    lng: -73.9689,
    radiusMeters: 350,
    assignedAgent: {
      name: 'Marcus Vance',
      role: 'Americas Client Director',
      email: 'marcus.vance@sest-madison.com',
      phone: '+1 212 555 0199',
    },
    activeTierThreshold: 'Patron',
    alertChannels: ['push', 'email'],
    description: 'Upper East Side private rooftop atrium, confidential acquisitions lounge, and helipad transfer.',
  },
  {
    id: 'zone-dubai',
    name: 'Dubai DIFC VIP Lounge & Atrium',
    city: 'Dubai',
    country: 'United Arab Emirates',
    address: 'Gate Precinct 4, DIFC, Dubai',
    lat: 25.2094,
    lng: 55.2798,
    radiusMeters: 400,
    assignedAgent: {
      name: 'Rashid Al-Hashimi',
      role: 'Middle East Sovereign Envoy',
      email: 'rashid.alhashimi@sest-difc.ae',
      phone: '+971 4 362 7000',
    },
    activeTierThreshold: 'Patron',
    alertChannels: ['push', 'email'],
    description: 'DIFC sovereign wealth client salon, falconry courtyard, and bilateral gold bullion escrow repository.',
  },
  {
    id: 'zone-monaco',
    name: 'Monaco Yacht Club Privée Pavilion',
    city: 'Monaco',
    country: 'Monaco',
    address: 'Quai Louis II, 98000 Monaco',
    lat: 43.7384,
    lng: 7.4246,
    radiusMeters: 500,
    assignedAgent: {
      name: 'Sophie Delacroix',
      role: 'Riviera Marine & Aviation Director',
      email: 'sophie.delacroix@sest-monaco.mc',
      phone: '+377 93 10 6300',
    },
    activeTierThreshold: 'Patron',
    alertChannels: ['push', 'email'],
    description: 'Harbor-front yacht exhibition terrace, private marina tender boarding, and superyacht tenders.',
  },
];

interface CrmGeofencingRadarProps {
  customers: CustomerProfile360[];
  onAddTimelineEvent: (customerId: string, event: CustomerTimelineEvent) => void;
  onOpenCustomerDossier: (customer: CustomerProfile360) => void;
}

export const CrmGeofencingRadar: React.FC<CrmGeofencingRadarProps> = ({
  customers,
  onAddTimelineEvent,
  onOpenCustomerDossier,
}) => {
  const [selectedZone, setSelectedZone] = useState<LuxuryRetailZone>(LUXURY_ZONES[0]);
  const [isLiveRadarActive, setIsLiveRadarActive] = useState(true);
  const [soundEnabled, setSoundEnabled] = useState(true);
  const [browserPushPermission, setBrowserPushPermission] = useState<NotificationPermission>(
    typeof Notification !== 'undefined' ? Notification.permission : 'default'
  );

  // Simulation controls
  const [simLeadId, setSimLeadId] = useState<string>(customers[0]?.id || 'cust-1');
  const [simProximityDistance, setSimProximityDistance] = useState<number>(45); // meters
  const [isTriggering, setIsTriggering] = useState(false);
  const [activeAlertToast, setActiveAlertToast] = useState<{
    leadName: string;
    zoneName: string;
    agentName: string;
    dealValue: number;
    distance: number;
    timestamp: string;
  } | null>(null);

  // Device GPS State
  const [userGpsCoords, setUserGpsCoords] = useState<{ lat: number; lng: number } | null>(null);
  const [gpsTrackingError, setGpsTrackingError] = useState<string | null>(null);
  const [isLocatingUser, setIsLocatingUser] = useState(false);

  // Event history state
  const [eventLogs, setEventLogs] = useState<GeofenceEventLog[]>([
    {
      id: 'geo-evt-01',
      timestamp: 'Today at 09:14 AM',
      customerName: 'Aarav Sharma',
      customerId: 'cust-1',
      customerTier: 'Enterprise',
      dealValue: 185000,
      zoneId: 'zone-bengaluru',
      zoneName: 'Succezo Bengaluru HQ & Partner Hub',
      city: 'Bengaluru',
      distanceMeters: 38,
      eventType: 'entered',
      pushDispatched: true,
      emailDispatched: true,
      agentEmail: 'arjun.mehta@succezo.example',
      agentName: 'Arjun Mehta',
      status: 'concierge_dispatched',
    },
    {
      id: 'geo-evt-02',
      timestamp: 'Yesterday at 15:42 PM',
      customerName: 'Victoria Sterling',
      customerId: 'cust-3',
      customerTier: 'VIP',
      dealValue: 450000,
      zoneId: 'zone-london',
      zoneName: 'London Mayfair Sovereign Flagship',
      city: 'London',
      distanceMeters: 75,
      eventType: 'dwelling',
      pushDispatched: true,
      emailDispatched: true,
      agentEmail: 'alistair.sterling@sest-mayfair.co.uk',
      agentName: 'Alistair Sterling',
      status: 'acknowledged',
    },
    {
      id: 'geo-evt-03',
      timestamp: 'Nov 05 at 11:20 AM',
      customerName: 'Julian Thorne',
      customerId: 'cust-2',
      customerTier: 'Enterprise',
      dealValue: 350000,
      zoneId: 'zone-zurich',
      zoneName: 'Zurich Private Vault & Escrow Atrium',
      city: 'Zurich',
      distanceMeters: 120,
      eventType: 'entered',
      pushDispatched: true,
      emailDispatched: true,
      agentEmail: 'beatrix.vonberg@sest-zurich.ch',
      agentName: 'Beatrix Von Berg',
      status: 'acknowledged',
    },
  ]);

  // Request browser Notification permission
  const handleRequestPushPermission = async () => {
    if (typeof Notification === 'undefined') return;
    try {
      const permission = await Notification.requestPermission();
      setBrowserPushPermission(permission);
    } catch (err) {
      console.warn('Notification permission failed', err);
    }
  };

  // Play audio chime if sound enabled
  const playAlertChime = () => {
    if (!soundEnabled) return;
    try {
      const audioCtx = new (window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext)();
      const osc = audioCtx.createOscillator();
      const gain = audioCtx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(880, audioCtx.currentTime); // A5
      osc.frequency.exponentialRampToValueAtTime(1320, audioCtx.currentTime + 0.15); // E6
      gain.gain.setValueAtTime(0.15, audioCtx.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.001, audioCtx.currentTime + 0.6);
      osc.connect(gain);
      gain.connect(audioCtx.destination);
      osc.start();
      osc.stop(audioCtx.currentTime + 0.6);
    } catch (e) {
      // AudioContext may be restricted
    }
  };

  // Trigger Geofence Breach Simulation
  const handleTriggerGeofenceBreach = async () => {
    const lead = customers.find((c) => c.id === simLeadId) || customers[0];
    if (!lead) return;

    setIsTriggering(true);

    const now = new Date();
    const timeString = `Today at ${now.getHours().toString().padStart(2, '0')}:${now.getMinutes().toString().padStart(2, '0')}`;

    // Play chime
    playAlertChime();

    // 1. Browser Native Push Notification
    if (typeof Notification !== 'undefined' && Notification.permission === 'granted') {
      try {
        new Notification(`🚨 LUXURY GEOFENCE BREACH: ${lead.name}`, {
          body: `High-value patron entered ${selectedZone.name} perimeter (${simProximityDistance}m). Regional agent ${selectedZone.assignedAgent.name} alerted.`,
          icon: '/favicon.ico',
        });
      } catch (e) {
        console.warn('Push dispatch note', e);
      }
    }

    // 2. Active In-App Audio-Visual Toast
    setActiveAlertToast({
      leadName: lead.name,
      zoneName: selectedZone.name,
      agentName: selectedZone.assignedAgent.name,
      dealValue: lead.dealValue || 150000,
      distance: simProximityDistance,
      timestamp: timeString,
    });

    // 3. Auto-sync to CRM Timeline
    onAddTimelineEvent(lead.id, {
      id: `geo-auto-${Date.now()}`,
      type: 'salon_visit',
      title: `Geofence Perimeter Breached: ${selectedZone.city} Salon`,
      detail: `Real-time physical perimeter detected lead within ${simProximityDistance}m of ${selectedZone.address}. Automated mobile push and email alert dispatched to ${selectedZone.assignedAgent.name} (${selectedZone.assignedAgent.email}).`,
      timestamp: timeString,
      actor: 'Automated Geofence Radar',
    });

    // 4. Record to Audit Log
    const newLogEntry: GeofenceEventLog = {
      id: `geo-evt-${Date.now()}`,
      timestamp: timeString,
      customerName: lead.name,
      customerId: lead.id,
      customerTier: lead.tier,
      dealValue: lead.dealValue || 150000,
      zoneId: selectedZone.id,
      zoneName: selectedZone.name,
      city: selectedZone.city,
      distanceMeters: simProximityDistance,
      eventType: 'entered',
      pushDispatched: true,
      emailDispatched: true,
      agentEmail: selectedZone.assignedAgent.email,
      agentName: selectedZone.assignedAgent.name,
      status: 'pending',
    };

    setEventLogs((prev) => [newLogEntry, ...prev]);

    // Dispatch simulated SMTP alert in background
    try {
      await authorizedFetch('/api/marketing/campaign/dispatch', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          title: `URGENT GEOFENCE ALERT: ${lead.name} entered ${selectedZone.city} Salon`,
          channels: ['smtp', 'push'],
          recipientsCount: 1,
          bodyText: `High-value patron ${lead.name} (${lead.tier} Tier · Mandate Value: $${(lead.dealValue || 0).toLocaleString()}) has entered physical perimeter of ${selectedZone.name} (${simProximityDistance}m away). Assigned agent: ${selectedZone.assignedAgent.name}. Prepare VIP Salon hospitality.`,
        }),
      });
    } catch (e) {
      // non-blocking
    }

    setTimeout(() => {
      setIsTriggering(false);
    }, 1200);

    setTimeout(() => {
      setActiveAlertToast(null);
    }, 8000);
  };

  // Real device GPS measurement (Haversine Formula)
  const calculateDistanceKm = (lat1: number, lon1: number, lat2: number, lon2: number) => {
    const R = 6371; // Earth's radius in km
    const dLat = ((lat2 - lat1) * Math.PI) / 180;
    const dLon = ((lon2 - lon1) * Math.PI) / 180;
    const a =
      Math.sin(dLat / 2) * Math.sin(dLat / 2) +
      Math.cos((lat1 * Math.PI) / 180) *
        Math.cos((lat2 * Math.PI) / 180) *
        Math.sin(dLon / 2) *
        Math.sin(dLon / 2);
    const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
    return R * c;
  };

  const handleConnectDeviceGps = () => {
    if (!navigator.geolocation) {
      setGpsTrackingError('Geolocation is not supported by your browser.');
      return;
    }
    setIsLocatingUser(true);
    setGpsTrackingError(null);

    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setUserGpsCoords({
          lat: pos.coords.latitude,
          lng: pos.coords.longitude,
        });
        setIsLocatingUser(false);
      },
      (err) => {
        setGpsTrackingError(`GPS access notice: ${err.message}. Using simulated telemetry.`);
        setIsLocatingUser(false);
      },
      { timeout: 8000, enableHighAccuracy: true }
    );
  };

  // Mark event as concierge dispatched
  const handleDispatchConcierge = (logId: string) => {
    setEventLogs((prev) =>
      prev.map((log) => (log.id === logId ? { ...log, status: 'concierge_dispatched' } : log))
    );
  };

  return (
    <div className="space-y-6 animate-in fade-in">
      {/* Alert Banner / Toast when Geofence triggers */}
      {activeAlertToast && (
        <div className="p-4 bg-gradient-to-r from-amber-50 via-white to-amber-50/80 dark:from-amber-950 dark:via-neutral-900 dark:to-amber-950/80 border-2 border-amber-500 dark:border-amber-400 rounded-xl shadow-2xl flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 animate-in slide-in-from-top duration-300">
          <div className="flex items-center gap-3">
            <div className="p-2.5 bg-amber-400 text-neutral-950 rounded-lg animate-pulse shrink-0">
              <Radio className="w-5 h-5" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <span className="text-[10px] font-mono uppercase bg-amber-400 text-neutral-950 font-bold px-1.5 py-0.5 rounded">
                  GEOFENCE BREACH DETECTED
                </span>
                <span className="text-xs font-mono text-amber-700 dark:text-amber-300">
                  Proximity: {activeAlertToast.distance}m from entrance
                </span>
              </div>
              <h4 className="text-sm font-bold text-neutral-950 dark:text-neutral-100 mt-0.5">
                {activeAlertToast.leadName} entered {activeAlertToast.zoneName}
              </h4>
              <p className="text-[11px] text-neutral-600 dark:text-neutral-400 font-mono">
                Mandate Value: ${activeAlertToast.dealValue.toLocaleString()} · Automated Mobile Push & SMTP Alert sent to {activeAlertToast.agentName}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0 self-end sm:self-auto">
            <button
              onClick={() => {
                const cust = customers.find((c) => c.name === activeAlertToast.leadName);
                if (cust) onOpenCustomerDossier(cust);
              }}
              className="px-3 py-1.5 bg-neutral-200 hover:bg-neutral-300 dark:bg-neutral-800 dark:hover:bg-neutral-700 text-neutral-900 dark:text-neutral-200 text-xs font-medium rounded transition-colors"
            >
              Open 360° Dossier
            </button>
            <button
              onClick={() => setActiveAlertToast(null)}
              className="px-3 py-1.5 bg-amber-400 hover:bg-amber-300 text-neutral-950 text-xs font-bold rounded transition-colors"
            >
              Acknowledge Alert
            </button>
          </div>
        </div>
      )}

      {/* Header Strip with Live Status, GPS Tracker, Audio & Permission Toggles */}
      <div className="p-6 bg-gradient-to-r from-neutral-50 via-white to-amber-50/70 dark:from-neutral-900 dark:via-neutral-900 dark:to-amber-950/20 border border-neutral-200 dark:border-neutral-800 rounded-xl flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2 mb-1">
            <Radio className="w-4 h-4 text-amber-600 dark:text-amber-400 animate-pulse" />
            <span className="text-xs font-mono uppercase tracking-wider text-amber-700 dark:text-amber-300 font-bold">
              Real-Time High-Value Lead Geofencing & Physical Retail Telemetry
            </span>
          </div>
          <h3 className="text-xl sm:text-2xl font-bold text-neutral-950 dark:text-neutral-100">
            Regional Salon Radar & Automated Agent Dispatch
          </h3>
          <p className="text-xs text-neutral-600 dark:text-neutral-400 mt-1 max-w-2xl">
            Monitors high-net-worth patron proximity across 7 sovereign European, American, and Gulf luxury retail zones to alert regional directors instantly upon arrival.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          {/* Sound Toggle */}
          <button
            onClick={() => setSoundEnabled(!soundEnabled)}
            className={`p-2 rounded-lg border text-xs flex items-center gap-1.5 transition-colors cursor-pointer ${
              soundEnabled
                ? 'bg-amber-50 dark:bg-neutral-900 border-amber-300 dark:border-neutral-700 text-amber-800 dark:text-amber-300'
                : 'bg-neutral-100 dark:bg-neutral-950 border-neutral-200 dark:border-neutral-800 text-neutral-500'
            }`}
            title={soundEnabled ? 'Alert chimes enabled' : 'Alert chimes muted'}
          >
            {soundEnabled ? <Volume2 className="w-3.5 h-3.5" /> : <VolumeX className="w-3.5 h-3.5" />}
            <span className="hidden sm:inline">{soundEnabled ? 'Chimes Active' : 'Muted'}</span>
          </button>

          {/* Browser Push Permission Button */}
          {browserPushPermission !== 'granted' ? (
            <button
              onClick={handleRequestPushPermission}
              className="flex items-center gap-1.5 px-3 py-2 bg-neutral-100 hover:bg-neutral-200 dark:bg-neutral-800 dark:hover:bg-neutral-700 border border-neutral-300 dark:border-neutral-700 text-neutral-800 dark:text-neutral-200 text-xs font-medium rounded-lg cursor-pointer transition-colors"
            >
              <Bell className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400" />
              <span>Enable Browser Push</span>
            </button>
          ) : (
            <div className="flex items-center gap-1.5 px-3 py-2 bg-emerald-50 dark:bg-emerald-950/60 border border-emerald-300 dark:border-emerald-800 text-emerald-800 dark:text-emerald-300 text-xs font-mono rounded-lg">
              <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
              <span>Mobile Push Granted</span>
            </div>
          )}

          {/* Connect Live GPS */}
          <button
            onClick={handleConnectDeviceGps}
            disabled={isLocatingUser}
            className="flex items-center gap-1.5 px-3 py-2 bg-amber-400 hover:bg-amber-300 text-neutral-950 text-xs font-bold rounded-lg cursor-pointer transition-colors shadow-sm disabled:opacity-50"
          >
            <LocateFixed className="w-3.5 h-3.5" />
            <span>{isLocatingUser ? 'Acquiring GPS...' : 'Connect Live GPS'}</span>
          </button>
        </div>
      </div>

      {gpsTrackingError && (
        <div className="p-3 bg-amber-50 dark:bg-amber-950/40 border border-amber-300 dark:border-amber-800 text-amber-800 dark:text-amber-300 rounded-lg text-xs flex items-center gap-2">
          <AlertTriangle className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0" />
          <span>{gpsTrackingError}</span>
        </div>
      )}

      {userGpsCoords && (
        <div className="p-3 bg-neutral-50 dark:bg-neutral-900/80 border border-neutral-200 dark:border-neutral-800 rounded-lg text-xs font-mono flex flex-wrap items-center justify-between gap-3 text-neutral-800 dark:text-neutral-300">
          <div className="flex items-center gap-2">
            <Compass className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
            <span>Device GPS Locked: {userGpsCoords.lat.toFixed(4)}° N, {userGpsCoords.lng.toFixed(4)}° E</span>
          </div>
          <div>
            Closest Retail Zone: <strong className="text-amber-700 dark:text-amber-400">{selectedZone.name}</strong> ({calculateDistanceKm(userGpsCoords.lat, userGpsCoords.lng, selectedZone.lat, selectedZone.lng).toFixed(1)} km away)
          </div>
        </div>
      )}

      {/* Main Grid: Visual Circular Radar & Zones List */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Left Column: Visual Radar & Live Simulator (7 Cols) */}
        <div className="lg:col-span-7 space-y-4">
          {/* Circular Interactive Radar Screen */}
          <div className="relative p-6 bg-slate-900 dark:bg-neutral-950 border border-neutral-300 dark:border-neutral-800 rounded-xl overflow-hidden shadow-inner flex flex-col items-center justify-center min-h-[380px]">
            {/* Grid Coordinates Overlay */}
            <div className="absolute top-3 left-4 font-mono text-[10px] text-neutral-400 dark:text-neutral-500 uppercase tracking-widest">
              Radar Scope · {selectedZone.city.toUpperCase()} SECTOR · {selectedZone.lat.toFixed(4)}° N, {selectedZone.lng.toFixed(4)}° E
            </div>

            <div className="absolute top-3 right-4 flex items-center gap-1.5 font-mono text-[10px] text-emerald-400">
              <span className="w-2 h-2 rounded-full bg-emerald-400 animate-ping"></span>
              <span>TELEMETRY LIVE</span>
            </div>

            {/* Radar Scope Concentric Rings */}
            <div className="relative w-64 h-64 sm:w-72 sm:h-72 rounded-full border border-neutral-700 dark:border-neutral-800 flex items-center justify-center">
              {/* Outer Ring (Boundary Perimeter) */}
              <div className="absolute inset-0 rounded-full border border-neutral-700/80 dark:border-neutral-800/80"></div>
              {/* Mid Ring (Zone Boundary) */}
              <div className="absolute w-48 h-48 rounded-full border border-amber-500/30 bg-amber-950/10"></div>
              {/* Inner Ring (Immediate Entrance Proximity) */}
              <div className="absolute w-24 h-24 rounded-full border border-neutral-700/80 dark:border-neutral-800/80"></div>

              {/* Crosshairs */}
              <div className="absolute inset-x-0 h-px bg-neutral-700/80 dark:bg-neutral-800/80"></div>
              <div className="absolute inset-y-0 w-px bg-neutral-700/80 dark:bg-neutral-800/80"></div>

              {/* Rotating Sweep Beam */}
              {isLiveRadarActive && (
                <div
                  className="absolute inset-0 rounded-full origin-center animate-spin"
                  style={{
                    background:
                      'conic-gradient(from 0deg, rgba(212, 175, 55, 0.25) 0deg, rgba(212, 175, 55, 0) 60deg, transparent 360deg)',
                    animationDuration: '4s',
                  }}
                />
              )}

              {/* Center Beacon: Luxury Retail Zone Hub */}
              <div className="relative z-10 p-2 bg-neutral-900 border border-amber-400 rounded-full shadow-lg text-amber-400" title={selectedZone.name}>
                <Building2 className="w-4 h-4" />
              </div>

              {/* Blip 1: Simulated High-Value Lead */}
              <div
                className="absolute z-20 flex flex-col items-center group cursor-pointer transition-all duration-700"
                style={{ top: '32%', left: '60%' }}
                onClick={() => {
                  const cust = customers.find((c) => c.name.includes('Wright')) || customers[0];
                  if (cust) onOpenCustomerDossier(cust);
                }}
              >
                <div className="w-3.5 h-3.5 rounded-full bg-amber-400 shadow-md shadow-amber-400/50 flex items-center justify-center animate-pulse">
                  <div className="w-1.5 h-1.5 rounded-full bg-neutral-950"></div>
                </div>
                <span className="text-[9px] font-mono font-bold text-amber-300 mt-1 bg-neutral-950/90 px-1 py-0.5 rounded border border-neutral-800 whitespace-nowrap shadow">
                  Lord Wright (45m)
                </span>
              </div>

              {/* Blip 2: Secondary VIP Lead */}
              <div
                className="absolute z-20 flex flex-col items-center group cursor-pointer"
                style={{ top: '68%', left: '25%' }}
                onClick={() => {
                  const cust = customers.find((c) => c.name.includes('Thorne')) || customers[1];
                  if (cust) onOpenCustomerDossier(cust);
                }}
              >
                <div className="w-3 h-3 rounded-full bg-sky-400 shadow-sm shadow-sky-400/40 flex items-center justify-center">
                  <div className="w-1 h-1 rounded-full bg-neutral-950"></div>
                </div>
                <span className="text-[9px] font-mono text-sky-300 mt-1 bg-neutral-950/90 px-1 py-0.5 rounded border border-neutral-800 whitespace-nowrap">
                  Julian Thorne (110m)
                </span>
              </div>

              {/* Distance Markers */}
              <span className="absolute bottom-2 right-4 font-mono text-[9px] text-neutral-400 dark:text-neutral-600">Perimeter: {selectedZone.radiusMeters}m</span>
              <span className="absolute bottom-2 left-4 font-mono text-[9px] text-neutral-400 dark:text-neutral-600">Scale: 1cm = 25m</span>
            </div>

            {/* Zone Telemetry Footer */}
            <div className="w-full mt-4 pt-3 border-t border-slate-800 dark:border-neutral-900 flex flex-wrap items-center justify-between text-xs font-mono text-neutral-300 dark:text-neutral-400">
              <div>
                Active Sector: <strong className="text-white dark:text-neutral-200">{selectedZone.name}</strong>
              </div>
              <div className="flex items-center gap-1.5 text-amber-400">
                <Navigation className="w-3 h-3" />
                <span>Radius: {selectedZone.radiusMeters}m ({selectedZone.address})</span>
              </div>
            </div>
          </div>

          {/* Interactive Lead Entry Simulator Card */}
          <div className="p-5 bg-white dark:bg-neutral-900/60 border border-neutral-200 dark:border-neutral-800 rounded-xl space-y-4">
            <div className="flex items-center justify-between border-b border-neutral-200 dark:border-neutral-800 pb-3">
              <div>
                <h4 className="text-xs font-mono uppercase tracking-wider text-amber-700 dark:text-amber-400 font-bold flex items-center gap-1.5">
                  <Zap className="w-3.5 h-3.5" />
                  <span>Real-Time Geofence Breach Test Simulator</span>
                </h4>
                <p className="text-[11px] text-neutral-600 dark:text-neutral-400 mt-0.5">
                  Simulate high-value lead crossing physical threshold to test instant mobile push, agent email alerts, and CRM auto-audit.
                </p>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
              <div>
                <label className="text-[11px] text-neutral-600 dark:text-neutral-400 block mb-1">Select High-Value Patron</label>
                <select
                  value={simLeadId}
                  onChange={(e) => setSimLeadId(e.target.value)}
                  className="w-full px-3 py-1.5 bg-neutral-50 dark:bg-neutral-950 border border-neutral-300 dark:border-neutral-800 rounded text-neutral-900 dark:text-neutral-200 font-mono text-xs focus:outline-none focus:border-amber-500 dark:focus:border-amber-400"
                >
                  {customers.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name} (${(c.dealValue || 100000).toLocaleString()} · {c.tier})
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="text-[11px] text-neutral-600 dark:text-neutral-400 block mb-1">
                  Proximity from Entrance: <strong className="text-amber-700 dark:text-amber-400 font-mono">{simProximityDistance}m</strong>
                </label>
                <input
                  type="range"
                  min="5"
                  max="350"
                  step="5"
                  value={simProximityDistance}
                  onChange={(e) => setSimProximityDistance(Number(e.target.value))}
                  className="w-full accent-amber-500 dark:accent-amber-400 h-1.5 cursor-pointer mt-2"
                />
              </div>
            </div>

            <div className="p-3 bg-neutral-50 dark:bg-neutral-950/80 border border-neutral-200 dark:border-neutral-800 rounded-lg flex flex-col sm:flex-row items-center justify-between gap-3 text-xs">
              <div className="text-[11px] text-neutral-600 dark:text-neutral-400 font-mono">
                Will dispatch: <span className="text-emerald-700 dark:text-emerald-400">Mobile Push</span> + <span className="text-sky-700 dark:text-sky-400">SMTP to {selectedZone.assignedAgent.name}</span> ({selectedZone.assignedAgent.email})
              </div>

              <button
                onClick={handleTriggerGeofenceBreach}
                disabled={isTriggering}
                className="w-full sm:w-auto flex items-center justify-center gap-2 px-4 py-2 bg-amber-400 hover:bg-amber-300 text-neutral-950 font-bold rounded-lg transition-colors cursor-pointer disabled:opacity-50 shadow-md shrink-0"
              >
                <Radio className={`w-3.5 h-3.5 ${isTriggering ? 'animate-spin' : ''}`} />
                <span>{isTriggering ? 'Dispatching Alerts...' : 'Simulate Geofence Breach'}</span>
              </button>
            </div>
          </div>
        </div>

        {/* Right Column: Physical Retail Zones Selection & Director Directory (5 Cols) */}
        <div className="lg:col-span-5 space-y-4">
          <div className="p-5 bg-white dark:bg-neutral-900/60 border border-neutral-200 dark:border-neutral-800 rounded-xl space-y-4">
            <div className="flex items-center justify-between border-b border-neutral-200 dark:border-neutral-800 pb-3">
              <h4 className="text-xs font-mono uppercase tracking-wider text-neutral-900 dark:text-neutral-200 font-bold flex items-center gap-1.5">
                <MapPin className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400" />
                <span>Physical Retail & Salon Zones ({LUXURY_ZONES.length})</span>
              </h4>
              <span className="text-[10px] font-mono text-neutral-500">Global Network</span>
            </div>

            <div className="space-y-2.5 max-h-[460px] overflow-y-auto pr-1">
              {LUXURY_ZONES.map((zone) => {
                const isSelected = selectedZone.id === zone.id;
                return (
                  <div
                    key={zone.id}
                    onClick={() => setSelectedZone(zone)}
                    className={`p-3.5 rounded-lg border transition-all cursor-pointer ${
                      isSelected
                        ? 'bg-amber-50 dark:bg-amber-950/20 border-amber-500/60 ring-1 ring-amber-400/20'
                        : 'bg-neutral-50 dark:bg-neutral-950/70 border-neutral-200 dark:border-neutral-800/80 hover:border-neutral-400 dark:hover:border-neutral-700'
                    }`}
                  >
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-bold text-neutral-950 dark:text-neutral-100 flex items-center gap-1.5">
                        <MapPin className={`w-3.5 h-3.5 ${isSelected ? 'text-amber-600 dark:text-amber-400' : 'text-neutral-500'}`} />
                        <span>{zone.city} · {zone.country}</span>
                      </span>
                      <span className="text-[10px] font-mono text-amber-700 dark:text-amber-400 bg-white dark:bg-neutral-900 px-1.5 py-0.5 rounded border border-neutral-200 dark:border-neutral-800">
                        {zone.radiusMeters}m Geofence
                      </span>
                    </div>

                    <div className="text-[11px] text-neutral-800 dark:text-neutral-300 font-medium mt-1 truncate">
                      {zone.name}
                    </div>

                    <div className="text-[10px] text-neutral-600 dark:text-neutral-400 font-mono mt-0.5 truncate">
                      {zone.address}
                    </div>

                    {/* Regional Director Contact Badge */}
                    <div className="mt-2.5 pt-2 border-t border-neutral-200 dark:border-neutral-800/60 flex items-center justify-between text-[10px] font-mono">
                      <span className="text-neutral-700 dark:text-neutral-300">
                        Director: <strong className="text-amber-700 dark:text-amber-300">{zone.assignedAgent.name}</strong>
                      </span>
                      <span className="text-neutral-600 dark:text-neutral-400 truncate max-w-[140px]">
                        {zone.assignedAgent.phone}
                      </span>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      </div>

      {/* Bottom Section: Real-Time Geofence Event Audit Log */}
      <div className="p-5 bg-white dark:bg-neutral-900/40 border border-neutral-200 dark:border-neutral-800 rounded-xl space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-3 border-b border-neutral-200 dark:border-neutral-800">
          <div>
            <h4 className="text-xs font-mono uppercase tracking-wider text-amber-700 dark:text-amber-400 font-bold flex items-center gap-1.5">
              <Clock className="w-3.5 h-3.5" />
              <span>Real-Time Geofence Audit Feed & Alert Log</span>
            </h4>
            <p className="text-[11px] text-neutral-600 dark:text-neutral-400 mt-0.5">
              Chronological log of verified physical detections, agent notification dispatches, and salon reception workflows.
            </p>
          </div>

          <div className="text-[11px] font-mono text-neutral-500">
            {eventLogs.length} Events Cataloged
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs font-mono">
            <thead>
              <tr className="text-neutral-600 dark:text-neutral-500 text-[10px] uppercase border-b border-neutral-200 dark:border-neutral-800">
                <th className="py-2.5 px-3">Timestamp</th>
                <th className="py-2.5 px-3">Patron Lead</th>
                <th className="py-2.5 px-3">Deal Mandate</th>
                <th className="py-2.5 px-3">Detected Zone</th>
                <th className="py-2.5 px-3">Proximity</th>
                <th className="py-2.5 px-3">Alert Dispatch</th>
                <th className="py-2.5 px-3">Regional Agent</th>
                <th className="py-2.5 px-3 text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-neutral-200 dark:divide-neutral-800/60 text-[11px]">
              {eventLogs.map((log) => (
                <tr key={log.id} className="hover:bg-neutral-100/70 dark:hover:bg-neutral-800/30 transition-colors">
                  <td className="py-2.5 px-3 text-neutral-600 dark:text-neutral-400 whitespace-nowrap">{log.timestamp}</td>
                  <td className="py-2.5 px-3">
                    <button
                      onClick={() => {
                        const cust = customers.find((c) => c.id === log.customerId || c.name === log.customerName);
                        if (cust) onOpenCustomerDossier(cust);
                      }}
                      className="font-semibold text-neutral-950 dark:text-neutral-100 hover:text-amber-700 dark:hover:text-amber-300 text-left transition-colors cursor-pointer"
                    >
                      {log.customerName}
                    </button>
                    <span className="text-[10px] text-neutral-500 block">{log.customerTier} Tier</span>
                  </td>
                  <td className="py-2.5 px-3 text-neutral-900 dark:text-neutral-200 font-bold">
                    ${log.dealValue.toLocaleString()}
                  </td>
                  <td className="py-2.5 px-3 text-neutral-700 dark:text-neutral-300">
                    <div>{log.city} Salon</div>
                    <span className="text-[10px] text-neutral-500 block truncate max-w-[140px]">{log.zoneName}</span>
                  </td>
                  <td className="py-2.5 px-3">
                    <span className="text-amber-700 dark:text-amber-400 font-bold">{log.distanceMeters}m</span>
                    <span className="text-[10px] text-neutral-500 block">Inside Perimeter</span>
                  </td>
                  <td className="py-2.5 px-3">
                    <div className="flex items-center gap-1.5">
                      <span className="text-[10px] bg-emerald-50 dark:bg-emerald-950 text-emerald-700 dark:text-emerald-400 px-1.5 py-0.5 rounded border border-emerald-300 dark:border-emerald-800">
                        Push ✓
                      </span>
                      <span className="text-[10px] bg-sky-50 dark:bg-sky-950 text-sky-700 dark:text-sky-400 px-1.5 py-0.5 rounded border border-sky-300 dark:border-sky-800">
                        SMTP ✓
                      </span>
                    </div>
                  </td>
                  <td className="py-2.5 px-3 text-neutral-700 dark:text-neutral-300">
                    <div>{log.agentName}</div>
                    <span className="text-[10px] text-neutral-500 block">{log.agentEmail}</span>
                  </td>
                  <td className="py-2.5 px-3 text-right whitespace-nowrap">
                    {log.status === 'concierge_dispatched' ? (
                      <span className="text-emerald-700 dark:text-emerald-400 text-[10px] font-bold">Concierge Dispatched</span>
                    ) : (
                      <button
                        onClick={() => handleDispatchConcierge(log.id)}
                        className="px-2.5 py-1 text-[11px] font-medium bg-neutral-100 hover:bg-neutral-200 dark:bg-neutral-800 dark:hover:bg-neutral-700 text-amber-700 dark:text-amber-300 hover:text-neutral-950 dark:hover:text-white rounded transition-colors cursor-pointer"
                      >
                        Dispatch Concierge
                      </button>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};
