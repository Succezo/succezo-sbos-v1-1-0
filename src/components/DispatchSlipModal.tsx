import React from 'react';
import { X, Printer, ShieldCheck, CheckCircle2, Download, Package, Truck, QrCode } from 'lucide-react';
import { DispatchSlipData } from '../types';

interface DispatchSlipModalProps {
  isOpen: boolean;
  onClose: () => void;
  data: DispatchSlipData | null;
}

export const DispatchSlipModal: React.FC<DispatchSlipModalProps> = ({ isOpen, onClose, data }) => {
  if (!isOpen || !data) return null;

  const handlePrint = () => {
    window.print();
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-6 bg-black/70 dark:bg-black/80 backdrop-blur-sm overflow-y-auto animate-in fade-in duration-200">
      <div className="w-full max-w-3xl bg-white dark:bg-neutral-950 border border-neutral-200 dark:border-neutral-800 rounded-2xl shadow-2xl overflow-hidden my-auto flex flex-col">
        {/* Modal Action Bar */}
        <div className="p-4 border-b border-neutral-200 dark:border-neutral-800 bg-neutral-50 dark:bg-neutral-900/90 flex items-center justify-between print:hidden">
          <div className="flex items-center gap-2">
            <Package className="w-4 h-4 text-amber-700 dark:text-amber-400" />
            <span className="text-xs font-bold text-neutral-950 dark:text-neutral-100">
              Luxury Consignment Dispatch Slip & Packing Manifest
            </span>
          </div>

          <div className="flex items-center gap-2">
            <button
              onClick={handlePrint}
              className="flex items-center gap-1.5 px-3 py-1.5 bg-amber-400 hover:bg-amber-300 text-neutral-950 font-bold text-xs rounded-md cursor-pointer transition-colors"
            >
              <Printer className="w-3.5 h-3.5" />
              <span>Print Slip</span>
            </button>
            <button
              onClick={onClose}
              className="p-1.5 text-neutral-600 dark:text-neutral-400 hover:text-neutral-950 dark:hover:text-white rounded-md hover:bg-neutral-200 dark:hover:bg-neutral-800 cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Printable Formal Consignment Slip (Clean High-Contrast White Background for Pristine Legibility) */}
        <div id="printable-dispatch-slip" className="p-6 sm:p-8 bg-white text-neutral-900 font-sans text-xs space-y-6">
          {/* Header & Carrier Wordmark */}
          <div className="flex justify-between items-start border-b-2 border-neutral-900 pb-5">
            <div>
              <div className="text-xl font-bold tracking-tight uppercase text-neutral-950">
                SUCCEZO · LOGISTICS DISPATCH
              </div>
              <div className="text-[11px] text-neutral-600 font-mono mt-0.5">
                Fulfillment Hub &amp; Packing Station · Bandra Kurla Complex (BKC), Mumbai
              </div>
              <div className="text-[10px] text-neutral-500 font-mono mt-0.5">
                GSTIN: {data.shipper.gstin} · Insured Consignment Dispatch
              </div>
            </div>

            <div className="text-right">
              <div className="text-sm font-bold uppercase tracking-wider text-neutral-900">
                {data.carrierName}
              </div>
              <div className="text-[11px] font-mono text-neutral-600">{data.serviceType}</div>
              <div className="text-[10px] font-mono text-emerald-700 font-bold mt-1">
                SEAL ID: {data.securitySealId}
              </div>
            </div>
          </div>

          {/* Barcode & AWB Code Box */}
          <div className="p-4 bg-neutral-50 border border-neutral-300 rounded-lg flex flex-col sm:flex-row items-center justify-between gap-4">
            <div className="space-y-1 text-center sm:text-left">
              <div className="text-[10px] uppercase font-mono text-neutral-500">Air Waybill Consignment Number (AWB)</div>
              <div className="text-xl font-mono font-bold tracking-widest text-neutral-950">
                {data.awbNumber}
              </div>
              <div className="text-[10px] font-mono text-neutral-600">
                Order Ref: <strong>{data.orderNumber}</strong> · Dispatch Date: {data.date}
              </div>
            </div>

            {/* Simulated Clean Vector Barcode */}
            <div className="flex flex-col items-center">
              <div className="h-10 flex items-center gap-0.5 px-3 py-1 bg-white border border-neutral-300 rounded">
                {[2, 1, 3, 1, 2, 4, 1, 3, 2, 1, 4, 2, 1, 3, 2, 1, 3, 4, 1, 2, 3, 1, 2, 4].map((w, idx) => (
                  <div key={idx} className="bg-neutral-950 h-8" style={{ width: `${w * 1.5}px` }} />
                ))}
              </div>
              <span className="text-[9px] font-mono text-neutral-500 mt-1">*{data.awbNumber}*</span>
            </div>
          </div>

          {/* 2-Column Shipper vs Consignee Grid */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="p-4 border border-neutral-200 rounded-lg space-y-1">
              <div className="text-[10px] uppercase font-mono text-neutral-500 font-bold">Shipper (Origin)</div>
              <div className="font-bold text-neutral-900">{data.shipper.name}</div>
              <div className="text-neutral-700 leading-tight">{data.shipper.address}</div>
              <div className="font-mono text-neutral-600">Pincode: {data.shipper.pincode}</div>
              <div className="text-neutral-600">Phone: {data.shipper.phone}</div>
            </div>

            <div className="p-4 border border-neutral-200 rounded-lg space-y-1 bg-neutral-50/50">
              <div className="text-[10px] uppercase font-mono text-neutral-500 font-bold">Consignee (Destination)</div>
              <div className="font-bold text-neutral-900">{data.consignee.name}</div>
              <div className="text-neutral-700 leading-tight">{data.consignee.address}</div>
              <div className="font-mono font-bold text-neutral-900">
                Destination Pincode: {data.consignee.pincode}
              </div>
              <div className="text-neutral-600">
                Contact: {data.consignee.phone} · {data.consignee.email}
              </div>
            </div>
          </div>

          {/* Itemized Manifest Table */}
          <div className="border border-neutral-200 rounded-lg overflow-hidden">
            <table className="w-full text-left text-xs">
              <thead className="bg-neutral-100 text-neutral-700 font-mono uppercase text-[10px] border-b border-neutral-200">
                <tr>
                  <th className="p-2.5">Item & Complication</th>
                  <th className="p-2.5">SKU</th>
                  <th className="p-2.5 text-center">Qty</th>
                  <th className="p-2.5 text-right">Declared Value</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-neutral-200">
                {data.items.map((it, idx) => (
                  <tr key={idx}>
                    <td className="p-2.5 font-medium text-neutral-900">{it.title}</td>
                    <td className="p-2.5 font-mono text-neutral-600 text-[11px]">{it.sku}</td>
                    <td className="p-2.5 text-center font-mono">{it.quantity}</td>
                    <td className="p-2.5 text-right font-mono font-semibold text-neutral-900">
                      ${it.declaredValue.toLocaleString()}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {/* Weights, Tariffs & Declaration Strip */}
          <div className="p-4 bg-neutral-50 border border-neutral-200 rounded-lg flex flex-col sm:flex-row justify-between items-center gap-3 text-xs">
            <div className="text-neutral-600 space-y-0.5">
              <div>Total Gross Weight: <strong className="font-mono text-neutral-900">{data.totalWeightKg} KG</strong></div>
              <div>Estimated Shipping Tariff: <strong className="font-mono text-neutral-900">₹{data.shippingFeeINR.toLocaleString()}</strong></div>
            </div>

            <div className="text-right">
              <span className="text-[10px] font-mono uppercase text-neutral-500 block">Total Insured Consignment Value</span>
              <span className="text-base font-bold font-mono text-neutral-950">
                ${data.totalDeclaredValue.toLocaleString()}
              </span>
            </div>
          </div>

          {/* Security & Custody Sign-Off Box */}
          <div className="pt-4 border-t border-neutral-200 grid grid-cols-2 gap-6 text-[11px]">
            <div className="p-3 border border-dashed border-neutral-300 rounded space-y-3">
              <span className="text-[10px] uppercase font-mono text-neutral-500 block">Dispatch Custodian Sign-Off</span>
              <div className="h-8 border-b border-neutral-300 flex items-end">
                <span className="text-neutral-400 italic text-[10px]">Vault Officer Signature</span>
              </div>
              <div className="text-[10px] text-neutral-500">Date: {data.date} · Pouch Inspected</div>
            </div>

            <div className="p-3 border border-dashed border-neutral-300 rounded space-y-3">
              <span className="text-[10px] uppercase font-mono text-neutral-500 block">Carrier Agent / Receiver Signature</span>
              <div className="h-8 border-b border-neutral-300 flex items-end">
                <span className="text-neutral-400 italic text-[10px]">Carrier OTP / Dual Signature</span>
              </div>
              <div className="text-[10px] text-neutral-500">Tamper-Evident Seal Verification Confirmed</div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
