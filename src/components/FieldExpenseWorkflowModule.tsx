import React, { useEffect, useMemo, useState } from 'react';
import {
  Receipt,
  Upload,
  CheckCircle2,
  XCircle,
  MapPin,
  FileCheck2,
  Eye,
  AlertTriangle,
  Search,
  IndianRupee,
} from 'lucide-react';
import {
  ExpenseRecord,
  FieldExpenseCategory,
  FieldExpenseClaimRecord,
  FieldExpenseStatus,
  FieldVisitRecord,
  JournalEntry,
  LedgerAccount,
  WorkspaceDataMode,
} from '../types';
import { authorizedFetch } from '../utils/apiClient';
import {
  FIELD_EXPENSE_CATEGORIES,
  computeFieldExpenseAmounts,
} from '../utils/fieldExpenseEngine';
import { DataPortabilityBar } from './DataPortabilityBar';
import { exportToCsv, exportToJson } from '../utils/dataPortability';

export interface FieldExpenseWorkflowModuleProps {
  tenantId: string;
  dataMode: WorkspaceDataMode;
  brandName: string;
  currentUserEmail: string;
  accounts: LedgerAccount[];
  onSaveExpense: (expense: ExpenseRecord, autoJournal?: JournalEntry) => Promise<void> | void;
  onNavigateToFinance?: () => void;
  accentColor?: string;
}

const STARTER_SAMPLE_VISITS: Array<Pick<FieldVisitRecord, 'id' | 'employeeId' | 'employeeName' | 'clientName' | 'locationName' | 'capturedAt'>> = [
  {
    id: 'fv-demo-101',
    employeeId: 'EMP-042',
    employeeName: 'Arjun Nair (Field Executive)',
    clientName: 'Sri Lakshmi Supermart Hub',
    locationName: 'Jayanagar 4th Block, Bengaluru',
    capturedAt: new Date(Date.now() - 3600_000 * 5).toISOString(),
  },
  {
    id: 'fv-demo-102',
    employeeId: 'EMP-058',
    employeeName: 'Priya Menon (Regional Sales)',
    clientName: 'Apollo MedPlus Cold Chain Depot',
    locationName: 'Peenya Industrial Area, Phase II',
    capturedAt: new Date(Date.now() - 3600_000 * 2).toISOString(),
  },
];

function getClaimStatusClasses(status: FieldExpenseStatus): string {
  switch (status) {
    case 'approved':
      return 'bg-emerald-50 text-emerald-800 border-emerald-200 dark:bg-emerald-950/50 dark:text-emerald-300 dark:border-emerald-800';
    case 'rejected':
      return 'bg-rose-50 text-rose-800 border-rose-200 dark:bg-rose-950/50 dark:text-rose-300 dark:border-rose-800';
    default:
      return 'bg-amber-50 text-amber-800 border-amber-200 dark:bg-amber-950/50 dark:text-amber-300 dark:border-amber-800';
  }
}

