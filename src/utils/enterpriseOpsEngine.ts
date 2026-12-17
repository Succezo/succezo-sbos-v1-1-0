import type {
  AgreementVersionSnapshot,
  ArApAgingSnapshot,
  AgingBucketsSummary,
  DamageReturnRecord,
  HolidayCalendarItem,
  LeaveApprovalStep,
  OrgHierarchyNode,
  ProposalContractItem,
  TaxComplianceSummary,
  VendorBillLineComparison,
  VendorBillRecord,
} from '../types';

// ---------------------------------------------------------------------------
// 1. DRM Agreement Versioning, Diffing & Cryptographic Seal Helpers
// ---------------------------------------------------------------------------

export interface AgreementDiffLine {
  lineNumber: number;
  kind: 'same' | 'added' | 'removed';
  text: string;
}

export function computeAgreementLineDiff(previousText: string, currentText: string): AgreementDiffLine[] {
  const prevLines = String(previousText || '').split('\n');
  const nextLines = String(currentText || '').split('\n');
  const m = prevLines.length;
  const n = nextLines.length;

  // LCS matrix for accurate clause-by-clause redline diffing
  const dp: number[][] = Array.from({ length: m + 1 }, () => Array(n + 1).fill(0));
  for (let i = m - 1; i >= 0; i--) {
    for (let j = n - 1; j >= 0; j--) {
      if (prevLines[i] === nextLines[j]) {
        dp[i][j] = 1 + dp[i + 1][j + 1];
      } else {
        dp[i][j] = Math.max(dp[i + 1][j], dp[i][j + 1]);
      }
    }
  }

  const out: AgreementDiffLine[] = [];
  let i = 0;
  let j = 0;
  let lineNum = 1;
  while (i < m && j < n) {
    if (prevLines[i] === nextLines[j]) {
      out.push({ lineNumber: lineNum++, kind: 'same', text: prevLines[i] });
      i++;
      j++;
    } else if (dp[i + 1][j] >= dp[i][j + 1]) {
      out.push({ lineNumber: lineNum++, kind: 'removed', text: prevLines[i] });
      i++;
    } else {
      out.push({ lineNumber: lineNum++, kind: 'added', text: nextLines[j] });
      j++;
    }
  }
  while (i < m) {
    out.push({ lineNumber: lineNum++, kind: 'removed', text: prevLines[i++] });
  }
  while (j < n) {
    out.push({ lineNumber: lineNum++, kind: 'added', text: nextLines[j++] });
  }
  return out;
}

export function isAgreementImmutable(doc: Partial<ProposalContractItem>): boolean {
  if (doc.signingStage === 'dual_signed') return true;
  if (doc.status === 'signed' && Boolean(doc.drmExecutionSealHash || doc.counterpartySignature)) return true;
  return false;
}

export function createAgreementVersionSnapshot(
  doc: ProposalContractItem,
  savedBy: string,
  changeNote: string
): AgreementVersionSnapshot {
  return {
    version: doc.version,
    title: doc.title,
    scopeSummary: doc.scopeSummary,
    deliverables: [...(doc.deliverables || [])],
    clausesText: doc.clausesText || doc.scopeSummary,
    subtotalINR: doc.subtotalINR,
    gstRatePercent: doc.gstRatePercent,
    totalINR: doc.totalINR,
    savedAt: new Date().toISOString(),
    savedBy,
    changeNote,
  };
}

export async function computeSha256Hex(payload: string): Promise<string> {
  if (typeof globalThis.crypto !== 'undefined' && globalThis.crypto.subtle) {
    const digest = await globalThis.crypto.subtle.digest('SHA-256', new TextEncoder().encode(payload));
    return Array.from(new Uint8Array(digest))
      .map((b) => b.toString(16).padStart(2, '0'))
      .join('');
  }
  throw new Error('Secure agreement hashing requires HTTPS or localhost.');
}

