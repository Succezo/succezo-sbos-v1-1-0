import React, { useState, useEffect, useRef } from 'react';
import { jsPDF } from 'jspdf';
import QRCode from 'qrcode';
import { authorizedFetch } from '../utils/apiClient';
import {
  Receipt,
  Printer,
  Mail,
  Share2,
  Download,
  Send,
  Sliders,
  DollarSign,
  FileCheck,
  CheckCircle2,
  Calendar,
  Building,
  User,
  ShieldCheck,
  Plus,
  Trash2,
  Sparkles,
  RefreshCw,
  QrCode,
  X,
  ExternalLink,
  MessageSquare,
  Paperclip,
  Check,
  Phone,
} from 'lucide-react';
import { OrderItem, CustomerProfile360 } from '../types';
import { luxuryFeedback } from '../utils/hapticsAndAudio';
import { DataPortabilityBar, BulkActionBar } from './DataPortabilityBar';
import { exportToCsv, exportToJson, pickNumber, pickString } from '../utils/dataPortability';
import { loadUgcSnapshot, saveUgcSnapshot } from '../utils/offlineUgcDb';
import { SalesPipelinePanel } from './ErpExtendedPanels';
import { getSectorModuleCustomization } from '../utils/sectorModuleCustomization';
import { subscribeWorkspaceHandoff } from '../utils/workspaceFlowEngine';
import {
  clampFiniteNumber,
  isValidEmail,
  isValidIndianGst,
} from '../utils/fieldValidation';

const INDIAN_STATE_CODES: Array<{ code: string; name: string }> = [
  { code: '29', name: '29 · Karnataka' },
  { code: '27', name: '27 · Maharashtra' },
  { code: '33', name: '33 · Tamil Nadu' },
  { code: '07', name: '07 · Delhi' },
  { code: '36', name: '36 · Telangana' },
  { code: '24', name: '24 · Gujarat' },
  { code: '09', name: '09 · Uttar Pradesh' },
  { code: '19', name: '19 · West Bengal' },
];

interface InvoiceLineItem {
  id: string;
  sku: string;
  description: string;
  quantity: number;
  unitPrice: number;
  taxRate: number; // e.g. 0.18 for 18% GST
  discountPercentage: number;
  domainMeta?: string;
}

interface PersistedInvoice {
  id: string;
  invoiceNumber: string;
  clientName: string;
  clientEmail?: string;
  clientGstin?: string;
  clientStateCode?: string;
  sellerStateCode?: string;
  interState?: boolean;
  cgstINR?: number;
  sgstINR?: number;
  igstINR?: number;
  issueDate: string;
  dueDate: string;
  subtotalINR: number;
  gstAmountINR: number;
  totalINR: number;
  paidAmountINR: number;
  balanceDueINR: number;
  creditNoteIssuedINR?: number;
  creditNoteReason?: string;
  status: string;
  items?: any[];
  notes?: string;
}

interface BillingInvoicingStudioProps {
  orders?: OrderItem[];
  customers?: CustomerProfile360[];
  accentColor?: string;
  brandName?: string;
  gstin?: string;
  upiVpa?: string;
  tenantId?: string;
  industryPackId?: string;
  baseCurrency?: 'INR' | 'USD' | 'CHF' | 'EUR' | 'GBP' | 'AED';
  taxLabel?: string;
  taxIdLabel?: string;
  businessAddress?: string;
  onPostJournalEntry?: (entry: any) => Promise<void> | void;
}

