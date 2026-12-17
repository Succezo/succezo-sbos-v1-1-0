export const EMAIL_REGEX = /^[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}$/;
export const INDIAN_GSTIN_REGEX = /^[0-9]{2}[A-Z]{5}[0-9]{4}[A-Z][1-9A-Z]Z[0-9A-Z]$/;
export const INDIAN_PAN_REGEX = /^[A-Z]{5}[0-9]{4}[A-Z]$/;
export const INDIAN_IFSC_REGEX = /^[A-Z]{4}0[A-Z0-9]{6}$/;
export const UPI_VPA_REGEX = /^[a-zA-Z0-9._-]{2,64}@[a-zA-Z0-9.-]{2,32}$/;
export const INDIA_PINCODE_REGEX = /^[1-9][0-9]{5}$/;
export const GLOBAL_POSTAL_REGEX = /^[A-Za-z0-9\-\s]{4,10}$/;
export const HEX_COLOR_6_REGEX = /^#[0-9A-Fa-f]{6}$/;
export const HEX_COLOR_3_REGEX = /^#[0-9A-Fa-f]{3}$/;

export function isValidEmail(email: string): boolean {
  const clean = String(email || '').trim();
  return clean.length >= 4 && clean.length <= 150 && EMAIL_REGEX.test(clean);
}

export function isValidIndianGst(gstin: string): boolean {
  const clean = String(gstin || '').trim().toUpperCase();
  return INDIAN_GSTIN_REGEX.test(clean);
}

export function isValidIndianPan(pan: string): boolean {
  const clean = String(pan || '').trim().toUpperCase();
  return INDIAN_PAN_REGEX.test(clean);
}

export function isValidIndianIfsc(ifsc: string): boolean {
  const clean = String(ifsc || '').trim().toUpperCase();
  return INDIAN_IFSC_REGEX.test(clean);
}

export function isValidUpiVpa(vpa: string): boolean {
  const clean = String(vpa || '').trim();
  return UPI_VPA_REGEX.test(clean);
}

export function isValidPincodeOrZip(value: string, indiaOnly = false): boolean {
  const clean = String(value || '').trim();
  if (indiaOnly) return INDIA_PINCODE_REGEX.test(clean);
  return INDIA_PINCODE_REGEX.test(clean) || GLOBAL_POSTAL_REGEX.test(clean);
}

export function isValidPhone(phone: string): boolean {
  const digits = String(phone || '').replace(/[^0-9]/g, '');
  return digits.length >= 7 && digits.length <= 15;
}

export function isValidHexColor(hex: string): boolean {
  return HEX_COLOR_6_REGEX.test(String(hex || '').trim());
}

export function normalizeHexColor(input: string, fallback = '#D4AF37'): string {
  const clean = String(input || '').trim();
  if (HEX_COLOR_6_REGEX.test(clean)) return clean.toUpperCase();
  if (HEX_COLOR_3_REGEX.test(clean)) {
    const r = clean[1];
    const g = clean[2];
    const b = clean[3];
    return `#${r}${r}${g}${g}${b}${b}`.toUpperCase();
  }
  return HEX_COLOR_6_REGEX.test(fallback) ? fallback.toUpperCase() : '#D4AF37';
}

export function clampFiniteNumber(
  value: unknown,
  min: number,
  max: number,
  fallback: number
): number {
  const num = Number(value);
  if (!Number.isFinite(num)) return fallback;
  return Math.max(min, Math.min(max, num));
}

export function sanitizeTrimmedString(
  value: unknown,
  maxLen: number,
  fallback = ''
): string {
  if (value === undefined || value === null) return fallback;
  const trimmed = String(value).trim();
  if (!trimmed) return fallback;
  return trimmed.slice(0, maxLen);
}