export function canonicalizeAgreementSealPayload(doc: Partial<ProposalContractItem>): string {
  return JSON.stringify({
    id: doc.id,
    docNumber: doc.docNumber,
    version: doc.version,
    title: doc.title,
    clientName: doc.clientName,
    clientEmail: doc.clientEmail,
    subtotalINR: doc.subtotalINR,
    gstRatePercent: doc.gstRatePercent,
    totalINR: doc.totalINR,
    clausesText: doc.clausesText || doc.scopeSummary || '',
    managementSigner: doc.managementSignature?.signerName || '',
    managementHash: doc.managementSignature?.signatureHash || '',
    counterpartySigner: doc.counterpartySignature?.signerName || '',
    counterpartyHash: doc.counterpartySignature?.signatureHash || '',
  });
}

// ---------------------------------------------------------------------------
// 2. Zero-Trust Office IP CIDR & Field Mock-Location Anti-Spoof Engine
// ---------------------------------------------------------------------------

export function normalizeIpAddress(rawIp: string): string {
  const first = String(rawIp || '')
    .split(',')[0]
    .trim();
  if (!first) return '127.0.0.1';
  if (first === '::1') return '127.0.0.1';
  if (first.startsWith('::ffff:')) return first.slice(7);
  return first;
}

function ipv4ToUint32(ip: string): number | null {
  const parts = ip.split('.');
  if (parts.length !== 4) return null;
  let num = 0;
  for (const part of parts) {
    if (!/^\d{1,3}$/.test(part)) return null;
    const val = Number(part);
    if (val < 0 || val > 255) return null;
    num = (num << 8) + val;
  }
  return num >>> 0;
}

export function isIpAllowedByCidrList(rawClientIp: string, allowedCidrs: string[]): boolean {
  const clientIp = normalizeIpAddress(rawClientIp);
  if (!Array.isArray(allowedCidrs) || allowedCidrs.length === 0) return true;
  if (allowedCidrs.some((c) => c.trim() === '*' || c.trim() === '0.0.0.0/0')) return true;

  const clientInt = ipv4ToUint32(clientIp);
  for (const rawEntry of allowedCidrs) {
    const entry = rawEntry.trim();
    if (!entry) continue;
    if (entry === clientIp) return true;
    const [netIp, maskStr] = entry.split('/');
    if (!maskStr) {
      if (netIp === clientIp) return true;
      continue;
    }
    const maskBits = Number(maskStr);
    const netInt = ipv4ToUint32(netIp);
    if (clientInt === null || netInt === null || !Number.isInteger(maskBits) || maskBits < 0 || maskBits > 32) {
      continue;
    }
    const mask = maskBits === 0 ? 0 : (0xffffffff << (32 - maskBits)) >>> 0;
    if ((clientInt & mask) === (netInt & mask)) {
      return true;
    }
  }
  return false;
}

export function haversineDistanceKm(lat1: number, lng1: number, lat2: number, lng2: number): number {
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const R = 6371;
  const dLat = toRad(lat2 - lat1);
  const dLng = toRad(lng2 - lng1);
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLng / 2) * Math.sin(dLng / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return Number((R * c).toFixed(3));
}

export interface MockLocationEvaluationInput {
  lat: number;
  lng: number;
  accuracyMeters: number;
  isMockProvider?: boolean;
  androidBridgeMockFlag?: boolean;
  speedMps?: number | null;
  altitudeMeters?: number | null;
  previousPunch?: {
    lat: number;
    lng: number;
    timestampIso: string;
  };
  maxVelocityKmh?: number;
}

export interface MockLocationEvaluationResult {
  blocked: boolean;
  spoofSignals: string[];
  velocityKmh?: number;
}

