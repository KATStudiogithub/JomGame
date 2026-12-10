import React, { useState } from 'react';
import {
  BookOpen,
  CheckCircle2,
  Clock,
  AlertCircle,
  Copy,
  Check,
  Play,
  Download,
  Smartphone,
  Laptop,
  Search,
  Timer,
  Lock,
  Mail,
  Link2
} from 'lucide-react';
import { Order, Game } from '../types';
import { GameCoverImage } from './GameCoverImage';
import { formatMalaysiaDateTime, isOrderAccessExpired } from '../utils/accessControl';

interface OrderLibraryViewProps {
  orders: Order[];
  onPlayGame: (game: Game, licenseKey: string, orderId?: string) => void;
  onOpenSimulator: (orderId: string, billCode: string) => void;
  onRefreshOrders: () => void;
  allowSimulator?: boolean;
}

export const OrderLibraryView: React.FC<OrderLibraryViewProps> = ({
  orders,
  onPlayGame,
  onOpenSimulator,
  allowSimulator = false
}) => {
  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const [searchTerm, setSearchTerm] = useState('');
  const [selectedPlatform, setSelectedPlatform] = useState<'android' | 'ios' | 'pc'>('android');

  const handleCopy = (text: string) => {
    navigator.clipboard.writeText(text);
    setCopiedKey(text);
    setTimeout(() => setCopiedKey(null), 2000);
  };

  const filteredOrders = orders.filter(
    order =>
      order.orderId.toLowerCase().includes(searchTerm.toLowerCase()) ||
      order.customerEmail.toLowerCase().includes(searchTerm.toLowerCase()) ||
      (order.billCode && order.billCode.toLowerCase().includes(searchTerm.toLowerCase()))
  );

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-10 space-y-10">
      {/* Title & Search */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 border-b border-slate-800 pb-6">
        <div>
          <div className="flex items-center gap-2">
            <div className="w-8 h-8 rounded-lg bg-emerald-500/20 text-emerald-400 flex items-center justify-center">
              <BookOpen className="w-5 h-5" />
            </div>
            <h2 className="text-2xl font-black text-white">Koleksi Game & Kunci Lesen PWA</h2>
          </div>
          <p className="text-xs sm:text-sm text-slate-400 mt-1">
            Urus akses permainan PWA yang telah dibeli melalui ToyyibPay. Main terus di luar talian.
          </p>
        </div>

        {/* Search input */}
        <div className="relative w-full md:w-80">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={searchTerm}
            onChange={e => setSearchTerm(e.target.value)}
            placeholder="Cari Order ID / Emel / Kod Bil..."
            className="w-full pl-9 pr-3 py-2 text-xs rounded-xl bg-slate-900 border border-slate-700 text-white placeholder-slate-500 focus:outline-none focus:border-indigo-500"
          />
        </div>
      </div>

      {/* Orders List */}
      <div className="space-y-6">
        {filteredOrders.length === 0 ? (
          <div className="text-center py-16 bg-slate-900/60 rounded-2xl border border-slate-800 p-8">
            <BookOpen className="w-12 h-12 text-slate-600 mx-auto mb-3" />
            <h3 className="text-base font-bold text-white">Tiada pesanan dijumpai</h3>
            <p className="text-xs text-slate-400 mt-1 max-w-sm mx-auto">
              Belum ada pembelian atau carian tidak sepadan. Beli game daripada katalog untuk mendapatkan kunci lesen segera!
            </p>
          </div>
        ) : (
          filteredOrders.map(order => {
            const isPaid = order.status === 'PAID';
            const isPending = order.status === 'PENDING';
            const accessExpired = Boolean(order.isAccessExpired || isOrderAccessExpired(order));

            return (
              <div
                key={order.orderId}
                className="bg-slate-900 rounded-2xl border border-slate-800 overflow-hidden shadow-xl"
              >
                {/* Order Top Bar */}
                <div className="bg-slate-950/80 p-4 sm:px-6 border-b border-slate-800 flex flex-wrap items-center justify-between gap-3 text-xs">
                  <div className="flex flex-wrap items-center gap-3">
                    <span className="font-mono text-indigo-400 font-bold">{order.orderId}</span>
                    <span className="text-slate-500">•</span>
                    <span className="text-slate-400">{order.customerEmail}</span>
                    <span className="text-slate-500">•</span>
                    <span className="text-slate-400">
                      {new Date(order.createdAt).toLocaleDateString('ms-MY', {
                        day: 'numeric',
                        month: 'short',
                        year: 'numeric'
                      })}
                    </span>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    {isPaid && order.accessExpiresAt && (
                      <span
                        className={`px-2.5 py-1 rounded-full border text-xs font-bold flex items-center gap-1.5 ${
                          accessExpired
                            ? 'bg-rose-500/15 text-rose-300 border-rose-500/30'
                            : 'bg-amber-500/15 text-amber-300 border-amber-500/30'
                        }`}
                      >
                        {accessExpired ? <Lock className="w-3.5 h-3.5" /> : <Timer className="w-3.5 h-3.5" />}
                        {accessExpired
                          ? 'Akses Tamat Tempoh'
                          : `Sah hingga ${formatMalaysiaDateTime(order.accessExpiresAt)}`}
                      </span>
                    )}
                    {isPaid && (
                      <span className="px-2.5 py-1 rounded-full bg-emerald-500/20 text-emerald-400 border border-emerald-500/30 text-xs font-bold flex items-center gap-1.5">
                        <CheckCircle2 className="w-3.5 h-3.5" />
                        Bayaran Sah (ToyyibPay)
                      </span>
                    )}
                    {isPending && (
                      <div className="flex items-center gap-2">
                        <span className="text-amber-400 text-xs font-semibold flex items-center gap-1.5">
                          <Clock className="w-3.5 h-3.5" />
                          Menunggu Bayaran
                        </span>
                        {allowSimulator && (
                          <button
                            type="button"
                            onClick={() => onOpenSimulator(order.orderId, order.billCode || '')}
                            className="px-2.5 py-1 rounded-lg bg-amber-600 hover:bg-amber-500 text-white font-semibold text-xs shadow transition whitespace-nowrap shrink-0"
                          >
                            Sahkan Sekarang
                          </button>
                        )}
                      </div>
                    )}
                    {order.status === 'FAILED' && (
                      <span className="px-2.5 py-1 rounded-full bg-rose-500/20 text-rose-400 border border-rose-500/30 text-xs font-bold flex items-center gap-1.5">
                        <AlertCircle className="w-3.5 h-3.5" />
                        Bayaran Gagal
                      </span>
                    )}
                  </div>
                </div>

                {/* Email & Expiry Notice Banner for Paid Orders */}
                {isPaid && (order.emailStatus || order.accessExpiresAt) && (
                  <div className="px-5 sm:px-6 py-2.5 bg-slate-950/50 border-b border-slate-800/80 flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-300">
                    <div className="flex items-center gap-2">
                      <Mail className="w-3.5 h-3.5 text-indigo-400 shrink-0" />
                      <span>
                        {order.emailStatus === 'SENT'
                          ? `Pautan akses khas telah dihantar ke emel ${order.customerEmail}.`
                          : 'Pautan akses khas telah dijana untuk pesanan ini.'}
                      </span>
                    </div>
                    {order.accessExpiresAt && (
                      <span className={accessExpired ? 'text-rose-400 font-semibold' : 'text-amber-300'}>
                        {accessExpired
                          ? 'Tempoh pautan khas telah berakhir.'
                          : `Akses luput automatik: ${formatMalaysiaDateTime(order.accessExpiresAt)}`}
                      </span>
                    )}
                  </div>
                )}

                {/* Items & Licenses */}
                <div className="p-5 sm:p-6 space-y-4">
                  {order.items.map(item => {
                    const licenseKey = order.licenseKeys[item.game.id];
                    const exclusiveUrl = order.accessUrls?.[item.game.id];

                    return (
                      <div
                        key={item.game.id}
                        className="flex flex-col md:flex-row md:items-center justify-between gap-4 p-4 rounded-xl bg-slate-800/40 border border-slate-800/80"
                      >
                        {/* Game info */}
                        <div className="flex items-center gap-3.5">
                          <div className="w-16 h-12 rounded-lg overflow-hidden bg-slate-950 shrink-0">
                            <GameCoverImage src={item.game.coverImage} alt={item.game.title} icon={item.game.icon} />
                          </div>
                          <div>
                            <div className="flex items-center gap-2">
                              <h4 className="text-sm font-bold text-white">{item.game.title}</h4>
                              <span className="text-[10px] px-2 py-0.5 rounded bg-indigo-500/10 text-indigo-400 font-semibold border border-indigo-500/20">
                                {item.game.category}
                              </span>
                            </div>
                            <p className="text-xs text-slate-400 mt-0.5">
                              Saiz PWA: {item.game.fileSize} • 100% Offline Capable
                            </p>
                          </div>
                        </div>

                        {/* License Key & Launch Action */}
                        <div className="flex flex-wrap items-center gap-2.5">
                          {isPaid && accessExpired ? (
                            <div className="inline-flex items-center gap-2 px-3.5 py-2 rounded-xl bg-rose-500/10 border border-rose-500/30 text-rose-300 text-xs font-semibold">
                              <Lock className="w-3.5 h-3.5" />
                              Akses Permainan Tamat Tempoh
                            </div>
                          ) : isPaid && licenseKey ? (
                            <>
                              {/* License Key Box */}
                              <div className="flex items-center gap-2 px-3 py-1.5 rounded-lg bg-slate-950 border border-slate-700 text-xs font-mono text-slate-200">
                                <span className="text-slate-500 text-[10px]">LESEN:</span>
                                <strong>{licenseKey}</strong>
                                <button
                                  type="button"
                                  onClick={() => handleCopy(licenseKey)}
                                  aria-label="Salin Kunci Lesen"
                                  className="text-slate-400 hover:text-white transition ml-1"
                                >
                                  {copiedKey === licenseKey ? (
                                    <Check className="w-3.5 h-3.5 text-emerald-400" />
                                  ) : (
                                    <Copy className="w-3.5 h-3.5" />
                                  )}
                                </button>
                              </div>

                              {exclusiveUrl && exclusiveUrl.includes('access_token=') && (
                                <button
                                  type="button"
                                  onClick={() => handleCopy(exclusiveUrl)}
                                  className="px-3 py-2 rounded-xl bg-slate-950 hover:bg-slate-800 border border-slate-700 text-indigo-300 text-xs font-semibold flex items-center gap-1.5 transition whitespace-nowrap shrink-0"
                                >
                                  {copiedKey === exclusiveUrl ? (
                                    <Check className="w-3.5 h-3.5 text-emerald-400" />
                                  ) : (
                                    <Link2 className="w-3.5 h-3.5" />
                                  )}
                                  Salin Pautan Khas
                                </button>
                              )}

                              {/* Play Button */}
                              <button
                                type="button"
                                onClick={() => onPlayGame(item.game, licenseKey, order.orderId)}
                                className="px-4 py-2 rounded-xl bg-gradient-to-r from-emerald-600 to-teal-600 hover:from-emerald-500 hover:to-teal-500 text-white text-xs font-bold shadow-md shadow-emerald-600/20 transition flex items-center gap-1.5 whitespace-nowrap shrink-0"
                              >
                                <Play className="w-3.5 h-3.5 fill-current" />
                                Main Sekarang (PWA)
                              </button>
                            </>
                          ) : (
                            <span className="text-xs text-slate-400 italic">
                              Kunci lesen &amp; pautan khas PWA akan dipaparkan serta dihantar ke emel sebaik bayaran disahkan oleh ToyyibPay.
                            </span>
                          )}
                        </div>
                      </div>
                    );
                  })}

                  {/* Payment Details Footer */}
                  <div className="pt-3 border-t border-slate-800/80 flex flex-wrap items-center justify-between text-xs text-slate-400 gap-2">
                    <div className="flex items-center gap-4">
                      {order.billCode && (
                        <span>
                          Kod Bil ToyyibPay: <strong className="text-slate-300 font-mono">{order.billCode}</strong>
                        </span>
                      )}
                      {order.toyyibRefNo && (
                        <span>
                          No Rujukan FPX: <strong className="text-slate-300 font-mono">{order.toyyibRefNo}</strong>
                        </span>
                      )}
                    </div>

                    <div className="text-sm font-black text-white">
                      Jumlah Bayaran: <span className="text-indigo-400">RM {order.totalAmount.toFixed(2)}</span>
                    </div>
                  </div>
                </div>
              </div>
            );
          })
        )}
      </div>

      {/* PWA Installation Instructions Guide */}
      <div className="bg-slate-900 rounded-2xl border border-slate-800 p-6 sm:p-8 space-y-6">
        <div className="flex items-center gap-2">
          <Smartphone className="w-5 h-5 text-indigo-400" />
          <h3 className="text-lg font-bold text-white">Cara Pasang Game PWA ke Skrin Utama (Add to Home Screen)</h3>
        </div>

        {/* Platform tabs */}
        <div className="flex gap-2 border-b border-slate-800 pb-3">
          <button
            onClick={() => setSelectedPlatform('android')}
            className={`px-3 py-1.5 rounded-lg text-xs font-bold transition ${
              selectedPlatform === 'android'
                ? 'bg-indigo-600 text-white'
                : 'bg-slate-800 text-slate-400 hover:text-white'
            }`}
          >
            Android (Google Chrome)
          </button>
          <button
            onClick={() => setSelectedPlatform('ios')}
            className={`px-3 py-1.5 rounded-lg text-xs font-bold transition ${
              selectedPlatform === 'ios'
                ? 'bg-indigo-600 text-white'
                : 'bg-slate-800 text-slate-400 hover:text-white'
            }`}
          >
            iPhone & iPad (Safari)
          </button>
          <button
            onClick={() => setSelectedPlatform('pc')}
            className={`px-3 py-1.5 rounded-lg text-xs font-bold transition ${
              selectedPlatform === 'pc'
                ? 'bg-indigo-600 text-white'
                : 'bg-slate-800 text-slate-400 hover:text-white'
            }`}
          >
            Komputer (Chrome / Edge)
          </button>
        </div>

        {/* Instructions content */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4 text-xs text-slate-300">
          {selectedPlatform === 'android' && (
            <>
              <div className="p-4 rounded-xl bg-slate-950/60 border border-slate-800">
                <span className="w-6 h-6 rounded-full bg-indigo-500/20 text-indigo-400 font-bold inline-flex items-center justify-center mb-2">
                  1
                </span>
                <h4 className="font-bold text-white text-sm mb-1">Buka di Pelayar Chrome</h4>
                <p className="text-slate-400">Tekan butang menu tiga titik (⋮) di bahagian atas kanan pelayar Chrome.</p>
              </div>
              <div className="p-4 rounded-xl bg-slate-950/60 border border-slate-800">
                <span className="w-6 h-6 rounded-full bg-indigo-500/20 text-indigo-400 font-bold inline-flex items-center justify-center mb-2">
                  2
                </span>
                <h4 className="font-bold text-white text-sm mb-1">Pilih "Install App"</h4>
                <p className="text-slate-400">Tekan "Pasang Aplikasi" atau "Tambah ke Skrin Utama" (Add to Home Screen).</p>
              </div>
              <div className="p-4 rounded-xl bg-slate-950/60 border border-slate-800">
                <span className="w-6 h-6 rounded-full bg-indigo-500/20 text-indigo-400 font-bold inline-flex items-center justify-center mb-2">
                  3
                </span>
                <h4 className="font-bold text-white text-sm mb-1">Main Luar Talian!</h4>
                <p className="text-slate-400">Ikon permainan akan muncul di skrin utama telefon dan boleh dimainkan pada bila-bila masa tanpa internet!</p>
              </div>
            </>
          )}

          {selectedPlatform === 'ios' && (
            <>
              <div className="p-4 rounded-xl bg-slate-950/60 border border-slate-800">
                <span className="w-6 h-6 rounded-full bg-indigo-500/20 text-indigo-400 font-bold inline-flex items-center justify-center mb-2">
                  1
                </span>
                <h4 className="font-bold text-white text-sm mb-1">Buka di Safari</h4>
                <p className="text-slate-400">Buka laman game menggunakan pelayar Apple Safari pada iPhone / iPad anda.</p>
              </div>
              <div className="p-4 rounded-xl bg-slate-950/60 border border-slate-800">
                <span className="w-6 h-6 rounded-full bg-indigo-500/20 text-indigo-400 font-bold inline-flex items-center justify-center mb-2">
                  2
                </span>
                <h4 className="font-bold text-white text-sm mb-1">Tekan Ikon Kongsi</h4>
                <p className="text-slate-400">Tekan butang 'Share' (ikon kotak dengan anak panah ke atas) di menu bawah.</p>
              </div>
              <div className="p-4 rounded-xl bg-slate-950/60 border border-slate-800">
                <span className="w-6 h-6 rounded-full bg-indigo-500/20 text-indigo-400 font-bold inline-flex items-center justify-center mb-2">
                  3
                </span>
                <h4 className="font-bold text-white text-sm mb-1">Pilih "Add to Home Screen"</h4>
                <p className="text-slate-400">Skrol ke bawah dan pilih "Add to Home Screen". Game akan beroperasi seperti aplikasi native!</p>
              </div>
            </>
          )}

          {selectedPlatform === 'pc' && (
            <>
              <div className="p-4 rounded-xl bg-slate-950/60 border border-slate-800">
                <span className="w-6 h-6 rounded-full bg-indigo-500/20 text-indigo-400 font-bold inline-flex items-center justify-center mb-2">
                  1
                </span>
                <h4 className="font-bold text-white text-sm mb-1">Ikon Pasang di Bar URL</h4>
                <p className="text-slate-400">Klik ikon komputer kecil (Install) di sebelah kanan bar alamat URL Chrome atau Edge.</p>
              </div>
              <div className="p-4 rounded-xl bg-slate-950/60 border border-slate-800">
                <span className="w-6 h-6 rounded-full bg-indigo-500/20 text-indigo-400 font-bold inline-flex items-center justify-center mb-2">
                  2
                </span>
                <h4 className="font-bold text-white text-sm mb-1">Sahkan Pemasangan</h4>
                <p className="text-slate-400">Tekan "Install". Game akan dibuka dalam tingkap tersendiri tanpa gangguan bar pelayar.</p>
              </div>
              <div className="p-4 rounded-xl bg-slate-950/60 border border-slate-800">
                <span className="w-6 h-6 rounded-full bg-indigo-500/20 text-indigo-400 font-bold inline-flex items-center justify-center mb-2">
                  3
                </span>
                <h4 className="font-bold text-white text-sm mb-1">Pintasan Desktop</h4>
                <p className="text-slate-400">Pintasan akan dicipta di desktop dan menu Start untuk akses segera.</p>
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
};
