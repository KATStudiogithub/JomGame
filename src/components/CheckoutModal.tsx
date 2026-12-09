import React, { useState } from 'react';
import { X, ShieldCheck, CreditCard, Lock, AlertCircle, Loader2, ArrowRight } from 'lucide-react';
import { CartItem } from '../types';
import { calculateCartSummary } from '../utils/cart';

interface CheckoutModalProps {
  isOpen: boolean;
  onClose: () => void;
  items: CartItem[];
  couponCode?: string;
  onPaymentSuccess: (orderId: string, billCode?: string) => void;
  onOpenSimulator: (orderId: string, billCode: string) => void;
  isSandbox: boolean;
  isConfigured: boolean;
}

export const CheckoutModal: React.FC<CheckoutModalProps> = ({
  isOpen,
  onClose,
  items,
  couponCode,
  onPaymentSuccess,
  onOpenSimulator,
  isSandbox,
  isConfigured
}) => {
  const [customerName, setCustomerName] = useState('');
  const [customerEmail, setCustomerEmail] = useState('');
  const [customerPhone, setCustomerPhone] = useState('');
  const [forceSimulator, setForceSimulator] = useState(false);
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');

  if (!isOpen) return null;

  const summary = calculateCartSummary(items, couponCode);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg('');

    if (!customerName.trim()) {
      setErrorMsg('Sila masukkan nama penuh anda.');
      return;
    }

    if (!customerEmail.trim() || !customerEmail.includes('@')) {
      setErrorMsg('Sila masukkan alamat emel yang sah untuk menerima kunci lesen.');
      return;
    }

    const cleanPhone = customerPhone.replace(/\D/g, '');
    if (cleanPhone.length < 9) {
      setErrorMsg('Sila masukkan nombor telefon Malaysia yang sah (cth: 0123456789).');
      return;
    }

    setLoading(true);

    try {
      const response = await fetch('/api/toyyibpay/create-bill', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          customerName,
          customerEmail,
          customerPhone,
          items,
          subtotal: summary.subtotal,
          discount: summary.discountAmount,
          discountCode: summary.discountCode,
          totalAmount: summary.total,
          forceSimulator: !isConfigured || (isSandbox && forceSimulator)
        })
      });

      const data = await response.json();

      if (!response.ok || !data.success) {
        throw new Error(data.error || 'Gagal mencipta bil ToyyibPay');
      }

      // If mode is sandbox-simulator
      if (data.mode === 'sandbox-simulator') {
        onClose();
        onOpenSimulator(data.orderId, data.billCode);
      } else if (data.paymentUrl) {
        // Direct redirect to ToyyibPay payment portal
        window.location.href = data.paymentUrl;
      } else {
        onClose();
        onPaymentSuccess(data.orderId, data.billCode);
      }
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Ralat semasa memproses bil bayaran');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-sm animate-in fade-in">
      <div className="bg-slate-900 border border-slate-700 rounded-2xl w-full max-w-xl overflow-hidden shadow-2xl flex flex-col max-h-[92vh]">
        {/* Header */}
        <div className="flex items-center justify-between px-6 py-4 border-b border-slate-800 bg-slate-900/90">
          <div className="flex items-center space-x-2.5">
            <CreditCard className="w-5 h-5 text-indigo-400" />
            <div>
              <h3 className="text-base font-bold text-white">Pembayaran ToyyibPay FPX</h3>
              <p className="text-[11px] text-slate-400">Gerbang Bayaran Rasmi Online Banking Malaysia</p>
            </div>
          </div>

          <button
            onClick={onClose}
            aria-label="Tutup Checkout"
            className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 transition"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Content Body */}
        <form onSubmit={handleSubmit} className="overflow-y-auto p-6 space-y-5">
          {errorMsg && (
            <div className="p-3.5 rounded-xl bg-rose-500/10 border border-rose-500/30 text-rose-300 text-xs flex items-center gap-2">
              <AlertCircle className="w-4 h-4 shrink-0" />
              <span>{errorMsg}</span>
            </div>
          )}

          {/* Customer Information */}
          <div className="space-y-3.5">
            <h4 className="text-xs font-bold uppercase tracking-wider text-indigo-300 flex items-center gap-1.5">
              <span>1. Maklumat Pelanggan</span>
              <span className="text-[10px] text-slate-400 font-normal lowercase">(diperlukan oleh ToyyibPay)</span>
            </h4>

            <div>
              <label className="block text-xs font-semibold text-slate-300 mb-1">
                Nama Penuh *
              </label>
              <input
                type="text"
                required
                value={customerName}
                onChange={e => setCustomerName(e.target.value)}
                placeholder="cth: Muhammad Danish bin Rosli"
                className="w-full px-3.5 py-2.5 rounded-xl bg-slate-800 border border-slate-700 text-sm text-white placeholder-slate-500 focus:outline-none focus:border-indigo-500"
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold text-slate-300 mb-1">
                  Alamat Emel *
                </label>
                <input
                  type="email"
                  required
                  value={customerEmail}
                  onChange={e => setCustomerEmail(e.target.value)}
                  placeholder="danish@gmail.com"
                  className="w-full px-3.5 py-2.5 rounded-xl bg-slate-800 border border-slate-700 text-sm text-white placeholder-slate-500 focus:outline-none focus:border-indigo-500"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-300 mb-1">
                  Nombor Telefon (Malaysia) *
                </label>
                <input
                  type="tel"
                  required
                  value={customerPhone}
                  onChange={e => setCustomerPhone(e.target.value)}
                  placeholder="0123456789"
                  className="w-full px-3.5 py-2.5 rounded-xl bg-slate-800 border border-slate-700 text-sm text-white placeholder-slate-500 focus:outline-none focus:border-indigo-500"
                />
              </div>
            </div>
          </div>

          {/* Payment Method Details */}
          <div className="space-y-3 pt-3 border-t border-slate-800">
            <h4 className="text-xs font-bold uppercase tracking-wider text-indigo-300">
              2. Kaedah Bayaran ToyyibPay
            </h4>

            <div className="p-4 rounded-xl bg-slate-800/80 border border-slate-700 flex flex-col gap-3">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-3">
                  <div className="w-8 h-8 rounded-lg bg-emerald-500/20 text-emerald-400 flex items-center justify-center font-bold text-xs">
                    FPX
                  </div>
                  <div>
                    <span className="text-sm font-bold text-white block">Online Banking (FPX) &amp; Cards</span>
                    <span className="text-xs text-slate-400">Maybank2u, CIMB, Bank Islam, RHB, Public Bank dll.</span>
                  </div>
                </div>
                <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-emerald-500/20 text-emerald-300 border border-emerald-500/30">
                  {isConfigured && !isSandbox ? 'Live FPX' : isConfigured ? 'Sandbox' : 'Simulator'}
                </span>
              </div>

              {/* Show Sandbox Simulator toggle ONLY when not in Live Production mode */}
              {(!isConfigured || isSandbox) && (
                <label className="flex items-center gap-2.5 p-2 rounded-lg bg-slate-900/60 border border-slate-700/60 cursor-pointer text-xs text-slate-300">
                  <input
                    type="checkbox"
                    checked={forceSimulator || !isConfigured}
                    disabled={!isConfigured}
                    onChange={e => setForceSimulator(e.target.checked)}
                    className="rounded bg-slate-800 text-indigo-600 focus:ring-0"
                  />
                  <span>
                    {isConfigured
                      ? 'Gunakan ToyyibPay FPX Sandbox Simulator (Mod Ujian Interaktif)'
                      : 'Mod Simulator aktif (Kunci ToyyibPay belum disambung pada persekitaran ini)'}
                  </span>
                </label>
              )}
            </div>
          </div>

          {/* Order Summary Recap */}
          <div className="p-4 rounded-xl bg-slate-800/40 border border-slate-800 text-xs space-y-2">
            <div className="flex justify-between text-slate-400">
              <span>Kuantiti Permainan:</span>
              <span className="text-white font-medium">{items.length} Game PWA</span>
            </div>
            {summary.discountAmount > 0 && (
              <div className="flex justify-between text-emerald-400 font-medium">
                <span>Diskaun ({summary.discountCode}):</span>
                <span>- RM {summary.discountAmount.toFixed(2)}</span>
              </div>
            )}
            <div className="flex justify-between text-sm font-extrabold text-white pt-2 border-t border-slate-800">
              <span>Jumlah Keseluruhan:</span>
              <span className="text-indigo-400 text-base">RM {summary.total.toFixed(2)}</span>
            </div>
          </div>

          {/* Submit Button */}
          <div className="pt-2">
            <button
              type="submit"
              disabled={loading}
              className="w-full py-3.5 rounded-xl bg-indigo-600 hover:bg-indigo-500 disabled:opacity-50 text-white text-sm font-bold shadow-lg shadow-indigo-600/30 transition flex items-center justify-center gap-2"
            >
              {loading ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" />
                  <span>Menghubungi ToyyibPay...</span>
                </>
              ) : (
                <>
                  <Lock className="w-4 h-4" />
                  <span>Bayar Sekarang (RM {summary.total.toFixed(2)})</span>
                  <ArrowRight className="w-4 h-4" />
                </>
              )}
            </button>
            <p className="text-center text-[11px] text-slate-500 mt-2 flex items-center justify-center gap-1">
              <ShieldCheck className="w-3.5 h-3.5 text-emerald-400" />
              <span>Kunci lesen PWA dijana secara automatik sejurus selepas bayaran selesai.</span>
            </p>
          </div>
        </form>
      </div>
    </div>
  );
};
