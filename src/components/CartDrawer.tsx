import React, { useState } from 'react';
import { QRCodeSVG } from 'qrcode.react';
import {
  X,
  ShoppingBag,
  Trash2,
  ArrowRight,
  ShieldCheck,
  CheckCircle2,
  Lock,
  Tag,
} from 'lucide-react';
import { CartItem, OrderItem } from '../types';
import { useCurrency } from '../utils/currencyFormatter';
import { CurrencySwitcher } from './CurrencySwitcher';
import { getContrastingTextColor } from '../utils/brandingTheme';
import { isValidEmail, isValidPincodeOrZip } from '../utils/fieldValidation';

interface CartDrawerProps {
  isOpen: boolean;
  onClose: () => void;
  items: CartItem[];
  onUpdateQuantity: (productId: string, quantity: number) => void;
  onRemoveItem: (productId: string) => void;
  onCheckout: (orderData: {
    clientName: string;
    clientEmail: string;
    shippingAddress: string;
    shippingPincode?: string;
    paymentMethod: OrderItem['paymentMethod'];
    discountCode?: string;
    discountPercent?: number;
  }) => Promise<string>;
  accentColor: string;
  upiVpa?: string;
  merchantName?: string;
}

export const CartDrawer: React.FC<CartDrawerProps> = ({
  isOpen,
  onClose,
  items,
  onUpdateQuantity,
  onRemoveItem,
  onCheckout,
  accentColor,
  upiVpa,
  merchantName = 'Merchant Workspace',
}) => {
  const { formatPrice } = useCurrency();
  const [isCheckingOut, setIsCheckingOut] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [completedOrderNumber, setCompletedOrderNumber] = useState<string | null>(null);

  const [clientName, setClientName] = useState('');
  const [clientEmail, setClientEmail] = useState('');
  const [shippingAddress, setShippingAddress] = useState('');
  const [shippingPincode, setShippingPincode] = useState('400051');
  const [paymentMethod, setPaymentMethod] = useState<OrderItem['paymentMethod']>('card');
  const [voucherCodeInput, setVoucherCodeInput] = useState('');
  const [appliedVoucher, setAppliedVoucher] = useState<{ code: string; percent: number } | null>(null);
  const [error, setError] = useState('');

  const subtotal = items.reduce((acc, item) => acc + item.product.price * item.quantity, 0);
  const discountAmount = appliedVoucher ? Math.round((subtotal * appliedVoucher.percent) / 100) : 0;
  const finalSubtotal = Math.max(0, subtotal - discountAmount);
  const formattedSubtotal = formatPrice(finalSubtotal);

  const handleApplyVoucher = () => {
    const clean = voucherCodeInput.trim().toUpperCase();
    if (!clean) {
      setAppliedVoucher(null);
      return;
    }
    if (clean.startsWith('VCH-') || clean.startsWith('SUZ-VCH-') || clean.startsWith('SEST-VCH-') || clean.startsWith('SUC-')) {
      const pct = clean.includes('20') ? 20 : clean.includes('15') ? 15 : 10;
      setAppliedVoucher({ code: clean, percent: pct });
      setError('');
    } else {
      setError('Enter a valid redeemed loyalty voucher code (e.g. SUZ-VCH-10 or SUC-15).');
    }
  };

  const handleSubmitCheckout = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanName = clientName.trim();
    const cleanEmail = clientEmail.trim();
    const cleanAddress = shippingAddress.trim();
    const cleanPincode = shippingPincode.trim();

    if (!cleanName || cleanName.length > 120) {
      setError('Please provide your full name (max 120 characters).');
      return;
    }
    if (!isValidEmail(cleanEmail)) {
      setError('Please provide a valid contact email address.');
      return;
    }
    if (cleanAddress.length > 300) {
      setError('Delivery address must be 300 characters or fewer.');
      return;
    }
    if (cleanPincode && !isValidPincodeOrZip(cleanPincode)) {
      setError('Please enter a valid 6-digit Indian PIN code or postal code.');
      return;
    }

    setError('');
    setIsSubmitting(true);

    try {
      const orderRef = await onCheckout({
        clientName: cleanName,
        clientEmail: cleanEmail,
        shippingAddress: cleanAddress,
        shippingPincode: cleanPincode,
        paymentMethod,
        discountCode: appliedVoucher?.code,
        discountPercent: appliedVoucher?.percent,
      });
      setCompletedOrderNumber(orderRef);
      setIsCheckingOut(false);
      setVoucherCodeInput('');
      setAppliedVoucher(null);
      setError('');
    } catch (err: any) {
      setError(err.message || 'Failed to complete acquisition.');
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleCloseAndReset = () => {
    setCompletedOrderNumber(null);
    setIsCheckingOut(false);
    setError('');
    onClose();
  };

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 flex justify-end bg-black/60 dark:bg-black/70 backdrop-blur-sm transition-all duration-300">
      <div className="w-full max-w-md h-full bg-white dark:bg-neutral-950 border-l border-neutral-200 dark:border-neutral-800 flex flex-col shadow-2xl overflow-hidden animate-in slide-in-from-right duration-200">
        {/* Drawer Header */}
        <div className="p-5 border-b border-neutral-200 dark:border-neutral-800 flex items-center justify-between bg-neutral-50 dark:bg-neutral-900/90">
          <div className="flex items-center gap-2.5">
            <ShoppingBag className="w-5 h-5 text-amber-600 dark:text-amber-400" />
            <div>
              <h2 className="text-sm font-bold text-neutral-950 dark:text-neutral-100">Order &amp; Checkout Bag</h2>
              <span className="text-[11px] text-neutral-600 dark:text-neutral-400 font-mono">
                {items.length} {items.length === 1 ? 'item' : 'items'} selected
              </span>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <CurrencySwitcher variant="compact" />
            <button
              onClick={handleCloseAndReset}
              className="p-1 text-neutral-500 dark:text-neutral-400 hover:text-neutral-950 dark:hover:text-white rounded-md hover:bg-neutral-200 dark:hover:bg-neutral-800 cursor-pointer transition-colors"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Drawer Content */}
        {completedOrderNumber ? (
          // Order Receipt Screen
          <div className="p-8 flex-1 flex flex-col items-center justify-center text-center">
            <CheckCircle2 className="w-16 h-16 text-emerald-600 dark:text-emerald-400 mb-4" />
            <span className="text-xs font-mono uppercase text-emerald-700 dark:text-emerald-400 tracking-wider font-semibold">
              Acquisition Confirmed
            </span>
            <h3 className="text-2xl font-bold text-neutral-950 dark:text-neutral-100 mt-1 mb-2">Order Registered</h3>
            <p className="text-xs text-neutral-700 dark:text-neutral-400 leading-relaxed mb-6 max-w-xs">
              Your mandate has been securely written to Cloud Firestore and dispatched to our private client advisory desk.
            </p>

            <div className="p-4 bg-neutral-100 dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800 rounded-lg w-full text-left text-xs mb-8 space-y-2">
              <div className="flex justify-between">
                <span className="text-neutral-600 dark:text-neutral-400">Order Reference:</span>
                <span className="font-mono font-bold text-neutral-950 dark:text-neutral-200">{completedOrderNumber}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-neutral-600 dark:text-neutral-400">Account:</span>
                <span className="text-neutral-950 dark:text-neutral-200">{clientEmail}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-neutral-600 dark:text-neutral-400">Settlement Method:</span>
                <span className="text-neutral-950 dark:text-neutral-200 uppercase font-mono">{paymentMethod}</span>
              </div>
              <div className="flex justify-between pt-2 border-t border-neutral-200 dark:border-neutral-800 font-bold">
                <span className="text-neutral-800 dark:text-neutral-300">Total Commitment:</span>
                <span className="text-amber-700 dark:text-amber-400 font-mono">{formattedSubtotal}</span>
              </div>
            </div>

            <button
              onClick={handleCloseAndReset}
              className="px-6 py-2.5 bg-neutral-900 dark:bg-neutral-800 hover:bg-neutral-800 dark:hover:bg-neutral-700 text-white dark:text-neutral-200 rounded-md text-xs font-semibold cursor-pointer transition-colors"
            >
              Continue Exploring
            </button>
          </div>
        ) : isCheckingOut ? (
          // Checkout Form
          <form onSubmit={handleSubmitCheckout} className="p-6 flex-1 flex flex-col justify-between overflow-y-auto">
            <div className="space-y-5">
              <div className="flex items-center justify-between pb-3 border-b border-neutral-200 dark:border-neutral-800">
                <h3 className="text-xs font-bold text-neutral-900 dark:text-neutral-200 uppercase tracking-wider">
                  Mandate & Dispatch Details
                </h3>
                <button
                  type="button"
                  onClick={() => setIsCheckingOut(false)}
                  className="text-xs text-neutral-600 dark:text-neutral-400 hover:text-neutral-950 dark:hover:text-white underline cursor-pointer"
                >
                  Back to Bag
                </button>
              </div>

              {error && (
                <div className="p-3 text-xs text-rose-700 dark:text-rose-300 bg-rose-50 dark:bg-rose-950/40 border border-rose-300 dark:border-rose-800/60 rounded-md">
                  {error}
                </div>
              )}

              <div>
                <label className="block text-xs font-medium text-neutral-800 dark:text-neutral-300 mb-1.5">
                  Principal Full Name <span className="text-amber-600 dark:text-amber-400">*</span>
                </label>
                <input
                  type="text"
                  required
                  maxLength={120}
                  value={clientName}
                  onChange={(e) => setClientName(e.target.value)}
                  placeholder="e.g. Aarav Sharma"
                  className="w-full px-3 py-2 bg-neutral-50 dark:bg-neutral-900 border border-neutral-300 dark:border-neutral-800 rounded-md text-xs text-neutral-950 dark:text-neutral-100 placeholder-neutral-400 focus:outline-none focus:border-amber-500 dark:focus:border-amber-400"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-neutral-800 dark:text-neutral-300 mb-1.5">
                  Verified Contact Email <span className="text-amber-600 dark:text-amber-400">*</span>
                </label>
                <input
                  type="email"
                  required
                  maxLength={150}
                  value={clientEmail}
                  onChange={(e) => setClientEmail(e.target.value)}
                  placeholder="name@company.in"
                  className="w-full px-3 py-2 bg-neutral-50 dark:bg-neutral-900 border border-neutral-300 dark:border-neutral-800 rounded-md text-xs text-neutral-950 dark:text-neutral-100 placeholder-neutral-400 focus:outline-none focus:border-amber-500 dark:focus:border-amber-400"
                />
              </div>

              <div className="grid grid-cols-3 gap-2">
                <div className="col-span-2">
                  <label className="block text-xs font-medium text-neutral-800 dark:text-neutral-300 mb-1.5">
                    Delivery Address &amp; Hub
                  </label>
                  <input
                    type="text"
                    maxLength={300}
                    value={shippingAddress}
                    onChange={(e) => setShippingAddress(e.target.value)}
                    placeholder="MG Road, Bengaluru / BKC Mumbai"
                    className="w-full px-3 py-2 bg-neutral-50 dark:bg-neutral-900 border border-neutral-300 dark:border-neutral-800 rounded-md text-xs text-neutral-950 dark:text-neutral-100 placeholder-neutral-400 focus:outline-none focus:border-amber-500 dark:focus:border-amber-400"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-neutral-800 dark:text-neutral-300 mb-1.5">
                    Pincode / ZIP
                  </label>
                  <input
                    type="text"
                    maxLength={10}
                    value={shippingPincode}
                    onChange={(e) => setShippingPincode(e.target.value)}
                    placeholder="400051"
                    className="w-full px-3 py-2 bg-neutral-50 dark:bg-neutral-900 border border-neutral-300 dark:border-neutral-800 rounded-md text-xs font-mono text-neutral-950 dark:text-neutral-100 focus:outline-none focus:border-amber-500 dark:focus:border-amber-400"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-neutral-800 dark:text-neutral-300 mb-1.5">
                  Settlement & Payment Gateway
                </label>
                <div className="grid grid-cols-4 gap-1.5 text-[11px]">
                  {[
                    { id: 'card', label: 'Stripe Pay' },
                    { id: 'razorpay', label: 'Razorpay UPI' },
                    { id: 'upi_qr', label: 'Scan UPI QR' },
                    { id: 'cashfree', label: 'Cashfree' },
                    { id: 'payu', label: 'PayU India' },
                    { id: 'wire', label: 'Bank Wire' },
                    { id: 'crypto', label: 'Crypto Web3' },
                    { id: 'allocation_escrow', label: 'Escrow' },
                  ].map((p) => (
                    <button
                      key={p.id}
                      type="button"
                      onClick={() => setPaymentMethod(p.id as any)}
                      className={`py-2 px-1 rounded-md border text-center cursor-pointer transition-all ${
                        paymentMethod === p.id
                          ? 'border-amber-500 dark:border-amber-400 bg-neutral-900 text-white font-bold shadow-sm'
                          : 'border-neutral-200 dark:border-neutral-800 bg-neutral-100 dark:bg-neutral-950 text-neutral-700 dark:text-neutral-400 hover:border-neutral-400 dark:hover:border-neutral-700'
                      }`}
                    >
                      {p.label}
                    </button>
                  ))}
                </div>

                {/* Gateway Detail Preview Strip */}
                {paymentMethod === 'upi_qr' && (
                  <div className="mt-2.5 p-3 bg-neutral-100 dark:bg-neutral-900 border border-amber-400/60 dark:border-amber-400/50 rounded-lg text-xs space-y-2">
                    <div className="flex justify-between items-center">
                      <span className="font-bold text-amber-800 dark:text-amber-400">Dynamic UPI Payment URI</span>
                      <span className="text-[10px] font-mono text-neutral-700 dark:text-neutral-300 bg-neutral-200 dark:bg-neutral-800 px-1.5 py-0.5 rounded">
                        {upiVpa ? 'Configured' : 'Setup Needed'}
                      </span>
                    </div>
                    {upiVpa ? (
                      <div className="p-2 bg-white dark:bg-neutral-950 border border-neutral-200 dark:border-neutral-800 rounded flex flex-col items-center justify-center text-center space-y-1">
                        <div className="w-28 h-28 bg-white p-1.5 rounded flex items-center justify-center">
                          <QRCodeSVG
                            value={`upi://pay?pa=${encodeURIComponent(upiVpa)}&pn=${encodeURIComponent(merchantName)}&am=${finalSubtotal}&cu=INR`}
                            size={100}
                            level="M"
                          />
                        </div>
                        <div className="font-mono text-[11px] text-neutral-800 dark:text-neutral-300 font-bold pt-1">
                          VPA: {upiVpa}
                        </div>
                        <div className="text-[10px] text-neutral-500 font-mono">
                          Google Pay · PhonePe · Paytm · BHIM
                        </div>
                      </div>
                    ) : (
                      <div className="p-2.5 bg-white dark:bg-neutral-950 border border-neutral-200 dark:border-neutral-800 rounded text-[11px] text-neutral-600 dark:text-neutral-400">
                        Configure your business UPI VPA in Business Setup Profile to generate merchant QR codes.
                      </div>
                    )}
                  </div>
                )}
                {paymentMethod === 'razorpay' && (
                  <div className="mt-2.5 p-2.5 bg-neutral-100 dark:bg-neutral-900 border border-blue-400 dark:border-blue-500/40 rounded text-[11px] font-mono text-neutral-800 dark:text-neutral-300 space-y-1">
                    <div className="text-blue-700 dark:text-blue-400 font-bold flex justify-between">
                      <span>Razorpay Payment Gateway</span>
                      <span className="text-neutral-600 dark:text-neutral-400">Server-Verified</span>
                    </div>
                    <div className="text-neutral-600 dark:text-neutral-400">Order total is recomputed server-side; requires RAZORPAY_KEY_ID &amp; RAZORPAY_KEY_SECRET on backend env.</div>
                  </div>
                )}
                {paymentMethod === 'cashfree' && (
                  <div className="mt-2.5 p-2.5 bg-neutral-100 dark:bg-neutral-900 border border-emerald-400 dark:border-emerald-500/40 rounded text-[11px] font-mono text-neutral-800 dark:text-neutral-300 space-y-1">
                    <div className="text-emerald-700 dark:text-emerald-400 font-bold">Cashfree Payment Gateway</div>
                    <div className="text-neutral-600 dark:text-neutral-400">Requires CASHFREE_APP_ID &amp; CASHFREE_SECRET_KEY configured on backend environment.</div>
                  </div>
                )}
                {paymentMethod === 'payu' && (
                  <div className="mt-2.5 p-2.5 bg-neutral-100 dark:bg-neutral-900 border border-purple-400 dark:border-purple-500/40 rounded text-[11px] font-mono text-neutral-800 dark:text-neutral-300 space-y-1">
                    <div className="text-purple-700 dark:text-purple-400 font-bold">PayU India Gateway</div>
                    <div className="text-neutral-600 dark:text-neutral-400">Order registered as pending wire/gateway settlement until webhook confirmation.</div>
                  </div>
                )}
                {paymentMethod === 'crypto' && (
                  <div className="mt-2.5 p-2.5 bg-neutral-100 dark:bg-neutral-900 border border-neutral-300 dark:border-neutral-800 rounded text-[11px] font-mono text-neutral-800 dark:text-neutral-300 space-y-1">
                    <div className="text-amber-700 dark:text-amber-400 font-bold">Digital Asset Settlement Request</div>
                    <div className="text-neutral-600 dark:text-neutral-400">Manual treasury invoice issued upon order registration.</div>
                  </div>
                )}
                {paymentMethod === 'wire' && (
                  <div className="mt-2.5 p-2.5 bg-neutral-100 dark:bg-neutral-900 border border-neutral-300 dark:border-neutral-800 rounded text-[11px] font-mono text-neutral-800 dark:text-neutral-300 space-y-1">
                    <div className="text-neutral-900 dark:text-neutral-200 font-bold">NEFT / RTGS / SWIFT Bank Transfer</div>
                    <div className="text-neutral-600 dark:text-neutral-400">Settlement instructions issued per your configured tenant bank profile.</div>
                  </div>
                )}
                {paymentMethod === 'card' && (
                  <div className="mt-2.5 p-2.5 bg-neutral-100 dark:bg-neutral-900 border border-neutral-300 dark:border-neutral-800 rounded text-[11px] font-mono text-neutral-800 dark:text-neutral-300 space-y-1">
                    <div className="text-blue-700 dark:text-blue-400 font-bold">Card Settlement Request</div>
                    <div className="text-neutral-600 dark:text-neutral-400">Order validated on server; remains pending until payment confirmation.</div>
                  </div>
                )}
              </div>
              {/* Loyalty Voucher Code */}
              <div className="pt-1 space-y-1.5">
                <label className="block text-xs font-medium text-neutral-800 dark:text-neutral-300">
                  Client Loyalty Voucher Code (Optional)
                </label>
                <div className="flex gap-2">
                  <div className="relative flex-1">
                    <Tag className="w-3.5 h-3.5 text-neutral-400 absolute left-2.5 top-2.5" />
                    <input
                      type="text"
                      value={voucherCodeInput}
                      onChange={(e) => setVoucherCodeInput(e.target.value)}
                      placeholder="e.g. SUZ-VCH-10 or SUC-15"
                      className="w-full pl-8 pr-3 py-2 bg-neutral-50 dark:bg-neutral-900 border border-neutral-300 dark:border-neutral-800 rounded-md text-xs font-mono text-neutral-950 dark:text-neutral-100 uppercase"
                    />
                  </div>
                  <button
                    type="button"
                    onClick={handleApplyVoucher}
                    className="px-3 py-2 rounded-md border border-neutral-300 dark:border-neutral-700 bg-neutral-100 dark:bg-neutral-800 text-xs font-mono font-semibold text-neutral-800 dark:text-neutral-200 cursor-pointer hover:bg-neutral-200 dark:hover:bg-neutral-700"
                  >
                    Apply
                  </button>
                </div>
                {appliedVoucher && (
                  <div className="text-[11px] font-mono text-emerald-700 dark:text-emerald-400">
                    Applied {appliedVoucher.code} ({appliedVoucher.percent}% off · −{formatPrice(discountAmount)})
                  </div>
                )}
              </div>
            </div>

            <div className="pt-6 border-t border-neutral-200 dark:border-neutral-800 space-y-4">
              <div className="flex justify-between items-center text-sm">
                <span className="text-neutral-600 dark:text-neutral-400">Total Commitment:</span>
                <span className="font-bold text-neutral-950 dark:text-neutral-100 font-mono text-lg">{formattedSubtotal}</span>
              </div>

              <button
                type="submit"
                disabled={isSubmitting}
                style={{ backgroundColor: accentColor, color: getContrastingTextColor(accentColor) }}
                className="w-full py-3 text-xs font-semibold rounded-md hover:brightness-110 active:scale-[0.98] transition-all cursor-pointer flex items-center justify-center gap-2 whitespace-nowrap shadow-lg disabled:opacity-50"
              >
                <Lock className="w-3.5 h-3.5" />
                <span>{isSubmitting ? 'Registering Order...' : 'Execute Acquisition Mandate'}</span>
              </button>
            </div>
          </form>
        ) : (
          // Bag Items List
          <div className="flex-1 flex flex-col justify-between overflow-hidden">
            <div className="flex-1 overflow-y-auto p-6 space-y-4">
              {items.length === 0 ? (
                <div className="h-full flex flex-col items-center justify-center text-center p-8">
                  <ShoppingBag className="w-12 h-12 text-neutral-400 dark:text-neutral-700 mb-3" />
                  <div className="text-sm font-semibold text-neutral-800 dark:text-neutral-300">Your bag is empty</div>
                  <div className="text-xs text-neutral-600 dark:text-neutral-500 mt-1 max-w-xs">
                    Explore our boutique creations, archive catalog, or request private allocations.
                  </div>
                </div>
              ) : (
                items.map((item) => (
                  <div
                    key={item.product.id}
                    className="p-4 bg-neutral-50 dark:bg-neutral-900/60 border border-neutral-200 dark:border-neutral-800 rounded-lg flex gap-4 items-start"
                  >
                    <div className="w-14 h-14 rounded bg-white dark:bg-neutral-950 border border-neutral-200 dark:border-neutral-800 flex items-center justify-center text-[10px] font-mono text-neutral-600 dark:text-neutral-400 uppercase shrink-0">
                      {item.product.imageType}
                    </div>

                    <div className="flex-1 min-w-0">
                      <h4 className="text-xs font-bold text-neutral-950 dark:text-neutral-100 truncate">
                        {item.product.title}
                      </h4>
                      <p className="text-[11px] text-neutral-600 dark:text-neutral-400 mt-0.5 line-clamp-1">
                        {item.product.subtitle}
                      </p>

                      <div className="flex items-center justify-between mt-3">
                        <div className="flex items-center gap-2 bg-white dark:bg-neutral-950 px-2 py-0.5 rounded border border-neutral-300 dark:border-neutral-800 text-xs">
                          <button
                            onClick={() => onUpdateQuantity(item.product.id, item.quantity - 1)}
                            className="text-neutral-600 dark:text-neutral-400 hover:text-neutral-950 dark:hover:text-white cursor-pointer px-1"
                          >
                            -
                          </button>
                          <span className="font-mono text-neutral-900 dark:text-neutral-200">{item.quantity}</span>
                          <button
                            onClick={() => onUpdateQuantity(item.product.id, item.quantity + 1)}
                            className="text-neutral-600 dark:text-neutral-400 hover:text-neutral-950 dark:hover:text-white cursor-pointer px-1"
                          >
                            +
                          </button>
                        </div>

                        <span className="text-xs font-bold text-neutral-900 dark:text-neutral-200 font-mono tabular-nums">
                          {formatPrice(item.product.price * item.quantity)}
                        </span>
                      </div>
                    </div>

                    <button
                      onClick={() => onRemoveItem(item.product.id)}
                      className="text-neutral-500 hover:text-rose-600 dark:hover:text-rose-400 p-1 cursor-pointer transition-colors"
                      title="Remove from bag"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                ))
              )}
            </div>

            {/* Footer Summary & Checkout CTA */}
            {items.length > 0 && (
              <div className="p-6 border-t border-neutral-200 dark:border-neutral-800 bg-neutral-50 dark:bg-neutral-900/80 space-y-4">
                <div className="space-y-1.5 text-xs">
                  <div className="flex justify-between text-neutral-600 dark:text-neutral-400">
                    <span>Subtotal</span>
                    <span className="font-mono text-neutral-900 dark:text-neutral-200">{formattedSubtotal}</span>
                  </div>
                  <div className="flex justify-between text-neutral-600 dark:text-neutral-400">
                    <span>White-Glove Courier & Escrow</span>
                    <span className="text-emerald-700 dark:text-emerald-400 font-mono uppercase text-[11px] font-semibold">Complimentary</span>
                  </div>
                  <div className="flex justify-between pt-2 border-t border-neutral-200 dark:border-neutral-800 text-sm font-bold text-neutral-950 dark:text-neutral-100">
                    <span>Total Investment</span>
                    <span className="font-mono text-amber-700 dark:text-amber-400">{formattedSubtotal}</span>
                  </div>
                </div>

                <div className="flex items-center gap-2 text-[11px] text-neutral-600 dark:text-neutral-500">
                  <ShieldCheck className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400 shrink-0" />
                  <span>Insured discreet custody & encrypted transaction log</span>
                </div>

                <button
                  onClick={() => setIsCheckingOut(true)}
                  style={{ backgroundColor: accentColor, color: getContrastingTextColor(accentColor) }}
                  className="w-full py-3 text-xs font-semibold rounded-md hover:brightness-110 active:scale-[0.98] transition-all cursor-pointer flex items-center justify-center gap-2 whitespace-nowrap shadow-lg"
                >
                  <span>Proceed to Acquisition</span>
                  <ArrowRight className="w-4 h-4" />
                </button>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
};
