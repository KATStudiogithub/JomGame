import React, { useState } from 'react';
import { X, CheckCircle, AlertTriangle, ArrowRight, Building2, Loader2, Sparkles, Terminal } from 'lucide-react';
import confetti from 'canvas-confetti';

interface ToyyibPaySimulatorModalProps {
  orderId: string;
  billCode: string;
  totalAmount?: number;
  onClose: () => void;
  onPaymentCompleted: (orderId: string) => void;
}

const MALAYSIAN_BANKS = [
  { id: 'MBB0227', name: 'Maybank2u', color: '#ffc800' },
  { id: 'BCBB0235', name: 'CIMB Clicks', color: '#ed1c24' },
  { id: 'BIMB0340', name: 'Bank Islam', color: '#b91c1c' },
  { id: 'RHB0218', name: 'RHB Now', color: '#0067b1' },
  { id: 'PBB0233', name: 'Public Bank', color: '#d9251d' },
  { id: 'HLB0224', name: 'Hong Leong Connect', color: '#003366' },
  { id: 'AMBB0209', name: 'AmBank', color: '#e31b23' },
  { id: 'TNG', name: "Touch 'n Go eWallet / DuitNow", color: '#015cae' }
];

export const ToyyibPaySimulatorModal: React.FC<ToyyibPaySimulatorModalProps> = ({
  orderId,
  billCode,
  totalAmount,
  onClose,
  onPaymentCompleted
}) => {
  const [selectedBank, setSelectedBank] = useState('MBB0227');
  const [loading, setLoading] = useState(false);
  const [resultMsg, setResultMsg] = useState<{ type: 'success' | 'fail'; text: string } | null>(null);

  const handleSimulatePayment = async (status: '1' | '3') => {
    setLoading(true);
    setResultMsg(null);

    const bankObj = MALAYSIAN_BANKS.find(b => b.id === selectedBank);
    const bankName = bankObj ? bankObj.name : 'Maybank2u';

    try {
      const response = await fetch('/api/toyyibpay/simulate-callback', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          orderId,
          status,
          bank: bankName,
          billCode
        })
      });

      const data = await response.json();

      if (!response.ok || !data.success) {
        throw new Error(data.error || 'Simulasi callback gagal');
      }

      if (status === '1') {
        // Trigger celebratory confetti
        try {
          confetti({
            particleCount: 80,
            spread: 70,
            origin: { y: 0.6 }
          });
        } catch {
          // ignore if confetti fails
        }

        setResultMsg({
          type: 'success',
          text: `Bayaran RM ${(totalAmount || 15).toFixed(2)} melalui FPX (${bankName}) telah disahkan oleh Webhook ToyyibPay!`
        });

        setTimeout(() => {
          onPaymentCompleted(orderId);
        }, 1200);
      } else {
        setResultMsg({
          type: 'fail',
          text: `Simulasi bayaran dibatalkan / gagal (Status Code: 3). Webhook merekodkan kegagalan.`
        });
      }
    } catch (err) {
      setResultMsg({
        type: 'fail',
        text: err instanceof Error ? err.message : 'Ralat semasa memproses callback simulasi'
      });
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/85 backdrop-blur-md animate-in fade-in">
      <div className="bg-slate-900 border border-slate-700 rounded-2xl w-full max-w-lg overflow-hidden shadow-2xl flex flex-col">
        {/* Mock ToyyibPay Portal Header */}
        <div className="bg-gradient-to-r from-amber-600 via-yellow-600 to-amber-700 p-4 text-white flex items-center justify-between shadow-md">
          <div className="flex items-center space-x-2.5">
            <div className="w-8 h-8 rounded-lg bg-black/25 flex items-center justify-center font-black text-white text-base">
              tp
            </div>
            <div>
              <span className="font-extrabold text-lg tracking-wide text-white drop-shadow">
                toyyib<span className="text-amber-200">Pay</span>
              </span>
              <span className="ml-2 text-[10px] font-bold uppercase tracking-wider bg-black/20 px-2 py-0.5 rounded">
                FPX Sandbox Gateway
              </span>
            </div>
          </div>

          <button
            onClick={onClose}
            aria-label="Tutup Simulator"
            className="p-1.5 rounded-lg text-white/80 hover:text-white hover:bg-black/20 transition"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Bill Metadata */}
        <div className="p-5 bg-slate-950/60 border-b border-slate-800 text-xs space-y-1.5">
          <div className="flex justify-between text-slate-400">
            <span>Pedagang (Merchant):</span>
            <strong className="text-white">JomGame PWA Storefront</strong>
          </div>
          <div className="flex justify-between text-slate-400">
            <span>No. Rujukan Pesanan:</span>
            <code className="text-indigo-300 font-mono">{orderId}</code>
          </div>
          <div className="flex justify-between text-slate-400">
            <span>Kod Bil (BillCode):</span>
            <code className="text-amber-300 font-mono">{billCode}</code>
          </div>
          {totalAmount !== undefined && (
            <div className="flex justify-between text-slate-300 pt-1 text-sm font-bold border-t border-slate-800">
              <span>Jumlah Perlu Dibayar:</span>
              <span className="text-amber-400 font-mono text-base">RM {totalAmount.toFixed(2)}</span>
            </div>
          )}
        </div>

        {/* Bank Selection */}
        <div className="p-5 space-y-4">
          <label className="block text-xs font-bold uppercase tracking-wider text-slate-300 flex items-center gap-1.5">
            <Building2 className="w-4 h-4 text-amber-400" />
            <span>Pilih Bank Tempatan (FPX Simulator)</span>
          </label>

          <div className="grid grid-cols-2 gap-2">
            {MALAYSIAN_BANKS.map(bank => {
              const isSelected = selectedBank === bank.id;
              return (
                <button
                  key={bank.id}
                  type="button"
                  onClick={() => setSelectedBank(bank.id)}
                  className={`p-3 rounded-xl border text-left flex items-center gap-2.5 transition ${
                    isSelected
                      ? 'bg-amber-500/10 border-amber-500/50 text-white shadow-sm'
                      : 'bg-slate-800/60 border-slate-800 text-slate-300 hover:border-slate-700'
                  }`}
                >
                  <span
                    className="w-2.5 h-2.5 rounded-full shrink-0"
                    style={{ backgroundColor: bank.color }}
                  />
                  <span className="text-xs font-semibold truncate">{bank.name}</span>
                </button>
              );
            })}
          </div>

          {resultMsg && (
            <div
              className={`p-3 rounded-xl text-xs flex items-center gap-2 ${
                resultMsg.type === 'success'
                  ? 'bg-emerald-500/15 border border-emerald-500/30 text-emerald-300'
                  : 'bg-rose-500/15 border border-rose-500/30 text-rose-300'
              }`}
            >
              {resultMsg.type === 'success' ? (
                <CheckCircle className="w-4 h-4 text-emerald-400 shrink-0" />
              ) : (
                <AlertTriangle className="w-4 h-4 text-rose-400 shrink-0" />
              )}
              <span>{resultMsg.text}</span>
            </div>
          )}

          {/* Action Simulation Buttons */}
          <div className="pt-2 space-y-2">
            <button
              onClick={() => handleSimulatePayment('1')}
              disabled={loading}
              className="w-full py-3 rounded-xl bg-gradient-to-r from-emerald-600 to-teal-600 hover:from-emerald-500 hover:to-teal-500 text-white font-bold text-xs sm:text-sm shadow-lg shadow-emerald-600/20 transition flex items-center justify-center gap-2 disabled:opacity-50"
            >
              {loading ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <>
                  <CheckCircle className="w-4 h-4" />
                  <span>Sahkan Bayaran FPX (Simulate Success)</span>
                  <ArrowRight className="w-4 h-4" />
                </>
              )}
            </button>

            <button
              onClick={() => handleSimulatePayment('3')}
              disabled={loading}
              className="w-full py-2.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300 text-xs font-semibold border border-slate-700 transition"
            >
              Uji Bayaran Ditolak / Gagal (Simulate Decline)
            </button>
          </div>
        </div>

        {/* Developer Info Box */}
        <div className="px-5 py-3 bg-slate-950 border-t border-slate-800 text-[11px] text-slate-400 flex items-center justify-between">
          <span className="flex items-center gap-1.5 font-mono">
            <Terminal className="w-3.5 h-3.5 text-indigo-400" />
            Endpoint: /api/toyyibpay/callback
          </span>
          <span className="text-amber-400 font-bold">Status: 200 OK</span>
        </div>
      </div>
    </div>
  );
};
