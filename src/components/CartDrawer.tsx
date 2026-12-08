import React, { useState } from 'react';
import { X, Trash2, ShoppingBag, ArrowRight, Tag, ShieldCheck, Check } from 'lucide-react';
import { CartItem } from '../types';
import { calculateCartSummary } from '../utils/cart';

interface CartDrawerProps {
  isOpen: boolean;
  onClose: () => void;
  items: CartItem[];
  onRemoveItem: (gameId: string) => void;
  onClearCart: () => void;
  onProceedToCheckout: (couponCode?: string) => void;
}

export const CartDrawer: React.FC<CartDrawerProps> = ({
  isOpen,
  onClose,
  items,
  onRemoveItem,
  onClearCart,
  onProceedToCheckout
}) => {
  const [couponInput, setCouponInput] = useState('');
  const [appliedCoupon, setAppliedCoupon] = useState('');
  const [couponMsg, setCouponMsg] = useState<{ text: string; isError: boolean } | null>(null);

  if (!isOpen) return null;

  const summary = calculateCartSummary(items, appliedCoupon);

  const handleApplyCoupon = (e: React.FormEvent) => {
    e.preventDefault();
    if (!couponInput.trim()) return;

    const res = calculateCartSummary(items, couponInput);
    if (res.discountError) {
      setCouponMsg({ text: res.discountError, isError: true });
    } else if (res.discountAmount > 0) {
      setAppliedCoupon(couponInput.trim().toUpperCase());
      setCouponMsg({ text: `Baucar berjaya digunakan: Diskaun RM ${res.discountAmount.toFixed(2)}!`, isError: false });
    } else {
      setCouponMsg({ text: 'Kod baucar tidak sah.', isError: true });
    }
  };

  const handleApplyQuickCoupon = (code: string) => {
    setCouponInput(code);
    const res = calculateCartSummary(items, code);
    if (res.discountError) {
      setCouponMsg({ text: res.discountError, isError: true });
    } else {
      setAppliedCoupon(code);
      setCouponMsg({ text: `Baucar ${code} berjaya ditebus!`, isError: false });
    }
  };

  return (
    <div className="fixed inset-0 z-50 overflow-hidden">
      {/* Backdrop */}
      <div
        onClick={onClose}
        className="absolute inset-0 bg-black/60 backdrop-blur-sm transition-opacity"
      />

      <div className="fixed inset-y-0 right-0 max-w-full flex pl-10">
        <div className="w-screen max-w-md bg-slate-900 border-l border-slate-800 text-white flex flex-col shadow-2xl">
          {/* Header */}
          <div className="p-5 border-b border-slate-800 flex items-center justify-between bg-slate-900/80">
            <div className="flex items-center space-x-2.5">
              <ShoppingBag className="w-5 h-5 text-indigo-400" />
              <h3 className="text-base font-bold text-white">Troli Beli-Belah</h3>
              <span className="text-xs px-2 py-0.5 rounded-full bg-indigo-500/20 text-indigo-300 font-semibold">
                {items.length} item
              </span>
            </div>

            <button
              onClick={onClose}
              aria-label="Tutup Troli"
              className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 transition"
            >
              <X className="w-5 h-5" />
            </button>
          </div>

          {/* Items List */}
          <div className="flex-1 overflow-y-auto p-5 space-y-4">
            {items.length === 0 ? (
              <div className="h-full flex flex-col items-center justify-center text-center p-6 text-slate-400">
                <div className="w-16 h-16 rounded-full bg-slate-800 flex items-center justify-center text-slate-500 mb-3">
                  <ShoppingBag className="w-8 h-8" />
                </div>
                <h4 className="text-sm font-bold text-slate-200">Troli anda masih kosong</h4>
                <p className="text-xs text-slate-400 mt-1 max-w-xs">
                  Pilih game PWA kegemaran anda daripada katalog untuk mula bermain!
                </p>
              </div>
            ) : (
              items.map(item => (
                <div
                  key={item.game.id}
                  className="flex items-center gap-3.5 p-3 rounded-xl bg-slate-800/60 border border-slate-800"
                >
                  <img
                    src={item.game.coverImage}
                    alt={item.game.title}
                    className="w-16 h-12 object-cover rounded-lg bg-slate-950 shrink-0"
                  />
                  <div className="flex-1 min-w-0">
                    <h4 className="text-xs font-bold text-white truncate">{item.game.title}</h4>
                    <span className="text-[10px] text-indigo-300 bg-indigo-500/10 px-1.5 py-0.5 rounded">
                      {item.game.category} • PWA Penuh
                    </span>
                    <div className="text-xs font-extrabold text-white mt-1">
                      RM {item.game.price.toFixed(2)}
                    </div>
                  </div>

                  <button
                    onClick={() => onRemoveItem(item.game.id)}
                    aria-label={`Padam ${item.game.title}`}
                    className="p-2 text-slate-400 hover:text-rose-400 rounded-lg hover:bg-slate-800 transition"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              ))
            )}
          </div>

          {/* Footer & Checkout Summary */}
          {items.length > 0 && (
            <div className="p-5 border-t border-slate-800 bg-slate-900/95 space-y-4">
              {/* Promo code form */}
              <div>
                <form onSubmit={handleApplyCoupon} className="flex gap-2">
                  <div className="relative flex-1">
                    <Tag className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                    <input
                      type="text"
                      value={couponInput}
                      onChange={e => setCouponInput(e.target.value)}
                      placeholder="Kod Baucar (cth: JOMPWA10)"
                      className="w-full pl-9 pr-3 py-2 text-xs rounded-xl bg-slate-800 border border-slate-700 text-white placeholder-slate-500 focus:outline-none focus:border-indigo-500 uppercase"
                    />
                  </div>
                  <button
                    type="submit"
                    className="px-3.5 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-xs font-semibold text-slate-200 border border-slate-700"
                  >
                    Guna
                  </button>
                </form>

                {couponMsg && (
                  <p className={`text-[11px] mt-1.5 ${couponMsg.isError ? 'text-rose-400' : 'text-emerald-400 font-medium'}`}>
                    {couponMsg.text}
                  </p>
                )}

                {/* Quick promo suggestion badges */}
                <div className="mt-2 flex items-center gap-1.5 text-[11px] text-slate-400">
                  <span>Cuba baucar:</span>
                  <button
                    type="button"
                    onClick={() => handleApplyQuickCoupon('JOMPWA10')}
                    className="px-1.5 py-0.5 rounded bg-indigo-500/20 text-indigo-300 font-mono text-[10px] hover:bg-indigo-500/30 transition"
                  >
                    JOMPWA10 (-10%)
                  </button>
                  <button
                    type="button"
                    onClick={() => handleApplyQuickCoupon('PWADEAL')}
                    className="px-1.5 py-0.5 rounded bg-indigo-500/20 text-indigo-300 font-mono text-[10px] hover:bg-indigo-500/30 transition"
                  >
                    PWADEAL (-RM5)
                  </button>
                </div>
              </div>

              {/* Price Calculation */}
              <div className="space-y-1.5 text-xs pt-2 border-t border-slate-800">
                <div className="flex justify-between text-slate-400">
                  <span>Jumlah Kasar:</span>
                  <span>RM {summary.subtotal.toFixed(2)}</span>
                </div>
                {summary.discountAmount > 0 && (
                  <div className="flex justify-between text-emerald-400 font-medium">
                    <span>Diskaun ({summary.discountCode}):</span>
                    <span>- RM {summary.discountAmount.toFixed(2)}</span>
                  </div>
                )}
                <div className="flex justify-between text-base font-extrabold text-white pt-2 border-t border-slate-800">
                  <span>Jumlah Bayaran (RM):</span>
                  <span className="text-indigo-400">RM {summary.total.toFixed(2)}</span>
                </div>
              </div>

              {/* Security info */}
              <div className="flex items-center gap-2 text-[11px] text-slate-400 justify-center">
                <ShieldCheck className="w-3.5 h-3.5 text-emerald-400" />
                <span>Bayaran Dilindungi Enkripsi SSL ToyyibPay FPX</span>
              </div>

              {/* Checkout Button */}
              <button
                onClick={() => {
                  onClose();
                  onProceedToCheckout(appliedCoupon || undefined);
                }}
                className="w-full py-3 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white text-sm font-bold shadow-lg shadow-indigo-600/30 transition flex items-center justify-center gap-2"
              >
                <span>Teruskan ke Bayaran ToyyibPay</span>
                <ArrowRight className="w-4 h-4" />
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
