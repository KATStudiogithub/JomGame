import React, { useState, useEffect, useCallback } from 'react';
import {
  Shield,
  LogOut,
  RefreshCw,
  ArrowLeft,
  Search,
  Copy,
  Check,
  CheckCircle2,
  Clock,
  AlertCircle,
  Settings,
  Package,
  Cloud,
  Loader2,
  Gamepad2,
  Mail,
  Send,
  Timer,
  Eye,
  X,
  Link2
} from 'lucide-react';
import { Order, OrderEmailLog, OrderStatus, StoreAccessSettings } from '../types';
import { CloudRunGuideModal } from './CloudRunGuideModal';
import { AdminCatalogTab } from './AdminCatalogTab';
import {
  formatAccessDurationLabel,
  formatMalaysiaDateTime,
  isOrderAccessExpired
} from '../utils/accessControl';

interface AdminDashboardData {
  config: {
    isSandbox: boolean;
    isConfigured: boolean;
    appUrl: string;
    baseUrl: string;
    hasSecretKey: boolean;
    hasCategoryCode: boolean;
    platform: string;
    kvBound: boolean;
    authSource: 'env' | 'stored' | 'unclaimed';
    emailConfigured: boolean;
    emailProvider: 'resend' | 'webhook' | 'unconfigured';
    emailFrom: string;
  };
  accessSettings: StoreAccessSettings;
  summary: {
    totalOrders: number;
    paidOrders: number;
    pendingOrders: number;
    failedOrders: number;
    totalRevenue: number;
  };
  orders: Order[];
}

interface AdminDashboardViewProps {
  onLogout: () => void;
  onUnauthorized: () => void;
  onBackToStore: () => void;
  onCatalogUpdated: () => void;
}

const EXPIRY_PRESETS = [
  { label: '15 Minit', minutes: 15 },
  { label: '1 Jam', minutes: 60 },
  { label: '24 Jam', minutes: 1440 },
  { label: '3 Hari', minutes: 4320 },
  { label: '7 Hari', minutes: 10080 },
  { label: '30 Hari', minutes: 43200 }
];

function splitMinutesToUnit(totalMinutes: number): { value: number; unit: 'minutes' | 'hours' | 'days' } {
  if (totalMinutes >= 1440 && totalMinutes % 1440 === 0) {
    return { value: totalMinutes / 1440, unit: 'days' };
  }
  if (totalMinutes >= 60 && totalMinutes % 60 === 0) {
    return { value: totalMinutes / 60, unit: 'hours' };
  }
  return { value: totalMinutes, unit: 'minutes' };
}