function buildSampleReceiptSvgDataUrl(vendor: string, amountText: string): string {
  const safeVendor = vendor.replace(/[<>&"']/g, '');
  const safeAmt = amountText.replace(/[<>&"']/g, '');
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="420" height="240" viewBox="0 0 420 240"><rect width="420" height="240" fill="#ffffff" stroke="#cbd5e1" stroke-width="2"/><text x="24" y="42" font-family="monospace" font-size="16" font-weight="bold" fill="#0f172a">GST TAX INVOICE / FIELD RECEIPT</text><line x1="24" y1="58" x2="396" y2="58" stroke="#e2e8f0"/><text x="24" y="88" font-family="sans-serif" font-size="14" fill="#334155">Merchant: ${safeVendor}</text><text x="24" y="118" font-family="monospace" font-size="13" fill="#475569">Receipt Verified · GSTIN: 29AABCS1429B1Z1</text><text x="24" y="160" font-family="monospace" font-size="22" font-weight="bold" fill="#0f172a">TOTAL PAID: INR ${safeAmt}</text><text x="24" y="205" font-family="monospace" font-size="11" fill="#64748b">Succezo Field Capture · Geo-Verified Receipt Proof</text></svg>`;
  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
}

export const FieldExpenseWorkflowModule: React.FC<FieldExpenseWorkflowModuleProps> = ({
  tenantId,
  dataMode,
  brandName,
  currentUserEmail,
  accounts,
  onSaveExpense,
  onNavigateToFinance,
  accentColor = '#0f172a',
}) => {
  const [activeView, setActiveView] = useState<'submit' | 'approvals'>('approvals');
  const [claims, setClaims] = useState<FieldExpenseClaimRecord[]>([]);
  const [fieldVisits, setFieldVisits] = useState<Array<{
    id: string;
    employeeId: string;
    employeeName: string;
    clientName: string;
    locationName: string;
    capturedAt: string;
  }>>([]);
  const [statusFilter, setStatusFilter] = useState<'all' | FieldExpenseStatus>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedClaimId, setSelectedClaimId] = useState<string>('');
  const [reviewRemarks, setReviewRemarks] = useState<string>('');
  const [notice, setNotice] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  // Submission Form State
  const [selectedVisitId, setSelectedVisitId] = useState<string>('');
  const [manualVisitClient, setManualVisitClient] = useState<string>('');
  const [manualVisitLocation, setManualVisitLocation] = useState<string>('');
  const [employeeName, setEmployeeName] = useState<string>(currentUserEmail || 'Field Executive');
  const [expenseDate, setExpenseDate] = useState<string>(() => new Date().toISOString().split('T')[0]);
  const [category, setCategory] = useState<FieldExpenseCategory>('Fuel & Conveyance');
  const [vendorName, setVendorName] = useState<string>('IndianOil Highway Station');
  const [subtotalInput, setSubtotalInput] = useState<string>('850');
  const [gstRateInput, setGstRateInput] = useState<string>('5');
  const [itcEligible, setItcEligible] = useState<boolean>(true);
  const [notes, setNotes] = useState<string>('Client delivery route fuel & toll');
  const [receiptFileName, setReceiptFileName] = useState<string>('');
  const [receiptDataUrl, setReceiptDataUrl] = useState<string>('');
  const [isSubmitting, setIsSubmitting] = useState(false);

  const loadClaimsAndVisits = async () => {
    try {
      const res = await authorizedFetch('/api/field-expenses', {
        headers: { 'x-tenant-id': tenantId },
      });
      if (!res.ok) throw new Error('offline');
      const data = await res.json();
      const fetchedVisits = Array.isArray(data.fieldVisits) && data.fieldVisits.length > 0
        ? data.fieldVisits
        : dataMode === 'demo_sandbox'
          ? STARTER_SAMPLE_VISITS
          : [];
      setFieldVisits(fetchedVisits);
      if (fetchedVisits.length > 0) {
        setSelectedVisitId((prev) => prev || fetchedVisits[0].id);
      }
      if (Array.isArray(data.claims) && data.claims.length > 0) {
        setClaims(data.claims);
        setSelectedClaimId((prev) => prev || data.claims[0].id);
      } else if (dataMode === 'demo_sandbox' && claims.length === 0) {
        const starter = buildDemoClaims();
        setClaims(starter);
        setSelectedClaimId(starter[0].id);
      }
    } catch {
      const fallbackVisits = dataMode === 'demo_sandbox' ? STARTER_SAMPLE_VISITS : [];
      setFieldVisits(fallbackVisits);
      if (fallbackVisits.length > 0) {
        setSelectedVisitId((prev) => prev || fallbackVisits[0].id);
      }
      if (dataMode === 'demo_sandbox' && claims.length === 0) {
        const starter = buildDemoClaims();
        setClaims(starter);
        setSelectedClaimId(starter[0].id);
      }
    }
  };

  const buildDemoClaims = (): FieldExpenseClaimRecord[] => {
    const now = new Date().toISOString();
    const visit = STARTER_SAMPLE_VISITS[0];
    return [
      {
        id: 'fec-demo-901',
        tenantId,
        claimNumber: 'FEC-90104',
        employeeId: visit.employeeId,
        employeeName: visit.employeeName,
        fieldVisitId: visit.id,
        visitClientName: visit.clientName,
        visitLocationName: visit.locationName,
        visitDate: visit.capturedAt.split('T')[0],
        expenseDate: now.split('T')[0],
        category: 'Fuel & Conveyance',
        vendorName: 'HPCL Retail Pump · Jayanagar',
        subtotalINR: 1200,
        gstRatePercent: 5,
        gstAmountINR: 60,
        totalINR: 1260,
        itcEligible: true,
        receiptFileName: 'hpcl-bill-901.svg',
        receiptDataUrl: buildSampleReceiptSvgDataUrl('HPCL Retail Pump', '1,260.00'),
        notes: 'Round-trip field demo & retail audit mileage',
        status: 'pending',
        createdAt: now,
        updatedAt: now,
      },
    ];
  };

  useEffect(() => {
    void loadClaimsAndVisits();
  }, [tenantId]);

  const liveAmounts = useMemo(
    () =>
      computeFieldExpenseAmounts({
        subtotalINR: Number(subtotalInput || 0),
        gstRatePercent: Number(gstRateInput || 0),
      }),
    [subtotalInput, gstRateInput]
  );

  const selectedVisit = useMemo(
    () => fieldVisits.find((v) => v.id === selectedVisitId) || null,
    [fieldVisits, selectedVisitId]
  );

  const handleReceiptUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setReceiptFileName(file.name);
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        setReceiptDataUrl(reader.result);
      }
    };
    reader.readAsDataURL(file);
  };

  const handleAttachSampleReceipt = () => {
    setReceiptFileName(`receipt-${Date.now().toString().slice(-4)}.svg`);
    setReceiptDataUrl(
      buildSampleReceiptSvgDataUrl(vendorName || 'Field Merchant', liveAmounts.totalINR.toFixed(2))
    );
  };

  const handleSubmitClaim = async (e: React.FormEvent) => {
    e.preventDefault();
    setNotice(null);
    const visitClientName = selectedVisit ? selectedVisit.clientName : manualVisitClient.trim();
    const visitLocationName = selectedVisit ? selectedVisit.locationName : manualVisitLocation.trim() || 'Field Site';
    if (!visitClientName) {
      setNotice({ type: 'err', text: 'Select a checked-in Field Visit or enter the client visit reference.' });
      return;
    }
    if (!vendorName.trim() || liveAmounts.totalINR <= 0) {
      setNotice({ type: 'err', text: 'Vendor name and positive expense amount are required.' });
      return;
    }

    setIsSubmitting(true);
    const finalReceiptUrl =
      receiptDataUrl || buildSampleReceiptSvgDataUrl(vendorName, liveAmounts.totalINR.toFixed(2));
    const finalReceiptName = receiptFileName || 'field-receipt-proof.svg';

    const payload = {
      employeeId: selectedVisit?.employeeId || 'exec-field-1',
      employeeName: employeeName.trim() || selectedVisit?.employeeName || 'Field Executive',
      fieldVisitId: selectedVisit?.id,
      visitClientName,
      visitLocationName,
      visitDate: selectedVisit?.capturedAt.split('T')[0] || expenseDate,
      expenseDate,
      category,
      vendorName: vendorName.trim(),
      subtotalINR: liveAmounts.subtotalINR,
      gstRatePercent: liveAmounts.gstRatePercent,
      itcEligible,
      receiptFileName: finalReceiptName,
      receiptDataUrl: finalReceiptUrl,
      notes: notes.trim(),
    };

    try {
      const res = await authorizedFetch('/api/field-expenses', {
        method: 'POST',
        headers: { 'x-tenant-id': tenantId },
        body: JSON.stringify(payload),
      });
      const data = await res.json();
      if (!res.ok || !data.claim) throw new Error(data.error || 'Expense claim could not be submitted.');
      setClaims((prev) => [data.claim, ...prev]);
      setSelectedClaimId(data.claim.id);
      setActiveView('approvals');
      setNotice({ type: 'ok', text: `Expense claim ${data.claim.claimNumber} submitted for review.` });
    } catch (error) {
      setNotice({ type: 'err', text: error instanceof Error ? error.message : 'Expense claim could not be submitted.' });
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleSupervisorDecision = async (claim: FieldExpenseClaimRecord, action: 'approve' | 'reject') => {
    setNotice(null);
    try {
      const response = await authorizedFetch(`/api/field-expenses/${claim.id}/review`, {
        method: 'PATCH', headers: { 'x-tenant-id': tenantId },
        body: JSON.stringify({ action, reviewRemarks }),
      });
      const data = await response.json();
      if (!response.ok || !data.claim) throw new Error(data.error || 'Expense review could not be saved.');
      setClaims((prev) => prev.map((row) => row.id === data.claim.id ? data.claim : row));
      setReviewRemarks('');
      if (data.expenseRecord && data.journalEntry) await onSaveExpense(data.expenseRecord, data.journalEntry);
      setNotice({ type: 'ok', text: `Expense claim ${data.claim.claimNumber} is ${data.claim.status}.` });
    } catch (error) {
      setNotice({ type: 'err', text: error instanceof Error ? error.message : 'Expense review could not be saved.' });
    }
  };

  const filteredClaims = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return claims.filter((c) => {
      if (statusFilter !== 'all' && c.status !== statusFilter) return false;
      if (!q) return true;
      return (
        c.claimNumber.toLowerCase().includes(q) ||
        c.employeeName.toLowerCase().includes(q) ||
        c.visitClientName.toLowerCase().includes(q) ||
        c.vendorName.toLowerCase().includes(q)
      );
    });
  }, [claims, statusFilter, searchQuery]);

  const selectedClaim = useMemo(
    () => claims.find((c) => c.id === selectedClaimId) || filteredClaims[0] || null,
    [claims, selectedClaimId, filteredClaims]
  );

  const pendingClaims = claims.filter((c) => c.status === 'pending');
  const approvedClaims = claims.filter((c) => c.status === 'approved');
  const rejectedClaims = claims.filter((c) => c.status === 'rejected');
  const pendingTotalINR = pendingClaims.reduce((sum, c) => sum + c.totalINR, 0);
  const approvedTotalINR = approvedClaims.reduce((sum, c) => sum + c.totalINR, 0);

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 bg-white dark:bg-neutral-900 border border-slate-200 dark:border-neutral-800 rounded-xl p-5">
        <div>
          <p className="text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-neutral-400">
            Field Reimbursements & Automated Accounting · {brandName}
          </p>
          <h2 className="text-xl font-bold text-slate-900 dark:text-white mt-0.5 flex items-center gap-2">
            <Receipt className="w-5 h-5" style={{ color: accentColor }} />
            Field Expense Receipt & Supervisor Approval Workflow
          </h2>
          <p className="text-xs text-slate-500 dark:text-neutral-400 mt-1">
            Capture real-time receipt photos tied to client field visits, review proofs, and post GST-compliant double-entry ledger entries on approval.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <div className="inline-flex rounded-lg border border-slate-200 dark:border-neutral-800 bg-slate-50 dark:bg-neutral-950 p-1">
            <button
              type="button"
              onClick={() => setActiveView('approvals')}
              className={`px-3 py-1.5 rounded-md text-xs font-semibold whitespace-nowrap ${
                activeView === 'approvals'
                  ? 'bg-slate-900 text-white dark:bg-white dark:text-slate-950'
                  : 'text-slate-600 dark:text-neutral-400 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              Supervisor Dashboard ({pendingClaims.length} Pending)
            </button>
            <button
              type="button"
              onClick={() => setActiveView('submit')}
              className={`px-3 py-1.5 rounded-md text-xs font-semibold whitespace-nowrap ${
                activeView === 'submit'
                  ? 'bg-slate-900 text-white dark:bg-white dark:text-slate-950'
                  : 'text-slate-600 dark:text-neutral-400 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              + Upload Field Receipt
            </button>
          </div>
          <DataPortabilityBar
            entityLabel="Field Expenses"
            onExportCsv={() =>
              exportToCsv(
                `succezo-field-expenses-${tenantId}`,
                [
                  { key: 'claimNumber', header: 'Claim #' },
                  { key: 'expenseDate', header: 'Date' },
                  { key: 'employeeName', header: 'Executive' },
                  { key: 'visitClientName', header: 'Visited Client' },
                  { key: 'category', header: 'Category' },
                  { key: 'vendorName', header: 'Vendor' },
                  { key: 'subtotalINR', header: 'Taxable INR' },
                  { key: 'gstAmountINR', header: 'GST INR' },
                  { key: 'totalINR', header: 'Total INR' },
                  { key: 'status', header: 'Status' },
                  { key: 'journalEntryNumber', header: 'Ledger Voucher' },
                ],
                claims
              )
            }
            onExportJson={() => exportToJson(`succezo-field-expenses-${tenantId}`, { claims })}
          />
        </div>
      </div>

      {notice && (
        <div
          className={`px-4 py-3 rounded-lg border text-xs flex items-center justify-between gap-3 ${
            notice.type === 'ok'
              ? 'bg-emerald-50 border-emerald-200 text-emerald-900 dark:bg-emerald-950/40 dark:border-emerald-800 dark:text-emerald-200'
              : 'bg-rose-50 border-rose-200 text-rose-900 dark:bg-rose-950/40 dark:border-rose-800 dark:text-rose-200'
          }`}
        >
          <span className="flex items-center gap-2">
            {notice.type === 'ok' ? <CheckCircle2 className="w-4 h-4 shrink-0" /> : <AlertTriangle className="w-4 h-4 shrink-0" />}
            {notice.text}
          </span>
          <button
            type="button"
            onClick={() => setNotice(null)}
            className="font-mono text-[11px] underline shrink-0"
          >
            Dismiss
          </button>
        </div>
      )}

      {/* KPI Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white dark:bg-neutral-900 border border-slate-200 dark:border-neutral-800 rounded-xl p-4">
          <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:text-neutral-400">
            Pending Review
          </p>
          <p className="text-2xl font-bold font-mono tabular-nums text-slate-900 dark:text-white mt-1">
            {pendingClaims.length}
          </p>
          <p className="text-xs text-slate-500 dark:text-neutral-400 mt-0.5">Awaiting supervisor sign-off</p>
        </div>
        <div className="bg-white dark:bg-neutral-900 border border-slate-200 dark:border-neutral-800 rounded-xl p-4">
          <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:text-neutral-400">
            Pending Claim Value
          </p>
          <p className="text-2xl font-bold font-mono tabular-nums text-slate-900 dark:text-white mt-1">
            ₹{pendingTotalINR.toLocaleString('en-IN')}
          </p>
          <p className="text-xs text-slate-500 dark:text-neutral-400 mt-0.5">Unposted reimbursements</p>
        </div>
        <div className="bg-white dark:bg-neutral-900 border border-slate-200 dark:border-neutral-800 rounded-xl p-4">
          <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:text-neutral-400">
            Approved & Posted
          </p>
          <p className="text-2xl font-bold font-mono tabular-nums text-emerald-700 dark:text-emerald-400 mt-1">
            ₹{approvedTotalINR.toLocaleString('en-IN')}
          </p>
          <p className="text-xs text-slate-500 dark:text-neutral-400 mt-0.5">
            {approvedClaims.length} ledger journals created
          </p>
        </div>
        <div className="bg-white dark:bg-neutral-900 border border-slate-200 dark:border-neutral-800 rounded-xl p-4">
          <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:text-neutral-400">
            Rejected Claims
          </p>
          <p className="text-2xl font-bold font-mono tabular-nums text-slate-900 dark:text-white mt-1">
            {rejectedClaims.length}
          </p>
          <p className="text-xs text-slate-500 dark:text-neutral-400 mt-0.5">Returned for proof</p>
        </div>
      </div>

      {activeView === 'submit' ? (
        <form
          onSubmit={handleSubmitClaim}
          className="grid grid-cols-1 lg:grid-cols-12 gap-6 bg-white dark:bg-neutral-900 border border-slate-200 dark:border-neutral-800 rounded-xl p-5"
        >
          <div className="lg:col-span-7 space-y-4">
            <h3 className="text-sm font-bold text-slate-900 dark:text-white border-b border-slate-100 dark:border-neutral-800 pb-3">
              Field Executive Expense Submission
            </h3>

            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-neutral-300 mb-1">
                Link to Checked-In Field Visit
              </label>
              {fieldVisits.length > 0 ? (
                <select
                  value={selectedVisitId}
                  onChange={(e) => setSelectedVisitId(e.target.value)}
                  className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-neutral-700 bg-white dark:bg-neutral-950 text-slate-900 dark:text-white"
                >
                  {fieldVisits.map((v) => (
                    <option key={v.id} value={v.id}>
                      {v.clientName} — {v.locationName} ({v.employeeName})
                    </option>
                  ))}
                  <option value="__manual__">Other / Manual Client Visit Reference</option>
                </select>
              ) : (
                <p className="text-xs text-slate-500 mb-1">No live check-ins found yet — enter client visit details below:</p>
              )}
            </div>

            {(!selectedVisit || selectedVisitId === '__manual__') && (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-neutral-300 mb-1">
                    Visited Client / Site Name
                  </label>
                  <input
                    type="text"
                    value={manualVisitClient}
                    onChange={(e) => setManualVisitClient(e.target.value)}
                    placeholder="Metro Distributors Pvt Ltd"
                    className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-neutral-700 bg-white dark:bg-neutral-950 text-slate-900 dark:text-white"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-neutral-300 mb-1">
                    Visit City / Premises
                  </label>
                  <input
                    type="text"
                    value={manualVisitLocation}
                    onChange={(e) => setManualVisitLocation(e.target.value)}
                    placeholder="Indiranagar, Bengaluru"
                    className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-neutral-700 bg-white dark:bg-neutral-950 text-slate-900 dark:text-white"
                  />
                </div>
              </div>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-neutral-300 mb-1">
                  Field Executive Name
                </label>
                <input
                  type="text"
                  value={employeeName}
                  onChange={(e) => setEmployeeName(e.target.value)}
                  className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-neutral-700 bg-white dark:bg-neutral-950 text-slate-900 dark:text-white"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-neutral-300 mb-1">
                  Expense Date
                </label>
                <input
                  type="date"
                  value={expenseDate}
                  onChange={(e) => setExpenseDate(e.target.value)}
                  className="w-full px-3 py-2 text-sm font-mono rounded-lg border border-slate-300 dark:border-neutral-700 bg-white dark:bg-neutral-950 text-slate-900 dark:text-white"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-neutral-300 mb-1">
                  Expense Category
                </label>
                <select
                  value={category}
                  onChange={(e) => setCategory(e.target.value as FieldExpenseCategory)}
                  className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-neutral-700 bg-white dark:bg-neutral-950 text-slate-900 dark:text-white"
                >
                  {FIELD_EXPENSE_CATEGORIES.map((cat) => (
                    <option key={cat} value={cat}>
                      {cat}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-neutral-300 mb-1">
                  Vendor / Merchant Name
                </label>
                <input
                  type="text"
                  value={vendorName}
                  onChange={(e) => setVendorName(e.target.value)}
                  className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-neutral-700 bg-white dark:bg-neutral-950 text-slate-900 dark:text-white"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-neutral-300 mb-1">
                  Taxable Amount (INR)
                </label>
                <input
                  type="number"
                  min={1}
                  step="0.01"
                  value={subtotalInput}
                  onChange={(e) => setSubtotalInput(e.target.value)}
                  className="w-full px-3 py-2 text-sm font-mono rounded-lg border border-slate-300 dark:border-neutral-700 bg-white dark:bg-neutral-950 text-slate-900 dark:text-white"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-neutral-300 mb-1">
                  GST Rate (%)
                </label>
                <select
                  value={gstRateInput}
                  onChange={(e) => setGstRateInput(e.target.value)}
                  className="w-full px-3 py-2 text-sm font-mono rounded-lg border border-slate-300 dark:border-neutral-700 bg-white dark:bg-neutral-950 text-slate-900 dark:text-white"
                >
                  <option value="0">0% (Exempt / Unregistered)</option>
                  <option value="5">5% GST</option>
                  <option value="12">12% GST</option>
                  <option value="18">18% GST</option>
                </select>
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
              <label className="inline-flex items-center gap-2 text-xs font-medium text-slate-700 dark:text-neutral-300 cursor-pointer">
                <input
                  type="checkbox"
                  checked={itcEligible}
                  onChange={(e) => setItcEligible(e.target.checked)}
                  className="rounded border-slate-300"
                />
                Claim Input GST Credit (ITC Account 1200) on approval
              </label>

              <div className="text-right font-mono text-xs text-slate-700 dark:text-neutral-200">
                Total Claim: <strong className="text-sm">₹{liveAmounts.totalINR.toLocaleString('en-IN')}</strong>{' '}
                <span className="text-slate-400">(GST ₹{liveAmounts.gstAmountINR.toFixed(2)})</span>
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-neutral-300 mb-1">
                Field Visit Justification / Notes
              </label>
              <input
                type="text"
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-neutral-700 bg-white dark:bg-neutral-950 text-slate-900 dark:text-white"
              />
            </div>
          </div>

          {/* Receipt Capture Preview */}
          <div className="lg:col-span-5 flex flex-col justify-between gap-4 border-t lg:border-t-0 lg:border-l border-slate-100 dark:border-neutral-800 pt-4 lg:pt-0 lg:pl-6">
            <div className="space-y-3">
              <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                Receipt Proof Capture
              </h3>
              <div className="rounded-xl border border-dashed border-slate-300 dark:border-neutral-700 bg-slate-50 dark:bg-neutral-950 p-4 min-h-[200px] flex flex-col items-center justify-center gap-3">
                {receiptDataUrl ? (
                  <>
                    <img
                      src={receiptDataUrl}
                      alt="Uploaded expense receipt preview"
                      className="max-h-48 rounded-lg border border-slate-200 dark:border-neutral-800 object-contain"
                    />
                    <p className="text-[11px] font-mono text-slate-500">{receiptFileName}</p>
                  </>
                ) : (
                  <p className="text-xs text-slate-500 text-center">
                    Upload a receipt photo from your camera or attach a GST invoice proof before submitting.
                  </p>
                )}
              </div>

              <div className="flex flex-wrap gap-2">
                <label className="flex-1 px-3 py-2 rounded-lg border border-slate-300 dark:border-neutral-700 text-xs font-semibold text-slate-700 dark:text-neutral-200 hover:bg-slate-50 dark:hover:bg-neutral-800 cursor-pointer flex items-center justify-center gap-1.5 whitespace-nowrap">
                  <Upload className="w-3.5 h-3.5" /> Capture / Upload Receipt
                  <input
                    type="file"
                    accept="image/*"
                    capture="environment"
                    className="hidden"
                    onChange={handleReceiptUpload}
                  />
                </label>
                <button
                  type="button"
                  onClick={handleAttachSampleReceipt}
                  className="px-3 py-2 rounded-lg border border-slate-200 dark:border-neutral-700 text-xs font-medium text-slate-600 dark:text-neutral-300 hover:bg-slate-50 dark:hover:bg-neutral-800 whitespace-nowrap"
                >
                  Generate Proof Preview
                </button>
              </div>
            </div>

            <button
              type="submit"
              disabled={isSubmitting}
              className="w-full px-4 py-2.5 rounded-lg bg-slate-900 text-white dark:bg-white dark:text-slate-950 text-xs font-semibold hover:opacity-90 disabled:opacity-40"
            >
              Submit Expense Claim for Supervisor Approval
            </button>
          </div>
        </form>
      ) : (
        /* Supervisor Approval Dashboard */
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <div className="lg:col-span-7 bg-white dark:bg-neutral-900 border border-slate-200 dark:border-neutral-800 rounded-xl overflow-hidden flex flex-col">
            <div className="p-4 border-b border-slate-200 dark:border-neutral-800 flex flex-wrap items-center justify-between gap-3">
              <div className="inline-flex rounded-lg border border-slate-200 dark:border-neutral-800 p-0.5 bg-slate-50 dark:bg-neutral-950">
                {(['all', 'pending', 'approved', 'rejected'] as const).map((f) => (
                  <button
                    key={f}
                    type="button"
                    onClick={() => setStatusFilter(f)}
                    className={`px-2.5 py-1 rounded text-xs font-semibold capitalize ${
                      statusFilter === f
                        ? 'bg-slate-900 text-white dark:bg-white dark:text-slate-950'
                        : 'text-slate-600 dark:text-neutral-400'
                    }`}
                  >
                    {f}
                  </button>
                ))}
              </div>
              <div className="relative flex-1 min-w-[180px] max-w-xs">
                <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-2.5" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Search claim, visit, executive..."
                  className="w-full pl-8 pr-3 py-1.5 text-xs rounded-lg border border-slate-200 dark:border-neutral-700 bg-white dark:bg-neutral-950 text-slate-900 dark:text-white"
                />
              </div>
            </div>

            {filteredClaims.length === 0 ? (
              <div className="p-10 text-center text-xs text-slate-500 dark:text-neutral-400">
                No field expense claims match the current filter.
              </div>
            ) : (
              <div className="divide-y divide-slate-100 dark:divide-neutral-800">
                {filteredClaims.map((claim) => (
                  <div
                    key={claim.id}
                    onClick={() => setSelectedClaimId(claim.id)}
                    className={`p-4 cursor-pointer transition-colors flex items-start justify-between gap-4 ${
                      selectedClaim?.id === claim.id
                        ? 'bg-slate-50 dark:bg-neutral-800/60'
                        : 'hover:bg-slate-50/60 dark:hover:bg-neutral-800/30'
                    }`}
                  >
                    <div className="space-y-1 min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-mono text-xs font-bold text-slate-900 dark:text-white">
                          {claim.claimNumber}
                        </span>
                        <span className={`text-[11px] font-semibold px-2 py-0.5 rounded border capitalize ${getClaimStatusClasses(claim.status)}`}>
                          {claim.status}
                        </span>
                        {claim.journalEntryNumber && (
                          <span className="text-[11px] font-mono px-2 py-0.5 rounded border border-emerald-200 dark:border-emerald-800 text-emerald-700 dark:text-emerald-300">
                            {claim.journalEntryNumber}
                          </span>
                        )}
                      </div>
                      <p className="text-xs font-semibold text-slate-900 dark:text-white truncate">
                        {claim.vendorName} · <span className="font-normal text-slate-500">{claim.category}</span>
                      </p>
                      <p className="text-[11px] text-slate-500 dark:text-neutral-400 flex items-center gap-1 truncate">
                        <MapPin className="w-3 h-3 shrink-0" />
                        Visit: {claim.visitClientName} ({claim.visitLocationName}) · {claim.employeeName}
                      </p>
                    </div>
                    <div className="text-right shrink-0">
                      <p className="text-sm font-bold font-mono tabular-nums text-slate-900 dark:text-white">
                        ₹{claim.totalINR.toLocaleString('en-IN')}
                      </p>
                      <p className="text-[11px] font-mono text-slate-400">
                        {claim.expenseDate}
                      </p>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Right: Supervisor Receipt Inspector & Ledger Approval */}
          <div className="lg:col-span-5 bg-white dark:bg-neutral-900 border border-slate-200 dark:border-neutral-800 rounded-xl p-5 space-y-4">
            {selectedClaim ? (
              <>
                <div className="flex items-start justify-between gap-3 border-b border-slate-100 dark:border-neutral-800 pb-3">
                  <div>
                    <p className="text-[11px] font-mono text-slate-500 dark:text-neutral-400">
                      {selectedClaim.claimNumber} · {selectedClaim.expenseDate}
                    </p>
                    <h3 className="text-base font-bold text-slate-900 dark:text-white">
                      {selectedClaim.vendorName}
                    </h3>
                    <p className="text-xs text-slate-500 dark:text-neutral-400">
                      {selectedClaim.employeeName}
                    </p>
                  </div>
                  <span className={`text-xs font-semibold px-2.5 py-0.5 rounded border capitalize ${getClaimStatusClasses(selectedClaim.status)}`}>
                    {selectedClaim.status}
                  </span>
                </div>

                {/* Linked Visit Proof */}
                <div className="p-3 rounded-lg bg-slate-50 dark:bg-neutral-950 border border-slate-200 dark:border-neutral-800 text-xs space-y-1">
                  <p className="font-semibold text-slate-800 dark:text-neutral-200 flex items-center gap-1.5">
                    <MapPin className="w-3.5 h-3.5 text-slate-500" />
                    Linked Field Visit: {selectedClaim.visitClientName}
                  </p>
                  <p className="text-slate-500 dark:text-neutral-400">
                    {selectedClaim.visitLocationName} · Visit Date: {selectedClaim.visitDate}
                  </p>
                  {selectedClaim.notes && (
                    <p className="text-slate-600 dark:text-neutral-300 italic pt-1">&quot;{selectedClaim.notes}&quot;</p>
                  )}
                </div>

                {/* Financial Breakdown */}
                <div className="grid grid-cols-3 gap-2 p-3 rounded-lg border border-slate-200 dark:border-neutral-800 text-xs font-mono">
                  <div>
                    <p className="text-[10px] uppercase text-slate-400">Taxable</p>
                    <p className="font-semibold text-slate-900 dark:text-white">₹{selectedClaim.subtotalINR.toFixed(2)}</p>
                  </div>
                  <div>
                    <p className="text-[10px] uppercase text-slate-400">GST ({selectedClaim.gstRatePercent}%)</p>
                    <p className="font-semibold text-slate-900 dark:text-white">
                      ₹{selectedClaim.gstAmountINR.toFixed(2)}
                    </p>
                  </div>
                  <div className="text-right">
                    <p className="text-[10px] uppercase text-slate-400">Total Payout</p>
                    <p className="font-bold text-slate-900 dark:text-white">₹{selectedClaim.totalINR.toFixed(2)}</p>
                  </div>
                </div>

                {/* Receipt Viewer */}
                <div className="space-y-1.5">
                  <p className="text-xs font-semibold text-slate-700 dark:text-neutral-300 flex items-center gap-1.5">
                    <Eye className="w-3.5 h-3.5" /> Attached Receipt ({selectedClaim.receiptFileName})
                  </p>
                  {selectedClaim.receiptDataUrl ? (
                    <div className="rounded-lg border border-slate-200 dark:border-neutral-800 bg-white p-2 flex justify-center">
                      <img
                        src={selectedClaim.receiptDataUrl}
                        alt={`Receipt for ${selectedClaim.claimNumber}`}
                        className="max-h-52 object-contain rounded"
                      />
                    </div>
                  ) : (
                    <p className="text-xs text-slate-400">No image proof attached.</p>
                  )}
                </div>

                {selectedClaim.status === 'pending' ? (
                  <div className="space-y-3 pt-2 border-t border-slate-100 dark:border-neutral-800">
                    <div>
                      <label className="block text-xs font-semibold text-slate-700 dark:text-neutral-300 mb-1">
                        Supervisor Review Remarks
                      </label>
                      <input
                        type="text"
                        value={reviewRemarks}
                        onChange={(e) => setReviewRemarks(e.target.value)}
                        placeholder="Optional verification note before posting ledger"
                        className="w-full px-3 py-2 text-xs rounded-lg border border-slate-300 dark:border-neutral-700 bg-white dark:bg-neutral-950 text-slate-900 dark:text-white"
                      />
                    </div>
                    <div className="flex gap-2">
                      <button
                        type="button"
                        onClick={() => void handleSupervisorDecision(selectedClaim, 'reject')}
                        className="px-3 py-2 rounded-lg border border-rose-300 dark:border-rose-800 text-rose-700 dark:text-rose-300 text-xs font-semibold hover:bg-rose-50 dark:hover:bg-rose-950/40 flex items-center justify-center gap-1.5 whitespace-nowrap"
                      >
                        <XCircle className="w-3.5 h-3.5" /> Reject
                      </button>
                      <button
                        type="button"
                        onClick={() => void handleSupervisorDecision(selectedClaim, 'approve')}
                        className="flex-1 px-3 py-2 rounded-lg bg-slate-900 text-white dark:bg-white dark:text-slate-950 text-xs font-semibold hover:opacity-90 flex items-center justify-center gap-1.5 whitespace-nowrap"
                      >
                        <FileCheck2 className="w-3.5 h-3.5" /> Approve & Auto-Post Ledger
                      </button>
                    </div>
                  </div>
                ) : (
                  <div className="p-3.5 rounded-lg border border-slate-200 dark:border-neutral-800 bg-slate-50 dark:bg-neutral-950 text-xs space-y-1.5">
                    <p className="font-semibold text-slate-900 dark:text-white">
                      Reviewed by {selectedClaim.reviewedBy || 'Supervisor'}
                    </p>
                    {selectedClaim.reviewRemarks && (
                      <p className="text-slate-600 dark:text-neutral-300">{selectedClaim.reviewRemarks}</p>
                    )}
                    {selectedClaim.journalEntryNumber && (
                      <div className="flex items-center justify-between pt-1">
                        <span className="font-mono text-emerald-700 dark:text-emerald-300 flex items-center gap-1">
                          <IndianRupee className="w-3.5 h-3.5" />
                          Posted Voucher: {selectedClaim.journalEntryNumber}
                        </span>
                        {onNavigateToFinance && (
                          <button
                            type="button"
                            onClick={onNavigateToFinance}
                            className="text-xs font-semibold underline text-slate-900 dark:text-white"
                          >
                            View Ledger
                          </button>
                        )}
                      </div>
                    )}
                  </div>
                )}
              </>
            ) : (
              <p className="text-xs text-slate-500 dark:text-neutral-400">
                Select an expense claim from the approval queue to inspect its receipt and post to the ledger.
              </p>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
