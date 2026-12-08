import { CartItem } from '../types';

export interface CouponResult {
  discountAmount: number;
  discountPercent: number;
  codeApplied?: string;
  error?: string;
}

export const VALID_COUPONS: Record<string, { percent?: number; fixed?: number; minSpend?: number }> = {
  JOMPWA10: { percent: 10 }, // 10% discount
  PWADEAL: { fixed: 5, minSpend: 15 }, // RM 5 off for min spend RM 15
  GAMERMY: { percent: 20, minSpend: 30 }, // 20% off for RM 30+
  LAUNCHFREE: { percent: 100 } // For testing 100% discount
};

export function calculateSubtotal(items: CartItem[]): number {
  if (!items || !Array.isArray(items)) return 0;
  const sum = items.reduce((acc, item) => {
    const price = item.game?.price ?? 0;
    const qty = Math.max(1, item.quantity ?? 1);
    return acc + price * qty;
  }, 0);
  return Number(sum.toFixed(2));
}

export function calculateDiscount(subtotal: number, couponCode?: string): CouponResult {
  if (!couponCode || !couponCode.trim()) {
    return { discountAmount: 0, discountPercent: 0 };
  }

  const code = couponCode.trim().toUpperCase();
  const rule = VALID_COUPONS[code];

  if (!rule) {
    return {
      discountAmount: 0,
      discountPercent: 0,
      error: 'Kod baucar tidak sah atau telah tamat tempoh'
    };
  }

  if (rule.minSpend && subtotal < rule.minSpend) {
    return {
      discountAmount: 0,
      discountPercent: 0,
      error: `Belian minimum RM ${rule.minSpend.toFixed(2)} diperlukan untuk baucar ini`
    };
  }

  let discount = 0;
  let percent = 0;

  if (rule.percent) {
    percent = rule.percent;
    discount = (subtotal * percent) / 100;
  } else if (rule.fixed) {
    discount = Math.min(rule.fixed, subtotal);
    percent = Math.round((discount / subtotal) * 100);
  }

  return {
    discountAmount: Number(Math.min(discount, subtotal).toFixed(2)),
    discountPercent: percent,
    codeApplied: code
  };
}

export function calculateCartSummary(items: CartItem[], couponCode?: string) {
  const subtotal = calculateSubtotal(items);
  const discountResult = calculateDiscount(subtotal, couponCode);
  const total = Number(Math.max(0, subtotal - discountResult.discountAmount).toFixed(2));

  return {
    subtotal,
    discountAmount: discountResult.discountAmount,
    discountPercent: discountResult.discountPercent,
    discountCode: discountResult.codeApplied,
    discountError: discountResult.error,
    total
  };
}
