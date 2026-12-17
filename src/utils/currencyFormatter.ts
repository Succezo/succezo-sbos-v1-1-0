/**
 * Unified Multi-Currency Engine & Formatter
 * Defaults to Indian Rupee (₹ / Rs.) with Indian Numbering System (Lakhs & Crores).
 * Supports on-the-fly switching across INR, USD, EUR, GBP, AED, CHF.
 */

import { useState, useEffect } from 'react';

export type CurrencyCode = 'INR' | 'USD' | 'EUR' | 'GBP' | 'AED' | 'CHF';
export type CurrencyDisplayFormat = 'symbol' | 'rs_prefix' | 'code';

export interface CurrencyMeta {
  code: CurrencyCode;
  symbol: string;
  name: string;
  exchangeRateToINR: number; // 1 unit of currency = X INR
  rateFromINR: number;       // 1 INR = X units of currency
  locale: string;
  flag: string;
  prefix: string;
}

export const CURRENCY_REGISTRY: Record<CurrencyCode, CurrencyMeta> = {
  INR: {
    code: 'INR',
    symbol: '₹',
    prefix: 'Rs. ',
    name: 'Indian Rupee',
    exchangeRateToINR: 1.0,
    rateFromINR: 1.0,
    locale: 'en-IN',
    flag: '🇮🇳',
  },
  USD: {
    code: 'USD',
    symbol: '$',
    prefix: '$',
    name: 'US Dollar',
    exchangeRateToINR: 86.5,
    rateFromINR: 1 / 86.5,
    locale: 'en-US',
    flag: '🇺🇸',
  },
  EUR: {
    code: 'EUR',
    symbol: '€',
    prefix: '€',
    name: 'Euro',
    exchangeRateToINR: 91.2,
    rateFromINR: 1 / 91.2,
    locale: 'de-DE',
    flag: '🇪🇺',
  },
  GBP: {
    code: 'GBP',
    symbol: '£',
    prefix: '£',
    name: 'British Pound',
    exchangeRateToINR: 109.8,
    rateFromINR: 1 / 109.8,
    locale: 'en-GB',
    flag: '🇬🇧',
  },
  AED: {
    code: 'AED',
    symbol: 'AED',
    prefix: 'AED ',
    name: 'UAE Dirham',
    exchangeRateToINR: 23.55,
    rateFromINR: 1 / 23.55,
    locale: 'en-AE',
    flag: '🇦🇪',
  },
  CHF: {
    code: 'CHF',
    symbol: 'CHF',
    prefix: 'CHF ',
    name: 'Swiss Franc',
    exchangeRateToINR: 96.8,
    rateFromINR: 1 / 96.8,
    locale: 'de-CH',
    flag: '🇨🇭',
  },
};

const STORAGE_KEY_CURRENCY = 'sest_active_currency_v2';
const STORAGE_KEY_FORMAT = 'sest_currency_display_format_v2';

// In-memory subscribers for live synchronization across components
type CurrencyListener = (currency: CurrencyCode, format: CurrencyDisplayFormat) => void;
const listeners = new Set<CurrencyListener>();

export function getStoredCurrency(): CurrencyCode {
  if (typeof window === 'undefined') return 'INR';
  try {
    const saved = localStorage.getItem(STORAGE_KEY_CURRENCY);
    if (saved && saved in CURRENCY_REGISTRY) {
      return saved as CurrencyCode;
    }
  } catch (e) {
    // fallback
  }
  return 'INR';
}

export function getStoredFormat(): CurrencyDisplayFormat {
  if (typeof window === 'undefined') return 'symbol';
  try {
    const saved = localStorage.getItem(STORAGE_KEY_FORMAT);
    if (saved && (saved === 'symbol' || saved === 'rs_prefix' || saved === 'code')) {
      return saved as CurrencyDisplayFormat;
    }
  } catch (e) {
    // fallback
  }
  return 'symbol';
}

export function setAppCurrency(newCurrency: CurrencyCode, newFormat?: CurrencyDisplayFormat): void {
  if (typeof window === 'undefined') return;
  try {
    localStorage.setItem(STORAGE_KEY_CURRENCY, newCurrency);
    if (newFormat) {
      localStorage.setItem(STORAGE_KEY_FORMAT, newFormat);
    }
  } catch (e) {
    // fallback
  }
  const currentFormat = newFormat || getStoredFormat();
  listeners.forEach((fn) => fn(newCurrency, currentFormat));
  // Dispatch a browser custom event for maximum interoperability
  window.dispatchEvent(
    new CustomEvent('sest:currency_changed', {
      detail: { currency: newCurrency, format: currentFormat },
    })
  );
}

export function setAppCurrencyFormat(newFormat: CurrencyDisplayFormat): void {
  if (typeof window === 'undefined') return;
  try {
    localStorage.setItem(STORAGE_KEY_FORMAT, newFormat);
  } catch (e) {
    // fallback
  }
  const currentCurr = getStoredCurrency();
  listeners.forEach((fn) => fn(currentCurr, newFormat));
  window.dispatchEvent(
    new CustomEvent('sest:currency_changed', {
      detail: { currency: currentCurr, format: newFormat },
    })
  );
}