export function evaluateMockLocationRisk(input: MockLocationEvaluationInput): MockLocationEvaluationResult {
  const signals: string[] = [];
  const lat = Number(input.lat);
  const lng = Number(input.lng);
  const accuracy = Number(input.accuracyMeters);
  const maxVel = Math.max(40, Number(input.maxVelocityKmh || 180));

  if (input.isMockProvider) {
    signals.push('Android Location.isFromMockProvider() returned true');
  }
  if (input.androidBridgeMockFlag) {
    signals.push('Android WebView MockLocationGuard reported active spoofing app');
  }
  if (!Number.isFinite(lat) || !Number.isFinite(lng) || (Math.abs(lat) < 0.0001 && Math.abs(lng) < 0.0001)) {
    signals.push('Null Island (0,0) or non-finite coordinates detected');
  }
  if (lat < -90 || lat > 90 || lng < -180 || lng > 180) {
    signals.push('Out-of-bounds geographic coordinate range');
  }
  if (!Number.isFinite(accuracy) || accuracy <= 0) {
    signals.push('Synthetic 0m GPS accuracy (emulated location provider signature)');
  } else if (accuracy > 2000) {
    signals.push(`Coarse cell-tower/VPN location drift (${Math.round(accuracy)}m accuracy)`);
  }
  if (
    input.altitudeMeters !== undefined &&
    input.altitudeMeters !== null &&
    input.altitudeMeters === 0 &&
    input.speedMps === 0 &&
    accuracy <= 1.5
  ) {
    signals.push('Static synthetic telemetry fingerprint (altitude=0, speed=0, accuracy<=1.5m)');
  }

  let velocityKmh: number | undefined;
  if (
    input.previousPunch &&
    Number.isFinite(input.previousPunch.lat) &&
    Number.isFinite(input.previousPunch.lng) &&
    Number.isFinite(lat) &&
    Number.isFinite(lng)
  ) {
    const prevTime = Date.parse(input.previousPunch.timestampIso);
    const nowTime = Date.now();
    const elapsedHours = Math.max(1 / 3600, (nowTime - prevTime) / 3600_000);
    const distKm = haversineDistanceKm(input.previousPunch.lat, input.previousPunch.lng, lat, lng);
    velocityKmh = Number((distKm / elapsedHours).toFixed(1));
    if (distKm > 1 && velocityKmh > maxVel) {
      signals.push(`Impossible transit velocity (${velocityKmh} km/h over ${distKm} km)`);
    }
  }

  return {
    blocked: signals.length > 0,
    spoofSignals: signals,
    velocityKmh,
  };
}

export interface OfficeLocationSecurityInput extends MockLocationEvaluationInput {
  geofenceCenterLat?: number;
  geofenceCenterLng?: number;
  geofenceRadiusMeters?: number;
  blockMockGpsEnabled?: boolean;
}

export interface OfficeLocationSecurityResult {
  verified: boolean;
  blocked: boolean;
  withinGeofence: boolean;
  distanceMeters: number;
  geofenceRadiusMeters: number;
  mockDetected: boolean;
  spoofSignals: string[];
  violations: string[];
  velocityKmh?: number;
  alertType?: 'mock_gps_detected' | 'velocity_anomaly' | 'geofence_violation';
  alertSeverity?: 'critical' | 'high';
  alertTitle?: string;
  alertDetail?: string;
}