export const AdminDashboardView: React.FC<AdminDashboardViewProps> = ({
  onLogout,
  onUnauthorized,
  onBackToStore,
  onCatalogUpdated
}) => {
  const [data, setData] = useState<AdminDashboardData | null>(null);
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [actionNotice, setActionNotice] = useState<{ type: 'success' | 'error'; text: string } | null>(null);
  const [activeSection, setActiveSection] = useState<'orders' | 'catalog' | 'settings' | 'guide'>('orders');
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<'ALL' | OrderStatus>('ALL');
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [updatingOrderId, setUpdatingOrderId] = useState<string | null>(null);

  // Access duration policy state
  const [durationValue, setDurationValue] = useState<number>(24);
  const [durationUnit, setDurationUnit] = useState<'minutes' | 'hours' | 'days'>('hours');
  const [savingDuration, setSavingDuration] = useState(false);

  // Email preview & resend state
  const [resendingOrderId, setResendingOrderId] = useState<string | null>(null);
  const [previewEmailLog, setPreviewEmailLog] = useState<OrderEmailLog | null>(null);
  const [loadingEmailPreview, setLoadingEmailPreview] = useState(false);

  // Change password state (only used when authSource === 'stored')
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmNewPassword, setConfirmNewPassword] = useState('');
  const [pwSaving, setPwSaving] = useState(false);
  const [pwMessage, setPwMessage] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  const syncDurationInputs = (minutes: number) => {
    const split = splitMinutesToUnit(minutes);
    setDurationValue(split.value);
    setDurationUnit(split.unit);
  };

  const fetchDashboard = useCallback(async () => {
    setLoading(true);
    setErrorMsg(null);
    try {
      const res = await fetch('/api/admin/dashboard', {
        credentials: 'include'
      });

      if (res.status === 401 || res.status === 403) {
        onUnauthorized();
        return;
      }

      if (!res.ok) {
        const body = await res.json().catch(() => ({}));
        throw new Error(body.error || 'Gagal memuatkan data papan pemuka admin.');
      }

      const payload = (await res.json()) as AdminDashboardData;
      setData(payload);
      if (payload.accessSettings?.accessDurationMinutes) {
        syncDurationInputs(payload.accessSettings.accessDurationMinutes);
      }
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Ralat memuatkan papan pemuka.');
    } finally {
      setLoading(false);
    }
  }, [onUnauthorized]);

  useEffect(() => {
    fetchDashboard();
  }, [fetchDashboard]);

  const handleCopy = (value: string, id: string) => {
    navigator.clipboard.writeText(value);
    setCopiedId(id);
    setTimeout(() => setCopiedId(null), 2000);
  };

  const computeTotalMinutes = (val: number, unit: 'minutes' | 'hours' | 'days'): number => {
    const numeric = Math.max(1, Math.round(Number(val) || 0));
    if (unit === 'days') return numeric * 1440;
    if (unit === 'hours') return numeric * 60;
    return numeric;
  };

  const handleSaveAccessDuration = async (customMinutes?: number) => {
    const totalMinutes = customMinutes ?? computeTotalMinutes(durationValue, durationUnit);
    if (totalMinutes < 1 || totalMinutes > 525600) {
      setActionNotice({
        type: 'error',
        text: 'Tempoh akses mestilah antara 1 minit hingga 365 hari.'
      });
      return;
    }

    setSavingDuration(true);
    setActionNotice(null);
    try {
      const res = await fetch('/api/admin/access-settings', {
        method: 'PUT',
        credentials: 'include',
        headers: {
          'Content-Type': 'application/json',
          'X-Requested-With': 'XMLHttpRequest'
        },
        body: JSON.stringify({ accessDurationMinutes: totalMinutes })
      });

      if (res.status === 401 || res.status === 403) {
        onUnauthorized();
        return;
      }

      const body = await res.json();
      if (!res.ok || !body.success) {
        throw new Error(body.error || 'Gagal menyimpan tempoh akses pautan.');
      }

      syncDurationInputs(body.accessSettings.accessDurationMinutes);
      setData(prev => (prev ? { ...prev, accessSettings: body.accessSettings } : prev));
      setActionNotice({
        type: 'success',
        text: `Tempoh akses pautan khas berjaya ditetapkan kepada ${formatAccessDurationLabel(body.accessSettings.accessDurationMinutes)}.`
      });
    } catch (err) {
      setActionNotice({
        type: 'error',
        text: err instanceof Error ? err.message : 'Gagal mengemas kini tempoh akses.'
      });
    } finally {
      setSavingDuration(false);
    }
  };

  const handleAdminSimulateOrder = async (orderId: string, status: '1' | '3') => {
    setUpdatingOrderId(orderId);
    setActionNotice(null);
    try {
      const res = await fetch('/api/toyyibpay/simulate-callback', {
        method: 'POST',
        credentials: 'include',
        headers: {
          'Content-Type': 'application/json',
          'X-Requested-With': 'XMLHttpRequest'
        },
        body: JSON.stringify({
          orderId,
          status,
          bank: 'Pengesahan Admin'
        })
      });

      if (res.status === 401 || res.status === 403) {
        onUnauthorized();
        return;
      }

      if (!res.ok) {
        const body = await res.json().catch(() => ({}));
        throw new Error(body.error || 'Gagal mengemas kini status pesanan.');
      }

      await fetchDashboard();
      if (status === '1') {
        setActionNotice({
          type: 'success',
          text: `Pesanan ${orderId} disahkan dibayar dan pautan akses khas telah dijana.`
        });
      }
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Gagal mengemas kini pesanan.');
    } finally {
      setUpdatingOrderId(null);
    }
  };

  const handleOpenEmailPreview = async (orderId: string) => {
    setLoadingEmailPreview(true);
    setActionNotice(null);
    try {
      const res = await fetch(`/api/admin/orders/${encodeURIComponent(orderId)}/email`, {
        credentials: 'include'
      });

      if (res.status === 401 || res.status === 403) {
        onUnauthorized();
        return;
      }

      const body = await res.json();
      if (!res.ok || !body.emailLog) {
        throw new Error(body.error || 'Rekod emel belum dijana. Klik "Hantar Semula" untuk menjananya.');
      }

      setPreviewEmailLog(body.emailLog as OrderEmailLog);
    } catch (err) {
      setActionNotice({
        type: 'error',
        text: err instanceof Error ? err.message : 'Gagal memuatkan pratonton emel.'
      });
    } finally {
      setLoadingEmailPreview(false);
    }
  };

  const handleResendEmail = async (orderId: string, resetExpiry = false) => {
    setResendingOrderId(orderId);
    setActionNotice(null);
    try {
      const res = await fetch(`/api/admin/orders/${encodeURIComponent(orderId)}/resend-email`, {
        method: 'POST',
        credentials: 'include',
        headers: {
          'Content-Type': 'application/json',
          'X-Requested-With': 'XMLHttpRequest'
        },
        body: JSON.stringify({ resetExpiry })
      });

      if (res.status === 401 || res.status === 403) {
        onUnauthorized();
        return;
      }

      const body = await res.json();
      if (!res.ok || !body.success) {
        throw new Error(body.error || 'Gagal menghantar emel pautan khas.');
      }

      await fetchDashboard();
      if (body.emailLog) {
        setPreviewEmailLog(body.emailLog as OrderEmailLog);
      }

      const logStatus = body.emailLog?.status;
      setActionNotice({
        type: logStatus === 'FAILED' ? 'error' : 'success',
        text:
          logStatus === 'SENT'
            ? `Pautan akses khas berjaya dihantar ke emel pelanggan (${body.order?.customerEmail}).`
            : logStatus === 'FAILED'
            ? `Gagal menghantar emel: ${body.emailLog?.errorMessage || 'Ralat pelayan emel.'}`
            : 'Pautan khas & templat emel telah dijana. Tetapkan RESEND_API_KEY di Secrets Cloudflare untuk penghantaran emel automatik.'
      });
    } catch (err) {
      setActionNotice({
        type: 'error',
        text: err instanceof Error ? err.message : 'Gagal menghantar emel.'
      });
    } finally {
      setResendingOrderId(null);
    }
  };

  const handleChangePassword = async (e: React.FormEvent) => {
    e.preventDefault();
    setPwMessage(null);

    if (newPassword.length < 8) {
      setPwMessage({ type: 'error', text: 'Kata laluan baharu mestilah sekurang-kurangnya 8 aksara.' });
      return;
    }
    if (newPassword !== confirmNewPassword) {
      setPwMessage({ type: 'error', text: 'Pengesahan kata laluan baharu tidak sepadan.' });
      return;
    }

    setPwSaving(true);
    try {
      const res = await fetch('/api/admin/change-password', {
        method: 'POST',
        credentials: 'include',
        headers: {
          'Content-Type': 'application/json',
          'X-Requested-With': 'XMLHttpRequest'
        },
        body: JSON.stringify({
          currentPassword,
          newPassword,
          confirmPassword: confirmNewPassword
        })
      });

      if (res.status === 401) {
        const body = await res.json().catch(() => ({}));
        throw new Error(body.error || 'Kata laluan semasa tidak tepat.');
      }

      const body = await res.json();
      if (!res.ok || !body.success) {
        throw new Error(body.error || 'Gagal menukar kata laluan admin.');
      }

      setCurrentPassword('');
      setNewPassword('');
      setConfirmNewPassword('');
      setPwMessage({ type: 'success', text: body.message || 'Kata laluan admin berjaya dikemaskini.' });
    } catch (err) {
      setPwMessage({
        type: 'error',
        text: err instanceof Error ? err.message : 'Ralat menukar kata laluan.'
      });
    } finally {
      setPwSaving(false);
    }
  };

  const orders = data?.orders || [];
  const filteredOrders = orders.filter(order => {
    const matchesStatus = statusFilter === 'ALL' || order.status === statusFilter;
    const q = searchQuery.trim().toLowerCase();
    const matchesQuery =
      !q ||
      order.orderId.toLowerCase().includes(q) ||
      order.customerName.toLowerCase().includes(q) ||
      order.customerEmail.toLowerCase().includes(q) ||
      (order.billCode && order.billCode.toLowerCase().includes(q));
    return matchesStatus && matchesQuery;
  });

  const callbackUrl = data ? `${data.config.appUrl}/api/toyyibpay/callback` : '';
  const activeDurationLabel = data?.accessSettings
    ? formatAccessDurationLabel(data.accessSettings.accessDurationMinutes)
    : '24 jam';

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 sm:py-10 space-y-8">
      {/* Top Admin Header */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 border-b border-slate-800 pb-6">
        <div className="space-y-1">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-emerald-500/15 border border-emerald-500/30 text-emerald-400 flex items-center justify-center">
              <Shield className="w-5 h-5" />
            </div>
            <h1 className="text-2xl font-bold text-white tracking-tight">Panel Pentadbir JomGame</h1>
          </div>
          <p className="text-xs text-slate-400">
            Urus rekod pesanan pelanggan, pautan akses sementara ke emel, katalog permainan, serta tetapan laman.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={onBackToStore}
            className="px-3.5 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 text-slate-300 hover:text-white border border-slate-700 text-xs font-semibold transition flex items-center gap-1.5 whitespace-nowrap shrink-0"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            Lihat Kedai
          </button>

          <button
            type="button"
            onClick={fetchDashboard}
            disabled={loading}
            className="px-3.5 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 text-slate-200 border border-slate-700 text-xs font-semibold transition flex items-center gap-1.5 whitespace-nowrap shrink-0"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
            Segar Semula
          </button>

          <button
            type="button"
            onClick={onLogout}
            className="px-3.5 py-2 rounded-xl bg-rose-600/20 hover:bg-rose-600/30 text-rose-300 border border-rose-500/30 text-xs font-semibold transition flex items-center gap-1.5 whitespace-nowrap shrink-0"
          >
            <LogOut className="w-3.5 h-3.5" />
            Log Keluar
          </button>
        </div>
      </div>

      {/* Section Tabs */}
      <div className="flex flex-wrap items-center gap-1.5 p-1 bg-slate-900 border border-slate-800 rounded-xl w-fit">
        <button
          type="button"
          onClick={() => setActiveSection('orders')}
          className={`px-3.5 py-2 rounded-lg text-xs font-semibold transition flex items-center gap-1.5 whitespace-nowrap shrink-0 ${
            activeSection === 'orders'
              ? 'bg-indigo-600 text-white'
              : 'text-slate-400 hover:text-white'
          }`}
        >
          <Package className="w-3.5 h-3.5" />
          Pesanan &amp; Jualan
        </button>

        <button
          type="button"
          onClick={() => setActiveSection('catalog')}
          className={`px-3.5 py-2 rounded-lg text-xs font-semibold transition flex items-center gap-1.5 whitespace-nowrap shrink-0 ${
            activeSection === 'catalog'
              ? 'bg-indigo-600 text-white'
              : 'text-slate-400 hover:text-white'
          }`}
        >
          <Gamepad2 className="w-3.5 h-3.5" />
          Urus Katalog Game
        </button>

        <button
          type="button"
          onClick={() => setActiveSection('settings')}
          className={`px-3.5 py-2 rounded-lg text-xs font-semibold transition flex items-center gap-1.5 whitespace-nowrap shrink-0 ${
            activeSection === 'settings'
              ? 'bg-indigo-600 text-white'
              : 'text-slate-400 hover:text-white'
          }`}
        >
          <Settings className="w-3.5 h-3.5" />
          Tetapan &amp; Tempoh Akses
        </button>

        <button
          type="button"
          onClick={() => setActiveSection('guide')}
          className={`px-3.5 py-2 rounded-lg text-xs font-semibold transition flex items-center gap-1.5 whitespace-nowrap shrink-0 ${
            activeSection === 'guide'
              ? 'bg-indigo-600 text-white'
              : 'text-slate-400 hover:text-white'
          }`}
        >
          <Cloud className="w-3.5 h-3.5" />
          Panduan Deploy &amp; Webhook
        </button>
      </div>

      {errorMsg && (
        <div role="alert" className="p-4 rounded-xl bg-rose-500/10 border border-rose-500/30 text-rose-300 text-xs flex items-center gap-2">
          <AlertCircle className="w-4 h-4 shrink-0" />
          <span>{errorMsg}</span>
        </div>
      )}

      {actionNotice && (
        <div
          role="alert"
          className={`p-4 rounded-xl border text-xs flex items-center justify-between gap-2 ${
            actionNotice.type === 'success'
              ? 'bg-emerald-500/10 border-emerald-500/30 text-emerald-300'
              : 'bg-rose-500/10 border-rose-500/30 text-rose-300'
          }`}
        >
          <div className="flex items-center gap-2">
            {actionNotice.type === 'success' ? (
              <CheckCircle2 className="w-4 h-4 shrink-0" />
            ) : (
              <AlertCircle className="w-4 h-4 shrink-0" />
            )}
            <span>{actionNotice.text}</span>
          </div>
          <button
            type="button"
            onClick={() => setActionNotice(null)}
            className="text-slate-400 hover:text-white p-1"
            aria-label="Tutup makluman"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {loading && !data ? (
        <div className="py-16 flex flex-col items-center justify-center gap-3 bg-slate-900/50 border border-slate-800 rounded-2xl text-slate-400 text-xs">
          <Loader2 className="w-6 h-6 animate-spin text-indigo-400" />
          <span>Memuatkan rekod pentadbir...</span>
        </div>
      ) : (
        <>
          {/* Section 1: Orders & Revenue */}
          {activeSection === 'orders' && data && (
            <div className="space-y-6">
              {/* Policy Summary Strip */}
              <div className="p-4 rounded-2xl bg-slate-900 border border-slate-800 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="flex items-center gap-3 text-xs">
                  <div className="w-9 h-9 rounded-xl bg-indigo-500/15 border border-indigo-500/30 text-indigo-400 flex items-center justify-center shrink-0">
                    <Timer className="w-4 h-4" />
                  </div>
                  <div>
                    <p className="font-semibold text-white">
                      Tempoh Sah Pautan Khas Pembeli: <span className="text-indigo-400">{activeDurationLabel}</span>
                    </p>
                    <p className="text-[11px] text-slate-400 mt-0.5">
                      {data.config.emailConfigured
                        ? `Penghantaran emel automatik aktif (${data.config.emailProvider === 'resend' ? 'Resend' : 'Webhook'}).`
                        : 'Templat emel & pautan khas dijana automatik. Tetapkan RESEND_API_KEY di Tetapan untuk penghantaran terus ke inbox.'}
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setActiveSection('settings')}
                  className="px-3.5 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 border border-slate-700 text-xs font-semibold transition whitespace-nowrap shrink-0"
                >
                  Ubah Tempoh &amp; Emel
                </button>
              </div>

              {/* 4 KPI Strip */}
              <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
                <div className="p-4 rounded-xl bg-slate-900 border border-slate-800">
                  <p className="text-xs text-slate-400">Jumlah Jualan Sah</p>
                  <p className="text-2xl font-bold text-emerald-400 mt-1 tabular-nums font-mono">
                    RM {data.summary.totalRevenue.toFixed(2)}
                  </p>
                </div>
                <div className="p-4 rounded-xl bg-slate-900 border border-slate-800">
                  <p className="text-xs text-slate-400">Pesanan Berjaya</p>
                  <p className="text-2xl font-bold text-white mt-1 tabular-nums font-mono">
                    {data.summary.paidOrders}
                  </p>
                </div>
                <div className="p-4 rounded-xl bg-slate-900 border border-slate-800">
                  <p className="text-xs text-slate-400">Menunggu Bayaran</p>
                  <p className="text-2xl font-bold text-amber-400 mt-1 tabular-nums font-mono">
                    {data.summary.pendingOrders}
                  </p>
                </div>
                <div className="p-4 rounded-xl bg-slate-900 border border-slate-800">
                  <p className="text-xs text-slate-400">Jumlah Semua Pesanan</p>
                  <p className="text-2xl font-bold text-slate-200 mt-1 tabular-nums font-mono">
                    {data.summary.totalOrders}
                  </p>
                </div>
              </div>

              {/* Filter Bar */}
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="flex flex-wrap items-center gap-1.5">
                  {(['ALL', 'PAID', 'PENDING', 'FAILED'] as const).map(status => (
                    <button
                      key={status}
                      type="button"
                      onClick={() => setStatusFilter(status)}
                      className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition whitespace-nowrap shrink-0 ${
                        statusFilter === status
                          ? 'bg-slate-100 text-slate-900'
                          : 'bg-slate-900 border border-slate-800 text-slate-400 hover:text-white'
                      }`}
                    >
                      {status === 'ALL'
                        ? 'Semua'
                        : status === 'PAID'
                        ? 'Dibayar'
                        : status === 'PENDING'
                        ? 'Menunggu'
                        : 'Gagal'}
                    </button>
                  ))}
                </div>

                <div className="relative w-full sm:w-80">
                  <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    value={searchQuery}
                    onChange={e => setSearchQuery(e.target.value)}
                    placeholder="Cari nama, emel, Order ID atau BillCode..."
                    className="w-full pl-9 pr-3 py-2 text-xs rounded-xl bg-slate-900 border border-slate-700 text-white placeholder-slate-500 focus:outline-none focus:border-indigo-500"
                  />
                </div>
              </div>

              {/* Orders Table */}
              {filteredOrders.length === 0 ? (
                <div className="py-12 text-center bg-slate-900 border border-slate-800 rounded-2xl p-6 text-xs text-slate-400">
                  Tiada pesanan yang sepadan dengan penapis carian semasa.
                </div>
              ) : (
                <div className="bg-slate-900 border border-slate-800 rounded-2xl overflow-hidden">
                  <div className="overflow-x-auto">
                    <table className="w-full text-left border-collapse text-xs">
                      <thead>
                        <tr className="border-b border-slate-800 bg-slate-950/60 text-slate-400">
                          <th className="py-3 px-4 font-semibold">Pesanan &amp; Bil</th>
                          <th className="py-3 px-4 font-semibold">Pelanggan</th>
                          <th className="py-3 px-4 font-semibold">Permainan &amp; Pautan Khas</th>
                          <th className="py-3 px-4 font-semibold text-right">Jumlah</th>
                          <th className="py-3 px-4 font-semibold">Status &amp; Emel</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-800">
                        {filteredOrders.map(order => {
                          const expired = isOrderAccessExpired(order);

                          return (
                            <tr key={order.orderId} className="hover:bg-slate-800/30 transition-colors">
                              <td className="py-3.5 px-4 align-top">
                                <div className="font-mono font-bold text-indigo-300">{order.orderId}</div>
                                {order.billCode && (
                                  <div className="font-mono text-[11px] text-slate-400 mt-0.5">
                                    Bil: {order.billCode}
                                  </div>
                                )}
                                <div className="text-[11px] text-slate-500 mt-0.5 tabular-nums">
                                  {new Date(order.createdAt).toLocaleDateString('ms-MY', {
                                    day: '2-digit',
                                    month: 'short',
                                    year: 'numeric'
                                  })}
                                </div>
                              </td>

                              <td className="py-3.5 px-4 align-top">
                                <div className="font-semibold text-white">{order.customerName}</div>
                                <div className="text-slate-400 mt-0.5">{order.customerEmail}</div>
                                <div className="text-slate-500 font-mono text-[11px] mt-0.5 tabular-nums">
                                  {order.customerPhone}
                                </div>
                              </td>

                              <td className="py-3.5 px-4 align-top space-y-2">
                                {order.items.map(item => {
                                  const exclusiveLink = order.accessUrls?.[item.game.id];
                                  return (
                                    <div key={item.game.id} className="text-slate-200 space-y-1">
                                      <div className="font-medium">{item.game.title}</div>
                                      {order.licenseKeys[item.game.id] && (
                                        <span className="block font-mono text-[11px] text-emerald-400">
                                          {order.licenseKeys[item.game.id]}
                                        </span>
                                      )}
                                      {order.status === 'PAID' && exclusiveLink && exclusiveLink.includes('access_token=') && (
                                        <button
                                          type="button"
                                          onClick={() => handleCopy(exclusiveLink, `link-${order.orderId}-${item.game.id}`)}
                                          className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-slate-800 hover:bg-slate-700 text-indigo-300 border border-slate-700 text-[11px] font-medium transition whitespace-nowrap shrink-0"
                                        >
                                          {copiedId === `link-${order.orderId}-${item.game.id}` ? (
                                            <Check className="w-3 h-3 text-emerald-400" />
                                          ) : (
                                            <Link2 className="w-3 h-3" />
                                          )}
                                          <span>Salin Pautan Khas</span>
                                        </button>
                                      )}
                                    </div>
                                  );
                                })}

                                {order.accessExpiresAt && (
                                  <div
                                    className={`inline-flex items-center gap-1 text-[11px] font-medium ${
                                      expired ? 'text-rose-400' : 'text-amber-300'
                                    }`}
                                  >
                                    <Timer className="w-3 h-3 shrink-0" />
                                    <span>
                                      {expired
                                        ? `Tamat tempoh (${formatMalaysiaDateTime(order.accessExpiresAt)})`
                                        : `Sah hingga ${formatMalaysiaDateTime(order.accessExpiresAt)}`}
                                    </span>
                                  </div>
                                )}
                              </td>

                              <td className="py-3.5 px-4 align-top text-right font-mono font-bold text-white tabular-nums">
                                RM {order.totalAmount.toFixed(2)}
                              </td>

                              <td className="py-3.5 px-4 align-top space-y-2">
                                {order.status === 'PAID' && (
                                  <div className="space-y-2">
                                    <span className="inline-flex items-center gap-1.5 text-emerald-400 font-semibold">
                                      <CheckCircle2 className="w-3.5 h-3.5" />
                                      Dibayar
                                    </span>

                                    {order.emailStatus && (
                                      <div className="text-[11px]">
                                        {order.emailStatus === 'SENT' && (
                                          <span className="inline-flex items-center gap-1 text-emerald-300">
                                            <Mail className="w-3 h-3" />
                                            Emel Dihantar
                                          </span>
                                        )}
                                        {order.emailStatus === 'PENDING_CONFIG' && (
                                          <span className="inline-flex items-center gap-1 text-amber-300">
                                            <Mail className="w-3 h-3" />
                                            Sedia (Belum Konfigurasi Emel)
                                          </span>
                                        )}
                                        {order.emailStatus === 'FAILED' && (
                                          <span className="inline-flex items-center gap-1 text-rose-400">
                                            <AlertCircle className="w-3 h-3" />
                                            Emel Gagal Dihantar
                                          </span>
                                        )}
                                      </div>
                                    )}

                                    <div className="flex flex-wrap items-center gap-1.5 pt-0.5">
                                      <button
                                        type="button"
                                        disabled={loadingEmailPreview}
                                        onClick={() => handleOpenEmailPreview(order.orderId)}
                                        className="px-2 py-1 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 border border-slate-700 text-[11px] font-semibold inline-flex items-center gap-1 whitespace-nowrap shrink-0"
                                      >
                                        <Eye className="w-3 h-3" />
                                        Pratonton Emel
                                      </button>

                                      <button
                                        type="button"
                                        disabled={resendingOrderId === order.orderId}
                                        onClick={() => handleResendEmail(order.orderId, expired)}
                                        className="px-2 py-1 rounded-lg bg-indigo-600/20 hover:bg-indigo-600/30 text-indigo-300 border border-indigo-500/30 text-[11px] font-semibold inline-flex items-center gap-1 whitespace-nowrap shrink-0"
                                      >
                                        {resendingOrderId === order.orderId ? (
                                          <Loader2 className="w-3 h-3 animate-spin" />
                                        ) : (
                                          <Send className="w-3 h-3" />
                                        )}
                                        {expired ? 'Segar Tempoh & Hantar' : 'Hantar ke Emel'}
                                      </button>
                                    </div>
                                  </div>
                                )}

                                {order.status === 'FAILED' && (
                                  <span className="inline-flex items-center gap-1.5 text-rose-400 font-semibold">
                                    <AlertCircle className="w-3.5 h-3.5" />
                                    Gagal
                                  </span>
                                )}

                                {order.status === 'PENDING' && (
                                  <div className="space-y-2">
                                    <span className="inline-flex items-center gap-1.5 text-amber-400 font-semibold">
                                      <Clock className="w-3.5 h-3.5" />
                                      Menunggu
                                    </span>
                                    <div className="flex items-center gap-1.5">
                                      <button
                                        type="button"
                                        disabled={updatingOrderId === order.orderId}
                                        onClick={() => handleAdminSimulateOrder(order.orderId, '1')}
                                        className="px-2.5 py-1 rounded-lg bg-emerald-600 hover:bg-emerald-500 disabled:opacity-50 text-white font-semibold text-[11px] whitespace-nowrap shrink-0"
                                      >
                                        Sahkan Bayaran
                                      </button>
                                      <button
                                        type="button"
                                        disabled={updatingOrderId === order.orderId}
                                        onClick={() => handleAdminSimulateOrder(order.orderId, '3')}
                                        className="px-2.5 py-1 rounded-lg bg-slate-800 hover:bg-slate-700 disabled:opacity-50 text-slate-300 font-semibold text-[11px] whitespace-nowrap shrink-0"
                                      >
                                        Tandakan Gagal
                                      </button>
                                    </div>
                                  </div>
                                )}

                                {order.toyyibRefNo && (
                                  <div className="font-mono text-[11px] text-slate-500">
                                    Ruj: {order.toyyibRefNo}
                                  </div>
                                )}
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                </div>
              )}
            </div>
          )}

          {/* Section 2: Catalog Management */}
          {activeSection === 'catalog' && (
            <AdminCatalogTab
              onUnauthorized={onUnauthorized}
              onCatalogUpdated={onCatalogUpdated}
            />
          )}

          {/* Section 3: System, Expiring Link Policy, Email Config & Admin Password */}
          {activeSection === 'settings' && data && (
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
              {/* Expiring Link Duration Policy Card */}
              <div className="bg-slate-900 border border-slate-800 rounded-2xl p-6 space-y-5">
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <h2 className="text-base font-bold text-white flex items-center gap-2">
                      <Timer className="w-4 h-4 text-indigo-400" />
                      Tempoh Akses Pautan Game Khas
                    </h2>
                    <p className="text-xs text-slate-400 mt-1 leading-relaxed">
                      Tentukan berapa lama pautan khas game PWA kekal aktif selepas bayaran pembeli disahkan. Apabila tamat tempoh, akses ke pautan dan game tersebut akan dikunci secara automatik.
                    </p>
                  </div>
                </div>

                <div className="p-3.5 rounded-xl bg-slate-950 border border-slate-800 flex items-center justify-between text-xs">
                  <span className="text-slate-400">Tempoh Semasa:</span>
                  <span className="font-bold text-indigo-300">{activeDurationLabel}</span>
                </div>

                <div>
                  <p className="text-xs font-semibold text-slate-300 mb-2">Pilihan Pantas</p>
                  <div className="flex flex-wrap gap-2">
                    {EXPIRY_PRESETS.map(preset => {
                      const isActive = data.accessSettings.accessDurationMinutes === preset.minutes;
                      return (
                        <button
                          key={preset.minutes}
                          type="button"
                          disabled={savingDuration}
                          onClick={() => handleSaveAccessDuration(preset.minutes)}
                          className={`px-3 py-1.5 rounded-lg text-xs font-semibold border transition whitespace-nowrap shrink-0 ${
                            isActive
                              ? 'bg-indigo-600 border-indigo-500 text-white'
                              : 'bg-slate-950 border-slate-700 text-slate-300 hover:border-slate-500 hover:text-white'
                          }`}
                        >
                          {preset.label}
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div className="pt-3 border-t border-slate-800 space-y-3">
                  <p className="text-xs font-semibold text-slate-300">Atau Tetapkan Tempoh Tersuai</p>
                  <div className="flex flex-wrap sm:flex-nowrap items-center gap-2.5">
                    <input
                      type="number"
                      min={1}
                      max={365}
                      aria-label="Nilai Tempoh Akses"
                      value={durationValue}
                      onChange={e => setDurationValue(Math.max(1, Number(e.target.value) || 1))}
                      className="w-28 px-3 py-2 rounded-xl bg-slate-950 border border-slate-700 text-xs text-white font-mono focus:outline-none focus:border-indigo-500"
                    />
                    <select
                      aria-label="Unit Tempoh Akses"
                      value={durationUnit}
                      onChange={e => setDurationUnit(e.target.value as 'minutes' | 'hours' | 'days')}
                      className="px-3 py-2 rounded-xl bg-slate-950 border border-slate-700 text-xs text-white focus:outline-none focus:border-indigo-500"
                    >
                      <option value="minutes">Minit</option>
                      <option value="hours">Jam</option>
                      <option value="days">Hari</option>
                    </select>
                    <button
                      type="button"
                      disabled={savingDuration}
                      onClick={() => handleSaveAccessDuration()}
                      className="px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-500 disabled:opacity-50 text-white text-xs font-semibold transition whitespace-nowrap shrink-0"
                    >
                      {savingDuration ? 'Menyimpan...' : 'Simpan Tempoh Akses'}
                    </button>
                  </div>
                </div>
              </div>

              {/* Email Delivery Configuration Card */}
              <div className="bg-slate-900 border border-slate-800 rounded-2xl p-6 space-y-4">
                <h2 className="text-base font-bold text-white flex items-center gap-2">
                  <Mail className="w-4 h-4 text-emerald-400" />
                  Penghantaran Emel Pautan Khas ke Pembeli
                </h2>
                <dl className="divide-y divide-slate-800 text-xs">
                  <div className="py-3 flex items-center justify-between gap-4">
                    <dt className="text-slate-400">Status Penghantaran Emel</dt>
                    <dd
                      className={`font-semibold ${
                        data.config.emailConfigured ? 'text-emerald-400' : 'text-amber-400'
                      }`}
                    >
                      {data.config.emailConfigured
                        ? `Aktif (${data.config.emailProvider === 'resend' ? 'Resend API' : 'Email Webhook'})`
                        : 'Mod Pratonton (RESEND_API_KEY belum ditetapkan)'}
                    </dd>
                  </div>
                  <div className="py-3 flex items-center justify-between gap-4">
                    <dt className="text-slate-400">Alamat Pengirim (EMAIL_FROM)</dt>
                    <dd className="font-mono text-slate-200 truncate max-w-[240px]">{data.config.emailFrom}</dd>
                  </div>
                </dl>

                <div className="p-4 rounded-xl bg-slate-950 border border-slate-800 text-xs text-slate-300 space-y-2 leading-relaxed">
                  <p className="font-semibold text-white">Cara Aktifkan Penghantaran Emel Automatik:</p>
                  <ol className="list-decimal list-inside space-y-1 text-slate-400">
                    <li>
                      Daftar akaun percuma di <strong className="text-slate-200">Resend.com</strong> dan cipta API Key.
                    </li>
                    <li>
                      Di Cloudflare Dashboard &gt; <strong className="text-slate-200">Settings &gt; Variables and Secrets</strong>, tambah:
                      <span className="block font-mono text-[11px] text-amber-300 mt-1">
                        Secret: RESEND_API_KEY = re_...
                      </span>
                      <span className="block font-mono text-[11px] text-indigo-300">
                        Variable: EMAIL_FROM = JomGame &lt;noreply@domain-anda.com&gt;
                      </span>
                    </li>
                    <li>
                      Setiap bayaran FPX yang disahkan akan terus menghantar pautan akses khas yang mempunyai tarikh luput ke emel pembeli.
                    </li>
                  </ol>
                </div>
              </div>

              {/* ToyyibPay & Storage Status */}
              <div className="bg-slate-900 border border-slate-800 rounded-2xl p-6 space-y-4">
                <h2 className="text-base font-bold text-white">Status Sambungan ToyyibPay &amp; Storan</h2>
                <dl className="divide-y divide-slate-800 text-xs">
                  <div className="py-3 flex items-center justify-between gap-4">
                    <dt className="text-slate-400">Mod Gerbang Bayaran</dt>
                    <dd className={`font-semibold ${data.config.isSandbox ? 'text-amber-400' : 'text-emerald-400'}`}>
                      {data.config.isSandbox ? 'Sandbox (dev.toyyibpay.com)' : 'Live FPX (toyyibpay.com)'}
                    </dd>
                  </div>
                  <div className="py-3 flex items-center justify-between gap-4">
                    <dt className="text-slate-400">TOYYIBPAY_SECRET_KEY</dt>
                    <dd className={`font-semibold ${data.config.hasSecretKey ? 'text-emerald-400' : 'text-rose-400'}`}>
                      {data.config.hasSecretKey ? 'Ditetapkan' : 'Belum Ditetapkan'}
                    </dd>
                  </div>
                  <div className="py-3 flex items-center justify-between gap-4">
                    <dt className="text-slate-400">TOYYIBPAY_CATEGORY_CODE</dt>
                    <dd className={`font-semibold ${data.config.hasCategoryCode ? 'text-emerald-400' : 'text-rose-400'}`}>
                      {data.config.hasCategoryCode ? 'Ditetapkan' : 'Belum Ditetapkan'}
                    </dd>
                  </div>
                  <div className="py-3 flex items-center justify-between gap-4">
                    <dt className="text-slate-400">Storan Pesanan (ORDERS_KV)</dt>
                    <dd className={`font-semibold ${data.config.kvBound ? 'text-emerald-400' : 'text-amber-400'}`}>
                      {data.config.kvBound ? 'Cloudflare KV Aktif' : 'Memori Sementara (Pratonton)'}
                    </dd>
                  </div>
                  <div className="py-3 flex items-center justify-between gap-4">
                    <dt className="text-slate-400">Platform Pelayan</dt>
                    <dd className="font-mono text-slate-200">{data.config.platform}</dd>
                  </div>
                  <div className="py-3 flex items-center justify-between gap-4">
                    <dt className="text-slate-400">Sumber Kata Laluan Admin</dt>
                    <dd className="text-slate-200">
                      {data.config.authSource === 'env'
                        ? 'Pemboleh Ubah Persekitaran (ADMIN_PASSWORD)'
                        : 'Kata Laluan Didaftarkan dalam Storan'}
                    </dd>
                  </div>
                </dl>
              </div>

              {/* Callback URL & Admin Password */}
              <div className="bg-slate-900 border border-slate-800 rounded-2xl p-6 space-y-4">
                <h2 className="text-base font-bold text-white">URL Callback &amp; Keselamatan Admin</h2>
                <div className="space-y-2 text-xs">
                  <p className="text-slate-400">
                    Masukkan URL Callback berikut di dalam tetapan kategori ToyyibPay anda:
                  </p>
                  <div className="flex items-center justify-between gap-2 p-3 rounded-xl bg-slate-950 border border-slate-800">
                    <code className="font-mono text-indigo-300 truncate">{callbackUrl}</code>
                    <button
                      type="button"
                      onClick={() => handleCopy(callbackUrl, 'callback-url')}
                      className="px-2.5 py-1 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-semibold flex items-center gap-1 whitespace-nowrap shrink-0"
                    >
                      {copiedId === 'callback-url' ? (
                        <Check className="w-3.5 h-3.5 text-emerald-400" />
                      ) : (
                        <Copy className="w-3.5 h-3.5" />
                      )}
                      Salin
                    </button>
                  </div>
                </div>

                <div className="pt-3 border-t border-slate-800 space-y-3 text-xs text-slate-400 leading-relaxed">
                  <p className="font-semibold text-white">Tukar &amp; Urus Kata Laluan Admin</p>
                  {data.config.authSource === 'env' ? (
                    <p>
                      Kata laluan admin anda sedang dikunci oleh Secret pelayan <code className="text-amber-300 font-mono">ADMIN_PASSWORD</code>. Untuk menukarnya, kemas kini nilai Secret tersebut di Cloudflare Dashboard &gt;{' '}
                      <strong className="text-slate-200">Settings &gt; Variables and Secrets</strong>.
                    </p>
                  ) : (
                    <form onSubmit={handleChangePassword} className="space-y-3 pt-1">
                      {pwMessage && (
                        <div
                          role="alert"
                          className={`p-3 rounded-xl border text-xs ${
                            pwMessage.type === 'success'
                              ? 'bg-emerald-500/10 border-emerald-500/30 text-emerald-300'
                              : 'bg-rose-500/10 border-rose-500/30 text-rose-300'
                          }`}
                        >
                          {pwMessage.text}
                        </div>
                      )}
                      <div>
                        <label htmlFor="admin-current-pw" className="block text-xs font-semibold text-slate-300 mb-1">
                          Kata Laluan Semasa
                        </label>
                        <input
                          id="admin-current-pw"
                          type="password"
                          required
                          value={currentPassword}
                          onChange={e => setCurrentPassword(e.target.value)}
                          className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-700 text-xs text-white focus:outline-none focus:border-indigo-500"
                        />
                      </div>
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                        <div>
                          <label htmlFor="admin-new-pw" className="block text-xs font-semibold text-slate-300 mb-1">
                            Kata Laluan Baharu (min. 8 aksara)
                          </label>
                          <input
                            id="admin-new-pw"
                            type="password"
                            required
                            value={newPassword}
                            onChange={e => setNewPassword(e.target.value)}
                            className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-700 text-xs text-white focus:outline-none focus:border-indigo-500"
                          />
                        </div>
                        <div>
                          <label htmlFor="admin-confirm-new-pw" className="block text-xs font-semibold text-slate-300 mb-1">
                            Sahkan Kata Laluan Baharu
                          </label>
                          <input
                            id="admin-confirm-new-pw"
                            type="password"
                            required
                            value={confirmNewPassword}
                            onChange={e => setConfirmNewPassword(e.target.value)}
                            className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-700 text-xs text-white focus:outline-none focus:border-indigo-500"
                          />
                        </div>
                      </div>
                      <button
                        type="submit"
                        disabled={pwSaving}
                        className="px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-500 disabled:opacity-50 text-white text-xs font-semibold transition whitespace-nowrap shrink-0"
                      >
                        {pwSaving ? 'Menyimpan...' : 'Kemas Kini Kata Laluan'}
                      </button>
                    </form>
                  )}
                </div>
              </div>
            </div>
          )}

          {/* Section 4: Deployment & Webhook Guide (Hidden from customers) */}
          {activeSection === 'guide' && <CloudRunGuideModal />}
        </>
      )}

      {/* Email Preview Modal */}
      {previewEmailLog && (
        <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="w-full max-w-2xl bg-slate-900 border border-slate-700 rounded-2xl overflow-hidden shadow-2xl">
            <div className="px-5 py-4 border-b border-slate-800 flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Mail className="w-4 h-4 text-indigo-400" />
                <h3 className="text-sm font-bold text-white">Pratonton Emel Pautan Khas ({previewEmailLog.orderId})</h3>
              </div>
              <button
                type="button"
                onClick={() => setPreviewEmailLog(null)}
                className="p-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300"
                aria-label="Tutup pratonton emel"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-5 space-y-4 text-xs max-h-[75vh] overflow-y-auto">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 p-3.5 rounded-xl bg-slate-950 border border-slate-800">
                <div>
                  <span className="text-slate-500 block">Penerima:</span>
                  <strong className="text-white">{previewEmailLog.to}</strong>
                </div>
                <div>
                  <span className="text-slate-500 block">Status &amp; Tempoh Sah:</span>
                  <strong className="text-emerald-300">
                    {previewEmailLog.status === 'SENT'
                      ? 'Dihantar'
                      : previewEmailLog.status === 'FAILED'
                      ? 'Gagal'
                      : 'Sedia (Mod Pratonton)'}{' '}
                    · {formatAccessDurationLabel(previewEmailLog.durationMinutes)}
                  </strong>
                </div>
                <div className="sm:col-span-2">
                  <span className="text-slate-500 block">Subjek Emel:</span>
                  <span className="text-slate-200 font-semibold">{previewEmailLog.subject}</span>
                </div>
                <div className="sm:col-span-2">
                  <span className="text-slate-500 block">Tamat Tempoh Pada:</span>
                  <span className="text-amber-300 font-semibold">{formatMalaysiaDateTime(previewEmailLog.expiresAt)}</span>
                </div>
              </div>

              <div className="space-y-2">
                <p className="font-semibold text-slate-300">Pautan Khas dalam Emel:</p>
                {previewEmailLog.links.map(linkItem => (
                  <div
                    key={linkItem.gameId}
                    className="p-3 rounded-xl bg-slate-950 border border-slate-800 flex flex-col sm:flex-row sm:items-center justify-between gap-2"
                  >
                    <div className="min-w-0">
                      <div className="font-bold text-white">{linkItem.gameTitle}</div>
                      <div className="font-mono text-[11px] text-indigo-300 truncate">{linkItem.url}</div>
                    </div>
                    <button
                      type="button"
                      onClick={() => handleCopy(linkItem.url, `modal-link-${linkItem.gameId}`)}
                      className="px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-white text-xs font-semibold flex items-center gap-1.5 whitespace-nowrap shrink-0"
                    >
                      {copiedId === `modal-link-${linkItem.gameId}` ? (
                        <Check className="w-3.5 h-3.5 text-emerald-400" />
                      ) : (
                        <Copy className="w-3.5 h-3.5" />
                      )}
                      Salin Pautan
                    </button>
                  </div>
                ))}
              </div>

              <div className="space-y-1.5">
                <p className="font-semibold text-slate-300">Kandungan Emel (Teks):</p>
                <pre className="p-3.5 rounded-xl bg-slate-950 border border-slate-800 text-slate-300 whitespace-pre-wrap font-sans leading-relaxed">
                  {previewEmailLog.textBody}
                </pre>
              </div>
            </div>

            <div className="px-5 py-3.5 border-t border-slate-800 flex items-center justify-between gap-2 bg-slate-950/60">
              <button
                type="button"
                disabled={resendingOrderId === previewEmailLog.orderId}
                onClick={() => handleResendEmail(previewEmailLog.orderId, true)}
                className="px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-500 disabled:opacity-50 text-white text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap shrink-0"
              >
                <Send className="w-3.5 h-3.5" />
                Segar Semula Tempoh &amp; Hantar ke Emel
              </button>
              <button
                type="button"
                onClick={() => setPreviewEmailLog(null)}
                className="px-4 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-semibold"
              >
                Tutup
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
