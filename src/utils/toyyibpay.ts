import { OrderStatus, ToyyibPayCreateBillPayload } from '../types';

/**
 * Convert Malaysian Ringgit (RM) to ToyyibPay amount format (Cents / Sen).
 * e.g., RM 15.50 -> 1550 sen
 */
export function ringgitToSen(amountInRM: number): number {
  if (isNaN(amountInRM) || amountInRM < 0) return 0;
  return Math.round(amountInRM * 100);
}

/**
 * Convert Cents / Sen back to Malaysian Ringgit (RM).
 * e.g., 1550 sen -> 15.50
 */
export function senToRinggit(amountInSen: number): number {
  if (isNaN(amountInSen) || amountInSen < 0) return 0;
  return Number((amountInSen / 100).toFixed(2));
}

/**
 * ToyyibPay billName has a maximum length of 30 characters and supports alphanumeric and spaces.
 */
export function sanitizeBillName(name: string, fallback = 'JomGame Order'): string {
  if (!name || typeof name !== 'string') return fallback;
  const cleaned = name.replace(/[^a-zA-Z0-9\s]/g, ' ').replace(/\s+/g, ' ').trim();
  const truncated = cleaned.slice(0, 30).trim();
  return truncated.length > 0 ? truncated : fallback;
}

/**
 * ToyyibPay billDescription has a maximum length of 100 characters.
 */
export function sanitizeBillDescription(desc: string, fallback = 'Pembelian Game PWA JomGame Store'): string {
  if (!desc || typeof desc !== 'string') return fallback;
  const cleaned = desc.replace(/[\r\n\t]+/g, ' ').replace(/\s+/g, ' ').trim();
  const truncated = cleaned.slice(0, 100).trim();
  return truncated.length > 0 ? truncated : fallback;
}

/**
 * Format Malaysian phone numbers into standard digits (e.g. "012-345 6789" -> "0123456789")
 */
export function formatMalaysianPhone(phone: string): string {
  if (!phone) return '';
  const digits = phone.replace(/\D/g, '');
  if (digits.startsWith('60')) {
    return '0' + digits.slice(2);
  }
  return digits;
}

/**
 * Map ToyyibPay status code:
 * 1 = Success
 * 2 = Pending
 * 3 = Failed
 */
export function mapToyyibPayStatus(status: string | number): OrderStatus {
  const s = String(status).trim();
  if (s === '1') return 'PAID';
  if (s === '2') return 'PENDING';
  if (s === '3') return 'FAILED';
  return 'PENDING';
}

/**
 * Generate a realistic, distinct PWA digital license key
 * Format: PWA-[GAME]-[YEAR]-[RANDOM]
 */
export function generateLicenseKey(gameSlug: string, orderId: string): string {
  const prefix = 'PWA';
  const cleanSlug = (gameSlug || 'GAME').toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 4).padEnd(4, 'X');
  const orderHash = (orderId || '').replace(/[^a-zA-Z0-9]/g, '').slice(-4).toUpperCase().padEnd(4, '9');
  const randomChars = Math.random().toString(36).substring(2, 6).toUpperCase();
  return `${prefix}-${cleanSlug}-${orderHash}-${randomChars}`;
}

/**
 * Build URLSearchParams form data for ToyyibPay createBill API
 */
export function buildToyyibPayFormData(payload: ToyyibPayCreateBillPayload): URLSearchParams {
  const params = new URLSearchParams();
  params.append('userSecretKey', payload.userSecretKey);
  params.append('categoryCode', payload.categoryCode);
  params.append('billName', sanitizeBillName(payload.billName));
  params.append('billDescription', sanitizeBillDescription(payload.billDescription));
  params.append('billPriceSetting', String(payload.billPriceSetting ?? 1));
  params.append('billPayorInfo', String(payload.billPayorInfo ?? 1));
  params.append('billAmount', String(payload.billAmount));
  params.append('billReturnUrl', payload.billReturnUrl);
  params.append('billCallbackUrl', payload.billCallbackUrl);
  params.append('billExternalReferenceNo', payload.billExternalReferenceNo);
  params.append('billTo', payload.billTo || 'Pelanggan JomGame');
  params.append('billEmail', payload.billEmail || 'pelanggan@example.com');
  params.append('billPhone', formatMalaysianPhone(payload.billPhone) || '0123456789');
  params.append('billSplitPayment', String(payload.billSplitPayment ?? 0));
  if (payload.billPaymentChannel) {
    params.append('billPaymentChannel', payload.billPaymentChannel);
  }
  if (payload.billContentEmail) {
    params.append('billContentEmail', payload.billContentEmail);
  }
  return params;
}
