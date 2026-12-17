import React, { useEffect, useMemo, useState } from 'react';
import {
  GitBranch,
  CalendarDays,
  CheckCircle2,
  AlertTriangle,
  Plus,
  Trash2,
  UserCheck,
  Clock,
  XCircle,
} from 'lucide-react';
import {
  EmployeeProfile,
  HolidayCalendarItem,
  LeavePolicyConfig,
  LeaveRequestRecord,
  OrgHierarchyNode,
  OrgHierarchyTierRole,
} from '../types';
import { authorizedFetch } from '../utils/apiClient';
import { countWorkingDaysExcludingHolidays } from '../utils/enterpriseOpsEngine';

interface HrmsHierarchyLeaveModuleProps {
  tenantId: string;
  employees: EmployeeProfile[];
  accentColor?: string;
}

export const HrmsHierarchyLeaveModule: React.FC<HrmsHierarchyLeaveModuleProps> = ({
  tenantId,
  employees,
  accentColor = '#d97706',
}) => {
  const [hierarchy, setHierarchy] = useState<OrgHierarchyNode[]>([]);
  const [leavePolicies, setLeavePolicies] = useState<LeavePolicyConfig[]>([]);
  const [holidays, setHolidays] = useState<HolidayCalendarItem[]>([]);
  const [leaveRequests, setLeaveRequests] = useState<LeaveRequestRecord[]>([]);
  const [notice, setNotice] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  // Add/Update Hierarchy Reporting Node State
  const [nodeEmpId, setNodeEmpId] = useState(employees[0]?.id || 'emp-004');
  const [nodeTierRole, setNodeTierRole] = useState<OrgHierarchyTierRole>('Supervisor');
  const [nodeReportsToId, setNodeReportsToId] = useState('emp-002');
  const [nodeLeaveLimit, setNodeLeaveLimit] = useState(10);
  const [nodeSpendLimit, setNodeSpendLimit] = useState(250000);

  // Add Custom Leave Policy State
  const [policyCode, setPolicyCode] = useState('');
  const [policyName, setPolicyName] = useState('');
  const [policyQuota, setPolicyQuota] = useState(12);
  const [policyPaid, setPolicyPaid] = useState(true);
  const [policyLevels, setPolicyLevels] = useState<1 | 2 | 3>(2);

  // Add Holiday State
  const [holDate, setHolDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [holName, setHolName] = useState('');
  const [holRegion, setHolRegion] = useState('All');
  const [holType, setHolType] = useState<HolidayCalendarItem['holidayType']>('regional');

  // Leave Application State
  const [leaveEmpId, setLeaveEmpId] = useState(employees[employees.length - 1]?.id || 'emp-004');
  const [leaveTypeCode, setLeaveTypeCode] = useState('CL');
  const [leaveRegion, setLeaveRegion] = useState('Maharashtra');
  const [leaveStart, setLeaveStart] = useState(() => new Date().toISOString().slice(0, 10));
  const [leaveEnd, setLeaveEnd] = useState(() => {
    const d = new Date();
    d.setDate(d.getDate() + 2);
    return d.toISOString().slice(0, 10);
  });
  const [leaveReason, setLeaveReason] = useState('');

  const loadData = async () => {
    try {
      const res = await authorizedFetch('/api/hrms/hierarchy-leaves', {
        headers: { 'x-tenant-id': tenantId },
      });
      if (!res.ok) return;
      const data = await res.json();
      if (Array.isArray(data.hierarchy)) setHierarchy(data.hierarchy);
      if (Array.isArray(data.leavePolicies)) setLeavePolicies(data.leavePolicies);
      if (Array.isArray(data.holidays)) setHolidays(data.holidays);
      if (Array.isArray(data.leaveRequests)) setLeaveRequests(data.leaveRequests);
    } catch {
      // Fallback
    }
  };

  useEffect(() => {
    loadData();
  }, [tenantId]);

  const previewCount = useMemo(
    () => countWorkingDaysExcludingHolidays(leaveStart, leaveEnd, holidays, leaveRegion),
    [leaveStart, leaveEnd, holidays, leaveRegion]
  );

  const handleSaveHierarchyNode = async (e: React.FormEvent) => {
    e.preventDefault();
    const emp = employees.find((x) => x.id === nodeEmpId);
    if (!emp) return;
    const res = await authorizedFetch('/api/hrms/hierarchy', {
      method: 'POST',
      headers: { 'x-tenant-id': tenantId },
      body: JSON.stringify({
        employeeId: emp.id,
        employeeCode: emp.employeeCode,
        employeeName: emp.name,
        designation: emp.designation,
        department: emp.department,
        tierRole: nodeTierRole,
        reportsToEmployeeId: nodeReportsToId || undefined,
        leaveApprovalLimitDays: Number(nodeLeaveLimit),
        spendApprovalLimitINR: Number(nodeSpendLimit),
        canOverrideAttendance: nodeTierRole === 'Director' || nodeTierRole === 'Dept Head',
      }),
    });
    if (res.ok) {
      await loadData();
      setNotice({ type: 'ok', text: `Updated reporting line & authority thresholds for ${emp.name} (${nodeTierRole}).` });
    }
  };

  const handleCreateLeavePolicy = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!policyCode.trim() || !policyName.trim()) return;
    const res = await authorizedFetch('/api/hrms/leave-policies', {
      method: 'POST',
      headers: { 'x-tenant-id': tenantId },
      body: JSON.stringify({
        code: policyCode.trim().toUpperCase(),
        name: policyName.trim(),
        annualQuotaDays: Number(policyQuota || 12),
        accrualPerMonth: Number((Number(policyQuota || 12) / 12).toFixed(2)),
        carryForwardMaxDays: 5,
        requiresDocAfterDays: 3,
        paidLeave: policyPaid,
        approvalLevelsRequired: policyLevels,
      }),
    });
    if (res.ok) {
      setPolicyCode('');
      setPolicyName('');
      await loadData();
      setNotice({ type: 'ok', text: `Custom leave policy ${policyCode.toUpperCase()} saved.` });
    }
  };

  const handleAddHoliday = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!holDate || !holName.trim()) return;
    const res = await authorizedFetch('/api/hrms/holidays', {
      method: 'POST',
      headers: { 'x-tenant-id': tenantId },
      body: JSON.stringify({
        date: holDate,
        name: holName.trim(),
        region: holRegion.trim() || 'All',
        holidayType: holType,
        optional: false,
      }),
    });
    if (res.ok) {
      setHolName('');
      await loadData();
      setNotice({ type: 'ok', text: `Added ${holName.trim()} (${holDate}) to regional holiday calendar.` });
    }
  };

  const handleSubmitLeaveRequest = async (e: React.FormEvent) => {
    e.preventDefault();
    const emp = employees.find((x) => x.id === leaveEmpId);
    if (!emp) return;
    const res = await authorizedFetch('/api/hrms/leave-requests', {
      method: 'POST',
      headers: { 'x-tenant-id': tenantId },
      body: JSON.stringify({
        employeeId: emp.id,
        employeeCode: emp.employeeCode,
        employeeName: emp.name,
        region: leaveRegion,
        leaveTypeCode,
        startDate: leaveStart,
        endDate: leaveEnd,
        reason: leaveReason.trim() || 'Planned leave',
      }),
    });
    const data = await res.json().catch(() => ({}));
    if (res.ok) {
      setLeaveReason('');
      await loadData();
      setNotice({
        type: 'ok',
        text: `Leave request submitted (${data.leaveRequest?.totalWorkingDays} working days) routed to L1/L2 approvers.`,
      });
    } else {
      setNotice({ type: 'err', text: data.error || 'Could not submit leave request.' });
    }
  };

  const handleActOnLeave = async (reqId: string, action: 'approve' | 'reject', actorName: string) => {
    const res = await authorizedFetch(`/api/hrms/leave-requests/${reqId}/act`, {
      method: 'POST',
      headers: { 'x-tenant-id': tenantId },
      body: JSON.stringify({ action, actorName }),
    });
    if (res.ok) {
      await loadData();
      setNotice({ type: 'ok', text: `Recorded ${action} step by ${actorName}.` });
    }
  };

  return (
    <div className="space-y-5 text-xs">
      {notice && (
        <div
          className={`p-3 rounded-lg border flex items-center gap-2 ${
            notice.type === 'ok'
              ? 'bg-emerald-50 dark:bg-emerald-950/40 border-emerald-300 dark:border-emerald-800 text-emerald-800 dark:text-emerald-300'
              : 'bg-rose-50 dark:bg-rose-950/40 border-rose-300 dark:border-rose-800 text-rose-800 dark:text-rose-300'
          }`}
        >
          {notice.type === 'ok' ? <CheckCircle2 className="w-4 h-4 shrink-0" /> : <AlertTriangle className="w-4 h-4 shrink-0" />}
          <span>{notice.text}</span>
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        {/* Customizable Org Hierarchy Builder */}
        <div className="p-4 rounded-xl bg-white dark:bg-neutral-950 border border-neutral-200 dark:border-neutral-800 space-y-3">
          <h4 className="font-bold text-sm flex items-center gap-2">
            <GitBranch className="w-4 h-4 text-amber-600" />
            <span>Customizable Org Hierarchy &amp; Approval Authority</span>
          </h4>
          <form onSubmit={handleSaveHierarchyNode} className="grid grid-cols-2 gap-2">
            <select
              value={nodeEmpId}
              onChange={(e) => setNodeEmpId(e.target.value)}
              className="px-2.5 py-1.5 rounded-lg bg-neutral-50 dark:bg-neutral-900 border border-neutral-300 dark:border-neutral-800"
            >
              {employees.map((e) => (
                <option key={e.id} value={e.id}>
                  {e.name} ({e.employeeCode})
                </option>
              ))}
            </select>
            <select
              value={nodeTierRole}
              onChange={(e) => setNodeTierRole(e.target.value as OrgHierarchyTierRole)}
              className="px-2.5 py-1.5 rounded-lg bg-neutral-50 dark:bg-neutral-900 border border-neutral-300 dark:border-neutral-800"
            >
              {(['Executive', 'Supervisor', 'Manager', 'Dept Head', 'Director'] as OrgHierarchyTierRole[]).map((r) => (
                <option key={r} value={r}>
                  Role: {r}
                </option>
              ))}
            </select>
            <select
              value={nodeReportsToId}
              onChange={(e) => setNodeReportsToId(e.target.value)}
              className="px-2.5 py-1.5 rounded-lg bg-neutral-50 dark:bg-neutral-900 border border-neutral-300 dark:border-neutral-800"
            >
              <option value="">Top Root (No Supervisor)</option>
              {employees
                .filter((e) => e.id !== nodeEmpId)
                .map((e) => (
                  <option key={e.id} value={e.id}>
                    Reports to: {e.name}
                  </option>
                ))}
            </select>
            <div className="grid grid-cols-2 gap-1.5">
              <input
                type="number"
                min="0"
                value={nodeLeaveLimit}
                onChange={(e) => setNodeLeaveLimit(Number(e.target.value))}
                placeholder="Max Leave Days"
                title="Leave Approval Limit (Days)"
                className="px-2 py-1.5 rounded-lg bg-neutral-50 dark:bg-neutral-900 border border-neutral-300 dark:border-neutral-800 font-mono"
              />
              <input
                type="number"
                min="0"
                value={nodeSpendLimit}
                onChange={(e) => setNodeSpendLimit(Number(e.target.value))}
                placeholder="Spend INR"
                title="Spend Approval Limit (INR)"
                className="px-2 py-1.5 rounded-lg bg-neutral-50 dark:bg-neutral-900 border border-neutral-300 dark:border-neutral-800 font-mono"
              />
            </div>
            <button
              type="submit"
              style={{ backgroundColor: accentColor }}
              className="col-span-2 py-1.5 rounded-lg font-semibold text-neutral-950 cursor-pointer"
            >
              Save Hierarchy Node &amp; Reporting Line
            </button>
          </form>

          <div className="space-y-1.5 pt-2 border-t border-neutral-200 dark:border-neutral-800">
            {hierarchy.map((node) => {
              const boss = hierarchy.find((b) => b.employeeId === node.reportsToEmployeeId);
              return (
                <div
                  key={node.id}
                  className="p-2 rounded bg-neutral-50 dark:bg-neutral-900/50 border border-neutral-200 dark:border-neutral-800 flex items-center justify-between gap-2"
                >
                  <div>
                    <span className="font-bold">{node.employeeName}</span> ·{' '}
                    <span className="font-mono text-[10px] uppercase text-amber-700 dark:text-amber-400">{node.tierRole}</span>
                    {boss && <span className="text-neutral-500"> · Reports to {boss.employeeName}</span>}
                  </div>
                  <div className="font-mono text-[10px] text-neutral-500 tabular-nums">
                    Leave≤{node.leaveApprovalLimitDays}d · Spend≤₹{node.spendApprovalLimitINR.toLocaleString('en-IN')}
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        {/* Custom Leave Policies & Regional Holiday Calendar */}
        <div className="p-4 rounded-xl bg-white dark:bg-neutral-950 border border-neutral-200 dark:border-neutral-800 space-y-4">
          <div className="space-y-2">
            <h4 className="font-bold text-sm flex items-center gap-2">
              <Plus className="w-4 h-4 text-emerald-600" />
              <span>Customizable Leave Types &amp; Multi-Tier Rules</span>
            </h4>
            <form onSubmit={handleCreateLeavePolicy} className="grid grid-cols-5 gap-2">
              <input
                type="text"
                required
                value={policyCode}
                onChange={(e) => setPolicyCode(e.target.value)}
                placeholder="Code"
                className="px-2 py-1.5 rounded bg-neutral-50 dark:bg-neutral-900 border border-neutral-300 dark:border-neutral-800 font-mono uppercase"
              />
              <input
                type="text"
                required
                value={policyName}
                onChange={(e) => setPolicyName(e.target.value)}
                placeholder="Policy Name"
                className="col-span-2 px-2 py-1.5 rounded bg-neutral-50 dark:bg-neutral-900 border border-neutral-300 dark:border-neutral-800"
              />
              <input
                type="number"
                min="1"
                value={policyQuota}
                onChange={(e) => setPolicyQuota(Number(e.target.value))}
                className="px-2 py-1.5 rounded bg-neutral-50 dark:bg-neutral-900 border border-neutral-300 dark:border-neutral-800 font-mono"
              />
              <select
                value={policyLevels}
                onChange={(e) => setPolicyLevels(Number(e.target.value) as 1 | 2 | 3)}
                className="px-2 py-1.5 rounded bg-neutral-50 dark:bg-neutral-900 border border-neutral-300 dark:border-neutral-800 font-mono"
              >
                <option value={1}>1-Tier</option>
                <option value={2}>2-Tier</option>
                <option value={3}>3-Tier</option>
              </select>
              <label className="col-span-3 flex items-center gap-1.5 font-mono text-[11px] cursor-pointer">
                <input
                  type="checkbox"
                  checked={policyPaid}
                  onChange={(e) => setPolicyPaid(e.target.checked)}
                  className="accent-amber-500"
                />
                <span>Paid Leave (uncheck for Loss-of-Pay deduction)</span>
              </label>
              <button
                type="submit"
                className="col-span-2 py-1.5 rounded bg-neutral-950 dark:bg-white text-white dark:text-neutral-950 font-semibold cursor-pointer"
              >
                Add Policy
              </button>
            </form>
            <div className="flex flex-wrap gap-2">
              {leavePolicies.map((lp) => (
                <div
                  key={lp.id}
                  className="px-2.5 py-1 rounded bg-neutral-50 dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800 font-mono text-[10px]"
                >
                  <strong>{lp.code}</strong> · {lp.name} · {lp.annualQuotaDays}d · L{lp.approvalLevelsRequired} ·{' '}
                  {lp.paidLeave ? 'Paid' : 'LOP'}
                </div>
              ))}
            </div>
          </div>

          <div className="pt-3 border-t border-neutral-200 dark:border-neutral-800 space-y-2">
            <h4 className="font-bold text-sm flex items-center gap-2">
              <CalendarDays className="w-4 h-4 text-amber-600" />
              <span>National &amp; Regional Holiday Calendar</span>
            </h4>
            <form onSubmit={handleAddHoliday} className="grid grid-cols-4 gap-2">
              <input
                type="date"
                required
                value={holDate}
                onChange={(e) => setHolDate(e.target.value)}
                className="px-2 py-1.5 rounded bg-neutral-50 dark:bg-neutral-900 border border-neutral-300 dark:border-neutral-800 font-mono"
              />
              <input
                type="text"
                required
                value={holName}
                onChange={(e) => setHolName(e.target.value)}
                placeholder="Holiday Name *"
                className="px-2 py-1.5 rounded bg-neutral-50 dark:bg-neutral-900 border border-neutral-300 dark:border-neutral-800"
              />
              <input
                type="text"
                value={holRegion}
                onChange={(e) => setHolRegion(e.target.value)}
                placeholder="Region (All / State)"
                className="px-2 py-1.5 rounded bg-neutral-50 dark:bg-neutral-900 border border-neutral-300 dark:border-neutral-800"
              />
              <div className="flex gap-1">
                <select
                  value={holType}
                  onChange={(e) => setHolType(e.target.value as any)}
                  className="flex-1 px-1.5 py-1.5 rounded bg-neutral-50 dark:bg-neutral-900 border border-neutral-300 dark:border-neutral-800"
                >
                  <option value="national">Natl</option>
                  <option value="regional">Reg</option>
                  <option value="company">Co.</option>
                </select>
                <button
                  type="submit"
                  style={{ backgroundColor: accentColor }}
                  className="px-2.5 py-1.5 rounded font-semibold text-neutral-950 cursor-pointer"
                >
                  Add
                </button>
              </div>
            </form>

            <div className="max-h-36 overflow-y-auto space-y-1">
              {holidays.map((h) => (
                <div
                  key={h.id}
                  className="px-2.5 py-1.5 rounded bg-neutral-50 dark:bg-neutral-900/50 border border-neutral-200 dark:border-neutral-800 flex items-center justify-between font-mono text-[11px]"
                >
                  <span>
                    {h.date} · <strong className="font-sans">{h.name}</strong> ({h.region} · {h.holidayType})
                  </span>
                  <button
                    type="button"
                    onClick={async () => {
                      await authorizedFetch(`/api/hrms/holidays/${h.id}`, {
                        method: 'DELETE',
                        headers: { 'x-tenant-id': tenantId },
                      });
                      await loadData();
                    }}
                    className="text-neutral-500 hover:text-rose-600 cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>

      {/* Leave Application & Multi-Level Supervisor Approval Queue */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
        <form
          onSubmit={handleSubmitLeaveRequest}
          className="p-4 rounded-xl bg-white dark:bg-neutral-950 border border-neutral-200 dark:border-neutral-800 space-y-3"
        >
          <h4 className="font-bold text-sm">Apply for Leave (Holiday-Aware)</h4>
          <select
            value={leaveEmpId}
            onChange={(e) => setLeaveEmpId(e.target.value)}
            className="w-full px-3 py-1.5 rounded-lg bg-neutral-50 dark:bg-neutral-900 border border-neutral-300 dark:border-neutral-800"
          >
            {employees.map((e) => (
              <option key={e.id} value={e.id}>
                {e.name} ({e.employeeCode})
              </option>
            ))}
          </select>
          <div className="grid grid-cols-2 gap-2">
            <select
              value={leaveTypeCode}
              onChange={(e) => setLeaveTypeCode(e.target.value)}
              className="px-2.5 py-1.5 rounded-lg bg-neutral-50 dark:bg-neutral-900 border border-neutral-300 dark:border-neutral-800"
            >
              {leavePolicies.map((lp) => (
                <option key={lp.id} value={lp.code}>
                  {lp.code} · {lp.name}
                </option>
              ))}
            </select>
            <input
              type="text"
              value={leaveRegion}
              onChange={(e) => setLeaveRegion(e.target.value)}
              placeholder="Branch Region"
              className="px-2.5 py-1.5 rounded-lg bg-neutral-50 dark:bg-neutral-900 border border-neutral-300 dark:border-neutral-800"
            />
            <input
              type="date"
              value={leaveStart}
              onChange={(e) => setLeaveStart(e.target.value)}
              className="px-2.5 py-1.5 rounded-lg bg-neutral-50 dark:bg-neutral-900 border border-neutral-300 dark:border-neutral-800 font-mono"
            />
            <input
              type="date"
              value={leaveEnd}
              onChange={(e) => setLeaveEnd(e.target.value)}
              className="px-2.5 py-1.5 rounded-lg bg-neutral-50 dark:bg-neutral-900 border border-neutral-300 dark:border-neutral-800 font-mono"
            />
          </div>
          <div className="p-2.5 rounded-lg bg-neutral-50 dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800 font-mono text-[11px] tabular-nums">
            Net Working Days Deducted: <strong>{previewCount.workingDays} day(s)</strong>
            {previewCount.holidaysExcluded.length > 0 && (
              <div className="text-emerald-700 dark:text-emerald-400 mt-1">
                Excluded Holidays: {previewCount.holidaysExcluded.join(', ')}
              </div>
            )}
          </div>
          <textarea
            rows={2}
            value={leaveReason}
            onChange={(e) => setLeaveReason(e.target.value)}
            placeholder="Reason for leave..."
            className="w-full px-3 py-1.5 rounded-lg bg-neutral-50 dark:bg-neutral-900 border border-neutral-300 dark:border-neutral-800"
          />
          <button
            type="submit"
            style={{ backgroundColor: accentColor }}
            className="w-full py-2 rounded-lg font-semibold text-neutral-950 cursor-pointer"
          >
            Submit Leave to Approval Hierarchy
          </button>
        </form>

        <div className="lg:col-span-2 p-4 rounded-xl bg-white dark:bg-neutral-950 border border-neutral-200 dark:border-neutral-800 space-y-3">
          <h4 className="font-bold text-sm">Multi-Level Leave &amp; Holiday Approval Workflow ({leaveRequests.length})</h4>
          <div className="space-y-2.5 max-h-[380px] overflow-y-auto">
            {leaveRequests.length === 0 ? (
              <div className="p-6 text-center rounded-lg border border-dashed border-neutral-300 dark:border-neutral-800 text-neutral-500">
                No leave requests yet. Submit an application to inspect hierarchical L1/L2 routing.
              </div>
            ) : (
              leaveRequests.map((lr) => {
                const currentStep = lr.approvalChain.find((s) => s.status === 'pending');
                return (
                  <div
                    key={lr.id}
                    className="p-3 rounded-lg bg-neutral-50 dark:bg-neutral-900/50 border border-neutral-200 dark:border-neutral-800 space-y-2"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <strong>{lr.employeeName}</strong> · {lr.leaveTypeCode} ({lr.leaveTypeName}) ·{' '}
                        <span className="font-mono tabular-nums">
                          {lr.startDate} to {lr.endDate} ({lr.totalWorkingDays}d)
                        </span>
                      </div>
                      <span
                        className={`font-mono text-[10px] font-bold uppercase ${
                          lr.status === 'approved'
                            ? 'text-emerald-700 dark:text-emerald-400'
                            : lr.status === 'rejected'
                              ? 'text-rose-600'
                              : 'text-amber-700 dark:text-amber-400'
                        }`}
                      >
                        {lr.status}
                      </span>
                    </div>

                    <div className="flex flex-wrap items-center gap-2 font-mono text-[10px]">
                      {lr.approvalChain.map((step) => (
                        <span
                          key={step.level}
                          className={`px-2 py-1 rounded border ${
                            step.status === 'approved'
                              ? 'border-emerald-300 bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300'
                              : step.status === 'rejected'
                                ? 'border-rose-300 bg-rose-50 dark:bg-rose-950/40 text-rose-700 dark:text-rose-300'
                                : 'border-neutral-300 dark:border-neutral-700'
                          }`}
                        >
                          L{step.level}: {step.approverName} ({step.approverRole}) · {step.status.toUpperCase()}
                        </span>
                      ))}
                    </div>

                    {lr.status === 'pending' && currentStep && (
                      <div className="flex items-center gap-2 pt-1">
                        <button
                          type="button"
                          onClick={() => handleActOnLeave(lr.id, 'approve', currentStep.approverName)}
                          className="inline-flex items-center gap-1 px-2.5 py-1 rounded bg-emerald-600 text-white font-semibold cursor-pointer"
                        >
                          <UserCheck className="w-3.5 h-3.5" />
                          <span>Approve L{currentStep.level} ({currentStep.approverName})</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => handleActOnLeave(lr.id, 'reject', currentStep.approverName)}
                          className="inline-flex items-center gap-1 px-2.5 py-1 rounded border border-rose-400 text-rose-700 dark:text-rose-400 font-semibold cursor-pointer"
                        >
                          <XCircle className="w-3.5 h-3.5" />
                          <span>Reject</span>
                        </button>
                      </div>
                    )}
                  </div>
                );
              })
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
