import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  AlertTriangle,
  Award,
  Briefcase,
  CalendarClock,
  CheckCircle2,
  Download,
  FileSpreadsheet,
  Plus,
  RefreshCw,
  ShieldCheck,
  TrendingUp,
  Users,
} from 'lucide-react';
import { authorizedFetch } from '../../utils/apiClient';
import { HrmsPayrollModule } from '../../components/HrmsPayrollModule';
import {
  HrHcmModuleShimmerSkeleton,
  WorkspaceHydrationBar,
} from '../../components/WorkspaceHydrationSkeleton';
import {
  fetchHrHcmOverviewCached,
  hydrateHrHcmClientCache,
  invalidateHrHcmClientCache,
  readHrHcmClientCache,
} from './hrHcmClientCache';

type HrTabId =
  | 'people_org'
  | 'attendance_leave'
  | 'performance_comp'
  | 'workforce_ess'
  | 'legacy_hrms';

interface HrHcmMicroserviceModuleProps {
  tenantId?: string;
  accentColor?: string;
  industryPackId?: string;
  enabledSubmodules?: string[];
  onOpenStaffVCards?: () => void;
}

export const HrHcmMicroserviceModule: React.FC<HrHcmMicroserviceModuleProps> = ({
  tenantId = 'default-workspace',
  accentColor = '#FF6B1A',
  industryPackId,
  enabledSubmodules,
  onOpenStaffVCards,
}) => {
  const initialCached = readHrHcmClientCache(tenantId);
  const [data, setData] = useState<any>(() => initialCached?.entry.data ?? null);
  const hasDataRef = useRef<boolean>(Boolean(initialCached?.entry.data));
  const [loading, setLoading] = useState<boolean>(() => !initialCached);
  const [revalidating, setRevalidating] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [activeTab, setActiveTab] = useState<HrTabId>('people_org');
  const [busy, setBusy] = useState(false);

  // People & Org forms
  const [empName, setEmpName] = useState('');
  const [empEmail, setEmpEmail] = useState('');
  const [empTitle, setEmpTitle] = useState('');
  const [empDeptId, setEmpDeptId] = useState('dept-eng');
  const [empReqId, setEmpReqId] = useState('REQ-2026-109');
  const [empSalary, setEmpSalary] = useState(1600000);
  const [posTitle, setPosTitle] = useState('');
  const [posDeptId, setPosDeptId] = useState('dept-ops');

  // Attendance, Shift & Leave forms
  const [attEmpId, setAttEmpId] = useState('emp-ops-1');
  const [attClockIn, setAttClockIn] = useState('10:35');
  const [attClockOut, setAttClockOut] = useState('21:30');
  const [attHours, setAttHours] = useState(10.9);
  const [shiftEmpId, setShiftEmpId] = useState('emp-ops-1');
  const [shiftType, setShiftType] = useState<'day' | 'evening' | 'night' | 'weekend'>('night');
  const [shiftRestHours, setShiftRestHours] = useState(9);
  const [leaveEmpId, setLeaveEmpId] = useState('emp-eng-1');
  const [leaveDays, setLeaveDays] = useState(2);
  const [leaveReason, setLeaveReason] = useState('');
  const [holidayName, setHolidayName] = useState('');
  const [holidayDate, setHolidayDate] = useState('2026-11-30');

  // Performance, Skills & Comp forms
  const [skillEmpId, setSkillEmpId] = useState('emp-ops-1');
  const [skillName, setSkillName] = useState('');
  const [skillLevel, setSkillLevel] = useState(4);
  const [trainEmpId, setTrainEmpId] = useState('emp-ops-1');
  const [trainTitle, setTrainTitle] = useState('');
  const [compEmpId, setCompEmpId] = useState('emp-ops-lead');
  const [compProposed, setCompProposed] = useState(2500000);
  const [compReason, setCompReason] = useState('');

  // Workforce Planning & Self-Service forms
  const [scenName, setScenName] = useState('Q2 Capacity & Attrition Plan');
  const [scenHires, setScenHires] = useState(5);
  const [scenAttrition, setScenAttrition] = useState(14);
  const [scenBackfillDays, setScenBackfillDays] = useState(42);
  const [essEmpId, setEssEmpId] = useState('emp-ops-1');
  const [essType, setEssType] = useState('employment_letter');
  const [essSummary, setEssSummary] = useState('');

  const isSubEnabled = (subId: string) =>
    !enabledSubmodules || enabledSubmodules.length === 0 || enabledSubmodules.includes(subId);

  const showNotice = (msg: string) => {
    setNotice(msg);
    setTimeout(() => setNotice((prev) => (prev === msg ? null : prev)), 5000);
  };

  const loadOverview = useCallback(
    async (options?: { forceRefresh?: boolean }) => {
      const forceRefresh = Boolean(options?.forceRefresh);
      let cached: { entry: { data: any; etag?: string; fetchedAt: number }; isFresh: boolean } | null =
        !forceRefresh ? readHrHcmClientCache(tenantId) : null;

      // If cold in L1 LRU/sessionStorage, immediately hydrate from persistent IndexedDB before network fetch
      if (!forceRefresh && !cached) {
        const idbHit = await hydrateHrHcmClientCache(tenantId);
        if (idbHit) {
          cached = idbHit;
        }
      }

      if (cached) {
        hasDataRef.current = true;
        setData(cached.entry.data);
        setLoading(false);
        setError(null);
        if (cached.isFresh) {
          return;
        }
        setRevalidating(true);
      } else {
        if (!hasDataRef.current) {
          setLoading(true);
        }
        setRevalidating(true);
        setError(null);
      }

      try {
        const result = await fetchHrHcmOverviewCached(tenantId, {
          forceRefresh,
          skipFreshShortcut: Boolean(cached && !cached.isFresh),
        });
        hasDataRef.current = true;
        setData(result.data);
        setError(null);
      } catch (err: any) {
        if (!cached && !hasDataRef.current) {
          setError(err?.message || 'Unable to reach HR/HCM service.');
        }
      } finally {
        setLoading(false);
        setRevalidating(false);
      }
    },
    [tenantId]
  );

  useEffect(() => {
    const cached = readHrHcmClientCache(tenantId);
    if (cached) {
      hasDataRef.current = true;
      setData(cached.entry.data);
      setLoading(false);
    } else {
      hasDataRef.current = false;
      setData(null);
      setLoading(true);
    }
    void loadOverview();
  }, [loadOverview, tenantId]);

  const mutate = async (url: string, method: string, body?: unknown, successMsg?: string) => {
    setBusy(true);
    try {
      const res = await authorizedFetch(url, {
        method,
        headers: { 'Content-Type': 'application/json' },
        body: body !== undefined ? JSON.stringify(body) : undefined,
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || 'HR/HCM operation failed.');
      if (successMsg) showNotice(successMsg);
      invalidateHrHcmClientCache(tenantId);
      await loadOverview({ forceRefresh: true });
      return json;
    } catch (err: any) {
      showNotice(err?.message || 'Operation failed.');
      return null;
    } finally {
      setBusy(false);
    }
  };

  const tabs: Array<{ id: HrTabId; label: string; sub?: string; icon: React.ComponentType<{ className?: string }> }> = [
    { id: 'people_org', label: 'People, Org & Positions', sub: 'hrms.roster', icon: Users },
    { id: 'attendance_leave', label: 'Attendance, Shifts & Leave', sub: 'hrms.attendance', icon: CalendarClock },
    { id: 'performance_comp', label: 'Performance, Skills & Comp', sub: 'hrms.performance_skills', icon: Award },
    { id: 'workforce_ess', label: 'Workforce Plan, Export & ESS', sub: 'hrms.performance_skills', icon: TrendingUp },
    { id: 'legacy_hrms', label: 'Classic HRMS, Payroll & Biometrics', icon: Briefcase },
  ];

  const visibleTabs = tabs.filter((t) => !t.sub || isSubEnabled(t.sub));

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-wrap items-start justify-between gap-4 border-b border-slate-200 dark:border-slate-800 pb-4">
        <div className="space-y-1">
          <div className="text-xs text-slate-500 dark:text-slate-400">
            Module 11 · HR / HCM Workforce Lifecycle · {tenantId}
          </div>
          <h2 className="text-xl font-semibold text-slate-900 dark:text-slate-100">
            Human Resources &amp; Workforce Lifecycle Hub
          </h2>
          <p className="text-xs text-slate-600 dark:text-slate-400 max-w-3xl">
            Centralized employee master, org hierarchy, position management, attendance anomalies, shift fairness, leave reconciliation, calibration, auditable compensation approvals, workforce planning, payroll export, and preserved classic HRMS payroll &amp; biometric security.
          </p>
        </div>
        <button
          type="button"
          disabled={loading || revalidating}
          onClick={() => void loadOverview({ forceRefresh: true })}
          className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900 text-xs font-semibold cursor-pointer whitespace-nowrap shrink-0 disabled:opacity-50"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${loading || revalidating ? 'animate-spin' : ''}`} />
          Refresh
        </button>
      </div>

      {/* Non-blocking background sync progress bar during stale-while-revalidate refresh */}
      <WorkspaceHydrationBar
        active={revalidating && Boolean(data)}
        accentColor={accentColor}
        label="Refreshing HR and workforce data"
      />

      {/* KPI Strip */}
      {data?.kpis && (
        <div
          aria-busy={revalidating}
          className={`grid grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-3 rounded-xl ${
            revalidating ? 'workspace-shimmer-surface' : ''
          }`}
        >
          <div className="p-3.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900">
            <div className="text-[11px] text-slate-500 dark:text-slate-400">Active Headcount</div>
            <div className="text-xl font-semibold font-mono tabular-nums text-slate-900 dark:text-slate-100 mt-1">
              {data.kpis.activeHeadcount}
            </div>
            <div className="text-[11px] text-slate-500">{data.departments.length} departments</div>
          </div>
          <div className="p-3.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900">
            <div className="text-[11px] text-slate-500 dark:text-slate-400">Open Vacancies</div>
            <div className="text-xl font-semibold font-mono tabular-nums text-slate-900 dark:text-slate-100 mt-1">
              {data.kpis.vacantPositions}
            </div>
            <div className="text-[11px] text-slate-500">{data.positions.length} total positions</div>
          </div>
          <div className="p-3.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900">
            <div className="text-[11px] text-slate-500 dark:text-slate-400">Attendance Anomalies</div>
            <div className="text-xl font-semibold font-mono tabular-nums text-amber-700 dark:text-amber-400 mt-1">
              {data.kpis.attendanceAnomalies}
            </div>
            <div className="text-[11px] text-slate-500">{data.kpis.shiftRestViolations} rest violations</div>
          </div>
          <div className="p-3.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900">
            <div className="text-[11px] text-slate-500 dark:text-slate-400">Pending Leaves</div>
            <div className="text-xl font-semibold font-mono tabular-nums text-slate-900 dark:text-slate-100 mt-1">
              {data.kpis.pendingLeaves}
            </div>
            <div className="text-[11px] text-slate-500">{data.holidays.length} holidays</div>
          </div>
          <div className="p-3.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900">
            <div className="text-[11px] text-slate-500 dark:text-slate-400">Comp Approvals</div>
            <div className="text-xl font-semibold font-mono tabular-nums text-slate-900 dark:text-slate-100 mt-1">
              {data.kpis.pendingCompApprovals}
            </div>
            <div className="text-[11px] text-slate-500">Auditable trail</div>
          </div>
          <div className="p-3.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900">
            <div className="text-[11px] text-slate-500 dark:text-slate-400">Compliance Alerts</div>
            <div className="text-xl font-semibold font-mono tabular-nums text-rose-700 dark:text-rose-400 mt-1">
              {data.kpis.complianceAlertCount}
            </div>
            <div className="text-[11px] text-slate-500">Docs · Policy · Coverage</div>
          </div>
        </div>
      )}

      {notice && (
        <div className="px-4 py-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 text-xs text-slate-800 dark:text-slate-200">
          {notice}
        </div>
      )}

      {error && (
        <div className="p-4 rounded-xl border border-rose-300 dark:border-rose-800 bg-rose-50 dark:bg-rose-950/30 text-xs text-rose-800 dark:text-rose-200">
          {error}
        </div>
      )}

      {/* Navigation Bar */}
      <div className="flex flex-wrap items-center gap-1 p-1 rounded-lg bg-slate-100 dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
        {visibleTabs.map((tab) => {
          const Icon = tab.icon;
          const active = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => setActiveTab(tab.id)}
              className={`inline-flex items-center gap-1.5 px-3 py-2 rounded-md text-xs font-medium transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                active
                  ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 shadow-sm'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
              }`}
            >
              <Icon className="w-3.5 h-3.5" />
              <span>{tab.label}</span>
            </button>
          );
        })}
      </div>

      {/* Tab 5: Preserved Classic HRMS, Payroll & Biometric Security */}
      {activeTab === 'legacy_hrms' && (
        <HrmsPayrollModule
          accentColor={accentColor}
          tenantId={tenantId}
          industryPackId={industryPackId}
          serviceMode="hrms"
          enabledSubmodules={enabledSubmodules}
          onOpenStaffVCards={onOpenStaffVCards}
        />
      )}

      {/* Non-blocking tab-aware shimmer skeleton during cold initial hydration before IndexedDB/network resolves */}
      {activeTab !== 'legacy_hrms' && loading && !data && (
        <HrHcmModuleShimmerSkeleton
          activeTab={activeTab}
          testId="hr-hcm-hydration-skeleton"
        />
      )}

      {/* Tab 1: People, Org Chart, Positions, Recruitment Handoff & Compliance Alerts */}
      {activeTab === 'people_org' && data && (
        <div
          aria-busy={revalidating}
          className={`space-y-6 rounded-xl ${revalidating ? 'workspace-shimmer-surface' : ''}`}
        >
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
            {/* Employee Master & Lifecycle */}
            <section className="lg:col-span-2 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4">
              <div className="flex items-center justify-between gap-2">
                <div>
                  <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                    Employee Master, Offer/Onboarding &amp; Policy Acknowledgements ({data.employees.length})
                  </h3>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    Lifecycle status, manager reporting hierarchy, recruitment references, and policy sign-offs.
                  </p>
                </div>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs border-collapse">
                  <thead>
                    <tr className="border-b border-slate-200 dark:border-slate-800 text-slate-500 dark:text-slate-400">
                      <th className="py-2 pr-3 font-medium">Employee</th>
                      <th className="py-2 pr-3 font-medium">Role &amp; Reporting</th>
                      <th className="py-2 pr-3 font-medium">Status</th>
                      <th className="py-2 pr-3 font-medium text-right">Base Salary</th>
                      <th className="py-2 font-medium text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                    {data.employees.map((emp: any) => {
                      const pendingPolicy = emp.policyAcknowledgements?.find((p: any) => p.status !== 'acknowledged');
                      const node = data.orgTree.find((n: any) => n.employeeId === emp.id);
                      return (
                        <tr key={emp.id} className="hover:bg-slate-50 dark:hover:bg-slate-800/40">
                          <td className="py-2.5 pr-3">
                            <div className="font-semibold text-slate-900 dark:text-slate-100">
                              {emp.fullName}
                            </div>
                            <div className="text-[11px] text-slate-500 font-mono">
                              {emp.employeeCode} · {emp.location}
                            </div>
                            {emp.recruitmentRef && (
                              <div className="text-[11px] text-emerald-700 dark:text-emerald-400">
                                {emp.recruitmentRef.requisitionId} · Onboarding {emp.recruitmentRef.onboardingProgressPercent}%
                              </div>
                            )}
                          </td>
                          <td className="py-2.5 pr-3 text-slate-700 dark:text-slate-300">
                            <div>{emp.title}</div>
                            <div className="text-[11px] text-slate-500">
                              {node?.department} · Reports to {node?.managerName} ({node?.directReportCount} direct)
                            </div>
                          </td>
                          <td className="py-2.5 pr-3">
                            <select
                              value={emp.employmentStatus}
                              disabled={busy}
                              onChange={(e) =>
                                void mutate(
                                  `/api/services/hr-hcm/employees/${emp.id}/status`,
                                  'PATCH',
                                  { employmentStatus: e.target.value },
                                  `Updated ${emp.fullName} status to ${e.target.value}.`
                                )
                              }
                              className="px-2 py-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs"
                            >
                              <option value="offer_accepted">offer_accepted</option>
                              <option value="onboarding">onboarding</option>
                              <option value="probation">probation</option>
                              <option value="active">active</option>
                              <option value="on_leave">on_leave</option>
                              <option value="notice_period">notice_period</option>
                              <option value="offboarded">offboarded</option>
                            </select>
                          </td>
                          <td className="py-2.5 pr-3 text-right font-mono tabular-nums text-slate-900 dark:text-slate-100">
                            ₹{Number(emp.baseSalaryINR).toLocaleString('en-IN')}
                          </td>
                          <td className="py-2.5 text-right">
                            {pendingPolicy ? (
                              <button
                                type="button"
                                disabled={busy}
                                onClick={() =>
                                  void mutate(
                                    `/api/services/hr-hcm/employees/${emp.id}/status`,
                                    'PATCH',
                                    { acknowledgePolicyId: pendingPolicy.policyId },
                                    `Recorded policy acknowledgement for ${emp.fullName}.`
                                  )
                                }
                                className="text-xs font-semibold text-[#FF6B1A] hover:underline cursor-pointer whitespace-nowrap"
                              >
                                Acknowledge Policy
                              </button>
                            ) : (
                              <span className="text-[11px] text-emerald-700 dark:text-emerald-400">Policies Signed</span>
                            )}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>

              {/* Add Employee / Recruitment Handoff Form */}
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  void mutate(
                    '/api/services/hr-hcm/employees',
                    'POST',
                    {
                      fullName: empName,
                      email: empEmail,
                      title: empTitle || 'Product Engineer',
                      departmentId: empDeptId,
                      requisitionId: empReqId,
                      baseSalaryINR: empSalary,
                    },
                    `Onboarded employee ${empName} from recruitment handoff ${empReqId}.`
                  ).then((ok) => {
                    if (ok) {
                      setEmpName('');
                      setEmpEmail('');
                      setEmpTitle('');
                    }
                  });
                }}
                className="pt-4 border-t border-slate-200 dark:border-slate-800 grid grid-cols-1 sm:grid-cols-3 lg:grid-cols-6 gap-2 text-xs"
              >
                <input
                  type="text"
                  required
                  placeholder="Full name"
                  value={empName}
                  onChange={(e) => setEmpName(e.target.value)}
                  className="px-2.5 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
                />
                <input
                  type="email"
                  required
                  placeholder="Work email"
                  value={empEmail}
                  onChange={(e) => setEmpEmail(e.target.value)}
                  className="px-2.5 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
                />
                <input
                  type="text"
                  placeholder="Position title"
                  value={empTitle}
                  onChange={(e) => setEmpTitle(e.target.value)}
                  className="px-2.5 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
                />
                <select
                  value={empDeptId}
                  onChange={(e) => setEmpDeptId(e.target.value)}
                  className="px-2.5 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
                >
                  {data.departments.map((d: any) => (
                    <option key={d.id} value={d.id}>{d.name}</option>
                  ))}
                </select>
                <input
                  type="text"
                  placeholder="Recruiting Req ID"
                  value={empReqId}
                  onChange={(e) => setEmpReqId(e.target.value)}
                  className="px-2.5 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono"
                />
                <button
                  type="submit"
                  disabled={busy}
                  className="inline-flex items-center justify-center gap-1 px-3 py-1.5 rounded-lg bg-[#FF6B1A] text-white font-semibold cursor-pointer whitespace-nowrap"
                >
                  <Plus className="w-3.5 h-3.5" /> Add Hire
                </button>
              </form>
            </section>

            {/* Alerts & Open Positions */}
            <section className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4 text-xs">
              <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100 flex items-center gap-1.5">
                <AlertTriangle className="w-4 h-4 text-amber-600" />
                <span>Document Expiry, Policy &amp; Coverage Alerts</span>
              </h3>
              <div className="space-y-2.5">
                {data.alerts.workforceCoverageAlerts.map((a: any) => (
                  <div key={a.departmentId} className="pb-2 border-b border-slate-100 dark:border-slate-800">
                    <div className="font-semibold text-rose-700 dark:text-rose-400">
                      Coverage Alert · {a.departmentName}
                    </div>
                    <div className="text-slate-600 dark:text-slate-400">{a.message}</div>
                  </div>
                ))}
                {data.alerts.documentExpiryAlerts.map((d: any, i: number) => (
                  <div key={i} className="pb-2 border-b border-slate-100 dark:border-slate-800">
                    <div className="font-semibold text-amber-700 dark:text-amber-400">
                      Doc {d.severity === 'expired' ? 'Expired' : 'Expiring'} · {d.employeeName}
                    </div>
                    <div className="text-slate-600 dark:text-slate-400">
                      {d.documentTitle} · <span className="font-mono tabular-nums">{d.daysRemaining}d</span> ({d.expiresAt})
                    </div>
                  </div>
                ))}
                {data.alerts.policyComplianceAlerts.map((p: any, i: number) => (
                  <div key={i} className="pb-2 border-b border-slate-100 dark:border-slate-800">
                    <div className="font-semibold text-slate-900 dark:text-slate-100">
                      Policy {p.status} · {p.employeeName}
                    </div>
                    <div className="text-slate-600 dark:text-slate-400">
                      {p.policyTitle} ({p.version}) · Due <span className="font-mono tabular-nums">{p.dueDate}</span>
                    </div>
                  </div>
                ))}
              </div>

              <div className="pt-2 border-t border-slate-200 dark:border-slate-800 space-y-2">
                <div className="font-semibold text-slate-800 dark:text-slate-200">
                  Positions ({data.positions.length})
                </div>
                {data.positions.slice(0, 4).map((p: any) => (
                  <div key={p.id} className="flex items-center justify-between text-[11px]">
                    <span className="text-slate-700 dark:text-slate-300">
                      <span className="font-mono">{p.code}</span> · {p.title}
                    </span>
                    <span className={p.status === 'vacant' ? 'text-amber-700 dark:text-amber-400 font-medium' : 'text-emerald-700 dark:text-emerald-400'}>
                      {p.status}
                    </span>
                  </div>
                ))}
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    if (!posTitle.trim()) return;
                    void mutate(
                      '/api/services/hr-hcm/positions',
                      'POST',
                      { title: posTitle, departmentId: posDeptId },
                      `Opened new position "${posTitle}".`
                    ).then((ok) => ok && setPosTitle(''));
                  }}
                  className="flex gap-1.5 pt-1"
                >
                  <input
                    type="text"
                    placeholder="New position title"
                    value={posTitle}
                    onChange={(e) => setPosTitle(e.target.value)}
                    className="flex-1 px-2.5 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
                  />
                  <button
                    type="submit"
                    disabled={busy}
                    className="px-3 py-1.5 rounded-lg bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900 font-semibold cursor-pointer whitespace-nowrap"
                  >
                    Open
                  </button>
                </form>
              </div>
            </section>
          </div>
        </div>
      )}

      {/* Tab 2: Attendance Anomalies, Shift Fairness/Rest, Overtime Thresholds, Leave Reconciliation & Holidays */}
      {activeTab === 'attendance_leave' && data && (
        <div
          aria-busy={revalidating}
          className={`grid grid-cols-1 lg:grid-cols-2 gap-6 text-xs rounded-xl ${
            revalidating ? 'workspace-shimmer-surface' : ''
          }`}
        >
          <section className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4">
            <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
              Attendance Anomaly Checks &amp; Overtime Threshold Monitor
            </h3>
            <div className="divide-y divide-slate-100 dark:divide-slate-800">
              {data.attendance.slice(0, 6).map((a: any) => {
                const emp = data.employees.find((e: any) => e.id === a.employeeId);
                return (
                  <div key={a.id} className="py-2 flex items-center justify-between gap-3">
                    <div>
                      <div className="font-semibold text-slate-900 dark:text-slate-100">
                        {emp?.fullName || a.employeeId} · <span className="font-mono tabular-nums">{a.date}</span>
                      </div>
                      <div className="text-slate-500 font-mono tabular-nums">
                        {a.clockIn}–{a.clockOut || 'OPEN'} · {a.workedHours}h (OT {a.overtimeHours}h) · {a.source}
                      </div>
                    </div>
                    <span className={a.anomalies.length > 0 ? 'text-rose-700 dark:text-rose-400 font-medium' : 'text-emerald-700 dark:text-emerald-400'}>
                      {a.anomalies.length > 0 ? a.anomalies.join(', ') : 'Clean'}
                    </span>
                  </div>
                );
              })}
            </div>
            <form
              onSubmit={(e) => {
                e.preventDefault();
                void mutate(
                  '/api/services/hr-hcm/attendance',
                  'POST',
                  { employeeId: attEmpId, clockIn: attClockIn, clockOut: attClockOut, workedHours: attHours, source: 'web' },
                  'Logged attendance and executed anomaly scan.'
                );
              }}
              className="grid grid-cols-2 sm:grid-cols-5 gap-2 pt-3 border-t border-slate-200 dark:border-slate-800"
            >
              <select value={attEmpId} onChange={(e) => setAttEmpId(e.target.value)} className="px-2 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950">
                {data.employees.map((e: any) => <option key={e.id} value={e.id}>{e.fullName}</option>)}
              </select>
              <input type="time" value={attClockIn} onChange={(e) => setAttClockIn(e.target.value)} className="px-2 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" />
              <input type="time" value={attClockOut} onChange={(e) => setAttClockOut(e.target.value)} className="px-2 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" />
              <input type="number" step="0.5" value={attHours} onChange={(e) => setAttHours(Number(e.target.value))} className="px-2 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono tabular-nums" />
              <button type="submit" disabled={busy} className="px-3 py-1.5 rounded-lg bg-[#FF6B1A] text-white font-semibold cursor-pointer whitespace-nowrap">
                Log Punch
              </button>
            </form>

            {/* Shift Fairness & Rest Constraints */}
            <div className="pt-4 border-t border-slate-200 dark:border-slate-800 space-y-2">
              <div className="font-semibold text-slate-900 dark:text-slate-100">
                Shift Fairness &amp; 11h Rest Constraint Checker ({data.shiftAnalysis.violations.length} violations)
              </div>
              {data.shiftAnalysis.violations.map((v: any) => (
                <div key={v.shiftId} className="text-rose-700 dark:text-rose-400">
                  {v.date} · {v.reason}
                </div>
              ))}
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  void mutate(
                    '/api/services/hr-hcm/shifts',
                    'POST',
                    { employeeId: shiftEmpId, shiftType, restHoursBeforeShift: shiftRestHours },
                    'Scheduled shift and checked fairness/rest compliance.'
                  );
                }}
                className="flex flex-wrap gap-2 pt-1"
              >
                <select value={shiftEmpId} onChange={(e) => setShiftEmpId(e.target.value)} className="px-2 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950">
                  {data.employees.map((e: any) => <option key={e.id} value={e.id}>{e.fullName}</option>)}
                </select>
                <select value={shiftType} onChange={(e) => setShiftType(e.target.value as any)} className="px-2 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950">
                  <option value="day">Day</option>
                  <option value="evening">Evening</option>
                  <option value="night">Night</option>
                  <option value="weekend">Weekend</option>
                </select>
                <input type="number" min={0} max={24} value={shiftRestHours} onChange={(e) => setShiftRestHours(Number(e.target.value))} className="w-24 px-2 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono tabular-nums" title="Rest hours before shift" />
                <button type="submit" disabled={busy} className="px-3 py-1.5 rounded-lg bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900 font-semibold cursor-pointer whitespace-nowrap">
                  Assign Shift
                </button>
              </form>
            </div>
          </section>

          <section className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4">
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                Leave Management, Balance Reconciliation &amp; Holidays
              </h3>
              <button
                type="button"
                disabled={busy}
                onClick={() => void mutate('/api/services/hr-hcm/leaves/reconcile', 'POST', {}, 'Reconciled employee leave ledgers with approved requests.')}
                className="px-3 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 font-semibold text-slate-800 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer whitespace-nowrap"
              >
                Reconcile Balances
              </button>
            </div>
            <div className="divide-y divide-slate-100 dark:divide-slate-800">
              {data.leaves.map((l: any) => {
                const emp = data.employees.find((e: any) => e.id === l.employeeId);
                return (
                  <div key={l.id} className="py-2 flex items-center justify-between gap-3">
                    <div>
                      <div className="font-semibold text-slate-900 dark:text-slate-100">
                        {emp?.fullName || l.employeeId} · {l.leaveType} (<span className="font-mono tabular-nums">{l.days}d</span>)
                      </div>
                      <div className="text-slate-500">
                        <span className="font-mono tabular-nums">{l.startDate} → {l.endDate}</span> · {l.reason}
                      </div>
                    </div>
                    {l.status === 'pending' ? (
                      <div className="flex items-center gap-2">
                        <button type="button" disabled={busy} onClick={() => void mutate(`/api/services/hr-hcm/leaves/${l.id}/decide`, 'POST', { decision: 'approved' }, 'Approved leave request.')} className="text-emerald-700 dark:text-emerald-400 font-semibold hover:underline cursor-pointer">Approve</button>
                        <button type="button" disabled={busy} onClick={() => void mutate(`/api/services/hr-hcm/leaves/${l.id}/decide`, 'POST', { decision: 'rejected' }, 'Rejected leave request.')} className="text-rose-700 dark:text-rose-400 font-semibold hover:underline cursor-pointer">Reject</button>
                      </div>
                    ) : (
                      <span className="text-slate-600 dark:text-slate-400 font-medium">{l.status}</span>
                    )}
                  </div>
                );
              })}
            </div>
            <div className="pt-2 border-t border-slate-200 dark:border-slate-800 space-y-1">
              <div className="font-semibold text-slate-800 dark:text-slate-200">Leave Reconciliation Audit</div>
              {data.leaveReconciliation.map((r: any) => (
                <div key={r.employeeId} className="flex items-center justify-between text-[11px]">
                  <span>{r.employeeName} · Avail <span className="font-mono tabular-nums">{r.availableAnnualDays}d</span></span>
                  <span className={r.reconciled ? 'text-emerald-700 dark:text-emerald-400' : 'text-amber-700 dark:text-amber-400 font-semibold'}>
                    {r.reconciled ? 'Reconciled' : `Discrepancy ${r.discrepancyDays}d`}
                  </span>
                </div>
              ))}
            </div>
            <form
              onSubmit={(e) => {
                e.preventDefault();
                void mutate('/api/services/hr-hcm/leaves', 'POST', { employeeId: leaveEmpId, days: leaveDays, reason: leaveReason || 'Annual break' }, 'Submitted leave request.').then((ok) => ok && setLeaveReason(''));
              }}
              className="flex flex-wrap gap-2 pt-3 border-t border-slate-200 dark:border-slate-800"
            >
              <select value={leaveEmpId} onChange={(e) => setLeaveEmpId(e.target.value)} className="px-2 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950">
                {data.employees.map((e: any) => <option key={e.id} value={e.id}>{e.fullName}</option>)}
              </select>
              <input type="number" min={1} max={15} value={leaveDays} onChange={(e) => setLeaveDays(Number(e.target.value))} className="w-16 px-2 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono tabular-nums" />
              <input type="text" placeholder="Leave reason" value={leaveReason} onChange={(e) => setLeaveReason(e.target.value)} className="flex-1 px-2.5 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
              <button type="submit" disabled={busy} className="px-3 py-1.5 rounded-lg bg-[#FF6B1A] text-white font-semibold cursor-pointer whitespace-nowrap">Request Leave</button>
            </form>
            <form
              onSubmit={(e) => {
                e.preventDefault();
                if (!holidayName.trim()) return;
                void mutate('/api/services/hr-hcm/holidays', 'POST', { name: holidayName, date: holidayDate }, `Added holiday ${holidayName}.`).then((ok) => ok && setHolidayName(''));
              }}
              className="flex gap-2 pt-2"
            >
              <input type="date" value={holidayDate} onChange={(e) => setHolidayDate(e.target.value)} className="px-2 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" />
              <input type="text" placeholder="Add regional holiday..." value={holidayName} onChange={(e) => setHolidayName(e.target.value)} className="flex-1 px-2.5 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
              <button type="submit" disabled={busy} className="px-3 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 font-semibold cursor-pointer whitespace-nowrap">Add Holiday</button>
            </form>
          </section>
        </div>
      )}

      {/* Tab 3: Performance Calibration, Goals, Training, Skills Matrix, Succession & Auditable Comp Approvals */}
      {activeTab === 'performance_comp' && data && (
        <div
          aria-busy={revalidating}
          className={`grid grid-cols-1 lg:grid-cols-2 gap-6 text-xs rounded-xl ${
            revalidating ? 'workspace-shimmer-surface' : ''
          }`}
        >
          <section className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4">
            <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
              Performance Cycles, Goal Alignment &amp; Calibration
            </h3>
            {data.performanceReviews.map((rev: any) => {
              const emp = data.employees.find((e: any) => e.id === rev.employeeId);
              return (
                <div key={rev.id} className="pb-3 border-b border-slate-100 dark:border-slate-800 space-y-1.5">
                  <div className="flex items-center justify-between">
                    <span className="font-semibold text-slate-900 dark:text-slate-100">
                      {emp?.fullName || rev.employeeId} · Succession: {emp?.successionReadiness?.replace(/_/g, ' ')}
                    </span>
                    <select
                      value={rev.calibratedBand}
                      disabled={busy}
                      onChange={(e) =>
                        void mutate(`/api/services/hr-hcm/performance/reviews/${rev.id}/calibrate`, 'POST', { calibratedBand: e.target.value }, `Calibrated ${emp?.fullName} to ${e.target.value}.`)
                      }
                      className="px-2 py-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
                    >
                      <option value="exceeds">exceeds</option>
                      <option value="strong">strong</option>
                      <option value="meets">meets</option>
                      <option value="developing">developing</option>
                    </select>
                  </div>
                  {rev.goals.map((g: any) => (
                    <div key={g.id} className="text-[11px] text-slate-600 dark:text-slate-400">
                      {g.title} · Aligned: <span className="font-mono">{g.alignedCompanyOkr}</span> · <span className="font-mono tabular-nums">{g.progressPercent}%</span>
                    </div>
                  ))}
                </div>
              );
            })}

            <div className="space-y-2 pt-1">
              <div className="font-semibold text-slate-800 dark:text-slate-200">Skills Matrix &amp; Training Records</div>
              {data.trainings.slice(0, 4).map((t: any) => {
                const emp = data.employees.find((e: any) => e.id === t.employeeId);
                return (
                  <div key={t.id} className="flex items-center justify-between text-[11px]">
                    <span>{emp?.fullName} · {t.courseTitle} (<span className="font-mono tabular-nums">{t.hours}h</span>)</span>
                    <span className={t.status === 'overdue' ? 'text-rose-700 dark:text-rose-400 font-semibold' : 'text-emerald-700 dark:text-emerald-400'}>{t.status}</span>
                  </div>
                );
              })}
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  if (!skillName.trim()) return;
                  void mutate(`/api/services/hr-hcm/employees/${skillEmpId}/skills`, 'POST', { skill: skillName, proficiency: skillLevel }, `Updated skill "${skillName}".`).then((ok) => ok && setSkillName(''));
                }}
                className="flex gap-2 pt-2"
              >
                <select value={skillEmpId} onChange={(e) => setSkillEmpId(e.target.value)} className="px-2 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950">
                  {data.employees.map((e: any) => <option key={e.id} value={e.id}>{e.fullName}</option>)}
                </select>
                <input type="text" placeholder="Skill name" value={skillName} onChange={(e) => setSkillName(e.target.value)} className="flex-1 px-2.5 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
                <input type="number" min={1} max={5} value={skillLevel} onChange={(e) => setSkillLevel(Number(e.target.value))} className="w-14 px-2 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono tabular-nums" />
                <button type="submit" disabled={busy} className="px-3 py-1.5 rounded-lg bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900 font-semibold cursor-pointer whitespace-nowrap">Save Skill</button>
              </form>
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  if (!trainTitle.trim()) return;
                  void mutate('/api/services/hr-hcm/trainings', 'POST', { employeeId: trainEmpId, courseTitle: trainTitle }, `Assigned training "${trainTitle}".`).then((ok) => ok && setTrainTitle(''));
                }}
                className="flex gap-2"
              >
                <select value={trainEmpId} onChange={(e) => setTrainEmpId(e.target.value)} className="px-2 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950">
                  {data.employees.map((e: any) => <option key={e.id} value={e.id}>{e.fullName}</option>)}
                </select>
                <input type="text" placeholder="Assign training course" value={trainTitle} onChange={(e) => setTrainTitle(e.target.value)} className="flex-1 px-2.5 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
                <button type="submit" disabled={busy} className="px-3 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 font-semibold cursor-pointer whitespace-nowrap">Assign</button>
              </form>
            </div>
          </section>

          <section className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4">
            <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100 flex items-center gap-1.5">
              <ShieldCheck className="w-4 h-4 text-[#FF6B1A]" />
              <span>Auditable Compensation Approvals</span>
            </h3>
            <div className="divide-y divide-slate-100 dark:divide-slate-800">
              {data.compensationApprovals.map((c: any) => {
                const emp = data.employees.find((e: any) => e.id === c.employeeId);
                return (
                  <div key={c.id} className="py-2.5 space-y-1">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-semibold text-slate-900 dark:text-slate-100">
                        {emp?.fullName || c.employeeId} · <span className="font-mono tabular-nums">₹{Number(c.currentSalaryINR).toLocaleString('en-IN')} → ₹{Number(c.proposedSalaryINR).toLocaleString('en-IN')} (+{c.deltaPercent}%)</span>
                      </span>
                      {c.status === 'pending_finance' ? (
                        <div className="flex items-center gap-2">
                          <button type="button" disabled={busy} onClick={() => void mutate(`/api/services/hr-hcm/compensation/approvals/${c.id}/decide`, 'POST', { decision: 'approved' }, 'Approved compensation adjustment with audit record.')} className="text-emerald-700 dark:text-emerald-400 font-semibold hover:underline cursor-pointer">Approve</button>
                          <button type="button" disabled={busy} onClick={() => void mutate(`/api/services/hr-hcm/compensation/approvals/${c.id}/decide`, 'POST', { decision: 'rejected' }, 'Rejected compensation adjustment.')} className="text-rose-700 dark:text-rose-400 font-semibold hover:underline cursor-pointer">Reject</button>
                        </div>
                      ) : (
                        <span className="font-medium text-emerald-700 dark:text-emerald-400">{c.status}</span>
                      )}
                    </div>
                    <div className="text-slate-500">{c.justification} · Audit events: {c.auditTrail.length}</div>
                  </div>
                );
              })}
            </div>
            <form
              onSubmit={(e) => {
                e.preventDefault();
                void mutate('/api/services/hr-hcm/compensation/approvals', 'POST', { employeeId: compEmpId, proposedSalaryINR: compProposed, justification: compReason || 'Merit & retention adjustment' }, 'Queued auditable compensation approval.').then((ok) => ok && setCompReason(''));
              }}
              className="space-y-2 pt-3 border-t border-slate-200 dark:border-slate-800"
            >
              <div className="grid grid-cols-2 gap-2">
                <select value={compEmpId} onChange={(e) => setCompEmpId(e.target.value)} className="px-2 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950">
                  {data.employees.map((e: any) => <option key={e.id} value={e.id}>{e.fullName}</option>)}
                </select>
                <input type="number" step={50000} value={compProposed} onChange={(e) => setCompProposed(Number(e.target.value))} className="px-2.5 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono tabular-nums" />
              </div>
              <div className="flex gap-2">
                <input type="text" placeholder="Business justification" value={compReason} onChange={(e) => setCompReason(e.target.value)} className="flex-1 px-2.5 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
                <button type="submit" disabled={busy} className="px-3 py-1.5 rounded-lg bg-[#FF6B1A] text-white font-semibold cursor-pointer whitespace-nowrap">Submit Comp Change</button>
              </div>
            </form>
          </section>
        </div>
      )}

      {/* Tab 4: Workforce Planning Scenarios, Payroll Export & Employee Self-Service */}
      {activeTab === 'workforce_ess' && data && (
        <div
          aria-busy={revalidating}
          className={`grid grid-cols-1 lg:grid-cols-2 gap-6 text-xs rounded-xl ${
            revalidating ? 'workspace-shimmer-surface' : ''
          }`}
        >
          <section className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4">
            <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
              Workforce Planning, Vacancy &amp; Attrition Scenarios
            </h3>
            <div className="divide-y divide-slate-100 dark:divide-slate-800">
              {data.workforceScenarios.map((s: any) => (
                <div key={s.id} className="py-2.5 space-y-0.5">
                  <div className="font-semibold text-slate-900 dark:text-slate-100">{s.name}</div>
                  <div className="text-slate-600 dark:text-slate-400 font-mono tabular-nums">
                    Projected HC {s.projectedHeadcount} · Vacancies {s.projectedVacancies} · Annual Cost ₹{Number(s.projectedAnnualCostINR).toLocaleString('en-IN')} · Capacity Gap {s.capacityGapHoursPerMonth}h/mo
                  </div>
                </div>
              ))}
            </div>
            <form
              onSubmit={(e) => {
                e.preventDefault();
                void mutate(
                  '/api/services/hr-hcm/workforce-planning/scenarios',
                  'POST',
                  { name: scenName, plannedHires: scenHires, assumedAnnualAttritionPercent: scenAttrition, vacancyBackfillDays: scenBackfillDays },
                  'Simulated workforce headcount, attrition, and cost scenario.'
                );
              }}
              className="grid grid-cols-2 sm:grid-cols-4 gap-2 pt-3 border-t border-slate-200 dark:border-slate-800"
            >
              <input type="text" value={scenName} onChange={(e) => setScenName(e.target.value)} className="col-span-2 px-2.5 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" placeholder="Scenario name" />
              <input type="number" min={0} value={scenHires} onChange={(e) => setScenHires(Number(e.target.value))} className="px-2 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono tabular-nums" title="Planned hires" />
              <input type="number" min={0} max={50} value={scenAttrition} onChange={(e) => setScenAttrition(Number(e.target.value))} className="px-2 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono tabular-nums" title="Annual attrition %" />
              <button type="submit" disabled={busy} className="col-span-2 sm:col-span-4 px-3 py-1.5 rounded-lg bg-[#FF6B1A] text-white font-semibold cursor-pointer">
                Run Workforce Scenario
              </button>
            </form>
          </section>

          <section className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4">
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100 flex items-center gap-1.5">
                <FileSpreadsheet className="w-4 h-4 text-[#FF6B1A]" />
                <span>Payroll Input/Export &amp; Employee Self-Service</span>
              </h3>
              <button
                type="button"
                disabled={busy}
                onClick={() => void mutate('/api/services/hr-hcm/payroll-export', 'POST', {}, 'Generated signed payroll input export batch.')}
                className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900 font-semibold cursor-pointer whitespace-nowrap"
              >
                <Download className="w-3.5 h-3.5" /> Generate Payroll Export
              </button>
            </div>
            {data.payrollExports.length === 0 ? (
              <div className="text-slate-500">No payroll export batches generated yet. Click Generate Payroll Export to compile payable days, overtime, and unpaid leave deductions.</div>
            ) : (
              <div className="divide-y divide-slate-100 dark:divide-slate-800">
                {data.payrollExports.slice(0, 3).map((b: any) => (
                  <div key={b.id} className="py-2 flex items-center justify-between">
                    <div>
                      <div className="font-semibold text-slate-900 dark:text-slate-100 font-mono">
                        {b.period} · Checksum {b.checksum}
                      </div>
                      <div className="text-slate-500 font-mono tabular-nums">
                        {b.employeeCount} staff · Gross ₹{Number(b.totalGrossINR).toLocaleString('en-IN')} · OT ₹{Number(b.totalOvertimePayINR).toLocaleString('en-IN')}
                      </div>
                    </div>
                    <CheckCircle2 className="w-4 h-4 text-emerald-600" />
                  </div>
                ))}
              </div>
            )}

            <div className="pt-3 border-t border-slate-200 dark:border-slate-800 space-y-2">
              <div className="font-semibold text-slate-800 dark:text-slate-200">Employee Self-Service Requests</div>
              {data.selfServiceRequests.slice(0, 4).map((r: any) => (
                <div key={r.id} className="flex items-center justify-between text-[11px]">
                  <span>{r.requestType.replace(/_/g, ' ')} · {r.summary}</span>
                  <span className="text-emerald-700 dark:text-emerald-400">{r.status}</span>
                </div>
              ))}
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  if (!essSummary.trim()) return;
                  void mutate('/api/services/hr-hcm/self-service', 'POST', { employeeId: essEmpId, requestType: essType, summary: essSummary }, 'Submitted Employee Self-Service request.').then((ok) => ok && setEssSummary(''));
                }}
                className="flex flex-wrap gap-2 pt-1"
              >
                <select value={essType} onChange={(e) => setEssType(e.target.value)} className="px-2 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950">
                  <option value="employment_letter">Employment Letter</option>
                  <option value="tax_declaration">Tax Declaration</option>
                  <option value="address_update">Address Update</option>
                  <option value="attendance_regularization">Attendance Regularization</option>
                </select>
                <input type="text" placeholder="Self-service request details" value={essSummary} onChange={(e) => setEssSummary(e.target.value)} className="flex-1 px-2.5 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
                <button type="submit" disabled={busy} className="px-3 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 font-semibold cursor-pointer whitespace-nowrap">Submit ESS</button>
              </form>
            </div>
          </section>
        </div>
      )}
    </div>
  );
};