export function evaluateOfficeLocationSecurity(
  input: OfficeLocationSecurityInput
): OfficeLocationSecurityResult {
  const centerLat = Number(input.geofenceCenterLat ?? 19.0652);
  const centerLng = Number(input.geofenceCenterLng ?? 72.8647);
  const radiusMeters = Math.max(25, Number(input.geofenceRadiusMeters ?? 500));
  const lat = Number(input.lat);
  const lng = Number(input.lng);

  const finiteCoords = Number.isFinite(lat) && Number.isFinite(lng);
  const distanceKm = finiteCoords ? haversineDistanceKm(lat, lng, centerLat, centerLng) : Infinity;
  const distanceMeters = Number.isFinite(distanceKm) ? Math.round(distanceKm * 1000) : 9999999;
  const withinGeofence = finiteCoords && distanceMeters <= radiusMeters;

  const shouldCheckMock = input.blockMockGpsEnabled !== false;
  const mockRisk = shouldCheckMock
    ? evaluateMockLocationRisk(input)
    : {
        blocked: Boolean(input.isMockProvider || input.androidBridgeMockFlag),
        spoofSignals: [
          ...(input.isMockProvider ? ['Android Location.isFromMockProvider() returned true'] : []),
          ...(input.androidBridgeMockFlag ? ['Android WebView MockLocationGuard reported active spoofing app'] : []),
        ],
        velocityKmh: undefined,
      };

  const violations: string[] = [...mockRisk.spoofSignals];
  if (!withinGeofence) {
    violations.push(
      `Coordinates (${lat.toFixed(4)}, ${lng.toFixed(4)}) are ${distanceMeters.toLocaleString('en-IN')}m from office geofence center (max ${radiusMeters}m allowed)`
    );
  }

  const verified = withinGeofence && !mockRisk.blocked;
  let alertType: OfficeLocationSecurityResult['alertType'];
  let alertSeverity: OfficeLocationSecurityResult['alertSeverity'];
  let alertTitle: string | undefined;
  let alertDetail: string | undefined;

  if (!verified) {
    const hasVelocityViolation = mockRisk.spoofSignals.some((s) => s.includes('Impossible transit velocity'));
    if (mockRisk.blocked && hasVelocityViolation && mockRisk.spoofSignals.length === 1) {
      alertType = 'velocity_anomaly';
      alertSeverity = 'critical';
      alertTitle = 'GPS Velocity Anomaly Blocked';
    } else if (mockRisk.blocked) {
      alertType = 'mock_gps_detected';
      alertSeverity = 'critical';
      alertTitle = 'Mock GPS / Location Spoofing Blocked';
    } else {
      alertType = 'geofence_violation';
      alertSeverity = 'high';
      alertTitle = `Office Geofence Breach (${distanceMeters}m > ${radiusMeters}m)`;
    }
    alertDetail = violations.join(' | ');
  }

  return {
    verified,
    blocked: !verified,
    withinGeofence,
    distanceMeters,
    geofenceRadiusMeters: radiusMeters,
    mockDetected: mockRisk.blocked,
    spoofSignals: mockRisk.spoofSignals,
    violations,
    velocityKmh: mockRisk.velocityKmh,
    alertType,
    alertSeverity,
    alertTitle,
    alertDetail,
  };
}

// ---------------------------------------------------------------------------
// 3. Hierarchy Approval Chain & Holiday-Excluded Leave Counting
// ---------------------------------------------------------------------------

export function countWorkingDaysExcludingHolidays(
  startDateIso: string,
  endDateIso: string,
  holidays: HolidayCalendarItem[],
  region = 'All'
): { workingDays: number; holidaysExcluded: string[] } {
  const start = new Date(`${startDateIso}T00:00:00Z`);
  const end = new Date(`${endDateIso}T00:00:00Z`);
  if (Number.isNaN(start.getTime()) || Number.isNaN(end.getTime()) || end < start) {
    return { workingDays: 0, holidaysExcluded: [] };
  }

  const holidayMap = new Map<string, string>();
  for (const h of holidays) {
    const matchesRegion =
      h.holidayType === 'national' ||
      h.region === 'All' ||
      h.region.toLowerCase() === region.toLowerCase();
    if (matchesRegion) {
      holidayMap.set(h.date, h.name);
    }
  }

  let workingDays = 0;
  const holidaysExcluded: string[] = [];
  const cursor = new Date(start);
  let safety = 0;
  while (cursor <= end && safety < 366) {
    safety++;
    const dayOfWeek = cursor.getUTCDay(); // 0=Sun, 6=Sat
    const dateKey = cursor.toISOString().slice(0, 10);
    if (dayOfWeek !== 0 && dayOfWeek !== 6) {
      const holName = holidayMap.get(dateKey);
      if (holName) {
        holidaysExcluded.push(`${dateKey}: ${holName}`);
      } else {
        workingDays++;
      }
    }
    cursor.setUTCDate(cursor.getUTCDate() + 1);
  }

  return { workingDays, holidaysExcluded };
}