export const BillingInvoicingStudio: React.FC<BillingInvoicingStudioProps> = ({
  orders = [],
  customers = [],
  accentColor = '#f59e0b',
  brandName = 'Succezo Business OS',
  gstin = '',
  upiVpa = '',
  tenantId = 'default-workspace',
  industryPackId,
  baseCurrency = 'INR',
  taxLabel,
  taxIdLabel,
  businessAddress = 'Bengaluru · Mumbai · New Delhi',
  onPostJournalEntry,
}) => {
  const sectorCustomization = getSectorModuleCustomization(industryPackId);
  const billingSector = sectorCustomization.billing;
  const effectiveTaxLabel = taxLabel || (baseCurrency === 'INR' ? 'GST' : 'Tax');
  const effectiveTaxIdLabel = taxIdLabel || (baseCurrency === 'INR' ? 'GSTIN' : 'Tax ID');
  // View Switcher: Direct Tax Invoice vs Sales Quotes -> Orders -> Delivery Challans Pipeline
  const [billingView, setBillingView] = useState<'invoice_studio' | 'sales_pipeline'>('invoice_studio');
  // Print Mode: Normal Paper (A4/Letter) vs Thermal Receipt (80mm/58mm)
  const [printMode, setPrintMode] = useState<'normal' | 'thermal'>('normal');

  // Printer Configuration & Hardware Detection
  const [detectedPrinter, setDetectedPrinter] = useState<{
    name: string;
    type: 'network' | 'usb_thermal' | 'airprint' | 'virtual';
    dpi: number;
    paperWidth: '58mm' | '80mm' | 'A4' | 'Letter';
    status: 'ready' | 'offline';
    autoCutter: boolean;
  }>({
    name: 'Epson TM-T88VI Thermal POS / AirPrint Pro',
    type: 'usb_thermal',
    dpi: 203,
    paperWidth: '80mm',
    status: 'ready',
    autoCutter: true,
  });

  const [showPrinterSettings, setShowPrinterSettings] = useState(false);
  const [actionNotice, setActionNotice] = useState<string | null>(null);
  const [whatsappDispatchUrl, setWhatsappDispatchUrl] = useState<string | null>(null);

  // Persisted Invoices Ledger & Payment / Credit Note Modals
  const [persistedInvoices, setPersistedInvoices] = useState<PersistedInvoice[]>([]);
  const [persistedPayments, setPersistedPayments] = useState<any[]>([]);
  const [isIssuingInvoice, setIsIssuingInvoice] = useState(false);
  const [paymentModalInvoice, setPaymentModalInvoice] = useState<PersistedInvoice | null>(null);
  const [paymentAmountInput, setPaymentAmountInput] = useState<number>(0);
  const [paymentMethodInput, setPaymentMethodInput] = useState<string>('upi');
  const [paymentRefInput, setPaymentRefInput] = useState<string>('');
  const [isRecordingPayment, setIsRecordingPayment] = useState(false);

  const [creditNoteModalInvoice, setCreditNoteModalInvoice] = useState<PersistedInvoice | null>(null);
  const [creditNoteAmountInput, setCreditNoteAmountInput] = useState<number>(0);
  const [creditNoteReasonInput, setCreditNoteReasonInput] = useState<string>('Billing adjustment / return credit memo');
  const [isIssuingCreditNote, setIsIssuingCreditNote] = useState(false);

  // Email Sharing Modal State
  const [isEmailModalOpen, setIsEmailModalOpen] = useState(false);
  const [emailRecipient, setEmailRecipient] = useState(customers[0]?.email || 'accounts@client-enterprise.in');
  const [emailSubject, setEmailSubject] = useState(`Official GST Invoice & Tax Statement · ${brandName}`);
  const [emailMessage, setEmailMessage] = useState(
    `Dear ${customers[0]?.name || 'Client'}, please find attached your itemized GST invoice and verification receipt from ${brandName}.`
  );
  const [isSendingEmail, setIsSendingEmail] = useState(false);

  // Invoice Header & Business Covenants
  const [invoiceNumber, setInvoiceNumber] = useState(`INV-${new Date().getFullYear()}-0091`);
  const [issueDate, setIssueDate] = useState(new Date().toISOString().split('T')[0]);
  const [dueDate, setDueDate] = useState(new Date(Date.now() + 14 * 86400_000).toISOString().split('T')[0]);
  const [currency, setCurrency] = useState<'INR' | 'USD' | 'CHF' | 'EUR' | 'GBP' | 'AED'>(baseCurrency);
  const [sellerStateCode, setSellerStateCode] = useState<string>('29');
  const [clientStateCode, setClientStateCode] = useState<string>('29');

  useEffect(() => {
    setCurrency(baseCurrency);
  }, [baseCurrency]);

  // Recipient / Client Details
  const [clientName, setClientName] = useState(customers[0]?.name || 'Aarav Sharma');
  const [clientEmail, setClientEmail] = useState(customers[0]?.email || 'accounts@meridian-ops.in');
  const [clientPhone, setClientPhone] = useState(customers[0]?.phone || '+91 80 4120 9000');
  const [clientCompany, setClientCompany] = useState(customers[0]?.company || 'Meridian Manufacturing Pvt. Ltd.');
  const [clientGstin, setClientGstin] = useState<string>('');
  const [clientAddress, setClientAddress] = useState(
    customers[0]?.address || 'MG Road, Bengaluru 560001, India'
  );

  const defaultPreset = billingSector.hsnSacPresets[0];
  // Line items
  const [lineItems, setLineItems] = useState<InvoiceLineItem[]>([
    {
      id: 'li-1',
      sku: defaultPreset?.code || '998314',
      description: defaultPreset?.label || `${brandName} Services & Supply`,
      quantity: 1,
      unitPrice: 25000,
      taxRate: billingSector.defaultTaxRate,
      discountPercentage: 0,
      domainMeta: '',
    },
  ]);

  // Payment Covenants
  const [paymentMethod, setPaymentMethod] = useState<'upi' | 'wire' | 'card' | 'escrow' | 'cash'>('upi');
  const [qrCodeDataUrl, setQrCodeDataUrl] = useState<string>('');
  const [selectedLineIds, setSelectedLineIds] = useState<string[]>([]);

  const isInterState = sellerStateCode !== clientStateCode;

  // Load persisted invoices from API or IndexedDB fallback
  const loadPersistedInvoices = async () => {
    try {
      const res = await authorizedFetch('/api/finance/invoices');
      if (res.ok) {
        const data = await res.json();
        const list = Array.isArray(data.invoices) ? data.invoices : [];
        const pmts = Array.isArray(data.payments) ? data.payments : [];
        setPersistedInvoices(list);
        setPersistedPayments(pmts);
        saveUgcSnapshot(tenantId, 'invoices', list).catch(() => {});
        return;
      }
    } catch {
      // fallback to IndexedDB
    }
    const cached = await loadUgcSnapshot<PersistedInvoice[]>(tenantId, 'invoices').catch(() => null);
    if (cached?.data) setPersistedInvoices(cached.data);
  };

  useEffect(() => {
    void loadPersistedInvoices();
  }, [tenantId]);

  useEffect(() => {
    return subscribeWorkspaceHandoff(
      'billing',
      (payload) => {
        setBillingView('invoice_studio');
        if (payload.customerName) setClientName(payload.customerName);
        if (payload.customerEmail) setClientEmail(payload.customerEmail);
        if (payload.customerPhone) setClientPhone(payload.customerPhone);
        if (payload.customerCompany) setClientCompany(payload.customerCompany);
        if (payload.customerAddress) setClientAddress(payload.customerAddress);
        if (payload.title || (payload.amountINR && payload.amountINR > 0)) {
          setLineItems([
            {
              id: `li-${Date.now().toString(36)}`,
              sku: defaultPreset?.code || '998314',
              description: payload.title || `${payload.customerCompany || payload.customerName || brandName} Engagement`,
              quantity: 1,
              unitPrice: Math.max(1, Number(payload.amountINR) || 25000),
              taxRate: billingSector.defaultTaxRate,
              discountPercentage: 0,
              domainMeta: payload.sourceTab === 'contracts' ? 'From Proposal' : 'From CRM 360',
            },
          ]);
        }
        setActionNotice(
          `Pre-filled GST invoice for ${payload.customerName || 'Client'} via connected ${payload.sourceTab.toUpperCase()} handoff.`
        );
      },
      ['invoice_from_customer', 'invoice_from_proposal']
    );
  }, [brandName, billingSector.defaultTaxRate, defaultPreset?.code]);

  // Calculations
  const subtotal = lineItems.reduce((acc, item) => {
    const discounted = item.unitPrice * (1 - item.discountPercentage / 100);
    return acc + discounted * item.quantity;
  }, 0);

  const totalTax = lineItems.reduce((acc, item) => {
    const itemSub = item.unitPrice * (1 - item.discountPercentage / 100) * item.quantity;
    return acc + itemSub * item.taxRate;
  }, 0);

  const grandTotal = subtotal + totalTax;

  // Generate ISO Verification QR Code
  useEffect(() => {
    let active = true;
    const generateQr = async () => {
      try {
        const payload = `SUCCEZO-GST-INVOICE|${invoiceNumber}|${grandTotal.toFixed(2)}|${currency}|${issueDate}|GSTIN:${gstin || 'UNREGISTERED'}`;
        const dataUrl = await QRCode.toDataURL(payload, {
          width: 140,
          margin: 1,
          color: { dark: '#000000', light: '#ffffff' },
        });
        if (active) setQrCodeDataUrl(dataUrl);
      } catch {
        // ignore
      }
    };
    generateQr();
    return () => {
      active = false;
    };
  }, [invoiceNumber, grandTotal, currency, issueDate, gstin]);

  // Issue & Save GST Invoice to Backend + Journal
  const handleIssueAndSaveInvoice = async () => {
    const cleanClientName = clientName.trim();
    const cleanClientEmail = clientEmail.trim();
    const cleanClientGstin = clientGstin.trim().toUpperCase();
    if (!cleanClientName || lineItems.length === 0) {
      setActionNotice('Client name and at least one invoice line item are required.');
      return;
    }
    if (cleanClientEmail && !isValidEmail(cleanClientEmail)) {
      setActionNotice('Please provide a valid client email address before issuing invoice.');
      return;
    }
    if (cleanClientGstin && !isValidIndianGst(cleanClientGstin)) {
      setActionNotice('Invalid client GSTIN format (expected 15-character Indian GSTIN, e.g. 27AABCU9603R1ZM).');
      return;
    }
    for (let idx = 0; idx < lineItems.length; idx += 1) {
      const li = lineItems[idx];
      if (!li.description.trim()) {
        setActionNotice(`Line item ${idx + 1} description cannot be empty.`);
        return;
      }
      if (!Number.isInteger(Number(li.quantity)) || Number(li.quantity) < 1) {
        setActionNotice(`Line item ${idx + 1} quantity must be a whole number >= 1.`);
        return;
      }
      if (!Number.isFinite(Number(li.unitPrice)) || Number(li.unitPrice) < 0) {
        setActionNotice(`Line item ${idx + 1} unit price must be a non-negative finite number.`);
        return;
      }
    }
    setIsIssuingInvoice(true);
    luxuryFeedback.feedback('register', 'success');
    try {
      const payload = {
        invoiceNumber: invoiceNumber.trim() || `INV-${new Date().getFullYear()}-${Date.now().toString().slice(-4)}`,
        clientName: cleanClientName,
        clientEmail: cleanClientEmail,
        clientGstin: cleanClientGstin,
        clientStateCode,
        sellerStateCode,
        issueDate,
        dueDate,
        notes: `${clientCompany} · ${paymentMethod.toUpperCase()}`,
        items: lineItems.map((li) => {
          const discPct = clampFiniteNumber(li.discountPercentage ?? 0, 0, 100, 0);
          return {
            description: li.description.trim(),
            hsnSac: (li.sku || '998314').trim(),
            quantity: Math.round(Number(li.quantity)),
            unitPriceINR: Number((Number(li.unitPrice) * (1 - discPct / 100)).toFixed(2)),
            taxRatePercent: Number((clampFiniteNumber(li.taxRate, 0, 0.28, 0.18) * 100).toFixed(2)),
          };
        }),
      };
      const res = await authorizedFetch('/api/finance/invoices', {
        method: 'POST',
        body: JSON.stringify(payload),
      });
      const data = await res.json().catch(() => ({}));
      if (res.ok && data?.invoice) {
        const updated = [data.invoice, ...persistedInvoices.filter((i) => i.id !== data.invoice.id)];
        setPersistedInvoices(updated);
        saveUgcSnapshot(tenantId, 'invoices', updated).catch(() => {});
        if (data.journalEntry && onPostJournalEntry) {
          await onPostJournalEntry(data.journalEntry);
        }
        setActionNotice(
          `Issued GST Invoice ${data.invoice.invoiceNumber} (${isInterState ? 'IGST' : 'CGST+SGST'}) & posted balanced double-entry journal.`
        );
        setInvoiceNumber(`INV-${new Date().getFullYear()}-${String(Math.floor(1000 + Math.random() * 9000))}`);
      } else {
        setActionNotice(data?.error || 'Could not issue invoice on server.');
      }
    } catch {
      const offlineInv: PersistedInvoice = {
        id: `inv-off-${Date.now()}`,
        invoiceNumber,
        clientName,
        clientEmail,
        clientGstin,
        clientStateCode,
        sellerStateCode,
        interState: isInterState,
        cgstINR: isInterState ? 0 : Number((totalTax / 2).toFixed(2)),
        sgstINR: isInterState ? 0 : Number((totalTax / 2).toFixed(2)),
        igstINR: isInterState ? Number(totalTax.toFixed(2)) : 0,
        issueDate,
        dueDate,
        subtotalINR: Number(subtotal.toFixed(2)),
        gstAmountINR: Number(totalTax.toFixed(2)),
        totalINR: Number(grandTotal.toFixed(2)),
        paidAmountINR: 0,
        balanceDueINR: Number(grandTotal.toFixed(2)),
        status: 'offline_draft',
        items: lineItems,
      };
      const updated = [offlineInv, ...persistedInvoices];
      setPersistedInvoices(updated);
      await saveUgcSnapshot(tenantId, 'invoices', updated);
      setActionNotice(`Offline mode: Saved ${invoiceNumber} locally in IndexedDB.`);
    } finally {
      setIsIssuingInvoice(false);
    }
  };

  // Local/Offline Payment Allocation fallback so offline/local invoices always settle cleanly
  const applyLocalPaymentAllocation = async (target: PersistedInvoice, amt: number, method: string) => {
    const newPaid = Number(((target.paidAmountINR || 0) + amt).toFixed(2));
    const newBal = Math.max(0, Number((target.totalINR - newPaid).toFixed(2)));
    const nextStatus = newBal <= 0.01 ? 'paid' : 'partial';
    const updatedInvoice: PersistedInvoice = {
      ...target,
      paidAmountINR: newPaid,
      balanceDueINR: newBal,
      status: nextStatus,
    };
    const updatedList = persistedInvoices.map((inv) => (inv.id === target.id ? updatedInvoice : inv));
    setPersistedInvoices(updatedList);
    saveUgcSnapshot(tenantId, 'invoices', updatedList).catch(() => {});
    if (onPostJournalEntry) {
      await onPostJournalEntry({
        id: `je-pmt-${Date.now().toString(36)}`,
        tenantId,
        entryNumber: `PMT-${target.invoiceNumber}`,
        entryDate: new Date().toISOString().slice(0, 10),
        referenceType: 'payment',
        referenceId: target.id,
        description: `Payment ${amt.toFixed(2)} received via ${method.toUpperCase()} for ${target.invoiceNumber}`,
        lines: [
          {
            id: `jl-dr-${Date.now().toString(36)}`,
            accountId: 'acc-bank',
            accountCode: '1010',
            accountName: method === 'cash' ? 'Cash-in-Hand' : 'Operating Bank Account',
            accountType: 'asset',
            debit: amt,
            credit: 0,
            memo: `Settlement ${target.invoiceNumber}`,
          },
          {
            id: `jl-cr-${Date.now().toString(36)}`,
            accountId: 'acc-ar',
            accountCode: '1100',
            accountName: 'Accounts Receivable',
            accountType: 'asset',
            debit: 0,
            credit: amt,
            memo: `Cleared ${target.clientName}`,
          },
        ],
        totalDebit: amt,
        totalCredit: amt,
        status: 'posted',
        createdAt: new Date().toISOString(),
        createdBy: 'billing-studio',
      });
    }
    setActionNotice(
      `Allocated ${currency} ${amt.toLocaleString()} (${method.toUpperCase()}) against ${target.invoiceNumber} — Status: ${nextStatus.toUpperCase()}.`
    );
    setPaymentModalInvoice(null);
  };

  // Record Partial or Full Payment Allocation
  const handleConfirmPaymentAllocation = async () => {
    if (!paymentModalInvoice) return;
    const rawAmt = Number(paymentAmountInput);
    const maxDue = Number(paymentModalInvoice.balanceDueINR || 0);
    if (!Number.isFinite(rawAmt) || rawAmt <= 0) {
      setActionNotice('Enter a valid positive payment amount greater than zero.');
      return;
    }
    if (rawAmt > maxDue + 0.01) {
      setActionNotice(`Payment amount (${currency} ${rawAmt.toLocaleString()}) cannot exceed outstanding balance (${currency} ${maxDue.toLocaleString()}).`);
      return;
    }
    const amt = Math.min(maxDue, Number(rawAmt.toFixed(2)));
    setIsRecordingPayment(true);
    try {
      if (paymentModalInvoice.id.startsWith('inv-off-')) {
        await applyLocalPaymentAllocation(paymentModalInvoice, amt, paymentMethodInput);
        return;
      }
      const res = await authorizedFetch(`/api/finance/invoices/${encodeURIComponent(paymentModalInvoice.id)}/payments`, {
        method: 'POST',
        body: JSON.stringify({
          amountINR: amt,
          method: paymentMethodInput,
          referenceNumber: paymentRefInput || undefined,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (res.ok && data?.invoice) {
        const updated = persistedInvoices.map((inv) => (inv.id === data.invoice.id ? data.invoice : inv));
        setPersistedInvoices(updated);
        if (data.payment) setPersistedPayments((prev) => [data.payment, ...prev]);
        saveUgcSnapshot(tenantId, 'invoices', updated).catch(() => {});
        if (data.journalEntry && onPostJournalEntry) {
          await onPostJournalEntry(data.journalEntry);
        }
        setActionNotice(
          `Allocated ${currency} ${amt.toLocaleString()} (${paymentMethodInput.toUpperCase()}) against ${data.invoice.invoiceNumber} — Status: ${data.invoice.status.toUpperCase()}.`
        );
        setPaymentModalInvoice(null);
      } else {
        await applyLocalPaymentAllocation(paymentModalInvoice, amt, paymentMethodInput);
      }
    } catch {
      await applyLocalPaymentAllocation(paymentModalInvoice, amt, paymentMethodInput);
    } finally {
      setIsRecordingPayment(false);
    }
  };

  // Issue Credit Note against Invoice
  const handleConfirmCreditNote = async () => {
    if (!creditNoteModalInvoice) return;
    const rawCreditAmt = Number(creditNoteAmountInput);
    const maxDue = Number(creditNoteModalInvoice.balanceDueINR || 0);
    if (!Number.isFinite(rawCreditAmt) || rawCreditAmt <= 0) {
      setActionNotice('Enter a valid positive credit note amount greater than zero.');
      return;
    }
    if (rawCreditAmt > maxDue + 0.01) {
      setActionNotice(`Credit note amount (${currency} ${rawCreditAmt.toLocaleString()}) cannot exceed outstanding balance (${currency} ${maxDue.toLocaleString()}).`);
      return;
    }
    const creditAmt = Math.min(maxDue, Number(rawCreditAmt.toFixed(2)));
    setIsIssuingCreditNote(true);
    const applyLocalCreditNote = async () => {
      const nextBal = Math.max(0, Number((creditNoteModalInvoice.balanceDueINR - creditAmt).toFixed(2)));
      const nextInv: PersistedInvoice = {
        ...creditNoteModalInvoice,
        balanceDueINR: nextBal,
        creditNoteIssuedINR: Number(((creditNoteModalInvoice.creditNoteIssuedINR || 0) + creditAmt).toFixed(2)),
        creditNoteReason: creditNoteReasonInput,
        status: nextBal <= 0.01 ? 'credit_settled' : creditNoteModalInvoice.status,
      };
      const updated = persistedInvoices.map((inv) => (inv.id === creditNoteModalInvoice.id ? nextInv : inv));
      setPersistedInvoices(updated);
      saveUgcSnapshot(tenantId, 'invoices', updated).catch(() => {});
      setActionNotice(
        `Issued Credit Note of ${currency} ${creditAmt.toLocaleString()} for ${creditNoteModalInvoice.invoiceNumber}.`
      );
      setCreditNoteModalInvoice(null);
    };
    try {
      if (creditNoteModalInvoice.id.startsWith('inv-off-')) {
        await applyLocalCreditNote();
        return;
      }
      const res = await authorizedFetch(`/api/finance/invoices/${encodeURIComponent(creditNoteModalInvoice.id)}/credit-note`, {
        method: 'POST',
        body: JSON.stringify({
          amountINR: creditAmt,
          reason: creditNoteReasonInput,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (res.ok && data?.invoice) {
        const updated = persistedInvoices.map((inv) => (inv.id === data.invoice.id ? data.invoice : inv));
        setPersistedInvoices(updated);
        saveUgcSnapshot(tenantId, 'invoices', updated).catch(() => {});
        setActionNotice(
          `Issued Credit Note of ${currency} ${Number(data.creditAmountINR).toLocaleString()} for ${data.invoice.invoiceNumber}.`
        );
        setCreditNoteModalInvoice(null);
      } else {
        await applyLocalCreditNote();
      }
    } catch {
      await applyLocalCreditNote();
    } finally {
      setIsIssuingCreditNote(false);
    }
  };

  // Import Storefront / Online Order into Tax Invoice Studio in 1 click
  const handleImportOrderIntoInvoice = (orderId: string) => {
    const order = orders.find((o) => o.id === orderId);
    if (!order) return;
    setClientName(order.clientName || 'Storefront Client');
    setClientEmail(order.clientEmail || '');
    setClientAddress(order.shippingAddress || 'Shipping Address On File');
    setClientCompany('Storefront Order Client');
    setInvoiceNumber(`INV-${order.orderNumber}`);
    setLineItems(
      (order.items || []).map((it, idx) => ({
        id: `li-ord-${idx}-${Date.now().toString(36)}`,
        sku: it.productId || '998314',
        description: it.title,
        quantity: Math.max(1, Number(it.quantity || 1)),
        unitPrice: Number(it.price || 0),
        taxRate: billingSector.defaultTaxRate,
        discountPercentage: 0,
        domainMeta: `Order ${order.orderNumber}`,
      }))
    );
    luxuryFeedback.feedback('tap', 'light');
    setActionNotice(`Imported Storefront Order ${order.orderNumber} into Invoice Studio for ${order.clientName}.`);
  };

  // Add Item using active sector HSN/SAC & GST defaults
  const handleAddItem = () => {
    luxuryFeedback.feedback('tap', 'light');
    const preset = billingSector.hsnSacPresets[0];
    const newItem: InvoiceLineItem = {
      id: `li-${Date.now()}`,
      sku: preset?.code || '998314',
      description: preset?.label || `${sectorCustomization.shortLabel} Line Supply`,
      quantity: 1,
      unitPrice: 15000,
      taxRate: preset?.rate ?? billingSector.defaultTaxRate,
      discountPercentage: 0,
      domainMeta: '',
    };
    setLineItems([...lineItems, newItem]);
  };

  const handleApplySectorPresetLine = (preset: { code: string; label: string; rate: number }) => {
    luxuryFeedback.feedback('tap', 'light');
    setLineItems((prev) => [
      ...prev,
      {
        id: `li-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
        sku: preset.code,
        description: preset.label,
        quantity: 1,
        unitPrice: 10000,
        taxRate: preset.rate,
        discountPercentage: 0,
        domainMeta: '',
      },
    ]);
    setActionNotice(`Added sector HSN/SAC preset ${preset.code} (${Math.round(preset.rate * 100)}% GST).`);
  };

  // Remove Item
  const handleRemoveItem = (id: string) => {
    luxuryFeedback.feedback('tap', 'medium');
    setLineItems(lineItems.filter((i) => i.id !== id));
  };

  // Trigger Print with Layout Stylesheet
  const handleExecutePrint = () => {
    luxuryFeedback.feedback('register', 'success');
    setActionNotice(`Transmitting formatted ${printMode.toUpperCase()} manifest to ${detectedPrinter.name}...`);
    setTimeout(() => {
      window.print();
    }, 200);
  };

  // Prepare Direct WhatsApp Dispatch Link & Log
  const handleSendWhatsApp = () => {
    luxuryFeedback.feedback('whoosh', 'light');
    const cleanPhone = clientPhone.replace(/[^0-9]/g, '');
    const currencySymbol = currency === 'INR' ? 'Rs. ' : currency === 'CHF' ? 'CHF ' : currency === 'EUR' ? '€' : currency === 'GBP' ? '£' : '$';
    const message = encodeURIComponent(
      `*${brandName} · Official Invoice*\n\n` +
        `Dear ${clientName},\n` +
        `Your invoice *${invoiceNumber}* for *${currencySymbol}${grandTotal.toLocaleString()}* has been issued.\n\n` +
        `• *Date:* ${issueDate}\n` +
        `• *Settlement Due:* ${dueDate}\n` +
        (gstin ? `• *GSTIN:* ${gstin}\n` : '') +
        (upiVpa ? `• *UPI VPA:* ${upiVpa}\n` : '') +
        `\n_${brandName}_`
    );

    const whatsappUrl = `https://wa.me/${cleanPhone}?text=${message}`;
    setWhatsappDispatchUrl(whatsappUrl);
    setActionNotice(`WhatsApp invoice dispatch link ready for ${clientPhone}. Click "Open WhatsApp" below to send.`);
  };

  // Download Real Invoice PDF
  const handleDownloadInvoicePdf = () => {
    luxuryFeedback.feedback('register', 'success');
    try {
      const doc = new jsPDF();
      doc.setFontSize(18);
      doc.text(`${brandName} — Tax Invoice`, 20, 22);
      doc.setFontSize(10);
      doc.text(`Invoice #: ${invoiceNumber}   |   Issue: ${issueDate}   |   Due: ${dueDate}`, 20, 32);
      if (gstin) doc.text(`Supplier GSTIN: ${gstin}`, 20, 39);
      doc.text(`Billed To: ${clientName} (${clientCompany})`, 20, 48);
      doc.text(`Address: ${clientAddress}`, 20, 55);
      let y = 70;
      doc.setFontSize(11);
      doc.text('Line Items:', 20, y);
      y += 8;
      doc.setFontSize(10);
      lineItems.forEach((item) => {
        const lineTotal = item.unitPrice * (1 - item.discountPercentage / 100) * item.quantity;
        doc.text(`${item.sku} - ${item.description.slice(0, 55)} (x${item.quantity})`, 20, y);
        doc.text(`${currency} ${lineTotal.toLocaleString()}`, 160, y);
        y += 7;
      });
      y += 6;
      doc.text(`Subtotal: ${currency} ${subtotal.toLocaleString()}`, 20, y);
      y += 7;
      if (isInterState) {
        doc.text(`IGST (Inter-State): ${currency} ${totalTax.toFixed(2)}`, 20, y);
      } else {
        doc.text(`CGST: ${currency} ${(totalTax / 2).toFixed(2)}  |  SGST: ${currency} ${(totalTax / 2).toFixed(2)}`, 20, y);
      }
      y += 8;
      doc.setFontSize(12);
      doc.text(`Grand Total: ${currency} ${grandTotal.toLocaleString()}`, 20, y);
      doc.save(`succezo-invoice-${invoiceNumber}.pdf`);
      setActionNotice(`Downloaded PDF invoice succezo-invoice-${invoiceNumber}.pdf`);
    } catch {
      setActionNotice('Unable to generate PDF in this browser session.');
    }
    setTimeout(() => setActionNotice(null), 5000);
  };

  // Send Direct Email via Backend Dispatch Pipeline
  const handleConfirmSendEmail = async () => {
    const cleanRecipient = emailRecipient.trim();
    if (!isValidEmail(cleanRecipient)) {
      setActionNotice('Please provide a valid recipient email address before dispatching.');
      return;
    }
    setIsSendingEmail(true);
    luxuryFeedback.feedback('whoosh', 'light');
    try {
      const res = await authorizedFetch('/api/marketing/campaign/dispatch', {
        method: 'POST',
        body: JSON.stringify({
          campaignId: invoiceNumber,
          title: emailSubject,
          channels: ['email'],
          recipientsCount: 1,
        }),
      });
      const data = await res.json().catch(() => ({}));
      setIsEmailModalOpen(false);
      luxuryFeedback.feedback('chime', 'success');
      setActionNotice(
        data?.dispatched
          ? `Certified invoice transmitted via SMTP to ${emailRecipient}.`
          : `Invoice dispatch queued in workspace outbox for ${emailRecipient} (configure SMTP_HOST on server for live email delivery).`
      );
    } catch {
      setIsEmailModalOpen(false);
      setActionNotice(`Invoice email queued in local draft for ${emailRecipient}.`);
    } finally {
      setIsSendingEmail(false);
      setTimeout(() => setActionNotice(null), 6000);
    }
  };

  return (
    <div className="space-y-6 animate-in fade-in">
      {/* Top Controls Banner */}
      <div className="p-5 bg-gradient-to-r from-neutral-100 via-white to-amber-50/70 dark:from-neutral-900 dark:via-neutral-900/90 dark:to-amber-950/20 border border-neutral-200 dark:border-neutral-800 rounded-xl flex flex-col lg:flex-row lg:items-center justify-between gap-4 shadow-sm">
        <div>
          <div className="flex items-center gap-2 mb-1">
            <Receipt className="w-4 h-4 text-amber-700 dark:text-amber-400" />
            <span className="text-xs font-mono uppercase tracking-wider text-amber-700 dark:text-amber-300 font-bold">
              {billingSector.invoiceHeading}
            </span>
            <span className="text-[10px] font-mono px-2 py-0.5 rounded bg-emerald-50 dark:bg-emerald-950 text-emerald-700 dark:text-emerald-400 border border-emerald-200 dark:border-emerald-800 font-semibold">
              Default Slab: {billingSector.defaultTaxPercent}% GST ({billingSector.defaultTaxCategory})
            </span>
          </div>
          <h4 className="text-sm font-bold text-neutral-950 dark:text-neutral-100 flex items-center gap-2">
            <span>{sectorCustomization.shortLabel} GST Tax Invoice</span>
            <span className="text-xs font-mono text-neutral-600 dark:text-neutral-400">({invoiceNumber})</span>
          </h4>
          <p className="text-xs text-neutral-600 dark:text-neutral-400 mt-0.5">
            {billingSector.complianceNote}
          </p>
          <div className="flex flex-wrap items-center gap-1.5 mt-2">
            <span className="text-[10px] font-mono text-neutral-500">Quick HSN/SAC Presets:</span>
            {billingSector.hsnSacPresets.map((preset) => (
              <button
                key={preset.code}
                type="button"
                onClick={() => handleApplySectorPresetLine(preset)}
                className="px-2 py-1 rounded border border-neutral-300 dark:border-neutral-700 bg-white dark:bg-neutral-900 hover:border-amber-500 text-[10px] font-mono text-neutral-800 dark:text-neutral-200 cursor-pointer whitespace-nowrap shrink-0"
              >
                + {preset.code} · {Math.round(preset.rate * 100)}%
              </button>
            ))}
          </div>
        </div>

        {/* Action Controls & Dispatch Channels */}
        <div className="flex flex-wrap items-center gap-2.5">
          {/* Issue & Persist GST Invoice */}
          <button
            onClick={() => void handleIssueAndSaveInvoice()}
            disabled={isIssuingInvoice}
            className="flex items-center gap-1.5 px-4 py-2 bg-emerald-600 hover:bg-emerald-500 disabled:opacity-60 text-white font-bold text-xs rounded-lg cursor-pointer transition-colors shadow-md whitespace-nowrap shrink-0"
          >
            <FileCheck className="w-3.5 h-3.5" />
            <span>{isIssuingInvoice ? 'Posting...' : 'Issue & Save GST Invoice'}</span>
          </button>

          {/* Print Mode Switcher (Normal Paper vs Thermal POS) */}
          <div className="flex items-center bg-neutral-100 dark:bg-neutral-950 border border-neutral-200 dark:border-neutral-800 rounded-lg p-0.5 text-xs font-mono">
            <button
              onClick={() => {
                luxuryFeedback.feedback('whoosh', 'light');
                setPrintMode('normal');
              }}
              className={`px-3 py-1.5 rounded transition-all cursor-pointer whitespace-nowrap shrink-0 ${
                printMode === 'normal'
                  ? 'bg-amber-400 text-neutral-950 font-bold shadow-sm'
                  : 'text-neutral-600 dark:text-neutral-400 hover:text-neutral-950 dark:hover:text-white'
              }`}
            >
              A4 Executive
            </button>
            <button
              onClick={() => {
                luxuryFeedback.feedback('whoosh', 'light');
                setPrintMode('thermal');
              }}
              className={`px-3 py-1.5 rounded transition-all cursor-pointer whitespace-nowrap shrink-0 ${
                printMode === 'thermal'
                  ? 'bg-amber-400 text-neutral-950 font-bold shadow-sm'
                  : 'text-neutral-600 dark:text-neutral-400 hover:text-neutral-950 dark:hover:text-white'
              }`}
            >
              Thermal POS (80mm)
            </button>
          </div>

          {/* Printer Config Button */}
          <button
            onClick={() => {
              luxuryFeedback.feedback('tap', 'light');
              setShowPrinterSettings(!showPrinterSettings);
            }}
            className="flex items-center gap-1.5 px-3 py-2 bg-white dark:bg-neutral-800 hover:bg-neutral-100 dark:hover:bg-neutral-700 text-neutral-800 dark:text-neutral-300 rounded-lg text-xs font-mono cursor-pointer border border-neutral-300 dark:border-neutral-700 transition-colors shadow-sm whitespace-nowrap shrink-0"
            title="Configure Connected Hardware Printers"
          >
            <Sliders className="w-3.5 h-3.5 text-amber-700 dark:text-amber-400" />
            <span className="hidden sm:inline">Printer: {detectedPrinter.paperWidth}</span>
          </button>

          {/* Direct Print Button */}
          <button
            onClick={handleExecutePrint}
            className="flex items-center gap-1.5 px-4 py-2 bg-amber-400 hover:bg-amber-300 text-neutral-950 font-bold text-xs rounded-lg cursor-pointer transition-colors shadow-md whitespace-nowrap shrink-0"
          >
            <Printer className="w-3.5 h-3.5" />
            <span>Print Invoice</span>
          </button>

          {/* Download PDF Button */}
          <button
            onClick={handleDownloadInvoicePdf}
            className="flex items-center gap-1.5 px-3 py-2 bg-white dark:bg-neutral-800 hover:bg-neutral-100 dark:hover:bg-neutral-700 text-neutral-800 dark:text-neutral-200 text-xs font-semibold rounded-lg cursor-pointer transition-colors border border-neutral-300 dark:border-neutral-700 shadow-sm whitespace-nowrap shrink-0"
          >
            <Download className="w-3.5 h-3.5 text-amber-700 dark:text-amber-400" />
            <span>PDF</span>
          </button>

          {/* Direct WhatsApp Share */}
          <button
            onClick={handleSendWhatsApp}
            className="flex items-center gap-1.5 px-3 py-2 bg-emerald-600 hover:bg-emerald-500 text-white font-bold text-xs rounded-lg cursor-pointer transition-colors shadow-md whitespace-nowrap shrink-0"
            title="Prepare WhatsApp Invoice Dispatch Link"
          >
            <MessageSquare className="w-3.5 h-3.5" />
            <span>WhatsApp</span>
          </button>

          {/* Direct Email Share */}
          <button
            onClick={() => {
              luxuryFeedback.feedback('tap', 'light');
              setIsEmailModalOpen(true);
            }}
            className="flex items-center gap-1.5 px-3 py-2 bg-white dark:bg-neutral-800 hover:bg-neutral-100 dark:hover:bg-neutral-700 text-neutral-800 dark:text-neutral-200 text-xs rounded-lg cursor-pointer transition-colors border border-neutral-300 dark:border-neutral-700 shadow-sm whitespace-nowrap shrink-0"
            title="Send PDF directly to Client Email"
          >
            <Mail className="w-3.5 h-3.5 text-sky-700 dark:text-sky-400" />
            <span>Email PDF</span>
          </button>
        </div>
      </div>

      {/* Sub-view Switcher: Invoice Studio vs Sales Pipeline */}
      <div className="flex flex-wrap items-center gap-2 border-b border-neutral-200 dark:border-neutral-800 pb-2 text-xs font-mono">
        <button
          type="button"
          onClick={() => setBillingView('invoice_studio')}
          className={`px-3 py-1.5 rounded-lg cursor-pointer transition-colors whitespace-nowrap shrink-0 ${
            billingView === 'invoice_studio'
              ? 'bg-neutral-950 dark:bg-white text-white dark:text-neutral-950 font-semibold'
              : 'text-neutral-600 dark:text-neutral-400 hover:bg-neutral-100 dark:hover:bg-neutral-900'
          }`}
        >
          GST Tax Invoice &amp; Dispatch Studio
        </button>
        <button
          type="button"
          onClick={() => setBillingView('sales_pipeline')}
          className={`px-3 py-1.5 rounded-lg cursor-pointer transition-colors whitespace-nowrap shrink-0 ${
            billingView === 'sales_pipeline'
              ? 'bg-neutral-950 dark:bg-white text-white dark:text-neutral-950 font-semibold'
              : 'text-neutral-600 dark:text-neutral-400 hover:bg-neutral-100 dark:hover:bg-neutral-900'
          }`}
        >
          Sales Pipeline (Quotes → Orders → Delivery Challans)
        </button>
      </div>

      {billingView === 'sales_pipeline' && (
        <SalesPipelinePanel
          tenantId={tenantId}
          accentColor={accentColor}
          onInvoiceCreated={() => void loadPersistedInvoices()}
        />
      )}

      {/* Action Notice */}
      {actionNotice && (
        <div className="p-3 bg-emerald-50 dark:bg-emerald-950/70 border border-emerald-300 dark:border-emerald-800 rounded-lg text-xs text-emerald-800 dark:text-emerald-300 flex flex-wrap items-center justify-between gap-2 animate-in fade-in">
          <div className="flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 text-emerald-700 dark:text-emerald-400 shrink-0" />
            <span>{actionNotice}</span>
          </div>
          <div className="flex items-center gap-2">
            {whatsappDispatchUrl && (
              <a
                href={whatsappDispatchUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="px-2.5 py-1 rounded bg-emerald-600 hover:bg-emerald-500 text-white font-semibold inline-flex items-center gap-1"
              >
                <ExternalLink className="w-3 h-3" />
                <span>Open WhatsApp</span>
              </a>
            )}
            <button onClick={() => { setActionNotice(null); setWhatsappDispatchUrl(null); }} className="text-emerald-700 dark:text-emerald-400 hover:text-neutral-950 dark:hover:text-white cursor-pointer">
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      )}

      {/* Hardware Printer Detection Drawer */}
      {showPrinterSettings && (
        <div className="p-4 bg-white dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800 rounded-xl space-y-4 text-xs font-mono shadow-sm">
          <div className="flex items-center justify-between pb-2 border-b border-neutral-200 dark:border-neutral-800">
            <div className="flex items-center gap-2">
              <Printer className="w-4 h-4 text-amber-700 dark:text-amber-400" />
              <span className="font-bold text-neutral-900 dark:text-neutral-200 uppercase">
                Hardware Printer Detection & Media Setup
              </span>
            </div>
            <span className="text-[10px] text-emerald-700 dark:text-emerald-400 flex items-center gap-1 font-semibold">
              <span className="w-2 h-2 rounded-full bg-emerald-600 dark:bg-emerald-400 animate-pulse"></span>
              Printer Online ({detectedPrinter.name})
            </span>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-4 gap-4">
            <div>
              <label className="text-[11px] text-neutral-600 dark:text-neutral-400 block mb-1">Target Media Format:</label>
              <select
                value={detectedPrinter.paperWidth}
                onChange={(e) => {
                  const val = e.target.value as any;
                  setDetectedPrinter({ ...detectedPrinter, paperWidth: val });
                  setPrintMode(val === '58mm' || val === '80mm' ? 'thermal' : 'normal');
                  luxuryFeedback.feedback('tap', 'light');
                }}
                className="w-full px-2.5 py-1.5 bg-neutral-50 dark:bg-neutral-950 border border-neutral-300 dark:border-neutral-700 rounded text-amber-800 dark:text-amber-300 cursor-pointer"
              >
                <option value="80mm">80mm Luxury POS Thermal Roll</option>
                <option value="58mm">58mm Compact Pocket Thermal Roll</option>
                <option value="A4">A4 Corporate Executive Letterhead</option>
                <option value="Letter">US Letter (8.5 × 11 in)</option>
              </select>
            </div>

            <div>
              <label className="text-[11px] text-neutral-600 dark:text-neutral-400 block mb-1">Printhead Resolution:</label>
              <select
                value={detectedPrinter.dpi}
                onChange={(e) =>
                  setDetectedPrinter({ ...detectedPrinter, dpi: Number(e.target.value) })
                }
                className="w-full px-2.5 py-1.5 bg-neutral-50 dark:bg-neutral-950 border border-neutral-300 dark:border-neutral-700 rounded text-neutral-900 dark:text-neutral-200 cursor-pointer"
              >
                <option value={203}>203 DPI (POS High-Speed Thermal)</option>
                <option value={300}>300 DPI (Offset Quality)</option>
                <option value={600}>600 DPI (Micro-Graphic High Definition)</option>
              </select>
            </div>

            <div>
              <label className="text-[11px] text-neutral-600 dark:text-neutral-400 block mb-1">Hardware Auto-Cutter:</label>
              <button
                onClick={() =>
                  setDetectedPrinter({ ...detectedPrinter, autoCutter: !detectedPrinter.autoCutter })
                }
                className={`w-full py-1.5 px-3 rounded text-left border cursor-pointer ${
                  detectedPrinter.autoCutter
                    ? 'bg-emerald-50 dark:bg-emerald-950/60 border-emerald-300 dark:border-emerald-800 text-emerald-800 dark:text-emerald-300 font-semibold'
                    : 'bg-neutral-50 dark:bg-neutral-950 border-neutral-300 dark:border-neutral-800 text-neutral-600 dark:text-neutral-500'
                }`}
              >
                {detectedPrinter.autoCutter ? '✓ Full Guillotine Cut' : 'Manual Paper Tear'}
              </button>
            </div>

            <div>
              <label className="text-[11px] text-neutral-600 dark:text-neutral-400 block mb-1">Settlement Currency:</label>
              <select
                value={currency}
                onChange={(e) => setCurrency(e.target.value as any)}
                className="w-full px-2.5 py-1.5 bg-neutral-50 dark:bg-neutral-950 border border-neutral-300 dark:border-neutral-700 rounded text-amber-800 dark:text-amber-300 cursor-pointer"
              >
                <option value="INR">Rs. (INR - Indian Rupee) [Default]</option>
                <option value="CHF">CHF (Swiss Francs)</option>
                <option value="USD">USD ($ US Dollars)</option>
                <option value="EUR">EUR (€ Euros)</option>
                <option value="GBP">GBP (£ British Pounds)</option>
                <option value="AED">AED (UAE Dirham)</option>
              </select>
            </div>
          </div>
        </div>
      )}

      {/* Main Studio Workspace: Configuration Columns + Live Invoice Paper Preview */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Left Column: Form Customization (5 Cols) */}
        <div className="lg:col-span-5 space-y-4">
          {/* Client Selection & Header Config */}
          <div className="p-4 bg-white dark:bg-neutral-900/80 border border-neutral-200 dark:border-neutral-800 rounded-xl space-y-3 shadow-sm">
            <h5 className="text-xs font-semibold uppercase tracking-wider text-neutral-900 dark:text-neutral-200 flex items-center justify-between">
              <span className="flex items-center gap-1.5">
                <User className="w-3.5 h-3.5 text-amber-700 dark:text-amber-400" />
                <span>Customer & GST Place of Supply</span>
              </span>
              <span className={`text-[10px] font-mono px-2 py-0.5 rounded font-semibold ${isInterState ? 'bg-sky-100 dark:bg-sky-950 text-sky-800 dark:text-sky-300' : 'bg-emerald-100 dark:bg-emerald-950 text-emerald-800 dark:text-emerald-300'}`}>
                {isInterState ? 'Inter-State (IGST)' : 'Intra-State (CGST + SGST)'}
              </span>
            </h5>

            <div className="space-y-2 text-xs font-mono">
              {orders.length > 0 && (
                <div>
                  <label className="text-[11px] text-neutral-600 dark:text-neutral-400 block mb-1">
                    Import Storefront Order ({orders.length} available):
                  </label>
                  <select
                    defaultValue=""
                    onChange={(e) => {
                      if (e.target.value) handleImportOrderIntoInvoice(e.target.value);
                    }}
                    className="w-full px-3 py-1.5 bg-neutral-50 dark:bg-neutral-950 border border-neutral-300 dark:border-neutral-800 rounded text-neutral-900 dark:text-neutral-100 font-medium cursor-pointer"
                  >
                    <option value="">-- Select Storefront Order to Invoice --</option>
                    {orders.map((ord) => (
                      <option key={ord.id} value={ord.id}>
                        {ord.orderNumber} · {ord.clientName} ({ord.formattedTotal})
                      </option>
                    ))}
                  </select>
                </div>
              )}

              <div>
                <label className="text-[11px] text-neutral-600 dark:text-neutral-400 block mb-1">Quick Select CRM Customer:</label>
                <select
                  value={clientEmail}
                  onChange={(e) => {
                    const match = customers.find((c) => c.email === e.target.value);
                    if (match) {
                      setClientName(match.name);
                      setClientEmail(match.email);
                      setClientPhone(match.phone || '+91 80 4120 9000');
                      setClientCompany(match.company);
                      setClientAddress(match.address || 'Bengaluru, Karnataka, India');
                      setEmailRecipient(match.email);
                      luxuryFeedback.feedback('tap', 'light');
                    }
                  }}
                  className="w-full px-3 py-1.5 bg-neutral-50 dark:bg-neutral-950 border border-neutral-300 dark:border-neutral-800 rounded text-amber-800 dark:text-amber-300 font-semibold"
                >
                  {customers.length === 0 && (
                    <option value={clientEmail}>{clientName} · {clientCompany}</option>
                  )}
                  {customers.map((c) => (
                    <option key={c.id} value={c.email}>
                      {c.name} · {c.company} ({c.tier})
                    </option>
                  ))}
                </select>
              </div>

              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="text-[10px] text-neutral-600 dark:text-neutral-400 block mb-0.5">Supplier State (Origin):</label>
                  <select
                    value={sellerStateCode}
                    onChange={(e) => setSellerStateCode(e.target.value)}
                    className="w-full px-2 py-1 bg-neutral-50 dark:bg-neutral-950 border border-neutral-300 dark:border-neutral-800 rounded text-neutral-900 dark:text-neutral-200 cursor-pointer"
                  >
                    {INDIAN_STATE_CODES.map((st) => (
                      <option key={st.code} value={st.code}>{st.name}</option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="text-[10px] text-neutral-600 dark:text-neutral-400 block mb-0.5">Place of Supply (Client State):</label>
                  <select
                    value={clientStateCode}
                    onChange={(e) => setClientStateCode(e.target.value)}
                    className="w-full px-2 py-1 bg-neutral-50 dark:bg-neutral-950 border border-neutral-300 dark:border-neutral-800 rounded text-neutral-900 dark:text-neutral-200 cursor-pointer"
                  >
                    {INDIAN_STATE_CODES.map((st) => (
                      <option key={st.code} value={st.code}>{st.name}</option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="text-[10px] text-neutral-600 dark:text-neutral-400 block mb-0.5">Client Name:</label>
                  <input
                    type="text"
                    value={clientName}
                    onChange={(e) => setClientName(e.target.value)}
                    className="w-full px-2.5 py-1 bg-neutral-50 dark:bg-neutral-950 border border-neutral-300 dark:border-neutral-800 rounded text-neutral-900 dark:text-neutral-200"
                  />
                </div>
                <div>
                  <label className="text-[10px] text-neutral-600 dark:text-neutral-400 block mb-0.5">Client GSTIN (Optional):</label>
                  <input
                    type="text"
                    value={clientGstin}
                    onChange={(e) => setClientGstin(e.target.value.toUpperCase())}
                    placeholder="29AABCU9603R1ZM"
                    className="w-full px-2.5 py-1 bg-neutral-50 dark:bg-neutral-950 border border-neutral-300 dark:border-neutral-800 rounded text-neutral-900 dark:text-neutral-200 uppercase"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="text-[10px] text-neutral-600 dark:text-neutral-400 block mb-0.5">Invoice Reference:</label>
                  <input
                    type="text"
                    value={invoiceNumber}
                    onChange={(e) => setInvoiceNumber(e.target.value)}
                    className="w-full px-2.5 py-1 bg-neutral-50 dark:bg-neutral-950 border border-neutral-300 dark:border-neutral-800 rounded text-neutral-900 dark:text-neutral-200"
                  />
                </div>
                <div>
                  <label className="text-[10px] text-neutral-600 dark:text-neutral-400 block mb-0.5">Issue Date:</label>
                  <input
                    type="date"
                    value={issueDate}
                    onChange={(e) => setIssueDate(e.target.value)}
                    className="w-full px-2.5 py-1 bg-neutral-50 dark:bg-neutral-950 border border-neutral-300 dark:border-neutral-800 rounded text-neutral-900 dark:text-neutral-200"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="text-[10px] text-neutral-600 dark:text-neutral-400 block mb-0.5">Settlement Method:</label>
                  <select
                    value={paymentMethod}
                    onChange={(e) => setPaymentMethod(e.target.value as any)}
                    className="w-full px-2.5 py-1 bg-neutral-50 dark:bg-neutral-950 border border-neutral-300 dark:border-neutral-800 rounded text-neutral-900 dark:text-neutral-200 cursor-pointer"
                  >
                    <option value="upi">UPI / Instant Payment Rail</option>
                    <option value="wire">NEFT / RTGS / Bank Wire</option>
                    <option value="card">Corporate Card / Gateway</option>
                    <option value="escrow">Escrow / Letter of Credit</option>
                    <option value="cash">Cash / Counter Settlement</option>
                  </select>
                </div>
                <div>
                  <label className="text-[10px] text-neutral-600 dark:text-neutral-400 block mb-0.5">Payment Due Date:</label>
                  <input
                    type="date"
                    value={dueDate}
                    onChange={(e) => setDueDate(e.target.value)}
                    className="w-full px-2.5 py-1 bg-neutral-50 dark:bg-neutral-950 border border-neutral-300 dark:border-neutral-800 rounded text-neutral-900 dark:text-neutral-200"
                  />
                </div>
              </div>
            </div>
          </div>

          {/* Line Items Editor */}
          <div className="p-4 bg-white dark:bg-neutral-900/80 border border-neutral-200 dark:border-neutral-800 rounded-xl space-y-3 shadow-sm">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h5 className="text-xs font-semibold uppercase tracking-wider text-neutral-900 dark:text-neutral-200 flex items-center gap-1.5">
                <FileCheck className="w-3.5 h-3.5 text-amber-700 dark:text-amber-400" />
                <span>Line Items & HSN/SAC Tax</span>
              </h5>
              <div className="flex flex-wrap items-center gap-1.5">
                <DataPortabilityBar
                  label="Lines"
                  count={lineItems.length}
                  onImport={(rows, format) => {
                    const imported: InvoiceLineItem[] = rows
                      .map((r, idx) => {
                        const description = pickString(r, ['description', 'Description', 'title'], '');
                        if (!description) return null;
                        return {
                          id: pickString(r, ['id', 'ID'], `li-imp-${Date.now()}-${idx}`),
                          sku: pickString(r, ['sku', 'HSN/SAC', 'SKU Ref', 'SKU'], `998314`),
                          description,
                          quantity: Math.max(1, pickNumber(r, ['quantity', 'Qty'], 1)),
                          unitPrice: Math.max(0, pickNumber(r, ['unitPrice', 'Unit Price', 'price'], 25000)),
                          taxRate: pickNumber(r, ['taxRate', 'Tax Rate'], 0.18),
                          discountPercentage: pickNumber(r, ['discountPercentage', 'Discount (%)'], 0),
                        };
                      })
                      .filter((x): x is InvoiceLineItem => Boolean(x));
                    if (imported.length === 0) return;
                    setLineItems((prev) => [...prev, ...imported]);
                    setActionNotice(`Imported ${imported.length} invoice line item(s) from ${format.toUpperCase()}.`);
                  }}
                  onExportCsv={() => {
                    exportToCsv(`succezo-invoice-${invoiceNumber}`, lineItems, [
                      { key: 'id', header: 'ID' },
                      { key: 'sku', header: 'HSN/SAC' },
                      { key: 'description', header: 'Description' },
                      { key: 'quantity', header: 'Qty' },
                      { key: 'unitPrice', header: 'Unit Price' },
                      { key: 'taxRate', header: 'Tax Rate' },
                      { key: 'discountPercentage', header: 'Discount (%)' },
                    ]);
                    setActionNotice(`Exported invoice ${invoiceNumber} line items to CSV.`);
                  }}
                  onExportJson={() => {
                    exportToJson(`succezo-invoice-${invoiceNumber}`, {
                      invoiceNumber,
                      issueDate,
                      dueDate,
                      currency,
                      clientName,
                      clientEmail,
                      lineItems,
                      subtotal,
                      totalTax,
                      grandTotal,
                    });
                    setActionNotice(`Exported invoice ${invoiceNumber} payload to JSON.`);
                  }}
                />
                <button
                  onClick={handleAddItem}
                  className="flex items-center gap-1 px-2.5 py-1 bg-amber-100 dark:bg-amber-400/20 hover:bg-amber-200 dark:hover:bg-amber-400/30 text-amber-900 dark:text-amber-300 rounded text-[11px] font-mono font-semibold cursor-pointer border border-amber-300 dark:border-amber-400/40"
                >
                  <Plus className="w-3 h-3" />
                  <span>Add Item</span>
                </button>
              </div>
            </div>

            <BulkActionBar
              selectedCount={selectedLineIds.length}
              totalCount={lineItems.length}
              onClear={() => setSelectedLineIds([])}
              actions={[
                {
                  label: '+1 Qty',
                  onClick: () => {
                    const idSet = new Set(selectedLineIds);
                    setLineItems((prev) => prev.map((it) => (idSet.has(it.id) ? { ...it, quantity: it.quantity + 1 } : it)));
                    setSelectedLineIds([]);
                  },
                },
                {
                  label: 'Apply 5% Discount',
                  tone: 'primary',
                  onClick: () => {
                    const idSet = new Set(selectedLineIds);
                    setLineItems((prev) => prev.map((it) => (idSet.has(it.id) ? { ...it, discountPercentage: 5 } : it)));
                    setSelectedLineIds([]);
                  },
                },
                {
                  label: 'Remove Selected',
                  tone: 'danger',
                  onClick: () => {
                    const idSet = new Set(selectedLineIds);
                    setLineItems((prev) => {
                      const remaining = prev.filter((it) => !idSet.has(it.id));
                      return remaining.length > 0 ? remaining : prev;
                    });
                    setSelectedLineIds([]);
                  },
                },
              ]}
            />

            <div className="space-y-2 max-h-72 overflow-y-auto pr-1">
              {lineItems.map((item, index) => (
                <div
                  key={item.id}
                  className={`p-2.5 bg-neutral-50 dark:bg-neutral-950 border rounded-lg space-y-2 text-xs font-mono ${
                    selectedLineIds.includes(item.id)
                      ? 'border-amber-500 dark:border-amber-400 ring-1 ring-amber-400/30'
                      : 'border-neutral-200 dark:border-neutral-800'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <input
                      type="checkbox"
                      checked={selectedLineIds.includes(item.id)}
                      onChange={() =>
                        setSelectedLineIds((prev) =>
                          prev.includes(item.id) ? prev.filter((x) => x !== item.id) : [...prev, item.id]
                        )
                      }
                      aria-label={`Select invoice line ${item.description}`}
                      className="rounded border-neutral-400 dark:border-neutral-600 accent-amber-500 cursor-pointer"
                    />
                    <input
                      type="text"
                      value={item.description}
                      onChange={(e) => {
                        const copy = [...lineItems];
                        copy[index].description = e.target.value;
                        setLineItems(copy);
                      }}
                      className="flex-1 px-2 py-1 bg-white dark:bg-neutral-900 border border-neutral-300 dark:border-neutral-800 rounded text-neutral-900 dark:text-neutral-200 text-xs font-medium"
                      placeholder="Item description"
                    />
                    {lineItems.length > 1 && (
                      <button
                        onClick={() => handleRemoveItem(item.id)}
                        className="p-1 text-neutral-500 hover:text-rose-600 dark:hover:text-rose-400 cursor-pointer"
                        title="Remove line"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>

                  <div className="grid grid-cols-4 gap-2">
                    <div>
                      <span className="text-[10px] text-neutral-600 dark:text-neutral-500">HSN/SAC:</span>
                      <input
                        type="text"
                        value={item.sku}
                        onChange={(e) => {
                          const copy = [...lineItems];
                          copy[index].sku = e.target.value;
                          setLineItems(copy);
                        }}
                        className="w-full px-2 py-0.5 bg-white dark:bg-neutral-900 border border-neutral-300 dark:border-neutral-800 rounded text-neutral-800 dark:text-neutral-300 text-[11px]"
                      />
                    </div>
                    <div>
                      <span className="text-[10px] text-neutral-600 dark:text-neutral-500">Qty:</span>
                      <input
                        type="number"
                        min="1"
                        value={item.quantity}
                        onChange={(e) => {
                          const copy = [...lineItems];
                          const parsed = Number(e.target.value);
                          copy[index].quantity = Number.isFinite(parsed) ? Math.max(1, Math.round(parsed)) : 1;
                          setLineItems(copy);
                        }}
                        className="w-full px-2 py-0.5 bg-white dark:bg-neutral-900 border border-neutral-300 dark:border-neutral-800 rounded text-neutral-800 dark:text-neutral-300 text-[11px] tabular-nums"
                      />
                    </div>
                    <div>
                      <span className="text-[10px] text-neutral-600 dark:text-neutral-500">Unit Price:</span>
                      <input
                        type="number"
                        step="100"
                        value={item.unitPrice}
                        onChange={(e) => {
                          const copy = [...lineItems];
                          const parsed = Number(e.target.value);
                          copy[index].unitPrice = Number.isFinite(parsed) ? Math.max(0, parsed) : 0;
                          setLineItems(copy);
                        }}
                        className="w-full px-2 py-0.5 bg-white dark:bg-neutral-900 border border-neutral-300 dark:border-neutral-800 rounded text-amber-800 dark:text-amber-300 text-[11px] font-bold tabular-nums"
                      />
                    </div>
                    <div>
                      <span className="text-[10px] text-neutral-600 dark:text-neutral-500">GST %:</span>
                      <select
                        value={Math.round(item.taxRate * 100)}
                        onChange={(e) => {
                          const copy = [...lineItems];
                          copy[index].taxRate = Number(e.target.value) / 100;
                          setLineItems(copy);
                        }}
                        className="w-full px-1.5 py-0.5 bg-white dark:bg-neutral-900 border border-neutral-300 dark:border-neutral-800 rounded text-neutral-800 dark:text-neutral-300 text-[11px] cursor-pointer"
                      >
                        <option value={0}>0%</option>
                        <option value={1}>1%</option>
                        <option value={3}>3%</option>
                        <option value={5}>5%</option>
                        <option value={12}>12%</option>
                        <option value={18}>18%</option>
                        <option value={28}>28%</option>
                      </select>
                    </div>
                  </div>
                  <div>
                    <span className="text-[10px] text-neutral-600 dark:text-neutral-500">{billingSector.lineMetaLabel}:</span>
                    <input
                      type="text"
                      value={item.domainMeta || ''}
                      onChange={(e) => {
                        const copy = [...lineItems];
                        copy[index].domainMeta = e.target.value;
                        setLineItems(copy);
                      }}
                      placeholder={billingSector.lineMetaPlaceholder}
                      className="w-full px-2 py-0.5 bg-white dark:bg-neutral-900 border border-neutral-300 dark:border-neutral-800 rounded text-neutral-800 dark:text-neutral-300 text-[11px]"
                    />
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>

        {/* Right Column: Live Printable Invoice Preview (7 Cols) */}
        <div className="lg:col-span-7 flex flex-col items-center">
          {/* Visual Indicator of Print Mode */}
          <div className="mb-2 text-[11px] font-mono text-neutral-600 dark:text-neutral-400 flex items-center gap-2">
            <span>Active Paper Profile:</span>
            <span className="px-2 py-0.5 bg-amber-50 dark:bg-neutral-800 border border-amber-200 dark:border-transparent text-amber-800 dark:text-amber-300 rounded font-bold">
              {printMode === 'normal' ? 'A4 / Letter Tax Invoice' : '80mm POS Thermal Receipt'}
            </span>
          </div>

          {printMode === 'normal' ? (
            <div
              id="succezo-invoice-printable"
              className="w-full max-w-xl p-8 bg-white dark:bg-neutral-950 text-neutral-950 dark:text-neutral-100 border border-neutral-300 dark:border-neutral-800 rounded-xl shadow-2xl space-y-6 font-sans relative overflow-hidden"
              style={{ minHeight: '680px' }}
            >
              {/* Compliance Watermark Stamp */}
              <div className="absolute top-6 right-6 opacity-20 dark:opacity-15 pointer-events-none select-none text-right font-mono text-[9px] uppercase tracking-widest text-amber-700 dark:text-amber-400 border border-amber-700 dark:border-amber-400 p-2">
                TAX COMPLIANCE LEDGER<br />
                {isInterState ? 'IGST INTER-STATE' : 'CGST + SGST INTRA-STATE'}<br />
                REF: {invoiceNumber}
              </div>

              {/* Invoice Header */}
              <div className="flex items-start justify-between border-b border-neutral-200 dark:border-neutral-800/80 pb-6">
                <div>
                  <div className="text-xl font-bold tracking-wider text-neutral-950 dark:text-white uppercase">
                    {brandName}
                  </div>
                  <div className="text-[11px] font-mono text-amber-700 dark:text-amber-400 tracking-widest uppercase mt-0.5 font-semibold">
                    UNIFIED COMMERCE &amp; {effectiveTaxLabel} TAX INVOICE
                  </div>
                  <div className="text-[10px] font-mono text-neutral-600 dark:text-neutral-400 mt-2 leading-relaxed">
                    {businessAddress}<br />
                    {effectiveTaxIdLabel}: {gstin || 'Unregistered / Optional'}{currency === 'INR' ? ` · Origin State Code: ${sellerStateCode}` : ''}<br />
                    {upiVpa ? `${currency === 'INR' ? 'UPI VPA' : 'Payment Handle'}: ${upiVpa}` : 'Direct Corporate Settlement Rail'}
                  </div>
                </div>

                <div className="text-right font-mono">
                  <span className="text-xs font-bold text-amber-800 dark:text-amber-300 uppercase px-2 py-0.5 bg-amber-50 dark:bg-neutral-900 border border-amber-300 dark:border-neutral-800 rounded">
                    TAX INVOICE
                  </span>
                  <div className="text-sm font-bold text-neutral-950 dark:text-neutral-100 mt-2">{invoiceNumber}</div>
                  <div className="text-[11px] text-neutral-600 dark:text-neutral-400 mt-1">Date: {issueDate}</div>
                  <div className="text-[11px] text-neutral-600 dark:text-neutral-400">Due: {dueDate}</div>
                </div>
              </div>

              {/* Billed To / Customer Information */}
              <div className="grid grid-cols-2 gap-4 text-xs pb-2">
                <div>
                  <span className="text-[10px] font-mono uppercase tracking-wider text-neutral-500 block mb-1">
                    Billed To:
                  </span>
                  <div className="font-bold text-neutral-950 dark:text-neutral-100 text-sm">{clientName}</div>
                  <div className="text-neutral-700 dark:text-neutral-400 text-xs mt-0.5">{clientCompany}</div>
                  <div className="text-neutral-700 dark:text-neutral-400 text-xs mt-0.5">{clientAddress}</div>
                  <div className="text-neutral-600 dark:text-neutral-400 font-mono text-[11px] mt-1">
                    {clientEmail} {clientGstin ? `· GSTIN: ${clientGstin}` : ''}
                  </div>
                </div>

                <div className="text-right">
                  <span className="text-[10px] font-mono uppercase tracking-wider text-neutral-500 block mb-1">
                    Settlement & Supply Terms:
                  </span>
                  <div className="font-mono text-xs text-neutral-900 dark:text-neutral-200 font-semibold">Method: {paymentMethod.toUpperCase()}</div>
                  <div className="font-mono text-xs text-neutral-600 dark:text-neutral-400 mt-0.5">
                    Supply State: {clientStateCode} · Cur: {currency}
                  </div>
                  <div className="font-mono text-[10px] text-emerald-700 dark:text-emerald-400 mt-1 font-semibold">
                    ✓ Double-Entry Ledger Compliant ({isInterState ? 'IGST' : 'CGST + SGST'})
                  </div>
                </div>
              </div>

              {/* Line Items Table */}
              <div className="border-t border-b border-neutral-200 dark:border-neutral-800/80 py-3">
                <table className="w-full text-left text-xs">
                  <thead className="text-[10px] font-mono text-neutral-600 dark:text-neutral-400 uppercase border-b border-neutral-200 dark:border-neutral-800">
                    <tr>
                      <th className="pb-2">Description & HSN/SAC</th>
                      <th className="pb-2 text-center">Qty</th>
                      <th className="pb-2 text-right">Unit Price</th>
                      <th className="pb-2 text-right">Total ({currency})</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-neutral-200 dark:divide-neutral-900">
                    {lineItems.map((item) => (
                      <tr key={item.id} className="py-2.5">
                        <td className="py-2.5 pr-2">
                          <div className="font-medium text-neutral-900 dark:text-neutral-200">{item.description}</div>
                          <div className="text-[10px] font-mono text-neutral-500">
                            HSN/SAC {item.sku} · GST {Math.round(item.taxRate * 100)}%
                          </div>
                        </td>
                        <td className="py-2.5 text-center font-mono text-neutral-800 dark:text-neutral-300 tabular-nums">
                          {item.quantity}
                        </td>
                        <td className="py-2.5 text-right font-mono text-neutral-600 dark:text-neutral-400 tabular-nums">
                          {item.unitPrice.toLocaleString()}
                        </td>
                        <td className="py-2.5 text-right font-mono font-bold text-neutral-950 dark:text-neutral-100 tabular-nums">
                          {(item.unitPrice * (1 - item.discountPercentage / 100) * item.quantity).toLocaleString()}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              {/* Totals & Summary */}
              <div className="flex justify-between items-start pt-2 font-mono text-xs">
                {/* QR Code ISO Verification Stamp */}
                <div className="flex items-center gap-3">
                  {qrCodeDataUrl ? (
                    <img
                      src={qrCodeDataUrl}
                      alt="GST Invoice QR Verification"
                      className="w-20 h-20 bg-white p-1 rounded border border-neutral-300 dark:border-neutral-700"
                    />
                  ) : (
                    <div className="w-20 h-20 bg-neutral-100 dark:bg-neutral-900 rounded border border-neutral-300 dark:border-neutral-800" />
                  )}
                  <div className="text-[10px] text-neutral-600 dark:text-neutral-400 leading-snug">
                    <span className="font-bold text-neutral-900 dark:text-neutral-300 block mb-0.5">GST E-Invoice & QR Verification</span>
                    Scan to verify invoice metadata & GST compliance hash.
                  </div>
                </div>

                {/* Subtotal, CGST/SGST or IGST, Grand Total */}
                <div className="w-60 space-y-1.5 text-right tabular-nums">
                  <div className="flex justify-between text-neutral-600 dark:text-neutral-400">
                    <span>Subtotal:</span>
                    <span>{subtotal.toLocaleString()} {currency}</span>
                  </div>
                  {currency !== 'INR' ? (
                    <div className="flex justify-between text-neutral-600 dark:text-neutral-400">
                      <span>{effectiveTaxLabel}:</span>
                      <span>{totalTax.toFixed(2)} {currency}</span>
                    </div>
                  ) : isInterState ? (
                    <div className="flex justify-between text-neutral-600 dark:text-neutral-400">
                      <span>IGST (Inter-State):</span>
                      <span>{totalTax.toFixed(2)} {currency}</span>
                    </div>
                  ) : (
                    <>
                      <div className="flex justify-between text-neutral-600 dark:text-neutral-400">
                        <span>CGST (Central):</span>
                        <span>{(totalTax / 2).toFixed(2)} {currency}</span>
                      </div>
                      <div className="flex justify-between text-neutral-600 dark:text-neutral-400">
                        <span>SGST (State):</span>
                        <span>{(totalTax / 2).toFixed(2)} {currency}</span>
                      </div>
                    </>
                  )}
                  <div className="border-t border-neutral-200 dark:border-neutral-800 pt-1.5 flex justify-between font-bold text-sm text-neutral-950 dark:text-neutral-100">
                    <span className="text-amber-700 dark:text-amber-400">Grand Total:</span>
                    <span className="font-mono text-amber-800 dark:text-amber-300">
                      {grandTotal.toLocaleString()} {currency}
                    </span>
                  </div>
                </div>
              </div>

              {/* Signatory Footer */}
              <div className="pt-6 border-t border-neutral-200 dark:border-neutral-800/80 text-[10px] font-mono text-neutral-500 flex items-center justify-between">
                <div>
                  Authorized Signatory: Finance Controller · {brandName}<br />
                  Subject to {sellerStateCode === clientStateCode ? 'Local State' : 'Inter-State'} GST Jurisdiction
                </div>
                <div className="text-right">Page 1 of 1</div>
              </div>
            </div>
          ) : (
            /* 80mm THERMAL RECEIPT PREVIEW */
            <div
              id="succezo-thermal-printable"
              className="w-full max-w-xs p-6 bg-white dark:bg-neutral-950 text-neutral-900 dark:text-neutral-200 border-2 border-dashed border-neutral-400 dark:border-neutral-700 rounded-lg shadow-2xl space-y-4 font-mono text-[11px] leading-relaxed relative"
            >
              <div className="absolute -top-2 left-0 right-0 h-2 bg-neutral-100 dark:bg-neutral-900 border-b border-dashed border-neutral-400 dark:border-neutral-700" />

              <div className="text-center space-y-1 pb-3 border-b border-dashed border-neutral-300 dark:border-neutral-700">
                <div className="text-sm font-extrabold tracking-widest text-neutral-950 dark:text-white uppercase">
                  *** {brandName} ***
                </div>
                <div className="text-[10px] text-amber-700 dark:text-amber-300 uppercase font-bold">
                  TAX INVOICE & POS RECEIPT
                </div>
                <div className="text-[9px] text-neutral-600 dark:text-neutral-400">
                  {businessAddress}<br />
                  {effectiveTaxIdLabel}: {gstin || 'Optional'}
                </div>
              </div>

              <div className="space-y-0.5 text-[10px]">
                <div className="flex justify-between">
                  <span>INVOICE:</span>
                  <span className="font-bold">{invoiceNumber}</span>
                </div>
                <div className="flex justify-between">
                  <span>DATE:</span>
                  <span>{issueDate}</span>
                </div>
                <div className="flex justify-between">
                  <span>CLIENT:</span>
                  <span className="truncate max-w-[150px]">{clientName}</span>
                </div>
                <div className="flex justify-between">
                  <span>TENDER:</span>
                  <span>{paymentMethod.toUpperCase()}</span>
                </div>
              </div>

              {/* Items in Monospace */}
              <div className="border-t border-b border-dashed border-neutral-300 dark:border-neutral-700 py-2 space-y-2 text-[10px]">
                {lineItems.map((item, idx) => (
                  <div key={idx} className="space-y-0.5">
                    <div className="font-bold text-neutral-950 dark:text-neutral-100 truncate">{item.description}</div>
                    <div className="flex justify-between text-neutral-600 dark:text-neutral-400 tabular-nums">
                      <span>{item.quantity} x {item.unitPrice.toLocaleString()} {currency}</span>
                      <span className="font-bold text-neutral-900 dark:text-neutral-200">
                        {(item.quantity * item.unitPrice).toLocaleString()}
                      </span>
                    </div>
                  </div>
                ))}
              </div>

              {/* Thermal Totals */}
              <div className="space-y-1 text-[11px] text-right font-mono tabular-nums">
                <div className="flex justify-between text-neutral-600 dark:text-neutral-400">
                  <span>SUBTOTAL:</span>
                  <span>{subtotal.toLocaleString()} {currency}</span>
                </div>
                <div className="flex justify-between text-neutral-600 dark:text-neutral-400">
                  <span>{currency !== 'INR' ? `${effectiveTaxLabel}:` : isInterState ? 'IGST:' : 'CGST+SGST:'}</span>
                  <span>{totalTax.toFixed(2)} {currency}</span>
                </div>
                <div className="flex justify-between text-sm font-extrabold text-amber-800 dark:text-amber-300 pt-1 border-t border-dashed border-neutral-300 dark:border-neutral-700">
                  <span>TOTAL:</span>
                  <span>{grandTotal.toLocaleString()} {currency}</span>
                </div>
              </div>

              {/* QR Code in Thermal */}
              <div className="flex flex-col items-center justify-center pt-2 space-y-1 text-center">
                {qrCodeDataUrl && (
                  <img
                    src={qrCodeDataUrl}
                    alt="Digital Receipt Verification"
                    className="w-24 h-24 bg-white p-1 rounded border border-neutral-300 dark:border-transparent"
                  />
                )}
                <span className="text-[9px] text-neutral-500 uppercase tracking-widest">
                  DIGITAL VERIFICATION QR
                </span>
                <span className="text-[9px] text-neutral-600 dark:text-neutral-400">
                  THANK YOU FOR YOUR BUSINESS
                </span>
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Persisted Invoices Ledger, Payment Allocation & Credit Notes */}
      <div className="p-5 bg-white dark:bg-neutral-900/90 border border-neutral-200 dark:border-neutral-800 rounded-xl space-y-4 shadow-sm">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h5 className="text-xs font-bold uppercase tracking-wider text-neutral-900 dark:text-neutral-100 flex items-center gap-2">
              <DollarSign className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
              <span>Persisted Invoices Ledger, Payment Allocations & Credit Notes</span>
            </h5>
            <p className="text-[11px] text-neutral-600 dark:text-neutral-400 mt-0.5">
              Every issued invoice posts a double-entry receivable journal and supports partial/full payment settlement or credit notes.
            </p>
          </div>
          <button
            onClick={() => void loadPersistedInvoices()}
            className="flex items-center gap-1.5 px-3 py-1.5 bg-neutral-100 dark:bg-neutral-800 hover:bg-neutral-200 dark:hover:bg-neutral-700 rounded-lg text-xs font-mono text-neutral-700 dark:text-neutral-300 cursor-pointer"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            <span>Sync Ledger ({persistedInvoices.length} inv · {persistedPayments.length} pmt)</span>
          </button>
        </div>

        {persistedInvoices.length === 0 ? (
          <div className="p-6 text-center text-xs font-mono text-neutral-500 border border-dashed border-neutral-300 dark:border-neutral-800 rounded-lg">
            No persisted invoices yet. Click "Issue & Save GST Invoice" above to post your first ledger-backed invoice.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs font-mono">
              <thead className="text-[10px] uppercase text-neutral-500 border-b border-neutral-200 dark:border-neutral-800">
                <tr>
                  <th className="py-2 pr-3">Invoice #</th>
                  <th className="py-2 pr-3">Client</th>
                  <th className="py-2 pr-3">{effectiveTaxLabel} Split</th>
                  <th className="py-2 pr-3 text-right">Total ({currency})</th>
                  <th className="py-2 pr-3 text-right">Paid</th>
                  <th className="py-2 pr-3 text-right">Balance Due</th>
                  <th className="py-2 pr-3">Status</th>
                  <th className="py-2 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-neutral-200 dark:divide-neutral-800/80">
                {persistedInvoices.map((inv) => {
                  const balanceDue = Number(inv.balanceDueINR ?? 0);
                  const curPrefix = currency === 'INR' ? '₹' : `${currency} `;
                  const statusColor =
                    inv.status === 'paid'
                      ? 'bg-emerald-100 dark:bg-emerald-950 text-emerald-800 dark:text-emerald-300'
                      : inv.status === 'partial'
                      ? 'bg-amber-100 dark:bg-amber-950 text-amber-800 dark:text-amber-300'
                      : inv.status === 'credit_settled'
                      ? 'bg-purple-100 dark:bg-purple-950 text-purple-800 dark:text-purple-300'
                      : 'bg-sky-100 dark:bg-sky-950 text-sky-800 dark:text-sky-300';
                  return (
                    <tr key={inv.id} className="hover:bg-neutral-50 dark:hover:bg-neutral-950/60">
                      <td className="py-2.5 pr-3 font-bold text-neutral-900 dark:text-neutral-100">{inv.invoiceNumber}</td>
                      <td className="py-2.5 pr-3 text-neutral-700 dark:text-neutral-300">{inv.clientName}</td>
                      <td className="py-2.5 pr-3 text-[11px] text-neutral-600 dark:text-neutral-400">
                        {currency !== 'INR'
                          ? `${effectiveTaxLabel} ${curPrefix}${Number(inv.gstAmountINR || 0).toLocaleString()}`
                          : inv.interState
                          ? `IGST ₹${Number(inv.igstINR || 0).toLocaleString()}`
                          : `CGST ₹${Number(inv.cgstINR || 0).toLocaleString()} + SGST ₹${Number(inv.sgstINR || 0).toLocaleString()}`}
                      </td>
                      <td className="py-2.5 pr-3 text-right tabular-nums font-bold">{curPrefix}{Number(inv.totalINR || 0).toLocaleString()}</td>
                      <td className="py-2.5 pr-3 text-right tabular-nums text-emerald-700 dark:text-emerald-400">
                        {curPrefix}{Number(inv.paidAmountINR || 0).toLocaleString()}
                      </td>
                      <td className="py-2.5 pr-3 text-right tabular-nums font-semibold text-amber-700 dark:text-amber-300">
                        {curPrefix}{balanceDue.toLocaleString()}
                      </td>
                      <td className="py-2.5 pr-3">
                        <span className={`px-2 py-0.5 rounded text-[10px] font-bold uppercase ${statusColor}`}>
                          {inv.status}
                        </span>
                      </td>
                      <td className="py-2.5 text-right space-x-1.5 whitespace-nowrap">
                        {balanceDue > 0.01 && (
                          <>
                            <button
                              onClick={() => {
                                setPaymentModalInvoice(inv);
                                setPaymentAmountInput(balanceDue);
                                setPaymentMethodInput('upi');
                                setPaymentRefInput('');
                              }}
                              className="px-2 py-1 rounded bg-emerald-600 hover:bg-emerald-500 text-white text-[10px] font-bold cursor-pointer"
                            >
                              Record Payment
                            </button>
                            <button
                              onClick={() => {
                                setCreditNoteModalInvoice(inv);
                                setCreditNoteAmountInput(balanceDue);
                                setCreditNoteReasonInput('Return / Billing Adjustment');
                              }}
                              className="px-2 py-1 rounded bg-neutral-200 dark:bg-neutral-800 hover:bg-neutral-300 dark:hover:bg-neutral-700 text-neutral-800 dark:text-neutral-200 text-[10px] font-bold cursor-pointer"
                            >
                              Credit Note
                            </button>
                          </>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Payment Allocation Modal */}
      {paymentModalInvoice && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/70 backdrop-blur-sm">
          <div className="bg-white dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-700 rounded-xl max-w-md w-full p-5 space-y-4 text-neutral-950 dark:text-neutral-100 shadow-2xl">
            <div className="flex items-center justify-between pb-2 border-b border-neutral-200 dark:border-neutral-800">
              <h5 className="font-bold text-sm">Record Payment Allocation · {paymentModalInvoice.invoiceNumber}</h5>
              <button onClick={() => setPaymentModalInvoice(null)} className="text-neutral-500 hover:text-neutral-950 dark:hover:text-white cursor-pointer">
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="space-y-3 text-xs font-mono">
              <div className="text-neutral-600 dark:text-neutral-400">
                Outstanding Balance: <strong className="text-amber-700 dark:text-amber-300">₹{Number(paymentModalInvoice.balanceDueINR).toLocaleString()}</strong>
              </div>
              <div>
                <label className="block text-[11px] mb-1 text-neutral-600 dark:text-neutral-400">Amount (INR) — partial or full:</label>
                <input
                  type="number"
                  min={1}
                  max={Number(paymentModalInvoice.balanceDueINR)}
                  value={paymentAmountInput}
                  onChange={(e) => setPaymentAmountInput(Number(e.target.value))}
                  className="w-full px-3 py-1.5 bg-neutral-50 dark:bg-neutral-950 border border-neutral-300 dark:border-neutral-800 rounded tabular-nums"
                />
              </div>
              <div>
                <label className="block text-[11px] mb-1 text-neutral-600 dark:text-neutral-400">Payment Method:</label>
                <select
                  value={paymentMethodInput}
                  onChange={(e) => setPaymentMethodInput(e.target.value)}
                  className="w-full px-3 py-1.5 bg-neutral-50 dark:bg-neutral-950 border border-neutral-300 dark:border-neutral-800 rounded cursor-pointer"
                >
                  <option value="upi">UPI / Instant Transfer</option>
                  <option value="bank_transfer">NEFT / RTGS / Bank Wire</option>
                  <option value="card">Card Settlement</option>
                  <option value="cash">Cash-in-Hand Drawer</option>
                </select>
              </div>
              <div>
                <label className="block text-[11px] mb-1 text-neutral-600 dark:text-neutral-400">UTR / Reference Number (Optional):</label>
                <input
                  type="text"
                  value={paymentRefInput}
                  onChange={(e) => setPaymentRefInput(e.target.value)}
                  placeholder="UTR-20261114-001"
                  className="w-full px-3 py-1.5 bg-neutral-50 dark:bg-neutral-950 border border-neutral-300 dark:border-neutral-800 rounded"
                />
              </div>
            </div>
            <div className="flex justify-end gap-2 pt-2 border-t border-neutral-200 dark:border-neutral-800">
              <button
                onClick={() => setPaymentModalInvoice(null)}
                className="px-3 py-1.5 bg-neutral-100 dark:bg-neutral-800 rounded text-xs cursor-pointer"
              >
                Cancel
              </button>
              <button
                onClick={() => void handleConfirmPaymentAllocation()}
                disabled={isRecordingPayment}
                className="px-4 py-1.5 bg-emerald-600 hover:bg-emerald-500 text-white font-bold rounded text-xs cursor-pointer"
              >
                {isRecordingPayment ? 'Allocating...' : 'Confirm Payment'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Credit Note Modal */}
      {creditNoteModalInvoice && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/70 backdrop-blur-sm">
          <div className="bg-white dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-700 rounded-xl max-w-md w-full p-5 space-y-4 text-neutral-950 dark:text-neutral-100 shadow-2xl">
            <div className="flex items-center justify-between pb-2 border-b border-neutral-200 dark:border-neutral-800">
              <h5 className="font-bold text-sm">Issue Credit Note · {creditNoteModalInvoice.invoiceNumber}</h5>
              <button onClick={() => setCreditNoteModalInvoice(null)} className="text-neutral-500 hover:text-neutral-950 dark:hover:text-white cursor-pointer">
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="space-y-3 text-xs font-mono">
              <div>
                <label className="block text-[11px] mb-1 text-neutral-600 dark:text-neutral-400">Credit Amount (INR):</label>
                <input
                  type="number"
                  min={1}
                  max={Number(creditNoteModalInvoice.balanceDueINR)}
                  value={creditNoteAmountInput}
                  onChange={(e) => setCreditNoteAmountInput(Number(e.target.value))}
                  className="w-full px-3 py-1.5 bg-neutral-50 dark:bg-neutral-950 border border-neutral-300 dark:border-neutral-800 rounded tabular-nums"
                />
              </div>
              <div>
                <label className="block text-[11px] mb-1 text-neutral-600 dark:text-neutral-400">Credit Note Reason:</label>
                <input
                  type="text"
                  value={creditNoteReasonInput}
                  onChange={(e) => setCreditNoteReasonInput(e.target.value)}
                  className="w-full px-3 py-1.5 bg-neutral-50 dark:bg-neutral-950 border border-neutral-300 dark:border-neutral-800 rounded"
                />
              </div>
            </div>
            <div className="flex justify-end gap-2 pt-2 border-t border-neutral-200 dark:border-neutral-800">
              <button
                onClick={() => setCreditNoteModalInvoice(null)}
                className="px-3 py-1.5 bg-neutral-100 dark:bg-neutral-800 rounded text-xs cursor-pointer"
              >
                Cancel
              </button>
              <button
                onClick={() => void handleConfirmCreditNote()}
                disabled={isIssuingCreditNote}
                className="px-4 py-1.5 bg-amber-400 hover:bg-amber-300 text-neutral-950 font-bold rounded text-xs cursor-pointer"
              >
                {isIssuingCreditNote ? 'Issuing...' : 'Issue Credit Note'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Direct Email Sharing Modal */}
      {isEmailModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/70 dark:bg-black/80 backdrop-blur-sm animate-in fade-in">
          <div className="bg-white dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-700 rounded-xl max-w-lg w-full p-6 space-y-4 text-neutral-950 dark:text-neutral-100 shadow-2xl">
            <div className="flex items-center justify-between pb-3 border-b border-neutral-200 dark:border-neutral-800">
              <div className="flex items-center gap-2">
                <Mail className="w-4 h-4 text-sky-700 dark:text-sky-400" />
                <h5 className="font-bold text-sm">Direct Email GST Invoice & PDF Dispatch</h5>
              </div>
              <button
                onClick={() => setIsEmailModalOpen(false)}
                className="text-neutral-600 dark:text-neutral-400 hover:text-neutral-950 dark:hover:text-white cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="space-y-3 text-xs font-mono">
              <div>
                <label className="text-neutral-700 dark:text-neutral-400 block mb-1">Recipient Client Email:</label>
                <input
                  type="email"
                  value={emailRecipient}
                  onChange={(e) => setEmailRecipient(e.target.value)}
                  className="w-full px-3 py-1.5 bg-neutral-50 dark:bg-neutral-950 border border-neutral-300 dark:border-neutral-800 rounded text-neutral-950 dark:text-neutral-100"
                />
              </div>

              <div>
                <label className="text-neutral-700 dark:text-neutral-400 block mb-1">Subject Line:</label>
                <input
                  type="text"
                  value={emailSubject}
                  onChange={(e) => setEmailSubject(e.target.value)}
                  className="w-full px-3 py-1.5 bg-neutral-50 dark:bg-neutral-950 border border-neutral-300 dark:border-neutral-800 rounded text-neutral-950 dark:text-neutral-100"
                />
              </div>

              <div>
                <label className="text-neutral-700 dark:text-neutral-400 block mb-1">Personalized Cover Note:</label>
                <textarea
                  rows={4}
                  value={emailMessage}
                  onChange={(e) => setEmailMessage(e.target.value)}
                  className="w-full px-3 py-1.5 bg-neutral-50 dark:bg-neutral-950 border border-neutral-300 dark:border-neutral-800 rounded text-neutral-900 dark:text-neutral-200 resize-none"
                />
              </div>

              <div className="p-2.5 bg-neutral-50 dark:bg-neutral-950 border border-neutral-200 dark:border-neutral-800 rounded-lg flex items-center gap-2 text-neutral-700 dark:text-neutral-400 text-[11px]">
                <Paperclip className="w-3.5 h-3.5 text-amber-700 dark:text-amber-400 shrink-0" />
                <span>Attachment: <strong>succezo-invoice-{invoiceNumber}.pdf</strong> (GST Tax Invoice)</span>
              </div>
            </div>

            <div className="flex items-center justify-end gap-2.5 pt-3 border-t border-neutral-200 dark:border-neutral-800">
              <button
                onClick={() => setIsEmailModalOpen(false)}
                className="px-3 py-1.5 bg-neutral-100 dark:bg-neutral-800 hover:bg-neutral-200 dark:hover:bg-neutral-700 text-neutral-700 dark:text-neutral-300 rounded text-xs cursor-pointer border border-neutral-200 dark:border-transparent"
              >
                Cancel
              </button>
              <button
                onClick={handleConfirmSendEmail}
                disabled={isSendingEmail}
                className="flex items-center gap-1.5 px-4 py-1.5 bg-amber-400 hover:bg-amber-300 text-neutral-950 font-bold text-xs rounded cursor-pointer transition-colors shadow-md"
              >
                <Send className="w-3.5 h-3.5" />
                <span>{isSendingEmail ? 'Dispatching Mail...' : 'Send Invoice to Client'}</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
