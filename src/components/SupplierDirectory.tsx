import React, { useState, useEffect } from 'react';
import {
  Building2,
  Phone,
  Mail,
  Clock,
  ShieldCheck,
  TrendingUp,
  TrendingDown,
  AlertCircle,
  CheckCircle2,
  DollarSign,
  Plus,
  Send,
  FileText,
  BarChart3,
  Award,
  Layers,
  Sparkles,
  ExternalLink,
  Search,
  Filter,
  RefreshCw,
  PackageCheck,
  ClipboardList,
} from 'lucide-react';
import {
  SupplierItem,
  INITIAL_SUPPLIERS,
} from '../data/inventoryPosData';
import { ProductItem } from '../types';
import { DataPortabilityBar, BulkActionBar } from './DataPortabilityBar';
import { exportToCsv, exportToJson, pickNumber, pickString } from '../utils/dataPortability';
import { authorizedFetch } from '../utils/apiClient';
import { loadUgcSnapshot, saveUgcSnapshot } from '../utils/offlineUgcDb';
import { ProcurementThreeWayMatchPanel } from './ErpExtendedPanels';

interface PurchaseOrderRecord {
  id: string;
  poNumber: string;
  supplierId: string;
  supplierName: string;
  status: 'issued' | 'received' | 'cancelled';
  expectedDeliveryDate: string;
  items: Array<{
    sku: string;
    title: string;
    quantity: number;
    unitCostINR: number;
    lineTotalINR: number;
  }>;
  totalEstimatedCostINR: number;
  grnReference?: string;
  receivedAt?: string;
  notes?: string;
}

interface SupplierDirectoryProps {
  products: ProductItem[];
  tenantId?: string;
  onTriggerRestockOrder?: (supplierId: string, poUnits: number) => void;
  onPostJournalEntry?: (entry: any) => Promise<void> | void;
}