export function buildLeaveApprovalChain(
  employeeId: string,
  nodes: OrgHierarchyNode[],
  levelsRequired = 2
): LeaveApprovalStep[] {
  const byEmp = new Map<string, OrgHierarchyNode>(nodes.map((n) => [n.employeeId, n]));
  const chain: LeaveApprovalStep[] = [];
  const visited = new Set<string>([employeeId]);

  let current = byEmp.get(employeeId);
  let level = 1;
  while (current?.reportsToEmployeeId && level <= levelsRequired) {
    const supervisor = byEmp.get(current.reportsToEmployeeId);
    if (!supervisor || visited.has(supervisor.employeeId)) break;
    visited.add(supervisor.employeeId);
    chain.push({
      level,
      approverEmployeeId: supervisor.employeeId,
      approverName: supervisor.employeeName,
      approverRole: supervisor.tierRole,
      status: 'pending',
    });
    current = supervisor;
    level++;
  }

  // Fallback to top Director/Dept Head if hierarchy tree is shorter than required levels
  if (chain.length === 0) {
    const director = nodes.find(
      (n) => n.employeeId !== employeeId && (n.tierRole === 'Director' || n.tierRole === 'Dept Head')
    );
    if (director) {
      chain.push({
        level: 1,
        approverEmployeeId: director.employeeId,
        approverName: director.employeeName,
        approverRole: director.tierRole,
        status: 'pending',
      });
    }
  }

  return chain;
}

// ---------------------------------------------------------------------------
// 4. Procurement 3-Way Match + AR/AP Aging & GSTR-1/3B/TDS Analytics
// ---------------------------------------------------------------------------

export function evaluateThreeWayMatch(params: {
  poItems: Array<{ sku: string; title: string; quantity: number; unitCostINR: number }>;
  grnReceivedMap?: Record<string, number>;
  billItems: Array<{ sku: string; title?: string; quantity: number; unitCostINR: number }>;
  toleranceINR?: number;
}): {
  matchStatus: 'matched' | 'price_variance' | 'qty_variance';
  varianceINR: number;
  comparisons: VendorBillLineComparison[];
} {
  const tolerance = Number(params.toleranceINR ?? 1);
  const comparisons: VendorBillLineComparison[] = [];
  let totalVariance = 0;
  let hasQtyVariance = false;
  let hasPriceVariance = false;

  for (const billItem of params.billItems) {
    const poLine = params.poItems.find((p) => p.sku === billItem.sku);
    const poQty = Number(poLine?.quantity || 0);
    const grnQty =
      params.grnReceivedMap && params.grnReceivedMap[billItem.sku] !== undefined
        ? Number(params.grnReceivedMap[billItem.sku])
        : poQty;
    const billQty = Number(billItem.quantity || 0);
    const poCost = Number(poLine?.unitCostINR || 0);
    const billCost = Number(billItem.unitCostINR || 0);

    const qtyVariance = billQty - grnQty;
    const priceVarianceINR = Number(((billCost - poCost) * billQty).toFixed(2));
    totalVariance += priceVarianceINR + qtyVariance * poCost;

    let lineStatus: VendorBillLineComparison['lineStatus'] = 'matched';
    if (qtyVariance !== 0 || billQty > poQty) {
      lineStatus = 'qty_variance';
      hasQtyVariance = true;
    } else if (Math.abs(priceVarianceINR) > tolerance) {
      lineStatus = 'price_variance';
      hasPriceVariance = true;
    }

    comparisons.push({
      sku: billItem.sku,
      title: billItem.title || poLine?.title || billItem.sku,
      poQty,
      grnQty,
      billQty,
      poUnitCostINR: poCost,
      billUnitCostINR: billCost,
      qtyVariance,
      priceVarianceINR,
      lineStatus,
    });
  }

  return {
    matchStatus: hasQtyVariance ? 'qty_variance' : hasPriceVariance ? 'price_variance' : 'matched',
    varianceINR: Number(totalVariance.toFixed(2)),
    comparisons,
  };
}