/**
 * Format Indian number with Lakhs and Crores
 * Example: 14200000 -> 1,42,00,000
 */
export function formatIndianNumber(val: number): string {
  const rounded = Math.round(val);
  const str = Math.abs(rounded).toString();
  if (str.length <= 3) return rounded < 0 ? `-${str}` : str;

  const lastThree = str.slice(-3);
  const remaining = str.slice(0, -3);
  const formattedRemaining = remaining.replace(/\B(?=(\d{2})+(?!\d))/g, ',');
  const result = `${formattedRemaining},${lastThree}`;
  return rounded < 0 ? `-${result}` : result;
}

/**
 * Convert INR base price to selected currency and format into high-fidelity string
 */
export function formatCurrency(
  amountInINR: number,
  targetCurrency?: CurrencyCode,
  options?: {
    format?: CurrencyDisplayFormat;
    compact?: boolean;
    suffix?: string;
  }
): string {
  const currencyCode = targetCurrency || getStoredCurrency();
  const formatMode = options?.format || getStoredFormat();
  const meta = CURRENCY_REGISTRY[currencyCode] || CURRENCY_REGISTRY.INR;

  // Convert amount
  const converted = amountInINR * meta.rateFromINR;

  // Indian Rupee specific formatting
  if (currencyCode === 'INR') {
    const formattedNum = formatIndianNumber(converted);
    let prefix = '₹';
    if (formatMode === 'rs_prefix') {
      prefix = 'Rs. ';
    } else if (formatMode === 'code') {
      prefix = 'INR ';
    }
    const suffix = options?.suffix ? ` ${options.suffix}` : '';
    return `${prefix}${formattedNum}${suffix}`;
  }

  // Western currencies (USD, EUR, GBP, AED, CHF)
  const formattedNum = Math.round(converted).toLocaleString(meta.locale);
  let prefix = meta.symbol;
  if (formatMode === 'code') {
    prefix = `${meta.code} `;
  } else if (currencyCode === 'AED' || currencyCode === 'CHF') {
    prefix = `${meta.symbol} `;
  }

  const suffix = options?.suffix ? ` ${options.suffix}` : '';
  return `${prefix}${formattedNum}${suffix}`;
}

/**
 * Format price in Indian Crores / Lakhs compact format
 * Example: 14200000 -> ₹1.42 Cr / Rs. 1.42 Cr
 */
export function formatCompactCurrencyINR(amountInINR: number, prefixMode: '₹' | 'Rs.' = '₹'): string {
  if (amountInINR >= 10000000) {
    const cr = (amountInINR / 10000000).toFixed(2).replace(/\.00$/, '');
    return `${prefixMode}${cr} Cr`;
  }
  if (amountInINR >= 100000) {
    const lk = (amountInINR / 100000).toFixed(2).replace(/\.00$/, '');
    return `${prefixMode}${lk} L`;
  }
  return formatCurrency(amountInINR, 'INR');
}

/**
 * React Hook for dynamic currency state and live updates across any component
 */
export function useCurrency() {
  const [currency, setCurrencyState] = useState<CurrencyCode>(getStoredCurrency);
  const [format, setFormatState] = useState<CurrencyDisplayFormat>(getStoredFormat);

  useEffect(() => {
    const handleUpdate = (newCurrency: CurrencyCode, newFormat: CurrencyDisplayFormat) => {
      setCurrencyState(newCurrency);
      setFormatState(newFormat);
    };

    listeners.add(handleUpdate);

    const onCustomEvent = (e: Event) => {
      const detail = (e as CustomEvent).detail;
      if (detail?.currency) {
        setCurrencyState(detail.currency);
      }
      if (detail?.format) {
        setFormatState(detail.format);
      }
    };

    window.addEventListener('sest:currency_changed', onCustomEvent);

    return () => {
      listeners.delete(handleUpdate);
      window.removeEventListener('sest:currency_changed', onCustomEvent);
    };
  }, []);

  const changeCurrency = (newCurrency: CurrencyCode) => {
    setAppCurrency(newCurrency);
  };

  const changeFormat = (newFormat: CurrencyDisplayFormat) => {
    setAppCurrencyFormat(newFormat);
  };

  const formatPrice = (amountInINR: number, opts?: { suffix?: string; format?: CurrencyDisplayFormat }) => {
    return formatCurrency(amountInINR, currency, {
      format: opts?.format || format,
      suffix: opts?.suffix,
    });
  };

  return {
    currency,
    format,
    meta: CURRENCY_REGISTRY[currency],
    activeCurrency: CURRENCY_REGISTRY[currency],
    setCurrency: changeCurrency,
    setFormat: changeFormat,
    formatPrice,
    availableCurrencies: Object.values(CURRENCY_REGISTRY),
  };
}