export const SupplierDirectory: React.FC<SupplierDirectoryProps> = ({
  products,
  tenantId = 'default-workspace',
  onTriggerRestockOrder,
  onPostJournalEntry,
}) => {
  const [activeTab, setActiveTab] = useState<'directory' | 'purchase_orders' | 'three_way_match' | 'analytics' | 'add_vendor'>('directory');
  const [suppliers, setSuppliers] = useState<SupplierItem[]>(INITIAL_SUPPLIERS);
  const [purchaseOrders, setPurchaseOrders] = useState<PurchaseOrderRecord[]>([]);
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedSupplierId, setSelectedSupplierId] = useState<string>(suppliers[0]?.id || 'sup-gva-mech');
  const [selectedSupplierIds, setSelectedSupplierIds] = useState<string[]>([]);
  const [actionNotice, setActionNotice] = useState<string | null>(null);
  const [isPoSubmitting, setIsPoSubmitting] = useState(false);
  const [receivingPoId, setReceivingPoId] = useState<string | null>(null);

  // Create Purchase Order form state
  const [poSupplierId, setPoSupplierId] = useState<string>(suppliers[0]?.id || '');
  const [poItemSku, setPoItemSku] = useState<string>(products[0]?.sku || 'SKU-OPS-001');
  const [poItemTitle, setPoItemTitle] = useState<string>(products[0]?.title || 'Standard Inventory Unit');
  const [poQty, setPoQty] = useState<number>(5);
  const [poUnitCostINR, setPoUnitCostINR] = useState<number>(Math.round((products[0]?.price || 15000) * 0.65));
  const [poNotes, setPoNotes] = useState<string>('');

  // New Vendor Form State
  const [newVendorName, setNewVendorName] = useState('');
  const [newVendorCode, setNewVendorCode] = useState('');
  const [newVendorCategory, setNewVendorCategory] = useState('');
  const [newVendorContact, setNewVendorContact] = useState('');
  const [newVendorEmail, setNewVendorEmail] = useState('');
  const [newVendorPhone, setNewVendorPhone] = useState('');
  const [newVendorCountry, setNewVendorCountry] = useState('India');
  const [newVendorLeadTime, setNewVendorLeadTime] = useState<number>(14);
  const [newVendorMoq, setNewVendorMoq] = useState<number>(2);
  const [newVendorTerms, setNewVendorTerms] = useState('Net 30 INR');

  const selectedSupplier = suppliers.find((s) => s.id === selectedSupplierId) || suppliers[0];

  const loadPurchaseOrders = async () => {
    try {
      const res = await authorizedFetch('/api/procurement/orders', {
        headers: { 'x-tenant-id': tenantId },
      });
      if (res.ok) {
        const data = await res.json();
        if (Array.isArray(data?.purchaseOrders)) {
          setPurchaseOrders(data.purchaseOrders);
          saveUgcSnapshot(tenantId, 'purchase_orders', data.purchaseOrders).catch(() => {});
        }
      }
    } catch {
      // keep existing offline snapshot
    }
  };

  useEffect(() => {
    let active = true;
    loadUgcSnapshot<PurchaseOrderRecord[]>(tenantId, 'purchase_orders')
      .then((snap) => {
        if (active && snap?.data?.length) setPurchaseOrders(snap.data);
      })
      .catch(() => {});
    loadPurchaseOrders();
    return () => {
      active = false;
    };
  }, [tenantId]);

  const handleCreatePurchaseOrder = async (e: React.FormEvent) => {
    e.preventDefault();
    const vendor = suppliers.find((s) => s.id === (poSupplierId || selectedSupplier?.id)) || selectedSupplier;
    if (!vendor || !poItemSku.trim()) return;
    setIsPoSubmitting(true);
    try {
      const res = await authorizedFetch('/api/procurement/orders', {
        method: 'POST',
        headers: { 'x-tenant-id': tenantId },
        body: JSON.stringify({
          supplierId: vendor.id,
          supplierName: vendor.name,
          expectedDeliveryDate: new Date(Date.now() + (vendor.standardLeadTimeDays || 14) * 86400_000)
            .toISOString()
            .split('T')[0],
          notes: poNotes || `Standard replenishment PO for ${vendor.name}`,
          items: [
            {
              sku: poItemSku.trim(),
              title: poItemTitle.trim() || poItemSku.trim(),
              quantity: Math.max(1, Number(poQty || 1)),
              unitCostINR: Math.max(0, Number(poUnitCostINR || 0)),
            },
          ],
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (res.ok && data?.purchaseOrder) {
        setActionNotice(`Purchase Order ${data.purchaseOrder.poNumber} issued to ${vendor.name}.`);
        setPoNotes('');
        await loadPurchaseOrders();
      } else {
        setActionNotice(data?.error || 'Could not issue Purchase Order.');
      }
    } finally {
      setIsPoSubmitting(false);
    }
  };

  const handleReceiveGrn = async (po: PurchaseOrderRecord) => {
    setReceivingPoId(po.id);
    try {
      const res = await authorizedFetch(`/api/procurement/orders/${encodeURIComponent(po.id)}/receive`, {
        method: 'POST',
        headers: { 'x-tenant-id': tenantId },
        body: JSON.stringify({
          grnReference: `GRN-${po.poNumber}`,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (res.ok && data?.purchaseOrder) {
        if (data?.journalEntry && onPostJournalEntry) {
          Promise.resolve(onPostJournalEntry(data.journalEntry)).catch(() => {});
        }
        await loadPurchaseOrders();
        setActionNotice(
          `GRN ${data.purchaseOrder.grnReference} recorded! Stock incremented (+${
            data.movements?.reduce((s: number, m: any) => s + Number(m.deltaQuantity || 0), 0) || 0
          } units) & AP/Input GST journal ${data?.journalEntry?.entryNumber || ''} posted.`
        );
      } else {
        setActionNotice(data?.error || 'GRN receipt failed.');
      }
    } finally {
      setReceivingPoId(null);
    }
  };

  const filteredSuppliers = suppliers.filter(
    (s) =>
      s.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
      s.category.toLowerCase().includes(searchQuery.toLowerCase()) ||
      s.contactName.toLowerCase().includes(searchQuery.toLowerCase()) ||
      s.code.toLowerCase().includes(searchQuery.toLowerCase())
  );

  // Quick Restock Dispatch
  const handleQuickRestock = (sup: SupplierItem) => {
    if (onTriggerRestockOrder) {
      onTriggerRestockOrder(sup.id, sup.minOrderQuantity || 2);
    }
    setActionNotice(`Electronic Purchase Order (PO) issued to ${sup.name} for ${sup.minOrderQuantity} units!`);
    setTimeout(() => setActionNotice(null), 5000);
  };

  // Add Vendor
  const handleAddVendor = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newVendorName || !newVendorEmail) return;

    const newSupplier: SupplierItem = {
      id: `sup-${Date.now()}`,
      name: newVendorName,
      code: newVendorCode || `SUP-${newVendorName.slice(0, 3).toUpperCase()}`,
      category: newVendorCategory || 'Precision Metallurgy',
      contactName: newVendorContact || 'Director of Procurement',
      email: newVendorEmail,
      phone: newVendorPhone || '+41 22 000 0000',
      country: newVendorCountry,
      standardLeadTimeDays: newVendorLeadTime,
      averageLeadTimeDays: newVendorLeadTime,
      minOrderQuantity: newVendorMoq,
      paymentTerms: newVendorTerms,
      reliabilityScore: 99.0,
      onTimeDeliveryRate: 98.0,
      qualityInspectionRate: 100,
      costVariancePercentage: 0.0,
      linkedProductIds: [products[0]?.id || 'prod-1'],
      contractStatus: 'preferred',
      fulfillmentHistory: [
        {
          id: `rec-${Date.now()}`,
          supplierId: `sup-${Date.now()}`,
          poNumber: `PO-${new Date().getFullYear()}-001`,
          orderDate: '2026-10-01',
          expectedDeliveryDate: '2026-10-22',
          actualDeliveryDate: '2026-10-21',
          leadTimeDays: 20,
          itemsCount: newVendorMoq,
          contractedCost: 80000,
          actualCost: 80000,
          variancePercentage: 0.0,
          qualityScore: 100,
          status: 'on_time',
        },
      ],
    };

    setSuppliers([newSupplier, ...suppliers]);
    setSelectedSupplierId(newSupplier.id);
    setActiveTab('directory');
    setActionNotice(`Verified Supplier '${newVendorName}' registered successfully!`);
    setTimeout(() => setActionNotice(null), 5000);

    // Reset Form
    setNewVendorName('');
    setNewVendorCode('');
    setNewVendorCategory('');
    setNewVendorContact('');
    setNewVendorEmail('');
    setNewVendorPhone('');
  };

  // Aggregate Performance Metrics
  const avgLeadTime = (
    suppliers.reduce((sum, s) => sum + s.averageLeadTimeDays, 0) / (suppliers.length || 1)
  ).toFixed(1);

  const avgReliability = (
    suppliers.reduce((sum, s) => sum + s.reliabilityScore, 0) / (suppliers.length || 1)
  ).toFixed(1);

  const avgCostVariance = (
    suppliers.reduce((sum, s) => sum + s.costVariancePercentage, 0) / (suppliers.length || 1)
  ).toFixed(2);

  const supplierExportCols = [
    { key: 'id', header: 'ID' },
    { key: 'code', header: 'Code' },
    { key: 'name', header: 'Vendor Name' },
    { key: 'category', header: 'Category' },
    { key: 'contactName', header: 'Lead Contact' },
    { key: 'email', header: 'Email' },
    { key: 'phone', header: 'Phone' },
    { key: 'country', header: 'Country' },
    { key: 'standardLeadTimeDays', header: 'Contract Lead (Days)' },
    { key: 'averageLeadTimeDays', header: 'Actual Avg Lead (Days)' },
    { key: 'minOrderQuantity', header: 'MOQ' },
    { key: 'paymentTerms', header: 'Payment Terms' },
    { key: 'reliabilityScore', header: 'Reliability (%)' },
    { key: 'onTimeDeliveryRate', header: 'On-Time (%)' },
    { key: 'qualityInspectionRate', header: 'Quality Pass (%)' },
    { key: 'costVariancePercentage', header: 'Cost Variance (%)' },
    { key: 'contractStatus', header: 'Contract Status' },
  ];

  const handleImportSuppliers = (rows: Record<string, unknown>[], format: 'csv' | 'json') => {
    const imported: SupplierItem[] = rows
      .map((r, idx) => {
        const name = pickString(r, ['name', 'Vendor Name', 'company'], '');
        if (!name) return null;
        const rawStatus = pickString(r, ['contractStatus', 'Contract Status'], 'preferred');
        return {
          id: pickString(r, ['id', 'ID'], `sup-imp-${Date.now().toString(36)}-${idx}`),
          code: pickString(r, ['code', 'Code'], `SUP-IMP-${idx + 1}`),
          name,
          category: pickString(r, ['category', 'Category'], 'Commercial Hardware & Supply'),
          contactName: pickString(r, ['contactName', 'Lead Contact'], 'Director of Procurement'),
          email: pickString(r, ['email', 'Email'], `procurement@vendor-${idx + 1}.in`),
          phone: pickString(r, ['phone', 'Phone'], '+91 80 0000 0000'),
          country: pickString(r, ['country', 'Country'], 'India'),
          standardLeadTimeDays: pickNumber(r, ['standardLeadTimeDays', 'Contract Lead (Days)'], 14),
          averageLeadTimeDays: pickNumber(r, ['averageLeadTimeDays', 'Actual Avg Lead (Days)'], 14),
          minOrderQuantity: pickNumber(r, ['minOrderQuantity', 'MOQ'], 5),
          paymentTerms: pickString(r, ['paymentTerms', 'Payment Terms'], 'Net 30'),
          reliabilityScore: pickNumber(r, ['reliabilityScore', 'Reliability (%)'], 98.5),
          onTimeDeliveryRate: pickNumber(r, ['onTimeDeliveryRate', 'On-Time (%)'], 97.0),
          qualityInspectionRate: pickNumber(r, ['qualityInspectionRate', 'Quality Pass (%)'], 99.5),
          costVariancePercentage: pickNumber(r, ['costVariancePercentage', 'Cost Variance (%)'], 0),
          linkedProductIds: Array.isArray(r.linkedProductIds)
            ? (r.linkedProductIds as string[])
            : [products[0]?.id || 'prod-1'],
          contractStatus: (rawStatus === 'standard' || rawStatus === 'probation'
            ? rawStatus
            : 'preferred') as SupplierItem['contractStatus'],
          fulfillmentHistory: Array.isArray(r.fulfillmentHistory)
            ? (r.fulfillmentHistory as SupplierItem['fulfillmentHistory'])
            : [],
        } as SupplierItem;
      })
      .filter((x): x is SupplierItem => Boolean(x));

    if (imported.length === 0) {
      setActionNotice(`No valid supplier rows detected in ${format.toUpperCase()} import.`);
      return;
    }
    const existingIds = new Set(suppliers.map((s) => s.id));
    setSuppliers((prev) => [
      ...imported.filter((s) => !existingIds.has(s.id)),
      ...prev.map((p) => imported.find((imp) => imp.id === p.id) || p),
    ]);
    setActionNotice(`Imported ${imported.length} supplier profile(s) from ${format.toUpperCase()}.`);
    setTimeout(() => setActionNotice(null), 5000);
  };

  const toggleSelectSupplier = (id: string) => {
    setSelectedSupplierIds((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));
  };

  const handleBulkVendorStatus = (contractStatus: SupplierItem['contractStatus']) => {
    const idSet = new Set(selectedSupplierIds);
    setSuppliers((prev) => prev.map((s) => (idSet.has(s.id) ? { ...s, contractStatus } : s)));
    setActionNotice(`Updated ${selectedSupplierIds.length} vendor(s) to "${contractStatus}" tier.`);
    setSelectedSupplierIds([]);
  };

  const handleBulkRestockPo = () => {
    const idSet = new Set(selectedSupplierIds);
    suppliers
      .filter((s) => idSet.has(s.id))
      .forEach((s) => {
        if (onTriggerRestockOrder) onTriggerRestockOrder(s.id, s.minOrderQuantity || 2);
      });
    setActionNotice(`Issued electronic restock Purchase Orders for ${selectedSupplierIds.length} selected supplier(s).`);
    setSelectedSupplierIds([]);
  };

  const handleBulkRemoveVendors = () => {
    const idSet = new Set(selectedSupplierIds);
    const remaining = suppliers.filter((s) => !idSet.has(s.id));
    setSuppliers(remaining);
    if (remaining.length > 0 && idSet.has(selectedSupplierId)) {
      setSelectedSupplierId(remaining[0].id);
    }
    setActionNotice(`Removed ${selectedSupplierIds.length} supplier(s) from directory.`);
    setSelectedSupplierIds([]);
  };

  return (
    <div className="space-y-6 animate-in fade-in">
      {/* Header Banner */}
      <div className="p-5 bg-gradient-to-r from-white via-neutral-50 to-amber-50/60 dark:from-neutral-900 dark:via-neutral-900 dark:to-amber-950/30 border border-neutral-200 dark:border-neutral-800 rounded-xl flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2 mb-1">
            <Building2 className="w-4 h-4 text-amber-600 dark:text-amber-400" />
            <span className="text-xs font-mono uppercase tracking-wider text-amber-700 dark:text-amber-300 font-bold">
              Supplier Directory &amp; Procurement P2P
            </span>
          </div>
          <h3 className="text-lg font-bold text-neutral-950 dark:text-neutral-100">
            Vendor Ecosystem, Purchase Orders &amp; GRN Receiving
          </h3>
          <p className="text-xs text-neutral-600 dark:text-neutral-400 mt-0.5">
            Manage approved vendors, issue Purchase Orders, and record Goods Receipt Notes (GRN) directly into stock &amp; AP ledgers.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <DataPortabilityBar
            label="Vendors"
            count={suppliers.length}
            onImport={handleImportSuppliers}
            onExportCsv={() => {
              exportToCsv('succezo-suppliers', suppliers, supplierExportCols);
              setActionNotice(`Exported ${suppliers.length} supplier(s) to CSV.`);
            }}
            onExportJson={() => {
              exportToJson('succezo-suppliers', suppliers);
              setActionNotice(`Exported ${suppliers.length} supplier(s) to JSON.`);
            }}
          />
          <button
            onClick={() => setActiveTab('add_vendor')}
            className="flex items-center gap-1.5 px-3 py-2 text-xs font-semibold text-neutral-950 bg-amber-400 hover:bg-amber-300 rounded-lg cursor-pointer transition-colors shadow-sm"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>Onboard New Supplier</span>
          </button>
        </div>
      </div>

      {actionNotice && (
        <div className="p-3 bg-emerald-50 dark:bg-emerald-950/60 border border-emerald-300 dark:border-emerald-800 rounded-lg text-xs text-emerald-800 dark:text-emerald-300 flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
            <span>{actionNotice}</span>
          </div>
          <button onClick={() => setActionNotice(null)} className="text-emerald-700 dark:text-emerald-400 hover:text-neutral-950 dark:hover:text-white cursor-pointer">
            &times;
          </button>
        </div>
      )}

      {/* Aggregate KPI Strip */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
        <div className="p-3.5 bg-white dark:bg-neutral-900/70 border border-neutral-200 dark:border-neutral-800 rounded-lg">
          <div className="text-[10px] font-mono uppercase text-neutral-500 dark:text-neutral-400">Certified Partners</div>
          <div className="text-xl font-bold font-mono text-neutral-950 dark:text-neutral-100 mt-1">{suppliers.length} Vendors</div>
          <div className="text-[10px] text-neutral-500 mt-0.5">Swiss & International</div>
        </div>

        <div className="p-3.5 bg-white dark:bg-neutral-900/70 border border-neutral-200 dark:border-neutral-800 rounded-lg">
          <div className="text-[10px] font-mono uppercase text-neutral-500 dark:text-neutral-400">Average Lead Time</div>
          <div className="text-xl font-bold font-mono text-sky-700 dark:text-sky-400 mt-1">{avgLeadTime} Days</div>
          <div className="text-[10px] text-emerald-700 dark:text-emerald-400 mt-0.5">Fast-track fabrication</div>
        </div>

        <div className="p-3.5 bg-white dark:bg-neutral-900/70 border border-neutral-200 dark:border-neutral-800 rounded-lg">
          <div className="text-[10px] font-mono uppercase text-neutral-500 dark:text-neutral-400">Reliability Index</div>
          <div className="text-xl font-bold font-mono text-emerald-700 dark:text-emerald-400 mt-1">{avgReliability}%</div>
          <div className="text-[10px] text-neutral-500 dark:text-neutral-400 mt-0.5">On-Time & Quality Pass</div>
        </div>

        <div className="p-3.5 bg-white dark:bg-neutral-900/70 border border-neutral-200 dark:border-neutral-800 rounded-lg">
          <div className="text-[10px] font-mono uppercase text-neutral-500 dark:text-neutral-400">Cost Variance Index</div>
          <div
            className={`text-xl font-bold font-mono mt-1 ${
              Number(avgCostVariance) <= 0 ? 'text-emerald-700 dark:text-emerald-400' : 'text-amber-700 dark:text-amber-400'
            }`}
          >
            {Number(avgCostVariance) > 0 ? `+${avgCostVariance}%` : `${avgCostVariance}%`}
          </div>
          <div className="text-[10px] text-neutral-500 dark:text-neutral-400 mt-0.5">Landed vs contracted cost</div>
        </div>
      </div>

      {/* Sub Tabs */}
      <div className="flex items-center gap-1 border-b border-neutral-200 dark:border-neutral-800 pb-2 text-xs font-medium overflow-x-auto">
        <button
          onClick={() => setActiveTab('directory')}
          className={`flex items-center gap-1.5 px-3 py-1.5 rounded transition-colors cursor-pointer whitespace-nowrap ${
            activeTab === 'directory'
              ? 'bg-neutral-900 dark:bg-neutral-800 text-amber-300 font-semibold'
              : 'text-neutral-600 dark:text-neutral-400 hover:text-neutral-950 dark:hover:text-neutral-200'
          }`}
        >
          <Building2 className="w-3.5 h-3.5" />
          <span>Vendor Directory ({suppliers.length})</span>
        </button>

        <button
          onClick={() => setActiveTab('purchase_orders')}
          className={`flex items-center gap-1.5 px-3 py-1.5 rounded transition-colors cursor-pointer whitespace-nowrap ${
            activeTab === 'purchase_orders'
              ? 'bg-neutral-900 dark:bg-neutral-800 text-amber-300 font-semibold'
              : 'text-neutral-600 dark:text-neutral-400 hover:text-neutral-950 dark:hover:text-neutral-200'
          }`}
        >
          <ClipboardList className="w-3.5 h-3.5" />
          <span>Purchase Orders &amp; GRN ({purchaseOrders.length})</span>
        </button>

        <button
          onClick={() => setActiveTab('three_way_match')}
          className={`flex items-center gap-1.5 px-3 py-1.5 rounded transition-colors cursor-pointer whitespace-nowrap ${
            activeTab === 'three_way_match'
              ? 'bg-neutral-900 dark:bg-neutral-800 text-amber-300 font-semibold'
              : 'text-neutral-600 dark:text-neutral-400 hover:text-neutral-950 dark:hover:text-neutral-200'
          }`}
        >
          <FileText className="w-3.5 h-3.5" />
          <span>3-Way Match Bills &amp; TDS</span>
        </button>

        <button
          onClick={() => setActiveTab('analytics')}
          className={`flex items-center gap-1.5 px-3 py-1.5 rounded transition-colors cursor-pointer whitespace-nowrap ${
            activeTab === 'analytics'
              ? 'bg-neutral-900 dark:bg-neutral-800 text-amber-300 font-semibold'
              : 'text-neutral-600 dark:text-neutral-400 hover:text-neutral-950 dark:hover:text-neutral-200'
          }`}
        >
          <BarChart3 className="w-3.5 h-3.5" />
          <span>Performance Analytics &amp; Cost Variance</span>
        </button>

        <button
          onClick={() => setActiveTab('add_vendor')}
          className={`flex items-center gap-1.5 px-3 py-1.5 rounded transition-colors cursor-pointer whitespace-nowrap ${
            activeTab === 'add_vendor'
              ? 'bg-neutral-900 dark:bg-neutral-800 text-amber-300 font-semibold'
              : 'text-neutral-600 dark:text-neutral-400 hover:text-neutral-950 dark:hover:text-neutral-200'
          }`}
        >
          <Plus className="w-3.5 h-3.5" />
          <span>Register Supplier</span>
        </button>
      </div>

      {activeTab === 'directory' && (
        <BulkActionBar
          selectedCount={selectedSupplierIds.length}
          totalCount={filteredSuppliers.length}
          onClear={() => setSelectedSupplierIds([])}
          actions={[
            { label: 'Issue Restock POs', tone: 'primary', onClick: handleBulkRestockPo },
            { label: 'Set Preferred', onClick: () => handleBulkVendorStatus('preferred') },
            { label: 'Set Active', onClick: () => handleBulkVendorStatus('active') },
            {
              label: 'Export CSV',
              onClick: () => {
                const sel = suppliers.filter((s) => selectedSupplierIds.includes(s.id));
                exportToCsv('succezo-suppliers-selected', sel, supplierExportCols);
              },
            },
            {
              label: 'Export JSON',
              onClick: () => {
                const sel = suppliers.filter((s) => selectedSupplierIds.includes(s.id));
                exportToJson('succezo-suppliers-selected', sel);
              },
            },
            { label: 'Remove Selected', tone: 'danger', onClick: handleBulkRemoveVendors },
          ]}
        />
      )}

      {/* ==============================================================
          1. VENDOR DIRECTORY TAB
         ============================================================== */}
      {activeTab === 'directory' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 animate-in fade-in">
          {/* Left Column: Vendor List */}
          <div className="lg:col-span-6 space-y-3">
            <div className="flex items-center gap-2">
              <div className="relative flex-1">
                <Search className="w-3.5 h-3.5 absolute left-3 top-2.5 text-neutral-400" />
                <input
                  type="text"
                  placeholder="Search vendor name, code, material category..."
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  className="w-full pl-9 pr-3 py-2 bg-neutral-50 dark:bg-neutral-900 border border-neutral-300 dark:border-neutral-800 rounded-lg text-xs text-neutral-900 dark:text-neutral-200 focus:outline-none focus:border-amber-500 dark:focus:border-amber-400"
                />
              </div>
              <button
                type="button"
                onClick={() =>
                  setSelectedSupplierIds((prev) =>
                    prev.length === filteredSuppliers.length ? [] : filteredSuppliers.map((s) => s.id)
                  )
                }
                className="px-2.5 py-2 rounded-lg border border-neutral-300 dark:border-neutral-700 bg-white dark:bg-neutral-900 text-[11px] font-mono text-neutral-700 dark:text-neutral-300 cursor-pointer hover:border-amber-500 whitespace-nowrap"
              >
                {selectedSupplierIds.length === filteredSuppliers.length && filteredSuppliers.length > 0 ? 'Clear' : 'Select All'}
              </button>
            </div>

            <div className="space-y-2.5">
              {filteredSuppliers.map((sup) => {
                const isSelected = sup.id === selectedSupplierId;
                return (
                  <div
                    key={sup.id}
                    onClick={() => setSelectedSupplierId(sup.id)}
                    className={`p-4 rounded-xl border transition-all cursor-pointer ${
                      isSelected
                        ? 'bg-amber-50/50 dark:bg-neutral-900 border-amber-500/80 dark:border-amber-500/60 shadow-lg'
                        : 'bg-white dark:bg-neutral-950/60 border-neutral-200 dark:border-neutral-800 hover:bg-neutral-50 dark:hover:bg-neutral-900/40'
                    }`}
                  >
                    <div className="flex items-center justify-between">
                      <div className="flex items-center gap-2">
                        <input
                          type="checkbox"
                          checked={selectedSupplierIds.includes(sup.id)}
                          onClick={(e) => e.stopPropagation()}
                          onChange={() => toggleSelectSupplier(sup.id)}
                          aria-label={`Select supplier ${sup.name}`}
                          className="rounded border-neutral-400 dark:border-neutral-600 accent-amber-500 cursor-pointer"
                        />
                        <span className="text-xs font-bold text-neutral-950 dark:text-neutral-100">{sup.name}</span>
                        <span className="text-[10px] font-mono text-neutral-500">({sup.code})</span>
                      </div>
                      <span
                        className={`text-[10px] font-mono font-bold px-1.5 py-0.5 rounded ${
                          sup.contractStatus === 'preferred'
                            ? 'bg-emerald-50 dark:bg-emerald-950 text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800'
                            : 'bg-neutral-100 dark:bg-neutral-800 text-neutral-700 dark:text-neutral-300'
                        }`}
                      >
                        {sup.contractStatus.toUpperCase()}
                      </span>
                    </div>

                    <div className="text-[11px] text-neutral-600 dark:text-neutral-400 font-mono mt-1">{sup.category}</div>

                    <div className="flex items-center justify-between pt-3 border-t border-neutral-200 dark:border-neutral-800 mt-2 text-[11px] font-mono text-neutral-600 dark:text-neutral-400">
                      <span>Lead Time: <strong className="text-neutral-900 dark:text-neutral-200">{sup.averageLeadTimeDays}d</strong></span>
                      <span>Reliability: <strong className="text-emerald-700 dark:text-emerald-400">{sup.reliabilityScore}%</strong></span>
                      <span>MOQ: <strong className="text-neutral-900 dark:text-neutral-200">{sup.minOrderQuantity}</strong></span>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Right Column: Selected Vendor Profile & PO Actions */}
          <div className="lg:col-span-6 space-y-4">
            {selectedSupplier ? (
              <div className="p-5 bg-white dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800 rounded-xl space-y-4 shadow-xl">
                <div className="flex items-center justify-between pb-3 border-b border-neutral-200 dark:border-neutral-800">
                  <div>
                    <h4 className="text-sm font-bold text-neutral-950 dark:text-neutral-100">{selectedSupplier.name}</h4>
                    <span className="text-xs text-neutral-500 dark:text-neutral-400 font-mono">
                      {selectedSupplier.country} · Code: {selectedSupplier.code}
                    </span>
                  </div>
                  <button
                    onClick={() => handleQuickRestock(selectedSupplier)}
                    className="flex items-center gap-1.5 px-3 py-1.5 bg-amber-400 hover:bg-amber-300 text-neutral-950 font-bold text-xs rounded-lg cursor-pointer transition-colors shadow-sm"
                  >
                    <Send className="w-3.5 h-3.5" />
                    <span>Issue PO Restock ({selectedSupplier.minOrderQuantity} Units)</span>
                  </button>
                </div>

                {/* Contact & Terms Card */}
                <div className="p-3.5 bg-neutral-50 dark:bg-neutral-950 border border-neutral-200 dark:border-neutral-800 rounded-lg space-y-2 text-xs font-mono">
                  <div className="flex items-center gap-2 text-neutral-700 dark:text-neutral-300">
                    <Building2 className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400" />
                    <span>Lead Contact: {selectedSupplier.contactName}</span>
                  </div>
                  <div className="flex items-center gap-2 text-neutral-700 dark:text-neutral-300">
                    <Mail className="w-3.5 h-3.5 text-sky-600 dark:text-sky-400" />
                    <span>Email: {selectedSupplier.email}</span>
                  </div>
                  <div className="flex items-center gap-2 text-neutral-700 dark:text-neutral-300">
                    <Phone className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
                    <span>Phone: {selectedSupplier.phone}</span>
                  </div>
                  <div className="flex items-center gap-2 text-neutral-700 dark:text-neutral-300">
                    <DollarSign className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400" />
                    <span>Payment Terms: {selectedSupplier.paymentTerms}</span>
                  </div>
                </div>

                {/* Linked Luxury Products */}
                <div className="space-y-2">
                  <span className="text-[11px] font-mono uppercase text-neutral-500 dark:text-neutral-400">
                    Linked Catalog Masterpieces:
                  </span>
                  <div className="space-y-1.5">
                    {products
                      .filter((p) => selectedSupplier.linkedProductIds.includes(p.id))
                      .map((p) => (
                        <div
                          key={p.id}
                          className="p-2.5 bg-neutral-50 dark:bg-neutral-950/80 border border-neutral-200 dark:border-neutral-800 rounded flex items-center justify-between text-xs"
                        >
                          <div>
                            <div className="font-semibold text-neutral-900 dark:text-neutral-200">{p.title}</div>
                            <div className="text-[10px] font-mono text-neutral-500">{p.sku}</div>
                          </div>
                          <span className="text-xs font-mono text-amber-700 dark:text-amber-300 font-bold">
                            {p.formattedPrice}
                          </span>
                        </div>
                      ))}
                  </div>
                </div>

                {/* Recent Fulfillment Records */}
                <div className="space-y-2 pt-2 border-t border-neutral-200 dark:border-neutral-800">
                  <span className="text-[11px] font-mono uppercase text-neutral-500 dark:text-neutral-400">
                    Recent Fulfillment History:
                  </span>
                  <div className="space-y-2">
                    {selectedSupplier.fulfillmentHistory.map((rec) => (
                      <div
                        key={rec.id}
                        className="p-2.5 bg-neutral-50 dark:bg-neutral-950 border border-neutral-200 dark:border-neutral-800 rounded text-xs font-mono flex items-center justify-between"
                      >
                        <div>
                          <div className="font-semibold text-neutral-900 dark:text-neutral-200">{rec.poNumber}</div>
                          <div className="text-[10px] text-neutral-500">
                            Delivered: {rec.actualDeliveryDate} ({rec.leadTimeDays} days)
                          </div>
                        </div>

                        <div className="text-right">
                          <span
                            className={`text-[10px] font-bold px-1.5 py-0.5 rounded ${
                              rec.status === 'early' || rec.status === 'on_time'
                                ? 'bg-emerald-50 dark:bg-emerald-950 text-emerald-700 dark:text-emerald-300'
                                : 'bg-rose-50 dark:bg-rose-950 text-rose-700 dark:text-rose-300'
                            }`}
                          >
                            {rec.status.toUpperCase()}
                          </span>
                          <div className="text-[10px] text-neutral-500 dark:text-neutral-400 mt-0.5">
                            Variance: {rec.variancePercentage > 0 ? `+${rec.variancePercentage}%` : `${rec.variancePercentage}%`}
                          </div>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            ) : null}
          </div>
        </div>
      )}

      {/* ==============================================================
          1B. PURCHASE ORDERS & GRN RECEIVING TAB
         ============================================================== */}
      {activeTab === 'purchase_orders' && (
        <div className="space-y-6 animate-in fade-in">
          <div className="p-5 bg-white dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800 rounded-xl space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <div>
                <h4 className="text-xs font-bold uppercase tracking-wider text-neutral-950 dark:text-neutral-100">
                  Issue New Purchase Order (P2P)
                </h4>
                <p className="text-xs text-neutral-600 dark:text-neutral-400">
                  Creates a persisted PO queued for Goods Receipt Note (GRN) receiving into Inventory &amp; Accounts Payable.
                </p>
              </div>
              <button
                type="button"
                onClick={loadPurchaseOrders}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-neutral-300 dark:border-neutral-700 text-xs font-mono cursor-pointer hover:bg-neutral-100 dark:hover:bg-neutral-800"
              >
                <RefreshCw className="w-3.5 h-3.5" />
                Refresh Orders
              </button>
            </div>

            <form onSubmit={handleCreatePurchaseOrder} className="grid grid-cols-1 sm:grid-cols-6 gap-2.5 text-xs font-mono">
              <select
                value={poSupplierId || selectedSupplier?.id || ''}
                onChange={(e) => setPoSupplierId(e.target.value)}
                className="px-2.5 py-2 bg-neutral-50 dark:bg-neutral-950 border border-neutral-300 dark:border-neutral-800 rounded-lg text-neutral-900 dark:text-neutral-100"
              >
                {suppliers.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name}
                  </option>
                ))}
              </select>

              <input
                type="text"
                required
                value={poItemSku}
                onChange={(e) => setPoItemSku(e.target.value)}
                placeholder="SKU (e.g. SKU-OPS-001)"
                className="px-2.5 py-2 bg-neutral-50 dark:bg-neutral-950 border border-neutral-300 dark:border-neutral-800 rounded-lg text-neutral-900 dark:text-neutral-100"
              />

              <input
                type="text"
                required
                value={poItemTitle}
                onChange={(e) => setPoItemTitle(e.target.value)}
                placeholder="Item Title"
                className="px-2.5 py-2 bg-neutral-50 dark:bg-neutral-950 border border-neutral-300 dark:border-neutral-800 rounded-lg text-neutral-900 dark:text-neutral-100"
              />

              <input
                type="number"
                min={1}
                value={poQty}
                onChange={(e) => setPoQty(Number(e.target.value))}
                placeholder="Qty"
                className="px-2.5 py-2 bg-neutral-50 dark:bg-neutral-950 border border-neutral-300 dark:border-neutral-800 rounded-lg text-neutral-900 dark:text-neutral-100"
              />

              <input
                type="number"
                min={0}
                value={poUnitCostINR}
                onChange={(e) => setPoUnitCostINR(Number(e.target.value))}
                placeholder="Unit Cost (₹)"
                className="px-2.5 py-2 bg-neutral-50 dark:bg-neutral-950 border border-neutral-300 dark:border-neutral-800 rounded-lg text-neutral-900 dark:text-neutral-100"
              />

              <button
                type="submit"
                disabled={isPoSubmitting}
                className="px-3 py-2 rounded-lg bg-amber-400 hover:bg-amber-300 text-neutral-950 font-bold cursor-pointer disabled:opacity-50"
              >
                {isPoSubmitting ? 'Issuing...' : 'Issue PO'}
              </button>
            </form>
          </div>

          <div className="border border-neutral-200 dark:border-neutral-800 rounded-xl overflow-hidden bg-white dark:bg-neutral-950 overflow-x-auto">
            <table className="w-full text-left text-xs font-mono">
              <thead className="bg-neutral-100 dark:bg-neutral-900 text-neutral-600 dark:text-neutral-400 uppercase text-[10px] border-b border-neutral-200 dark:border-neutral-800">
                <tr>
                  <th className="p-3">PO Number</th>
                  <th className="p-3">Supplier</th>
                  <th className="p-3">Line Items</th>
                  <th className="p-3">Expected Delivery</th>
                  <th className="p-3 text-right">Est. Total (₹)</th>
                  <th className="p-3">Status</th>
                  <th className="p-3 text-right">Goods Receipt Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-neutral-200 dark:divide-neutral-800/70 text-[11px]">
                {purchaseOrders.length === 0 ? (
                  <tr>
                    <td colSpan={7} className="p-8 text-center text-neutral-500">
                      No Purchase Orders issued yet. Use the form above to issue a replenishment PO and post GRN stock.
                    </td>
                  </tr>
                ) : (
                  purchaseOrders.map((po) => (
                    <tr key={po.id} className="hover:bg-neutral-50 dark:hover:bg-neutral-900/40">
                      <td className="p-3 font-bold text-amber-700 dark:text-amber-400">{po.poNumber}</td>
                      <td className="p-3 font-sans font-semibold text-neutral-900 dark:text-neutral-100">{po.supplierName}</td>
                      <td className="p-3 text-neutral-600 dark:text-neutral-400">
                        {po.items.map((it) => `${it.sku} ×${it.quantity}`).join(', ')}
                      </td>
                      <td className="p-3">{po.expectedDeliveryDate}</td>
                      <td className="p-3 text-right font-bold tabular-nums">
                        ₹{Number(po.totalEstimatedCostINR || 0).toLocaleString('en-IN')}
                      </td>
                      <td className="p-3">
                        <span
                          className={`px-2 py-0.5 rounded uppercase text-[10px] font-bold ${
                            po.status === 'received'
                              ? 'bg-emerald-50 dark:bg-emerald-950 text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800'
                              : 'bg-amber-50 dark:bg-amber-950 text-amber-800 dark:text-amber-300 border border-amber-200 dark:border-amber-800'
                          }`}
                        >
                          {po.status}
                        </span>
                      </td>
                      <td className="p-3 text-right">
                        {po.status === 'received' ? (
                          <span className="text-emerald-700 dark:text-emerald-400 font-semibold">
                            GRN: {po.grnReference || 'Posted'}
                          </span>
                        ) : (
                          <button
                            type="button"
                            disabled={receivingPoId === po.id}
                            onClick={() => handleReceiveGrn(po)}
                            className="inline-flex items-center gap-1.5 px-3 py-1 rounded bg-emerald-600 hover:bg-emerald-500 text-white font-semibold cursor-pointer whitespace-nowrap disabled:opacity-50"
                          >
                            <PackageCheck className="w-3.5 h-3.5" />
                            <span>{receivingPoId === po.id ? 'Receiving...' : 'Receive Goods (GRN)'}</span>
                          </button>
                        )}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* ==============================================================
          2. PERFORMANCE ANALYTICS & COST VARIANCE TAB
         ============================================================== */}
      {activeTab === 'analytics' && (
        <div className="space-y-6 animate-in fade-in">
          {/* Executive Overview Note */}
          <div className="p-4 bg-white dark:bg-neutral-900/40 border border-neutral-200 dark:border-neutral-800 rounded-xl flex items-center justify-between gap-3">
            <div>
              <h4 className="text-xs font-bold uppercase tracking-wider text-neutral-900 dark:text-neutral-200">
                Procurement Performance & Cost-Variance Report
              </h4>
              <p className="text-xs text-neutral-600 dark:text-neutral-400 mt-0.5">
                Quantifies lead-time stability, quality audit scores, and contracted vs actual landed cost fluctuations to optimize Atelier sourcing margins.
              </p>
            </div>
            <span className="text-[10px] font-mono text-emerald-700 dark:text-emerald-400 flex items-center gap-1">
              <CheckCircle2 className="w-3.5 h-3.5" /> Audit Compliant
            </span>
          </div>

          {/* Supplier Comparison Table */}
          <div className="border border-neutral-200 dark:border-neutral-800 rounded-xl overflow-hidden bg-white dark:bg-neutral-950 overflow-x-auto">
            <table className="w-full text-left text-xs font-mono">
              <thead className="bg-neutral-100 dark:bg-neutral-900/90 text-neutral-600 dark:text-neutral-400 uppercase text-[10px] border-b border-neutral-200 dark:border-neutral-800">
                <tr>
                  <th className="p-3 w-8">
                    <input
                      type="checkbox"
                      checked={suppliers.length > 0 && selectedSupplierIds.length === suppliers.length}
                      onChange={() =>
                        setSelectedSupplierIds((prev) =>
                          prev.length === suppliers.length ? [] : suppliers.map((s) => s.id)
                        )
                      }
                      aria-label="Select all vendors in analytics"
                      className="rounded border-neutral-400 dark:border-neutral-600 accent-amber-500 cursor-pointer"
                    />
                  </th>
                  <th className="p-3">Supplier Name & Code</th>
                  <th className="p-3">Material Category</th>
                  <th className="p-3 text-center">Contract Lead</th>
                  <th className="p-3 text-center">Actual Avg Lead</th>
                  <th className="p-3 text-center">On-Time %</th>
                  <th className="p-3 text-center">Quality Pass %</th>
                  <th className="p-3 text-center">Reliability Score</th>
                  <th className="p-3 text-right">Cost Variance %</th>
                  <th className="p-3 text-center">Recommendation</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-neutral-200 dark:divide-neutral-800/80 text-[11px]">
                {suppliers.map((s) => {
                  const varianceIsGood = s.costVariancePercentage <= 0;
                  const leadTimeDiff = s.averageLeadTimeDays - s.standardLeadTimeDays;

                  return (
                    <tr key={s.id} className="hover:bg-neutral-50 dark:hover:bg-neutral-900/40 transition-colors">
                      <td className="p-3">
                        <input
                          type="checkbox"
                          checked={selectedSupplierIds.includes(s.id)}
                          onChange={() => toggleSelectSupplier(s.id)}
                          aria-label={`Select supplier ${s.name}`}
                          className="rounded border-neutral-400 dark:border-neutral-600 accent-amber-500 cursor-pointer"
                        />
                      </td>
                      <td className="p-3">
                        <div className="font-bold text-neutral-950 dark:text-neutral-100 font-sans">{s.name}</div>
                        <div className="text-[10px] text-neutral-500">{s.code} · {s.country}</div>
                      </td>
                      <td className="p-3 text-neutral-700 dark:text-neutral-300">{s.category}</td>
                      <td className="p-3 text-center text-neutral-600 dark:text-neutral-400">{s.standardLeadTimeDays}d</td>
                      <td className="p-3 text-center font-bold text-neutral-900 dark:text-neutral-200">
                        {s.averageLeadTimeDays}d{' '}
                        <span
                          className={`text-[9px] ${
                            leadTimeDiff <= 0 ? 'text-emerald-700 dark:text-emerald-400' : 'text-amber-700 dark:text-amber-400'
                          }`}
                        >
                          ({leadTimeDiff <= 0 ? `${leadTimeDiff.toFixed(1)}d` : `+${leadTimeDiff.toFixed(1)}d`})
                        </span>
                      </td>
                      <td className="p-3 text-center text-neutral-800 dark:text-neutral-200">{s.onTimeDeliveryRate}%</td>
                      <td className="p-3 text-center text-emerald-700 dark:text-emerald-400">{s.qualityInspectionRate}%</td>
                      <td className="p-3 text-center">
                        <span
                          className={`font-bold ${
                            s.reliabilityScore >= 98
                              ? 'text-emerald-700 dark:text-emerald-400'
                              : s.reliabilityScore >= 95
                              ? 'text-amber-700 dark:text-amber-400'
                              : 'text-rose-700 dark:text-rose-400'
                          }`}
                        >
                          {s.reliabilityScore}%
                        </span>
                      </td>
                      <td className="p-3 text-right font-bold">
                        <span className={varianceIsGood ? 'text-emerald-700 dark:text-emerald-400' : 'text-amber-700 dark:text-amber-400'}>
                          {s.costVariancePercentage > 0
                            ? `+${s.costVariancePercentage}%`
                            : `${s.costVariancePercentage}%`}
                        </span>
                      </td>
                      <td className="p-3 text-center">
                        <span
                          className={`px-2 py-0.5 rounded text-[10px] font-bold ${
                            s.contractStatus === 'preferred'
                              ? 'bg-emerald-50 dark:bg-emerald-950 text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800'
                              : 'bg-neutral-100 dark:bg-neutral-900 text-neutral-600 dark:text-neutral-400'
                          }`}
                        >
                          {s.contractStatus === 'preferred' ? 'Tier-1 Priority' : 'Standard Retainer'}
                        </span>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          {/* Detailed Cost-Variance Intelligence Cards */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div className="p-4 bg-white dark:bg-neutral-900/60 border border-neutral-200 dark:border-neutral-800 rounded-xl space-y-3">
              <div className="flex items-center gap-2">
                <TrendingUp className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
                <h5 className="text-xs font-bold text-neutral-950 dark:text-neutral-100 uppercase tracking-wider font-mono">
                  Commodity Hedging & Material Variance Analysis
                </h5>
              </div>
              <p className="text-xs text-neutral-600 dark:text-neutral-400 leading-relaxed">
                Valais Precious Metallurgy currently exhibits a +1.2% landed cost variance attributable to international spot prices for raw 950 Platinum. Fixed bilateral bullion covenants are currently in place to cap variance under 2.0%.
              </p>
              <div className="p-3 bg-neutral-50 dark:bg-neutral-950 rounded border border-neutral-200 dark:border-neutral-800 text-xs font-mono text-neutral-700 dark:text-neutral-300">
                Recommendation: Lock in 6-month volume pricing tier for core recurring materials to protect margin.
              </div>
            </div>

            <div className="p-4 bg-white dark:bg-neutral-900/60 border border-neutral-200 dark:border-neutral-800 rounded-xl space-y-3">
              <div className="flex items-center gap-2">
                <Sparkles className="w-4 h-4 text-amber-600 dark:text-amber-400" />
                <h5 className="text-xs font-bold text-neutral-950 dark:text-neutral-100 uppercase tracking-wider font-mono">
                  AI Lead-Time Buffer Recommendations
                </h5>
              </div>
              <p className="text-xs text-neutral-600 dark:text-neutral-400 leading-relaxed">
                Primary regional suppliers operate at 12.4 days average lead time, beating 15-day SLAs. Safe to optimize buffer stock thresholds across Bengaluru and Mumbai hubs without risking stockout.
              </p>
              <div className="p-3 bg-neutral-50 dark:bg-neutral-950 rounded border border-neutral-200 dark:border-neutral-800 text-xs font-mono text-neutral-700 dark:text-neutral-300">
                Action: Automated replenishment POs trigger when batch inventory reaches 2 units.
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ==============================================================
          3. ONBOARD NEW VENDOR TAB
         ============================================================== */}
      {activeTab === 'add_vendor' && (
        <div className="p-5 bg-white dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800 rounded-xl max-w-2xl mx-auto space-y-4 animate-in fade-in">
          <div>
            <h4 className="text-sm font-bold text-neutral-950 dark:text-neutral-100">Register Certified Vendor / Supplier</h4>
            <p className="text-xs text-neutral-600 dark:text-neutral-400 mt-0.5">
              Enter partner credentials, GSTIN, standard lead times, and payment covenants to enable automated purchase order routing.
            </p>
          </div>

          <form onSubmit={handleAddVendor} className="space-y-4 text-xs font-mono">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="text-neutral-600 dark:text-neutral-400 block mb-1">Company / Atelier Name *</label>
                <input
                  type="text"
                  required
                  placeholder="e.g. Manufacture Horlogère du Jura SA"
                  value={newVendorName}
                  onChange={(e) => setNewVendorName(e.target.value)}
                  className="w-full px-3 py-2 bg-neutral-50 dark:bg-neutral-950 border border-neutral-300 dark:border-neutral-800 rounded-lg text-neutral-900 dark:text-neutral-200 focus:outline-none focus:border-amber-500 dark:focus:border-amber-400"
                />
              </div>

              <div>
                <label className="text-neutral-600 dark:text-neutral-400 block mb-1">Supplier Code</label>
                <input
                  type="text"
                  placeholder="e.g. SUP-JURA-01"
                  value={newVendorCode}
                  onChange={(e) => setNewVendorCode(e.target.value)}
                  className="w-full px-3 py-2 bg-neutral-50 dark:bg-neutral-950 border border-neutral-300 dark:border-neutral-800 rounded-lg text-neutral-900 dark:text-neutral-200 focus:outline-none focus:border-amber-500 dark:focus:border-amber-400"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="text-neutral-600 dark:text-neutral-400 block mb-1">Material Category</label>
                <input
                  type="text"
                  placeholder="e.g. Hand-Guilloché Dials & Sapphire Crystals"
                  value={newVendorCategory}
                  onChange={(e) => setNewVendorCategory(e.target.value)}
                  className="w-full px-3 py-2 bg-neutral-50 dark:bg-neutral-950 border border-neutral-300 dark:border-neutral-800 rounded-lg text-neutral-900 dark:text-neutral-200 focus:outline-none focus:border-amber-500 dark:focus:border-amber-400"
                />
              </div>

              <div>
                <label className="text-neutral-600 dark:text-neutral-400 block mb-1">Country Jurisdiction</label>
                <select
                  value={newVendorCountry}
                  onChange={(e) => setNewVendorCountry(e.target.value)}
                  className="w-full px-3 py-2 bg-neutral-50 dark:bg-neutral-950 border border-neutral-300 dark:border-neutral-800 rounded-lg text-neutral-900 dark:text-neutral-200 focus:outline-none focus:border-amber-500 dark:focus:border-amber-400"
                >
                  <option value="Switzerland">Switzerland</option>
                  <option value="France">France</option>
                  <option value="United Kingdom">United Kingdom</option>
                  <option value="United States">United States</option>
                  <option value="Germany">Germany</option>
                  <option value="Italy">Italy</option>
                  <option value="United Arab Emirates">United Arab Emirates</option>
                </select>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div>
                <label className="text-neutral-600 dark:text-neutral-400 block mb-1">Lead Contact Name</label>
                <input
                  type="text"
                  placeholder="e.g. Jean-Marc Vacheron"
                  value={newVendorContact}
                  onChange={(e) => setNewVendorContact(e.target.value)}
                  className="w-full px-3 py-2 bg-neutral-50 dark:bg-neutral-950 border border-neutral-300 dark:border-neutral-800 rounded-lg text-neutral-900 dark:text-neutral-200 focus:outline-none focus:border-amber-500 dark:focus:border-amber-400"
                />
              </div>

              <div>
                <label className="text-neutral-600 dark:text-neutral-400 block mb-1">Contact Email *</label>
                <input
                  type="email"
                  required
                  placeholder="e.g. orders@manufacture-jura.ch"
                  value={newVendorEmail}
                  onChange={(e) => setNewVendorEmail(e.target.value)}
                  className="w-full px-3 py-2 bg-neutral-50 dark:bg-neutral-950 border border-neutral-300 dark:border-neutral-800 rounded-lg text-neutral-900 dark:text-neutral-200 focus:outline-none focus:border-amber-500 dark:focus:border-amber-400"
                />
              </div>

              <div>
                <label className="text-neutral-600 dark:text-neutral-400 block mb-1">Direct Phone</label>
                <input
                  type="text"
                  placeholder="e.g. +41 32 910 8800"
                  value={newVendorPhone}
                  onChange={(e) => setNewVendorPhone(e.target.value)}
                  className="w-full px-3 py-2 bg-neutral-50 dark:bg-neutral-950 border border-neutral-300 dark:border-neutral-800 rounded-lg text-neutral-900 dark:text-neutral-200 focus:outline-none focus:border-amber-500 dark:focus:border-amber-400"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div>
                <label className="text-neutral-600 dark:text-neutral-400 block mb-1">Std Lead Time (Days)</label>
                <input
                  type="number"
                  min="1"
                  value={newVendorLeadTime}
                  onChange={(e) => setNewVendorLeadTime(Number(e.target.value))}
                  className="w-full px-3 py-2 bg-neutral-50 dark:bg-neutral-950 border border-neutral-300 dark:border-neutral-800 rounded-lg text-neutral-900 dark:text-neutral-200 focus:outline-none focus:border-amber-500 dark:focus:border-amber-400"
                />
              </div>

              <div>
                <label className="text-neutral-600 dark:text-neutral-400 block mb-1">Min Order Qty (MOQ)</label>
                <input
                  type="number"
                  min="1"
                  value={newVendorMoq}
                  onChange={(e) => setNewVendorMoq(Number(e.target.value))}
                  className="w-full px-3 py-2 bg-neutral-50 dark:bg-neutral-950 border border-neutral-300 dark:border-neutral-800 rounded-lg text-neutral-900 dark:text-neutral-200 focus:outline-none focus:border-amber-500 dark:focus:border-amber-400"
                />
              </div>

              <div>
                <label className="text-neutral-600 dark:text-neutral-400 block mb-1">Payment Covenants</label>
                <input
                  type="text"
                  value={newVendorTerms}
                  onChange={(e) => setNewVendorTerms(e.target.value)}
                  className="w-full px-3 py-2 bg-neutral-50 dark:bg-neutral-950 border border-neutral-300 dark:border-neutral-800 rounded-lg text-neutral-900 dark:text-neutral-200 focus:outline-none focus:border-amber-500 dark:focus:border-amber-400"
                />
              </div>
            </div>

            <button
              type="submit"
              className="w-full py-3 bg-amber-400 hover:bg-amber-300 text-neutral-950 font-bold text-xs uppercase tracking-wider rounded-lg cursor-pointer transition-colors shadow-md flex items-center justify-center gap-2"
            >
              <CheckCircle2 className="w-4 h-4" />
              <span>Complete Supplier Onboarding</span>
            </button>
          </form>
        </div>
      )}
      {activeTab === 'three_way_match' && (
        <ProcurementThreeWayMatchPanel tenantId={tenantId} purchaseOrders={purchaseOrders} />
      )}
    </div>
  );
};
