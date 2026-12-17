import React, { useCallback, useEffect, useState } from 'react';
import {
  CalendarClock,
  ClipboardList,
  FileLock2,
  Plus,
  RefreshCw,
  ShieldAlert,
  UserCheck,
} from 'lucide-react';
import { authorizedFetch } from '../../utils/apiClient';
import { ModuleServiceId } from '../moduleRegistry';

type HcTabId = 'patients' | 'scheduling_queue' | 'intake_referrals' | 'records_breakglass';

interface HealthcareMicroserviceModuleProps {
  tenantId?: string;
  enabledSubmodules?: string[];
  onNavigateModule?: (targetModuleId: ModuleServiceId) => void;
}

export const HealthcareMicroserviceModule: React.FC<HealthcareMicroserviceModuleProps> = ({
  enabledSubmodules,
}) => {
  const [data, setData] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [activeTab, setActiveTab] = useState<HcTabId>('patients');

  // Patient registration
  const [patName, setPatName] = useState('');
  const [patDob, setPatDob] = useState('1991-06-15');
  const [patPhone, setPatPhone] = useState('');

  // Intake questionnaire
  const [intakePatientId, setIntakePatientId] = useState('');
  const [intakeReason, setIntakeReason] = useState('');

  // Break-glass form
  const [bgReason, setBgReason] = useState('');
  const [bgCategory, setBgCategory] = useState('acute_care_emergency');

  const isSubEnabled = (subId: string) =>
    !enabledSubmodules || enabledSubmodules.length === 0 || enabledSubmodules.includes(subId);

  const notify = (msg: string) => {
    setNotice(msg);
    setTimeout(() => setNotice(null), 5000);
  };

  const loadOverview = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await authorizedFetch('/api/services/healthcare/overview');
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || 'Unable to load Healthcare workspace.');
      setData(json);
      if (!intakePatientId && json.patients?.length > 0) setIntakePatientId(json.patients[0].id);
    } catch (err: any) {
      setError(err?.message || 'Unable to reach Healthcare microservice.');
    } finally {
      setLoading(false);
    }
  }, [intakePatientId]);

  useEffect(() => {
    void loadOverview();
  }, [loadOverview]);

  const handleRegisterPatient = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!patName.trim() || !patDob.trim() || !patPhone.trim()) return;
    const res = await authorizedFetch('/api/services/healthcare/patients', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ fullName: patName, dateOfBirth: patDob, phone: patPhone }),
    });
    const json = await res.json();
    if (!res.ok) return setError(json.error || 'Patient registration failed.');
    setPatName('');
    setPatPhone('');
    notify(
      json.duplicateReviewRequired
        ? `Registered ${json.patient.fullName} (${json.patient.mrn}) — flagged potential duplicate for human HIM review.`
        : `Registered patient ${json.patient.fullName} (${json.patient.mrn}).`
    );
    void loadOverview();
  };

  const handleResolveDuplicate = async (dupId: string, action: 'merge' | 'dismiss') => {
    const res = await authorizedFetch(`/api/services/healthcare/patients/duplicates/${dupId}/resolve`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ action }),
    });
    if (res.ok) {
      notify(`Duplicate candidate resolved (${action}).`);
      void loadOverview();
    }
  };

  const handleQueueAction = async (apptId: string, action: string) => {
    const res = await authorizedFetch(`/api/services/healthcare/queue/appointments/${apptId}/transition`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ action }),
    });
    const json = await res.json();
    if (!res.ok) return setError(json.error || 'Queue update failed.');
    notify(`Appointment updated (${action} -> status: ${json.appointment.queueStatus}).`);
    void loadOverview();
  };

  const handleSubmitIntake = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!intakePatientId || !intakeReason.trim()) return;
    const res = await authorizedFetch('/api/services/healthcare/referrals/intake', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        patientId: intakePatientId,
        chiefAdministrativeReason: intakeReason,
        hasActiveReferral: false,
      }),
    });
    const json = await res.json();
    if (!res.ok) return setError(json.error || 'Intake submission failed.');
    setIntakeReason('');
    notify(`Intake recorded -> rule-based triage priority "${json.worklistTask.ruleSuggestedPriority}" awaiting clinician sign-off.`);
    void loadOverview();
  };

  const handleClinicianSignoff = async (taskId: string, finalPriority: string) => {
    const res = await authorizedFetch(`/api/services/healthcare/referrals/worklist/${taskId}/clinician-signoff`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ finalPriority, clinicianNote: 'Reviewed & approved by attending clinician.' }),
    });
    if (res.ok) {
      notify(`Clinician oversight sign-off recorded (priority: ${finalPriority}).`);
      void loadOverview();
    }
  };

  const handleBreakGlass = async (docId: string) => {
    const res = await authorizedFetch(`/api/services/healthcare/records/documents/${docId}/break-glass`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        emergencyCategory: bgCategory,
        justificationReason: bgReason || 'Acute care emergency continuity review required at bedside',
      }),
    });
    const json = await res.json();
    if (!res.ok) return setError(json.error || 'Break-glass request rejected by emergency policy.');
    setBgReason('');
    notify(`Break-glass access logged (${json.audit.id}) — expires at ${json.audit.expiresAt} & queued for retrospective compliance review.`);
    void loadOverview();
  };

  const handleReviewBreakGlass = async (auditId: string, decision: 'verified_appropriate' | 'escalated_audit') => {
    const res = await authorizedFetch(`/api/services/healthcare/records/break-glass/${auditId}/review`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ decision }),
    });
    if (res.ok) {
      notify(`Retrospective compliance review recorded: ${decision}.`);
      void loadOverview();
    }
  };

  const handleBillingHandoff = async (patientId: string) => {
    const res = await authorizedFetch('/api/services/healthcare/records/billing-handoff', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ patientId, estimatedAmountINR: 2500, procedureCodes: ['CPT-99213'] }),
    });
    const json = await res.json();
    if (!res.ok) return setError(json.error || 'Billing handoff failed.');
    notify(`Dispatched encounter billing handoff ${json.claim.claimReference} to Billing.`);
    void loadOverview();
  };

  if (loading && !data) {
    return <div className="p-6 text-sm text-slate-600 dark:text-slate-300">Loading Healthcare Care Coordination Workspace...</div>;
  }

  const summary = data?.summary;
  const patients: any[] = data?.patients || [];

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-200 dark:border-slate-800 pb-4">
        <div>
          <h2 className="text-xl font-semibold text-slate-900 dark:text-white tracking-tight">
            Healthcare Administration, Scheduling & Care Coordination
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
            Patient registration & human duplicate review · Provider queues & waitlists · Rule-based triage with clinician oversight · Provenance, FHIR/HL7 & Break-Glass audit
          </p>
        </div>
        <button
          type="button"
          onClick={() => void loadOverview()}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-200 whitespace-nowrap shrink-0"
        >
          <RefreshCw className="w-3.5 h-3.5" /> Refresh
        </button>
      </div>

      {error && (
        <div className="p-3 rounded-lg border border-red-300 dark:border-red-800 bg-red-50 dark:bg-red-950/40 text-xs text-red-700 dark:text-red-300 flex items-center justify-between">
          <span>{error}</span>
          <button type="button" onClick={() => setError(null)} className="underline ml-3">Dismiss</button>
        </div>
      )}
      {notice && (
        <div className="p-3 rounded-lg border border-emerald-300 dark:border-emerald-800 bg-emerald-50 dark:bg-emerald-950/40 text-xs text-emerald-800 dark:text-emerald-200">
          {notice}
        </div>
      )}

      {/* KPI Strip */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
        {[
          { label: 'Active Patients', value: summary?.activePatients ?? 0 },
          { label: 'Duplicate Review', value: summary?.pendingDuplicateReviews ?? 0 },
          { label: 'Waiting in Queue', value: summary?.waitingInQueue ?? 0 },
          { label: 'Clinic Utilization', value: `${summary?.serviceUtilizationPercent ?? 0}%` },
          { label: 'Clinician Sign-off', value: summary?.awaitingClinicianSignoff ?? 0 },
          { label: 'Break-Glass Audits', value: summary?.pendingBreakGlassReviews ?? 0 },
        ].map((kpi) => (
          <div key={kpi.label} className="p-3.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900">
            <div className="text-xs text-slate-500 dark:text-slate-400">{kpi.label}</div>
            <div className="text-xl font-semibold font-mono tabular-nums text-slate-900 dark:text-white mt-1">
              {kpi.value}
            </div>
          </div>
        ))}
      </div>

      {/* Submodule Tabs */}
      <div className="flex flex-wrap items-center gap-1 p-1 rounded-lg bg-slate-100 dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
        {[
          { id: 'patients' as const, sub: 'healthcare.patients', label: 'Patients, Consent & Duplicates', icon: UserCheck },
          { id: 'scheduling_queue' as const, sub: 'healthcare.scheduling_queue', label: 'Schedules, Check-In & Queue', icon: CalendarClock },
          { id: 'intake_referrals' as const, sub: 'healthcare.intake_referrals', label: 'Intake, Triage & Referrals', icon: ClipboardList },
          { id: 'records_breakglass' as const, sub: 'healthcare.records_breakglass', label: 'Provenance, Break-Glass & Billing', icon: FileLock2 },
        ].map((tab) => {
          const Icon = tab.icon;
          const enabled = isSubEnabled(tab.sub);
          return (
            <button
              key={tab.id}
              type="button"
              disabled={!enabled}
              onClick={() => setActiveTab(tab.id)}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                activeTab === tab.id
                  ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-white shadow-sm'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
              } ${!enabled ? 'opacity-40 cursor-not-allowed' : ''}`}
            >
              <Icon className="w-3.5 h-3.5" /> {tab.label}
            </button>
          );
        })}
      </div>

      {/* TAB 1: Patient Registration, Identity Matching (Human Review), Consents & Representatives */}
      {activeTab === 'patients' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
          <form
            onSubmit={handleRegisterPatient}
            className="lg:col-span-4 p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 space-y-2.5 h-fit"
          >
            <div className="text-sm font-semibold text-slate-900 dark:text-white">
              Register Patient (With Duplicate Match Check)
            </div>
            <input
              value={patName}
              onChange={(e) => setPatName(e.target.value)}
              placeholder="Patient full name"
              className="w-full px-3 py-1.5 text-xs rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-white"
              required
            />
            <input
              type="date"
              value={patDob}
              onChange={(e) => setPatDob(e.target.value)}
              className="w-full px-3 py-1.5 text-xs font-mono rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-white"
              required
            />
            <input
              value={patPhone}
              onChange={(e) => setPatPhone(e.target.value)}
              placeholder="Phone number (+91-...)"
              className="w-full px-3 py-1.5 text-xs font-mono rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-white"
              required
            />
            <button
              type="submit"
              className="inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-medium rounded-lg bg-slate-900 dark:bg-white text-white dark:text-slate-900"
            >
              <Plus className="w-3.5 h-3.5" /> Register Patient
            </button>
          </form>

          <div className="lg:col-span-8 space-y-4">
            {(data?.duplicateCandidates || []).length > 0 && (
              <div className="rounded-xl border border-amber-300 dark:border-amber-800 bg-amber-50/60 dark:bg-amber-950/30 p-4 space-y-2 text-xs">
                <div className="font-semibold text-amber-900 dark:text-amber-200">
                  Uncertain Duplicate Candidates — Human HIM Review Required
                </div>
                {(data?.duplicateCandidates || []).map((dup: any) => (
                  <div key={dup.id} className="flex flex-wrap items-center justify-between gap-2 pt-1.5 border-t border-amber-200 dark:border-amber-900">
                    <div>
                      <span className="font-mono font-semibold">{dup.matchScorePercent}% match</span> · {(dup.matchedSignals || []).join(', ')} · status:{dup.status}
                    </div>
                    {dup.status === 'pending_human_review' && (
                      <div className="flex gap-1.5">
                        <button
                          type="button"
                          onClick={() => void handleResolveDuplicate(dup.id, 'merge')}
                          className="px-2.5 py-1 rounded bg-slate-900 dark:bg-white text-white dark:text-slate-900 font-medium"
                        >
                          Confirm Merge
                        </button>
                        <button
                          type="button"
                          onClick={() => void handleResolveDuplicate(dup.id, 'dismiss')}
                          className="px-2.5 py-1 rounded border border-slate-300 dark:border-slate-700"
                        >
                          Distinct Individuals
                        </button>
                      </div>
                    )}
                  </div>
                ))}
              </div>
            )}

            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 divide-y divide-slate-200 dark:divide-slate-800 text-xs">
              <div className="px-4 py-3 text-sm font-semibold text-slate-900 dark:text-white">
                Patient Registry, Consents & Representatives ({patients.length})
              </div>
              {patients.map((p) => (
                <div key={p.id} className="p-4 space-y-1">
                  <div className="flex items-center justify-between">
                    <span className="text-sm font-semibold text-slate-900 dark:text-white">
                      {p.fullName} <span className="font-mono text-xs text-slate-500">({p.mrn})</span>
                    </span>
                    <span className="font-mono text-slate-500">{p.status} · DOB {p.dateOfBirth}</span>
                  </div>
                  <div className="text-slate-500">
                    Pref: {p.contactPreferences?.preferredChannel} · Insurer: {p.insurerName || 'Self-Pay'} ({p.insurancePolicyRef || 'N/A'})
                  </div>
                  <div className="text-slate-600 dark:text-slate-300">
                    Consents: {(p.consents || []).map((c: any) => `${c.scope}:${c.granted ? 'yes' : 'no'}`).join(' · ')}
                  </div>
                  {p.representatives?.length > 0 && (
                    <div className="text-slate-500">
                      Representative: {p.representatives.map((r: any) => `${r.fullName} (${r.relationship}, ${r.authorityScope})`).join('; ')}
                    </div>
                  )}
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* TAB 2: Provider Schedules, Clinic Capacity, Check-In, Queue & Waitlist */}
      {activeTab === 'scheduling_queue' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
          <div className="lg:col-span-5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 divide-y divide-slate-200 dark:divide-slate-800 text-xs">
            <div className="px-4 py-3 text-sm font-semibold text-slate-900 dark:text-white">
              Provider Schedules & Clinic Capacity
            </div>
            {(data?.providers || []).map((pr: any) => (
              <div key={pr.id} className="p-3.5 flex items-center justify-between">
                <div>
                  <div className="font-semibold text-slate-900 dark:text-white">{pr.fullName}</div>
                  <div className="text-slate-500">{pr.specialty} · {pr.clinicName} ({pr.roomCode})</div>
                </div>
                <div className="font-mono tabular-nums text-right text-slate-700 dark:text-slate-200">
                  {pr.bookedSlotsToday}/{pr.dailyCapacitySlots} slots
                </div>
              </div>
            ))}
          </div>

          <div className="lg:col-span-7 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 divide-y divide-slate-200 dark:divide-slate-800 text-xs">
            <div className="px-4 py-3 text-sm font-semibold text-slate-900 dark:text-white">
              Live Queue, Check-In, Reminders & No-Show Monitoring ({data?.appointments?.length || 0})
            </div>
            {(data?.appointments || []).map((a: any) => (
              <div key={a.id} className="p-3.5 flex flex-wrap items-center justify-between gap-2">
                <div>
                  <div className="font-semibold text-slate-900 dark:text-white">
                    {a.serviceType} {a.queueToken ? `· Token ${a.queueToken}` : ''}
                  </div>
                  <div className="text-slate-500 font-mono">
                    status:{a.queueStatus} · reminders:{a.reminderSentCount} · {a.clinicName}
                  </div>
                </div>
                <div className="flex flex-wrap gap-1.5">
                  <button
                    type="button"
                    onClick={() => void handleQueueAction(a.id, 'remind')}
                    className="px-2 py-1 rounded border border-slate-300 dark:border-slate-700"
                  >
                    Remind
                  </button>
                  <button
                    type="button"
                    onClick={() => void handleQueueAction(a.id, 'check_in')}
                    className="px-2 py-1 rounded border border-slate-300 dark:border-slate-700"
                  >
                    Check-In
                  </button>
                  <button
                    type="button"
                    onClick={() => void handleQueueAction(a.id, 'in_room')}
                    className="px-2 py-1 rounded bg-slate-900 dark:bg-white text-white dark:text-slate-900 font-medium"
                  >
                    Call to Room
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* TAB 3: Intake Questionnaires, Rule-Based Triage Worklist (Clinician Oversight) & Referrals */}
      {activeTab === 'intake_referrals' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
          <form
            onSubmit={handleSubmitIntake}
            className="lg:col-span-4 p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 space-y-2.5 h-fit"
          >
            <div className="text-sm font-semibold text-slate-900 dark:text-white">
              Patient Intake Questionnaire
            </div>
            <select
              value={intakePatientId}
              onChange={(e) => setIntakePatientId(e.target.value)}
              className="w-full px-3 py-1.5 text-xs rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-white"
            >
              {patients.map((p) => (
                <option key={p.id} value={p.id}>{p.fullName} ({p.mrn})</option>
              ))}
            </select>
            <textarea
              value={intakeReason}
              onChange={(e) => setIntakeReason(e.target.value)}
              rows={3}
              placeholder="Administrative visit reason / triage intake notes (e.g. abnormal lab follow-up or acute chest pain)"
              className="w-full px-3 py-1.5 text-xs rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-white"
              required
            />
            <button
              type="submit"
              className="px-3.5 py-1.5 text-xs font-medium rounded-lg bg-slate-900 dark:bg-white text-white dark:text-slate-900"
            >
              Submit Intake & Evaluate Triage Rules
            </button>
          </form>

          <div className="lg:col-span-8 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 divide-y divide-slate-200 dark:divide-slate-800 text-xs">
            <div className="px-4 py-3 text-sm font-semibold text-slate-900 dark:text-white">
              Care Coordination Worklist — Rule-Based Triage & Mandatory Clinician Oversight ({data?.worklist?.length || 0})
            </div>
            {(data?.worklist || []).map((w: any) => (
              <div key={w.id} className="p-4 space-y-2">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="font-semibold text-slate-900 dark:text-white">{w.title}</span>
                  <span className="font-mono text-slate-600 dark:text-slate-300">
                    priority:{w.finalPriority} · {w.clinicianOversightStatus}
                  </span>
                </div>
                <div className="text-slate-500">{w.ruleExplanation}</div>
                {w.clinicianOversightStatus === 'awaiting_clinician_signoff' && (
                  <div className="flex gap-2">
                    <button
                      type="button"
                      onClick={() => void handleClinicianSignoff(w.id, w.ruleSuggestedPriority)}
                      className="px-2.5 py-1 rounded bg-slate-900 dark:bg-white text-white dark:text-slate-900 font-medium"
                    >
                      Clinician Sign-Off ({w.ruleSuggestedPriority})
                    </button>
                    <button
                      type="button"
                      onClick={() => void handleClinicianSignoff(w.id, 'urgent')}
                      className="px-2.5 py-1 rounded border border-amber-400 dark:border-amber-700 text-amber-800 dark:text-amber-200"
                    >
                      Override to Urgent
                    </button>
                  </div>
                )}
              </div>
            ))}
          </div>
        </div>
      )}

      {/* TAB 4: Clinical Document Provenance & Versioning, Break-Glass + Retrospective Review, Interop & Billing Handoff */}
      {activeTab === 'records_breakglass' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
          <div className="lg:col-span-7 space-y-4">
            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 divide-y divide-slate-200 dark:divide-slate-800 text-xs">
              <div className="px-4 py-3 text-sm font-semibold text-slate-900 dark:text-white">
                Governed Clinical Documents (Provenance, Versioning & Break-Glass Gate)
              </div>
              {(data?.documents || []).map((doc: any) => (
                <div key={doc.id} className="p-4 space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="font-semibold text-slate-900 dark:text-white">
                      {doc.title} (v{doc.currentVersion})
                    </span>
                    <span className="font-mono text-slate-500">{doc.restrictedSensitivity}</span>
                  </div>
                  <div className="text-slate-500 font-mono text-[11px]">
                    Origin: {doc.provenance?.originSystem} ({doc.provenance?.interopStandard}) · Digest: {doc.versions?.[doc.versions.length - 1]?.sha256Digest?.slice(0, 20)}...
                  </div>
                  {doc.restrictedSensitivity === 'restricted_sensitive' && (
                    <div className="pt-2 border-t border-slate-200 dark:border-slate-800 space-y-2">
                      <div className="flex flex-wrap gap-2">
                        <select
                          value={bgCategory}
                          onChange={(e) => setBgCategory(e.target.value)}
                          className="px-2 py-1 text-xs rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
                        >
                          <option value="acute_care_emergency">Acute Care Emergency</option>
                          <option value="patient_safety_override">Patient Safety Override</option>
                          <option value="unconscious_patient_intake">Unconscious Patient Intake</option>
                        </select>
                        <input
                          value={bgReason}
                          onChange={(e) => setBgReason(e.target.value)}
                          placeholder="Emergency justification reason (min 15 chars)"
                          className="flex-1 min-w-[200px] px-2.5 py-1 text-xs rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
                        />
                        <button
                          type="button"
                          onClick={() => void handleBreakGlass(doc.id)}
                          className="inline-flex items-center gap-1 px-2.5 py-1 rounded bg-red-700 text-white font-medium whitespace-nowrap"
                        >
                          <ShieldAlert className="w-3.5 h-3.5" /> Invoke Break-Glass
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              ))}
            </div>

            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 divide-y divide-slate-200 dark:divide-slate-800 text-xs">
              <div className="px-4 py-3 text-sm font-semibold text-slate-900 dark:text-white">
                Break-Glass Audit Log & Retrospective Compliance Review ({data?.breakGlassAudits?.length || 0})
              </div>
              {(data?.breakGlassAudits || []).length === 0 ? (
                <div className="p-4 text-slate-500">No emergency break-glass invocations recorded.</div>
              ) : (
                (data?.breakGlassAudits || []).map((bg: any) => (
                  <div key={bg.id} className="p-3.5 space-y-1.5">
                    <div className="flex items-center justify-between">
                      <span className="font-mono font-semibold text-slate-900 dark:text-white">{bg.emergencyCategory}</span>
                      <span className="font-mono text-slate-500">{bg.retrospectiveReviewStatus}</span>
                    </div>
                    <div className="text-slate-600 dark:text-slate-300">Reason: {bg.justificationReason}</div>
                    {bg.retrospectiveReviewStatus === 'pending_compliance_review' && (
                      <div className="flex gap-2">
                        <button
                          type="button"
                          onClick={() => void handleReviewBreakGlass(bg.id, 'verified_appropriate')}
                          className="px-2.5 py-1 rounded bg-slate-900 dark:bg-white text-white dark:text-slate-900 font-medium"
                        >
                          Verify Appropriate
                        </button>
                        <button
                          type="button"
                          onClick={() => void handleReviewBreakGlass(bg.id, 'escalated_audit')}
                          className="px-2.5 py-1 rounded border border-red-300 dark:border-red-800 text-red-700 dark:text-red-300"
                        >
                          Escalate Audit
                        </button>
                      </div>
                    )}
                  </div>
                ))
              )}
            </div>
          </div>

          <div className="lg:col-span-5 space-y-4">
            <div className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 space-y-2 text-xs">
              <div className="text-sm font-semibold text-slate-900 dark:text-white">
                FHIR / HL7 Interoperability & Terminology Crosswalk
              </div>
              {(data?.interopAdapters || []).map((ad: any) => (
                <div key={ad.id} className="font-mono text-slate-600 dark:text-slate-300">
                  [{ad.standard}] {ad.name} · {ad.status}
                </div>
              ))}
              <div className="pt-2 border-t border-slate-200 dark:border-slate-800 space-y-1">
                {(data?.terminologyMappings || []).map((tm: any) => (
                  <div key={tm.id} className="font-mono text-slate-600 dark:text-slate-300">
                    {tm.sourceCode} → {tm.targetStandard}:{tm.targetCode} ({tm.displayLabel})
                  </div>
                ))}
              </div>
            </div>

            <div className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 space-y-2.5 text-xs">
              <div className="flex items-center justify-between">
                <div className="text-sm font-semibold text-slate-900 dark:text-white">
                  Billing Handoff & Insurance Claims ({data?.billingClaims?.length || 0})
                </div>
                {patients[0] && (
                  <button
                    type="button"
                    onClick={() => void handleBillingHandoff(patients[0].id)}
                    className="px-2.5 py-1 rounded bg-slate-900 dark:bg-white text-white dark:text-slate-900 font-medium whitespace-nowrap"
                  >
                    Dispatch Encounter Bill
                  </button>
                )}
              </div>
              {(data?.billingClaims || []).map((cl: any) => (
                <div key={cl.id} className="flex items-center justify-between py-1 border-b border-slate-100 dark:border-slate-800 last:border-b-0 font-mono">
                  <span>{cl.claimReference} ({cl.insurerName})</span>
                  <span>₹{Number(cl.estimatedAmountINR).toLocaleString()} · {cl.status}</span>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
