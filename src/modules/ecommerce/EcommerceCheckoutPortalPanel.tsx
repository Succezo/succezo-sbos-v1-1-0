import React, { useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  MapPin,
  Package,
  RotateCcw,
  Send,
  ShieldAlert,
  Truck,
} from 'lucide-react';
import { authorizedFetch } from '../../utils/apiClient';
import type { EcommerceOverviewSnapshot } from './ecommerceTypes';

interface Props {
  snapshot: EcommerceOverviewSnapshot;
  onRefresh: () => Promise<void>;
  onNotify: (msg: string) => void;
}

export const EcommerceCheckoutPortalPanel: React.FC<Props> = ({
  snapshot,
  onRefresh,
  onNotify,
}) => {
  // Address validation & Checkout Submission workbench
  const [customerName, setCustomerName] = useState('Kavitha Ramanathan');
  const [customerEmail, setCustomerEmail] = useState('procurement@coromandel-supplies.in');
  const [line1, setLine1] = useState('42 Residency Road, Prestige Enclave');
  const [city, setCity] = useState('Bengaluru');
  const [stateName, setStateName] = useState('Karnataka');
  const [postalCode, setPostalCode] = useState('560025');
  const [country, setCountry] = useState('IN');
  const [selectedFulId, setSelectedFulId] = useState(snapshot.fulfillmentOptions[0]?.id || '');
  const [selectedProdId, setSelectedProdId] = useState(snapshot.catalog[0]?.id || '');
  const [qty, setQty] = useState(1);
  const [addrValidationMsg, setAddrValidationMsg] = useState<string | null>(null);
  const [checkoutReceipt, setCheckoutReceipt] = useState<string | null>(null);

  // Portal Return form
  const [rmaOrder, setRmaOrder] = useState(snapshot.portalOrders[0]?.orderNumber || 'ORD-2026-1042');
  const [rmaItem, setRmaItem] = useState(snapshot.catalog[0]?.title || 'Flagship Item');
  const [rmaReason, setRmaReason] = useState('');
  const [rmaResolution, setRmaResolution] = useState<'refund' | 'replacement' | 'store_credit'>('replacement');

  // Portal Address save
  const [addrLabel, setAddrLabel] = useState('');

  const runAddressValidation = async () => {
    const resp = await authorizedFetch('/api/services/ecommerce/checkout/validate-address', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ line1, city, state: stateName, postalCode, country }),
    });
    const data = await resp.json();
    if (data.validation?.valid) {
      setAddrValidationMsg(
        `Verified (${data.validation.matchedZone}) · Est. delivery ${data.validation.estimatedDeliveryDays} day(s)`
      );
    } else {
      const errs = (data.validation?.issues || []).map((i: any) => i.message).join(' ');
      setAddrValidationMsg(`Invalid address: ${errs}`);
    }
  };

  const runCheckoutSubmit = async () => {
    setCheckoutReceipt(null);
    const resp = await authorizedFetch('/api/services/ecommerce/checkout/submit', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        customerName,
        customerEmail,
        fulfillmentOptionId: selectedFulId,
        address: { line1, city, state: stateName, postalCode, country },
        items: [{ productId: selectedProdId, quantity: qty }],
      }),
    });
    const data = await resp.json();
    if (!resp.ok) {
      setCheckoutReceipt(`Blocked (${data.code || resp.status}): ${data.error}`);
      onNotify(`Checkout diagnostic logged: ${data.code || resp.status}`);
      await onRefresh();
      return;
    }
    setCheckoutReceipt(
      `Submitted ${data.sessionId} · Total ₹${Number(data.grandTotalINR).toLocaleString('en-IN')} · Commerce Handoff: ${
        data.commerceHandoff?.correlationId || data.commerceHandoff?.code || 'recorded'
      }`
    );
    onNotify('Checkout verified and handed off to Commerce engine via Event Bus.');
    await onRefresh();
  };

  const simulateBotFraud = async () => {
    const resp = await authorizedFetch('/api/services/ecommerce/checkout/fraud-check', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        customerEmail: 'bot-probe@mailinator.com',
        userAgent: 'HeadlessChrome/128.0 Puppeteer',
        orderValueINR: 310000,
        recentAttemptsInMinute: 6,
        billingCountry: 'US',
        shippingCountry: 'IN',
      }),
    });
    if (resp.ok) {
      const data = await resp.json();
      onNotify(`Fraud engine scored session ${data.signal.score}/100 (${data.signal.tier.toUpperCase()}).`);
      await onRefresh();
    }
  };

  const resolveDiagnostic = async (id: string) => {
    await authorizedFetch(`/api/services/ecommerce/checkout/diagnostics/${id}/resolve`, {
      method: 'PATCH',
    });
    onNotify('Checkout diagnostic marked resolved.');
    await onRefresh();
  };

  const toggleFulfillment = async (id: string, enabled: boolean) => {
    await authorizedFetch(`/api/services/ecommerce/checkout/fulfillment/${id}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ enabled: !enabled }),
    });
    await onRefresh();
  };

  const savePortalAddress = async () => {
    if (!addrLabel.trim()) return;
    const resp = await authorizedFetch('/api/services/ecommerce/checkout/portal/addresses', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        label: addrLabel.trim(),
        recipientName: customerName,
        line1,
        city,
        state: stateName,
        postalCode,
        country,
        phone: '+91 98450 22190',
      }),
    });
    if (resp.ok) {
      setAddrLabel('');
      onNotify('Verified address saved to Customer Portal.');
      await onRefresh();
    } else {
      const data = await resp.json();
      onNotify(data.error || 'Address validation failed.');
    }
  };

  const submitReturnRequest = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!rmaReason.trim()) return;
    const resp = await authorizedFetch('/api/services/ecommerce/checkout/portal/returns', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        orderNumber: rmaOrder,
        itemTitle: rmaItem,
        reason: rmaReason.trim(),
        resolution: rmaResolution,
        amountINR: snapshot.catalog[0]?.priceINR || 25000,
      }),
    });
    if (resp.ok) {
      setRmaReason('');
      onNotify('Return / RMA request submitted in Customer Portal.');
      await onRefresh();
    }
  };

  return (
    <div className="space-y-6">
      {/* Row 1: Checkout Management & Address Validation + Delivery & Pickup Options */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6">
        <section className="xl:col-span-7 p-5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/90 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-slate-100 dark:border-slate-800">
            <div>
              <h3 className="text-sm font-semibold text-slate-900 dark:text-white flex items-center gap-2">
                <MapPin className="w-4 h-4 text-[#FF6B1A]" />
                Checkout Management & Address Validation
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Validates PIN/ZIP, screens bot/fraud signals, and hands off via Event Bus to Commerce (#01)
              </p>
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => void runAddressValidation()}
                className="px-3 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 text-xs font-semibold text-slate-800 dark:text-slate-100 cursor-pointer whitespace-nowrap"
              >
                Validate Address
              </button>
              <button
                type="button"
                onClick={() => void runCheckoutSubmit()}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-slate-900 dark:bg-[#FF6B1A] text-white text-xs font-semibold cursor-pointer whitespace-nowrap"
              >
                <Send className="w-3.5 h-3.5" />
                Submit Checkout
              </button>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-3 text-xs">
            <label className="space-y-1">
              <span className="text-slate-600 dark:text-slate-300">Product</span>
              <select
                value={selectedProdId}
                onChange={(e) => setSelectedProdId(e.target.value)}
                className="w-full px-2.5 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-white"
              >
                {snapshot.catalog.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.title} (₹{c.priceINR.toLocaleString('en-IN')})
                  </option>
                ))}
              </select>
            </label>
            <label className="space-y-1">
              <span className="text-slate-600 dark:text-slate-300">Fulfillment / Pickup</span>
              <select
                value={selectedFulId}
                onChange={(e) => setSelectedFulId(e.target.value)}
                className="w-full px-2.5 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-white"
              >
                {snapshot.fulfillmentOptions
                  .filter((f) => f.enabled)
                  .map((f) => (
                    <option key={f.id} value={f.id}>
                      {f.label} ({f.mode})
                    </option>
                  ))}
              </select>
            </label>
            <label className="space-y-1">
              <span className="text-slate-600 dark:text-slate-300">Quantity</span>
              <input
                type="number"
                min={1}
                value={qty}
                onChange={(e) => setQty(Math.max(1, Number(e.target.value)))}
                className="w-full px-2.5 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 font-mono tabular-nums text-slate-900 dark:text-white"
              />
            </label>

            <label className="space-y-1">
              <span className="text-slate-600 dark:text-slate-300">Customer Name</span>
              <input
                value={customerName}
                onChange={(e) => setCustomerName(e.target.value)}
                className="w-full px-2.5 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-white"
              />
            </label>
            <label className="space-y-1 md:col-span-2">
              <span className="text-slate-600 dark:text-slate-300">Customer Email</span>
              <input
                value={customerEmail}
                onChange={(e) => setCustomerEmail(e.target.value)}
                className="w-full px-2.5 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-white"
              />
            </label>

            <label className="space-y-1 md:col-span-2">
              <span className="text-slate-600 dark:text-slate-300">Street Address Line 1</span>
              <input
                value={line1}
                onChange={(e) => setLine1(e.target.value)}
                className="w-full px-2.5 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-white"
              />
            </label>
            <label className="space-y-1">
              <span className="text-slate-600 dark:text-slate-300">PIN / Postal Code</span>
              <input
                value={postalCode}
                onChange={(e) => setPostalCode(e.target.value)}
                className="w-full px-2.5 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 font-mono text-slate-900 dark:text-white"
              />
            </label>

            <label className="space-y-1">
              <span className="text-slate-600 dark:text-slate-300">City</span>
              <input
                value={city}
                onChange={(e) => setCity(e.target.value)}
                className="w-full px-2.5 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-white"
              />
            </label>
            <label className="space-y-1">
              <span className="text-slate-600 dark:text-slate-300">State</span>
              <input
                value={stateName}
                onChange={(e) => setStateName(e.target.value)}
                className="w-full px-2.5 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-white"
              />
            </label>
            <label className="space-y-1">
              <span className="text-slate-600 dark:text-slate-300">Country Code</span>
              <input
                value={country}
                onChange={(e) => setCountry(e.target.value)}
                className="w-full px-2.5 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 font-mono text-slate-900 dark:text-white"
              />
            </label>
          </div>

          {addrValidationMsg && (
            <div className="px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-xs text-slate-800 dark:text-slate-200">
              {addrValidationMsg}
            </div>
          )}
          {checkoutReceipt && (
            <div className="px-3 py-2 rounded-lg border border-teal-300 dark:border-teal-800 bg-teal-50/70 dark:bg-teal-950/40 text-xs font-mono text-teal-900 dark:text-teal-200">
              {checkoutReceipt}
            </div>
          )}
        </section>

        <section className="xl:col-span-5 p-5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/90 space-y-3">
          <div className="pb-2 border-b border-slate-100 dark:border-slate-800">
            <h3 className="text-sm font-semibold text-slate-900 dark:text-white flex items-center gap-2">
              <Truck className="w-4 h-4 text-[#FF6B1A]" />
              Delivery & Pickup Options
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Courier delivery zones and zero-fee experience hub pickup points
            </p>
          </div>
          <div className="divide-y divide-slate-100 dark:divide-slate-800 text-xs">
            {snapshot.fulfillmentOptions.map((opt) => (
              <div key={opt.id} className="py-2.5 flex items-start justify-between gap-2">
                <div>
                  <div className="font-medium text-slate-900 dark:text-white">{opt.label}</div>
                  <div className="text-[11px] text-slate-500 dark:text-slate-400">
                    {opt.mode} · {opt.carrierOrHub} · {opt.etaDaysLabel}
                  </div>
                  <div className="text-[11px] font-mono tabular-nums text-slate-600 dark:text-slate-300">
                    {opt.feeINR === 0
                      ? 'Complimentary'
                      : `₹${opt.feeINR.toLocaleString('en-IN')} (free ≥ ₹${opt.freeOverINR.toLocaleString('en-IN')})`}
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => void toggleFulfillment(opt.id, opt.enabled)}
                  className={`px-2.5 py-1 rounded-md border text-[11px] font-semibold cursor-pointer ${
                    opt.enabled
                      ? 'border-emerald-300 dark:border-emerald-700 text-emerald-700 dark:text-emerald-300'
                      : 'border-slate-200 dark:border-slate-700 text-slate-500'
                  }`}
                >
                  {opt.enabled ? 'Enabled' : 'Disabled'}
                </button>
              </div>
            ))}
          </div>
        </section>
      </div>

      {/* Row 2: Bot & Fraud Signals + Checkout Error Diagnostics */}
      <div className="grid grid-cols-1 xl:grid-cols-2 gap-6">
        <section className="p-5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/90 space-y-3">
          <div className="flex items-center justify-between pb-2 border-b border-slate-100 dark:border-slate-800">
            <div>
              <h3 className="text-sm font-semibold text-slate-900 dark:text-white flex items-center gap-2">
                <ShieldAlert className="w-4 h-4 text-[#FF6B1A]" />
                Bot & Fraud Signals
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Headless UA, disposable domain, velocity & cross-border risk scoring
              </p>
            </div>
            <button
              type="button"
              onClick={() => void simulateBotFraud()}
              className="px-2.5 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 text-xs font-semibold text-slate-800 dark:text-slate-100 cursor-pointer whitespace-nowrap"
            >
              Run Risk Probe
            </button>
          </div>
          <div className="divide-y divide-slate-100 dark:divide-slate-800 text-xs max-h-56 overflow-y-auto">
            {snapshot.fraudSignals.map((sig) => (
              <div key={sig.id} className="py-2.5 space-y-1">
                <div className="flex items-center justify-between">
                  <span className="font-medium text-slate-900 dark:text-white">{sig.customerEmail}</span>
                  <span
                    className={`font-mono tabular-nums font-semibold ${
                      sig.tier === 'blocked' || sig.tier === 'high'
                        ? 'text-red-600 dark:text-red-400'
                        : sig.tier === 'medium'
                          ? 'text-amber-600 dark:text-amber-400'
                          : 'text-emerald-600 dark:text-emerald-400'
                    }`}
                  >
                    Score {sig.score}/100 · {sig.action}
                  </span>
                </div>
                <div className="text-[11px] text-slate-500 dark:text-slate-400">
                  {sig.reasons.join(' · ')}
                </div>
              </div>
            ))}
          </div>
        </section>

        <section className="p-5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/90 space-y-3">
          <div className="pb-2 border-b border-slate-100 dark:border-slate-800">
            <h3 className="text-sm font-semibold text-slate-900 dark:text-white flex items-center gap-2">
              <AlertCircle className="w-4 h-4 text-[#FF6B1A]" />
              Checkout Error Diagnostics
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              {snapshot.kpis.unresolvedDiagnostics} unresolved failure(s) with remediation guidance
            </p>
          </div>
          <div className="divide-y divide-slate-100 dark:divide-slate-800 text-xs max-h-56 overflow-y-auto">
            {snapshot.checkoutDiagnostics.map((d) => (
              <div key={d.id} className="py-2.5 flex items-start justify-between gap-2">
                <div className="space-y-0.5">
                  <div className="font-mono font-semibold text-slate-900 dark:text-white">
                    {d.code} · {d.step} · ₹{d.cartValueINR.toLocaleString('en-IN')}
                  </div>
                  <div className="text-slate-600 dark:text-slate-300">{d.message}</div>
                  <div className="text-[11px] text-slate-500 dark:text-slate-400">
                    Hint: {d.remediationHint}
                  </div>
                </div>
                {d.resolved ? (
                  <span className="inline-flex items-center gap-1 text-[11px] text-emerald-600 dark:text-emerald-400 shrink-0">
                    <CheckCircle2 className="w-3.5 h-3.5" />
                    Resolved
                  </span>
                ) : (
                  <button
                    type="button"
                    onClick={() => void resolveDiagnostic(d.id)}
                    className="px-2.5 py-1 rounded-md border border-slate-300 dark:border-slate-700 text-[11px] font-semibold cursor-pointer shrink-0"
                  >
                    Resolve
                  </button>
                )}
              </div>
            ))}
          </div>
        </section>
      </div>

      {/* Row 3: Customer Self-Service Portal (Orders, Invoices, Saved Addresses & Returns/RMA) */}
      <section className="p-5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/90 space-y-4">
        <div className="pb-3 border-b border-slate-100 dark:border-slate-800">
          <h3 className="text-sm font-semibold text-slate-900 dark:text-white flex items-center gap-2">
            <Package className="w-4 h-4 text-[#FF6B1A]" />
            Customer Portal (Orders, Invoices, Saved Addresses & Returns)
          </h3>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Self-service customer order history, invoice ledger, verified address book, and RMA returns
          </p>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-3 gap-5 text-xs">
          {/* Orders & Invoices */}
          <div className="space-y-3">
            <div className="font-semibold text-slate-800 dark:text-slate-200">
              Recent Orders ({snapshot.portalOrders.length}) & Invoices ({snapshot.portalInvoices.length})
            </div>
            <div className="divide-y divide-slate-100 dark:divide-slate-800">
              {snapshot.portalOrders.slice(0, 4).map((o) => (
                <div key={o.id} className="py-2 flex items-center justify-between">
                  <div>
                    <div className="font-mono font-semibold text-slate-900 dark:text-white">{o.orderNumber}</div>
                    <div className="text-[11px] text-slate-500">{o.clientName} · {o.status}</div>
                  </div>
                  <span className="font-mono tabular-nums font-semibold">
                    ₹{o.totalINR.toLocaleString('en-IN')}
                  </span>
                </div>
              ))}
              {snapshot.portalInvoices.slice(0, 3).map((inv) => (
                <div key={inv.id} className="py-2 flex items-center justify-between">
                  <div>
                    <div className="font-mono text-slate-800 dark:text-slate-200">{inv.invoiceNumber}</div>
                    <div className="text-[11px] text-slate-500">Invoice · {inv.status}</div>
                  </div>
                  <span className="font-mono tabular-nums">₹{inv.totalINR.toLocaleString('en-IN')}</span>
                </div>
              ))}
            </div>
          </div>

          {/* Saved Addresses */}
          <div className="space-y-3">
            <div className="font-semibold text-slate-800 dark:text-slate-200">
              Saved Verified Addresses ({snapshot.portalAddresses.length})
            </div>
            <div className="flex gap-1.5">
              <input
                placeholder="Save current checkout address as..."
                value={addrLabel}
                onChange={(e) => setAddrLabel(e.target.value)}
                className="flex-1 px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-white"
              />
              <button
                type="button"
                onClick={() => void savePortalAddress()}
                className="px-2.5 py-1.5 rounded-lg bg-slate-900 dark:bg-[#FF6B1A] text-white font-semibold cursor-pointer whitespace-nowrap"
              >
                Save
              </button>
            </div>
            <div className="divide-y divide-slate-100 dark:divide-slate-800">
              {snapshot.portalAddresses.map((addr) => (
                <div key={addr.id} className="py-2">
                  <div className="font-medium text-slate-900 dark:text-white">
                    {addr.label} {addr.verified ? '· Verified' : ''}
                  </div>
                  <div className="text-[11px] text-slate-500 dark:text-slate-400">
                    {addr.line1}, {addr.city}, {addr.state} {addr.postalCode} ({addr.country})
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* Returns / RMA */}
          <div className="space-y-3">
            <div className="font-semibold text-slate-800 dark:text-slate-200 flex items-center gap-1.5">
              <RotateCcw className="w-3.5 h-3.5 text-[#FF6B1A]" />
              Returns & RMA Requests ({snapshot.portalReturns.length})
            </div>
            <form onSubmit={(e) => void submitReturnRequest(e)} className="space-y-1.5">
              <div className="grid grid-cols-2 gap-1.5">
                <input
                  value={rmaOrder}
                  onChange={(e) => setRmaOrder(e.target.value)}
                  placeholder="Order #"
                  className="px-2 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 font-mono text-slate-900 dark:text-white"
                />
                <select
                  value={rmaResolution}
                  onChange={(e) => setRmaResolution(e.target.value as any)}
                  className="px-2 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-white"
                >
                  <option value="replacement">Replacement</option>
                  <option value="refund">Refund</option>
                  <option value="store_credit">Store Credit</option>
                </select>
              </div>
              <input
                value={rmaItem}
                onChange={(e) => setRmaItem(e.target.value)}
                placeholder="Product title"
                className="w-full px-2 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-white"
              />
              <div className="flex gap-1.5">
                <input
                  value={rmaReason}
                  onChange={(e) => setRmaReason(e.target.value)}
                  placeholder="Return reason"
                  className="flex-1 px-2 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-white"
                />
                <button
                  type="submit"
                  className="px-2.5 py-1.5 rounded-lg bg-slate-900 dark:bg-[#FF6B1A] text-white font-semibold cursor-pointer whitespace-nowrap"
                >
                  Open RMA
                </button>
              </div>
            </form>
            <div className="divide-y divide-slate-100 dark:divide-slate-800">
              {snapshot.portalReturns.map((rma) => (
                <div key={rma.id} className="py-2">
                  <div className="font-mono font-semibold text-slate-900 dark:text-white">
                    {rma.rmaCode} · {rma.status} · {rma.resolution}
                  </div>
                  <div className="text-[11px] text-slate-500 dark:text-slate-400">
                    {rma.orderNumber} — {rma.reason}
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      </section>
    </div>
  );
};