function addToAgingBucket(summary: AgingBucketsSummary, dueDateIso: string, outstandingINR: number, asOfMs: number) {
  if (outstandingINR <= 0.01) return;
  const dueMs = Date.parse(dueDateIso || new Date(asOfMs).toISOString());
  const overdueDays = Math.floor((asOfMs - dueMs) / 86400_000);
  if (overdueDays <= 0) summary.current = Number((summary.current + outstandingINR).toFixed(2));
  else if (overdueDays <= 30) summary.days_1_30 = Number((summary.days_1_30 + outstandingINR).toFixed(2));
  else if (overdueDays <= 60) summary.days_31_60 = Number((summary.days_31_60 + outstandingINR).toFixed(2));
  else if (overdueDays <= 90) summary.days_61_90 = Number((summary.days_61_90 + outstandingINR).toFixed(2));
  else summary.days_90_plus = Number((summary.days_90_plus + outstandingINR).toFixed(2));

  summary.total = Number((summary.total + outstandingINR).toFixed(2));
  summary.count += 1;
}

export function computeArApAgingAndTaxSummary(params: {
  invoices: Array<Record<string, any>>;
  vendorBills: VendorBillRecord[];
  purchaseOrders?: Array<Record<string, any>>;
  damageReturns: DamageReturnRecord[];
  expenses?: Array<Record<string, any>>;
  asOfDate?: string;
}): { aging: ArApAgingSnapshot; tax: TaxComplianceSummary } {
  const asOfDate = params.asOfDate || new Date().toISOString().slice(0, 10);
  const asOfMs = Date.parse(`${asOfDate}T23:59:59Z`);

  const receivables: AgingBucketsSummary = {
    current: 0,
    days_1_30: 0,
    days_31_60: 0,
    days_61_90: 0,
    days_90_plus: 0,
    total: 0,
    count: 0,
  };
  const payables: AgingBucketsSummary = {
    current: 0,
    days_1_30: 0,
    days_31_60: 0,
    days_61_90: 0,
    days_90_plus: 0,
    total: 0,
    count: 0,
  };

  let gstr1OutwardTaxableINR = 0;
  let gstr1OutputCgstINR = 0;
  let gstr1OutputSgstINR = 0;
  let gstr1OutputIgstINR = 0;

  for (const inv of params.invoices) {
    const due = Number(inv.balanceDueINR ?? 0);
    addToAgingBucket(receivables, String(inv.dueDate || inv.issueDate || asOfDate), due, asOfMs);
    gstr1OutwardTaxableINR += Number(inv.subtotalINR || 0);
    const gst = Number(inv.gstAmountINR || 0);
    if (inv.interState) {
      gstr1OutputIgstINR += Number(inv.igstINR ?? gst);
    } else {
      gstr1OutputCgstINR += Number(inv.cgstINR ?? gst / 2);
      gstr1OutputSgstINR += Number(inv.sgstINR ?? gst / 2);
    }
  }

  let gstr3bEligibleItcINR = 0;
  const tdsSectionMap = new Map<string, { amountINR: number; count: number }>();

  for (const bill of params.vendorBills) {
    addToAgingBucket(payables, bill.dueDate || bill.billDate || asOfDate, Number(bill.balancePayableINR || 0), asOfMs);
    gstr3bEligibleItcINR += Number(bill.gstInputINR || 0);
    if (bill.tdsSection && bill.tdsSection !== 'None' && bill.tdsAmountINR > 0) {
      const prev = tdsSectionMap.get(bill.tdsSection) || { amountINR: 0, count: 0 };
      tdsSectionMap.set(bill.tdsSection, {
        amountINR: Number((prev.amountINR + bill.tdsAmountINR).toFixed(2)),
        count: prev.count + 1,
      });
    }
  }

  for (const exp of params.expenses || []) {
    if (exp.itcEligible) {
      gstr3bEligibleItcINR += Number(exp.gstAmountINR || 0);
    }
  }

  // Fallback for received POs that have not yet been converted to a VendorBill
  const billedPoIds = new Set(params.vendorBills.map((b) => b.poId));
  for (const po of params.purchaseOrders || []) {
    if (po.status === 'received' && !billedPoIds.has(String(po.id))) {
      const payable = Number(po.totalPayableINR || Number(po.totalEstimatedCostINR || 0) * 1.18);
      addToAgingBucket(payables, String(po.expectedDeliveryDate || asOfDate), payable, asOfMs);
      gstr3bEligibleItcINR += Number(po.totalEstimatedCostINR || 0) * 0.18;
    }
  }

  let itcReversalReturnsDamage = 0;
  let outputGstReductionSalesReturn = 0;
  for (const dr of params.damageReturns) {
    if (dr.returnType === 'sales_return_rma') {
      outputGstReductionSalesReturn += Number(dr.gstReversalINR || 0);
    } else {
      itcReversalReturnsDamage += Number(dr.gstReversalINR || 0);
    }
  }

  const gstr1TotalOutputGstINR = Math.max(
    0,
    Number((gstr1OutputCgstINR + gstr1OutputSgstINR + gstr1OutputIgstINR - outputGstReductionSalesReturn).toFixed(2))
  );
  const gstr3bNetItcINR = Math.max(0, Number((gstr3bEligibleItcINR - itcReversalReturnsDamage).toFixed(2)));
  const netGstPayableINR = Number((gstr1TotalOutputGstINR - gstr3bNetItcINR).toFixed(2));
  const tdsBySection = Array.from(tdsSectionMap.entries()).map(([section, info]) => ({
    section,
    amountINR: info.amountINR,
    count: info.count,
  }));
  const tdsPayableTotalINR = Number(tdsBySection.reduce((s, r) => s + r.amountINR, 0).toFixed(2));

  return {
    aging: { asOfDate, receivables, payables },
    tax: {
      gstr1OutwardTaxableINR: Number(gstr1OutwardTaxableINR.toFixed(2)),
      gstr1OutputCgstINR: Number(gstr1OutputCgstINR.toFixed(2)),
      gstr1OutputSgstINR: Number(gstr1OutputSgstINR.toFixed(2)),
      gstr1OutputIgstINR: Number(gstr1OutputIgstINR.toFixed(2)),
      gstr1TotalOutputGstINR,
      gstr3bEligibleItcINR: Number(gstr3bEligibleItcINR.toFixed(2)),
      gstr3bItcReversalINR: Number(itcReversalReturnsDamage.toFixed(2)),
      gstr3bNetItcINR,
      netGstPayableINR,
      tdsPayableTotalINR,
      tdsBySection,
    },
  };
}

