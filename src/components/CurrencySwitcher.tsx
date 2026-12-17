import React, { useState, useRef, useEffect } from 'react';
import { ChevronDown, Check, Coins, ArrowRightLeft } from 'lucide-react';
import { useCurrency, CurrencyCode, CurrencyDisplayFormat } from '../utils/currencyFormatter';
import { luxuryFeedback } from '../utils/hapticsAndAudio';

interface CurrencySwitcherProps {
  variant?: 'compact' | 'full' | 'inline';
  className?: string;
  showFormatToggle?: boolean;
}

export const CurrencySwitcher: React.FC<CurrencySwitcherProps> = ({
  variant = 'compact',
  className = '',
  showFormatToggle = false,
}) => {
  const { currency, format, meta, setCurrency, setFormat, availableCurrencies } = useCurrency();
  const [isOpen, setIsOpen] = useState(false);
  const dropdownRef = useRef<HTMLDivElement>(null);

  // Close when clicking outside
  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (dropdownRef.current && !dropdownRef.current.contains(event.target as Node)) {
        setIsOpen(false);
      }
    };
    if (isOpen) {
      document.addEventListener('mousedown', handleClickOutside);
    }
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
    };
  }, [isOpen]);

  const handleSelect = (code: CurrencyCode) => {
    luxuryFeedback.feedback('tap', 'light');
    setCurrency(code);
    setIsOpen(false);
  };

  const handleToggleFormat = (newFmt: CurrencyDisplayFormat) => {
    luxuryFeedback.feedback('tap', 'light');
    setFormat(newFmt);
  };

  if (variant === 'inline') {
    return (
      <div className={`flex items-center gap-1.5 p-1 bg-neutral-100 dark:bg-neutral-900/90 border border-neutral-300 dark:border-neutral-800 rounded-lg text-xs ${className}`}>
        {availableCurrencies.map((c) => {
          const isSelected = c.code === currency;
          return (
            <button
              key={c.code}
              type="button"
              onClick={() => handleSelect(c.code)}
              className={`flex items-center gap-1 px-2.5 py-1 rounded transition-all cursor-pointer font-mono ${
                isSelected
                  ? 'bg-neutral-950 text-white dark:bg-amber-400 dark:text-neutral-950 font-bold shadow-sm'
                  : 'text-neutral-700 hover:text-neutral-950 hover:bg-neutral-200/80 dark:text-neutral-400 dark:hover:text-neutral-200 dark:hover:bg-neutral-800/60'
              }`}
            >
              <span>{c.flag}</span>
              <span>{c.code === 'INR' ? (format === 'rs_prefix' ? 'Rs.' : '₹') : c.code}</span>
            </button>
          );
        })}
      </div>
    );
  }

  return (
    <div className={`relative inline-block text-left ${className}`} ref={dropdownRef}>
      {/* Trigger Button */}
      <button
        type="button"
        onClick={() => {
          luxuryFeedback.feedback('tap', 'light');
          setIsOpen(!isOpen);
        }}
        className="flex items-center gap-1.5 px-2.5 py-1.5 bg-neutral-100 hover:bg-neutral-200 dark:bg-neutral-900/90 dark:hover:bg-neutral-800 border border-neutral-300 dark:border-neutral-800 hover:border-neutral-400 dark:hover:border-neutral-700 rounded-md text-xs text-neutral-900 dark:text-neutral-200 font-mono transition-all cursor-pointer shadow-sm group"
        title="Change store currency (Default: ₹ INR / Rs.)"
      >
        <span className="text-sm shrink-0 leading-none">{meta.flag}</span>
        <span className="font-bold text-amber-700 dark:text-amber-400">
          {currency === 'INR' ? (format === 'rs_prefix' ? 'Rs.' : '₹') : meta.symbol}
        </span>
        <span className="text-neutral-800 dark:text-neutral-300 font-medium hidden sm:inline">{currency}</span>
        <ChevronDown className={`w-3 h-3 text-neutral-600 dark:text-neutral-400 transition-transform ${isOpen ? 'rotate-180' : ''}`} />
      </button>

      {/* Dropdown Menu */}
      {isOpen && (
        <div className="absolute right-0 top-full mt-1.5 w-60 bg-white dark:bg-neutral-950 border border-neutral-200 dark:border-neutral-800 rounded-xl shadow-2xl p-2 z-50 animate-fade-in text-xs space-y-2">
          <div className="px-2 py-1 flex items-center justify-between border-b border-neutral-200 dark:border-neutral-800/80 pb-1.5">
            <span className="text-[10px] font-mono uppercase tracking-wider text-neutral-600 dark:text-neutral-400 flex items-center gap-1">
              <Coins className="w-3 h-3 text-amber-600 dark:text-amber-400" />
              <span>Select Currency</span>
            </span>
            <span className="text-[9px] font-mono text-emerald-800 dark:text-emerald-400 bg-emerald-50 dark:bg-emerald-950/60 px-1.5 py-0.2 rounded border border-emerald-200 dark:border-emerald-800/40">
              Live Rates
            </span>
          </div>

          {/* Currency list */}
          <div className="space-y-0.5">
            {availableCurrencies.map((c) => {
              const isSelected = c.code === currency;
              return (
                <button
                  key={c.code}
                  type="button"
                  onClick={() => handleSelect(c.code)}
                  className={`w-full flex items-center justify-between px-2.5 py-2 rounded-lg text-left transition-colors cursor-pointer ${
                    isSelected
                      ? 'bg-neutral-100 text-neutral-950 dark:bg-neutral-800/90 dark:text-white font-semibold'
                      : 'text-neutral-700 hover:text-neutral-950 hover:bg-neutral-50 dark:text-neutral-300 dark:hover:text-white dark:hover:bg-neutral-900'
                  }`}
                >
                  <div className="flex items-center gap-2">
                    <span className="text-base">{c.flag}</span>
                    <div>
                      <div className="flex items-center gap-1.5 font-mono">
                        <span className="font-bold text-amber-700 dark:text-amber-300">{c.code}</span>
                        <span className="text-[11px] text-neutral-600 dark:text-neutral-400">({c.code === 'INR' ? '₹ / Rs.' : c.symbol})</span>
                      </div>
                      <div className="text-[10px] text-neutral-500">{c.name}</div>
                    </div>
                  </div>

                  <div className="flex items-center gap-2">
                    {c.code !== 'INR' && (
                      <span className="text-[10px] font-mono text-neutral-500">
                        1 {c.code} ≈ ₹{c.exchangeRateToINR}
                      </span>
                    )}
                    {isSelected && <Check className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400 shrink-0" />}
                  </div>
                </button>
              );
            })}
          </div>

          {/* INR Symbol vs Prefix Format toggle */}
          <div className="pt-2 border-t border-neutral-200 dark:border-neutral-800/80 px-1 space-y-1.5">
            <div className="text-[10px] font-mono uppercase tracking-wider text-neutral-600 dark:text-neutral-500 flex items-center gap-1">
              <ArrowRightLeft className="w-2.5 h-2.5 text-amber-600 dark:text-amber-400" />
              <span>Rupee Format Style</span>
            </div>
            <div className="grid grid-cols-2 gap-1 text-[11px] font-mono">
              <button
                type="button"
                onClick={() => handleToggleFormat('symbol')}
                className={`px-2 py-1 rounded text-center transition-colors cursor-pointer border ${
                  format === 'symbol'
                    ? 'bg-amber-100 text-amber-950 border-amber-400 dark:bg-amber-950/60 dark:text-amber-300 dark:border-amber-500/50 font-bold'
                    : 'bg-neutral-100 text-neutral-700 border-neutral-200 hover:text-neutral-950 dark:bg-neutral-900 dark:text-neutral-400 dark:border-neutral-800 dark:hover:text-neutral-200'
                }`}
              >
                Symbol (₹)
              </button>
              <button
                type="button"
                onClick={() => handleToggleFormat('rs_prefix')}
                className={`px-2 py-1 rounded text-center transition-colors cursor-pointer border ${
                  format === 'rs_prefix'
                    ? 'bg-amber-100 text-amber-950 border-amber-400 dark:bg-amber-950/60 dark:text-amber-300 dark:border-amber-500/50 font-bold'
                    : 'bg-neutral-100 text-neutral-700 border-neutral-200 hover:text-neutral-950 dark:bg-neutral-900 dark:text-neutral-400 dark:border-neutral-800 dark:hover:text-neutral-200'
                }`}
              >
                Text (Rs.)
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
