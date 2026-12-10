import React, { useState, useEffect } from 'react';
import { Lock, Eye, EyeOff, ArrowLeft, ShieldCheck, AlertCircle, Loader2, KeyRound } from 'lucide-react';

interface AdminStatusResponse {
  configured: boolean;
  setupRequired: boolean;
  authSource: 'env' | 'stored' | 'unclaimed';
}

interface AdminLoginViewProps {
  onAuthenticated: () => void;
  onBackToStore: () => void;
  sessionExpiredMessage?: string | null;
}

export const AdminLoginView: React.FC<AdminLoginViewProps> = ({
  onAuthenticated,
  onBackToStore,
  sessionExpiredMessage
}) => {
  const [statusLoading, setStatusLoading] = useState(true);
  const [setupRequired, setSetupRequired] = useState(false);
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(sessionExpiredMessage || null);

  const loadAdminStatus = async () => {
    setStatusLoading(true);
    setErrorMsg(sessionExpiredMessage || null);
    try {
      const res = await fetch('/api/admin/status', { credentials: 'include' });
      if (!res.ok) {
        throw new Error('Gagal menyemak status admin.');
      }
      const data = (await res.json()) as AdminStatusResponse;
      setSetupRequired(Boolean(data.setupRequired));
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Ralat sambungan ke pelayan.');
    } finally {
      setStatusLoading(false);
    }
  };

  useEffect(() => {
    loadAdminStatus();
  }, []);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);

    if (setupRequired) {
      if (password.length < 8) {
        setErrorMsg('Kata laluan admin mestilah sekurang-kurangnya 8 aksara.');
        return;
      }
      if (password !== confirmPassword) {
        setErrorMsg('Pengesahan kata laluan tidak sepadan.');
        return;
      }
    } else if (!password) {
      setErrorMsg('Sila masukkan kata laluan admin.');
      return;
    }

    setSubmitting(true);
    try {
      const endpoint = setupRequired ? '/api/admin/setup' : '/api/admin/login';
      const payload = setupRequired ? { password, confirmPassword } : { password };

      const res = await fetch(endpoint, {
        method: 'POST',
        credentials: 'include',
        headers: {
          'Content-Type': 'application/json',
          'X-Requested-With': 'XMLHttpRequest'
        },
        body: JSON.stringify(payload)
      });

      const data = await res.json();

      if (!res.ok || !data.success) {
        if (data.setupRequired) {
          setSetupRequired(true);
        }
        throw new Error(data.error || 'Pengesahan admin gagal.');
      }

      setPassword('');
      setConfirmPassword('');
      onAuthenticated();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Ralat semasa pengesahan.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-12 md:py-20">
      <div className="max-w-md mx-auto">
        <button
          type="button"
          onClick={onBackToStore}
          className="mb-6 inline-flex items-center gap-2 text-xs font-semibold text-slate-400 hover:text-white transition whitespace-nowrap shrink-0"
        >
          <ArrowLeft className="w-4 h-4" />
          Kembali ke Kedai Pelanggan
        </button>

        <div className="bg-slate-900 border border-slate-800 rounded-2xl p-6 sm:p-8 space-y-6">
          {/* Header */}
          <div className="space-y-2">
            <div className="w-11 h-11 rounded-xl bg-indigo-500/15 border border-indigo-500/30 text-indigo-400 flex items-center justify-center">
              {setupRequired ? <KeyRound className="w-5 h-5" /> : <Lock className="w-5 h-5" />}
            </div>
            <h1 className="text-xl font-bold text-white tracking-tight">
              {setupRequired ? 'Tetapan Awal Akaun Admin' : 'Log Masuk Pentadbir'}
            </h1>
            <p className="text-xs text-slate-400 leading-relaxed">
              {setupRequired
                ? 'Daftar kata laluan pentadbir sekali sahaja untuk mengunci tetapan ToyyibPay, rekod jualan, dan panduan sistem.'
                : 'Masukkan kata laluan pentadbir untuk mengurus pesanan pelanggan dan tetapan laman.'}
            </p>
          </div>

          {statusLoading ? (
            <div className="py-8 flex flex-col items-center justify-center gap-3 text-slate-400 text-xs">
              <Loader2 className="w-5 h-5 animate-spin text-indigo-400" />
              <span>Menyemak status akses pentadbir...</span>
            </div>
          ) : (
            <form onSubmit={handleSubmit} className="space-y-4">
              {errorMsg && (
                <div
                  role="alert"
                  className="p-3 rounded-xl bg-rose-500/10 border border-rose-500/30 text-rose-300 text-xs flex items-start gap-2"
                >
                  <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                  <span>{errorMsg}</span>
                </div>
              )}

              <div>
                <label htmlFor="admin-password" className="block text-xs font-semibold text-slate-300 mb-1.5">
                  {setupRequired ? 'Kata Laluan Admin Baharu (min. 8 aksara)' : 'Kata Laluan Admin'}
                </label>
                <div className="relative">
                  <input
                    id="admin-password"
                    type={showPassword ? 'text' : 'password'}
                    autoComplete={setupRequired ? 'new-password' : 'current-password'}
                    required
                    value={password}
                    onChange={e => setPassword(e.target.value)}
                    placeholder="Masukkan kata laluan pentadbir"
                    className="w-full pl-3.5 pr-10 py-2.5 rounded-xl bg-slate-950 border border-slate-700 text-sm text-white placeholder-slate-500 focus:outline-none focus:border-indigo-500"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword(prev => !prev)}
                    aria-label={showPassword ? 'Sembunyikan kata laluan' : 'Tunjukkan kata laluan'}
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 text-slate-400 hover:text-white rounded"
                  >
                    {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
              </div>

              {setupRequired && (
                <div>
                  <label htmlFor="admin-password-confirm" className="block text-xs font-semibold text-slate-300 mb-1.5">
                    Sahkan Kata Laluan Admin
                  </label>
                  <input
                    id="admin-password-confirm"
                    type={showPassword ? 'text' : 'password'}
                    autoComplete="new-password"
                    required
                    value={confirmPassword}
                    onChange={e => setConfirmPassword(e.target.value)}
                    placeholder="Ulang kata laluan pentadbir"
                    className="w-full px-3.5 py-2.5 rounded-xl bg-slate-950 border border-slate-700 text-sm text-white placeholder-slate-500 focus:outline-none focus:border-indigo-500"
                  />
                </div>
              )}

              <button
                type="submit"
                disabled={submitting}
                className="w-full py-3 rounded-xl bg-indigo-600 hover:bg-indigo-500 disabled:opacity-50 text-white text-sm font-bold transition flex items-center justify-center gap-2 whitespace-nowrap shrink-0"
              >
                {submitting ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" />
                    <span>Mengesahkan...</span>
                  </>
                ) : (
                  <>
                    <ShieldCheck className="w-4 h-4" />
                    <span>{setupRequired ? 'Aktifkan Akses Admin' : 'Log Masuk Admin'}</span>
                  </>
                )}
              </button>

              {setupRequired && (
                <p className="text-[11px] text-slate-500 leading-relaxed pt-1">
                  Petua: Anda juga boleh menetapkan pemboleh ubah <code className="text-slate-300">ADMIN_PASSWORD</code> di tetapan rahsia Cloudflare Workers untuk mengawal kata laluan terus dari papan pemuka hos anda.
                </p>
              )}
            </form>
          )}
        </div>
      </div>
    </div>
  );
};