// ---------------------------------------------------------------------------
// 6. Multi-Industry Domain Calculators (Dairy, Pharma FEFO, Bullion, Fleet)
// ---------------------------------------------------------------------------

export function computeDairyMilkPayout(params: {
  liters: number;
  fatPercent: number;
  snfPercent: number;
  fatRatePerKgINR?: number;
  snfRatePerKgINR?: number;
}): {
  ratePerLiterINR: number;
  totalPayoutINR: number;
  grade: 'A1 Premium' | 'Standard Co-op' | 'Low Fat Review';
} {
  const liters = Math.max(0, Number(params.liters || 0));
  const fat = Math.max(0, Number(params.fatPercent || 0));
  const snf = Math.max(0, Number(params.snfPercent || 0));
  const fatRate = Number(params.fatRatePerKgINR ?? 420);
  const snfRate = Number(params.snfRatePerKgINR ?? 260);
  const ratePerLiterINR = Number(((fat / 100) * fatRate + (snf / 100) * snfRate).toFixed(2));
  const totalPayoutINR = Number((liters * ratePerLiterINR).toFixed(2));
  const grade = fat >= 6.0 && snf >= 8.5 ? 'A1 Premium' : fat >= 3.5 && snf >= 7.8 ? 'Standard Co-op' : 'Low Fat Review';
  return { ratePerLiterINR, totalPayoutINR, grade };
}

