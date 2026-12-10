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
  Gamepad2
} from 'lucide-react';
import { Order, OrderStatus } from '../types';
import { CloudRunGuideModal } from './CloudRunGuideModal';
import { AdminCatalogTab } from './AdminCatalogTab';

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
  };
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

export const AdminDashboardView: React.FC<AdminDashboardViewProps> = ({
  onLogout,
  onUnauthorized,
  onBackToStore,
  onCatalogUpdated
}) => {
  const [data, setData] = useState<AdminDashboardData | null>(null);
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [activeSection, setActiveSection] = useState<'orders' | 'catalog' | 'settings' | 'guide'>('orders');
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<'ALL' | OrderStatus>('ALL');
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [updatingOrderId, setUpdatingOrderId] = useState<string | null>(null);

  // Change password state (only used when authSource === 'stored')
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmNewPassword, setConfirmNewPassword] = useState('');
  const [pwSaving, setPwSaving] = useState(false);
  const [pwMessage, setPwMessage] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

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

  const handleAdminSimulateOrder = async (orderId: string, status: '1' | '3') => {
    setUpdatingOrderId(orderId);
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
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Gagal mengemas kini pesanan.');
    } finally {
      setUpdatingOrderId(null);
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
            Urus rekod pesanan pelanggan, semak sambungan ToyyibPay &amp; storan, serta tetapan laman.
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
          Tetapan &amp; Status Sistem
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
                          <th className="py-3 px-4 font-semibold">Permainan &amp; Lesen</th>
                          <th className="py-3 px-4 font-semibold text-right">Jumlah</th>
                          <th className="py-3 px-4 font-semibold">Status &amp; Tindakan</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-800">
                        {filteredOrders.map(order => (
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

                            <td className="py-3.5 px-4 align-top space-y-1">
                              {order.items.map(item => (
                                <div key={item.game.id} className="text-slate-200">
                                  <span>{item.game.title}</span>
                                  {order.licenseKeys[item.game.id] && (
                                    <span className="block font-mono text-[11px] text-emerald-400">
                                      {order.licenseKeys[item.game.id]}
                                    </span>
                                  )}
                                </div>
                              ))}
                            </td>

                            <td className="py-3.5 px-4 align-top text-right font-mono font-bold text-white tabular-nums">
                              RM {order.totalAmount.toFixed(2)}
                            </td>

                            <td className="py-3.5 px-4 align-top space-y-2">
                              {order.status === 'PAID' && (
                                <span className="inline-flex items-center gap-1.5 text-emerald-400 font-semibold">
                                  <CheckCircle2 className="w-3.5 h-3.5" />
                                  Dibayar
                                </span>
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
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              )}
            </div>
          )}

          {/* Section 2: System & ToyyibPay Configuration Diagnostics */}
          {activeSection === 'settings' && data && (
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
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

          {/* Section 2: Catalog Management */}
          {activeSection === 'catalog' && (
            <AdminCatalogTab
              onUnauthorized={onUnauthorized}
              onCatalogUpdated={onCatalogUpdated}
            />
          )}

          {/* Section 3: Deployment & Webhook Guide (Hidden from customers) */}
          {activeSection === 'guide' && <CloudRunGuideModal />}
        </>
      )}
    </div>
  );
};