export function classifyPharmaBatchExpiry(
  expiryDateIso: string,
  asOfIso: string = new Date().toISOString().slice(0, 10)
): {
  status: 'expired' | 'critical_30d' | 'warning_90d' | 'valid';
  daysToExpiry: number;
  dispenseBlocked: boolean;
} {
  const expMs = Date.parse(`${String(expiryDateIso).slice(0, 10)}T00:00:00Z`);
  const refMs = Date.parse(`${String(asOfIso).slice(0, 10)}T00:00:00Z`);
  if (Number.isNaN(expMs) || Number.isNaN(refMs)) {
    return { status: 'expired', daysToExpiry: -1, dispenseBlocked: true };
  }
  const daysToExpiry = Math.floor((expMs - refMs) / 86_400_000);
  if (daysToExpiry < 0) {
    return { status: 'expired', daysToExpiry, dispenseBlocked: true };
  }
  if (daysToExpiry <= 30) {
    return { status: 'critical_30d', daysToExpiry, dispenseBlocked: false };
  }
  if (daysToExpiry <= 90) {
    return { status: 'warning_90d', daysToExpiry, dispenseBlocked: false };
  }
  return { status: 'valid', daysToExpiry, dispenseBlocked: false };
}

export function computeJewelleryBullionQuote(params: {
  netWeightGrams: number;
  purityKarat: 24 | 22 | 18 | 14;
  ratePerGram24kINR: number;
  makingChargePerGramINR: number;
  wastagePercent?: number;
  gstRatePercent?: number;
}): {
  purityFactor: number;
  metalValueINR: number;
  wastageValueINR: number;
  makingChargesINR: number;
  taxableValueINR: number;
  gstAmountINR: number;
  totalPayableINR: number;
} {
  const grams = Math.max(0, Number(params.netWeightGrams || 0));
  const purityFactor =
    params.purityKarat === 24 ? 0.999 : params.purityKarat === 22 ? 0.916 : params.purityKarat === 18 ? 0.75 : 0.585;
  const effectiveRate = Number(params.ratePerGram24kINR || 0) * purityFactor;
  const metalValueINR = Number((grams * effectiveRate).toFixed(2));
  const wastageValueINR = Number(((metalValueINR * Number(params.wastagePercent ?? 0)) / 100).toFixed(2));
  const makingChargesINR = Number((grams * Number(params.makingChargePerGramINR || 0)).toFixed(2));
  const taxableValueINR = Number((metalValueINR + wastageValueINR + makingChargesINR).toFixed(2));
  const gstRate = Number(params.gstRatePercent ?? 3);
  const gstAmountINR = Number(((taxableValueINR * gstRate) / 100).toFixed(2));
  const totalPayableINR = Number((taxableValueINR + gstAmountINR).toFixed(2));
  return {
    purityFactor,
    metalValueINR,
    wastageValueINR,
    makingChargesINR,
    taxableValueINR,
    gstAmountINR,
    totalPayableINR,
  };
}

export function computeFleetTripMargin(params: {
  freightRevenueINR: number;
  dieselINR: number;
  tollFastagINR: number;
  driverAllowanceINR: number;
  distanceKm: number;
}): {
  totalExpenseINR: number;
  netMarginINR: number;
  marginPercent: number;
  costPerKmINR: number;
} {
  const revenue = Math.max(0, Number(params.freightRevenueINR || 0));
  const totalExpenseINR = Number(
    (
      Math.max(0, Number(params.dieselINR || 0)) +
      Math.max(0, Number(params.tollFastagINR || 0)) +
      Math.max(0, Number(params.driverAllowanceINR || 0))
    ).toFixed(2)
  );
  const netMarginINR = Number((revenue - totalExpenseINR).toFixed(2));
  const marginPercent = revenue > 0 ? Number(((netMarginINR / revenue) * 100).toFixed(1)) : 0;
  const dist = Math.max(1, Number(params.distanceKm || 1));
  const costPerKmINR = Number((totalExpenseINR / dist).toFixed(2));
  return { totalExpenseINR, netMarginINR, marginPercent, costPerKmINR };
}

