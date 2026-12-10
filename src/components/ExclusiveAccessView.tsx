import React, { useEffect, useState } from 'react';
import {
  Play,
  Lock,
  Timer,
  ShieldCheck,
  ArrowLeft,
  Loader2,
  AlertTriangle,
  Copy,
  Check
} from 'lucide-react';
import { Game } from '../types';
import { GameCoverImage } from './GameCoverImage';
import { formatMalaysiaDateTime } from '../utils/accessControl';

interface ExclusiveAccessPassData {
  valid: boolean;
  orderId: string;
  customerName: string;
  customerEmail: string;
  game: Game;
  licenseKey: string;
  playSrc: string | null;
  expiresAt: string | null;
  durationMinutes: number | null;
  remainingSeconds: number | null;
}

interface ExclusiveAccessViewProps {
  accessToken: string;
  onLaunchGame: (params: {
    game: Game;
    licenseKey: string;
    orderId: string;
    playSrc?: string | null;
    expiresAt?: string | null;
  }) => void;
  onBackToStore: () => void;
}

function formatCountdownSeconds(totalSeconds: number): string {
  const s = Math.max(0, Math.floor(totalSeconds));
  const days = Math.floor(s / 86400);
  const hours = Math.floor((s % 86400) / 3600);
  const mins = Math.floor((s % 3600) / 60);
  const secs = s % 60;

  if (days > 0) {
    return `${days}h ${String(hours).padStart(2, '0')}j ${String(mins).padStart(2, '0')}m ${String(secs).padStart(2, '0')}s`;
  }
  return `${String(hours).padStart(2, '0')}j ${String(mins).padStart(2, '0')}m ${String(secs).padStart(2, '0')}s`;
}

export const ExclusiveAccessView: React.FC<ExclusiveAccessViewProps> = ({
  accessToken,
  onLaunchGame,
  onBackToStore
}) => {
  const [loading, setLoading] = useState(true);
  const [passData, setPassData] = useState<ExclusiveAccessPassData | null>(null);
  const [errorState, setErrorState] = useState<{ expired: boolean; message: string; expiresAt?: string } | null>(null);
  const [remainingSeconds, setRemainingSeconds] = useState<number | null>(null);
  const [copiedLicense, setCopiedLicense] = useState(false);

  useEffect(() => {
    let active = true;
    setLoading(true);
    setErrorState(null);

    fetch(`/api/access-pass?token=${encodeURIComponent(accessToken)}`)
      .then(async res => {
        const body = await res.json().catch(() => ({}));
        if (!active) return;

        if (!res.ok || !body.valid) {
          setPassData(null);
          setErrorState({
            expired: Boolean(body.expired || res.status === 410),
            message: body.error || 'Pautan akses permainan ini tidak sah atau telah tamat tempoh.',
            expiresAt: body.expiresAt
          });
          return;
        }

        const data = body as ExclusiveAccessPassData;
        setPassData(data);
        if (data.expiresAt) {
          const secs = Math.max(0, Math.floor((Date.parse(data.expiresAt) - Date.now()) / 1000));
          setRemainingSeconds(secs);
        } else {
          setRemainingSeconds(null);
        }
      })
      .catch(() => {
        if (!active) return;
        setErrorState({
          expired: false,
          message: 'Gagal mengesahkan pautan akses dengan pelayan.'
        });
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [accessToken]);

  useEffect(() => {
    if (!passData?.expiresAt) return;
    const expiresMs = Date.parse(passData.expiresAt);
    if (Number.isNaN(expiresMs)) return;

    const timer = window.setInterval(() => {
      const secs = Math.max(0, Math.floor((expiresMs - Date.now()) / 1000));
      setRemainingSeconds(secs);
      if (secs <= 0) {
        setErrorState({
          expired: true,
          message: 'Tempoh akses pautan permainan khas anda telah tamat.',
          expiresAt: passData.expiresAt || undefined
        });
        setPassData(null);
        window.clearInterval(timer);
      }
    }, 1000);

    return () => window.clearInterval(timer);
  }, [passData]);

  const handleCopyLicense = () => {
    if (!passData?.licenseKey) return;
    navigator.clipboard.writeText(passData.licenseKey);
    setCopiedLicense(true);
    setTimeout(() => setCopiedLicense(false), 2000);
  };

  return (
    <div className="max-w-3xl mx-auto px-4 sm:px-6 py-12">
      <button
        type="button"
        onClick={onBackToStore}
        className="mb-6 inline-flex items-center gap-2 text-xs font-semibold text-slate-400 hover:text-white transition"
      >
        <ArrowLeft className="w-4 h-4" />
        Kembali ke Kedai JomGame
      </button>

      {loading ? (
        <div className="bg-slate-900 border border-slate-800 rounded-2xl p-12 text-center space-y-3">
          <Loader2 className="w-8 h-8 animate-spin text-indigo-400 mx-auto" />
          <h1 className="text-base font-bold text-white">Mengesahkan Pautan Khas Game PWA...</h1>
          <p className="text-xs text-slate-400">Sila tunggu sebentar sementara lesen dan tempoh sah anda disemak.</p>
        </div>
      ) : errorState ? (
        <div className="bg-slate-900 border border-rose-500/30 rounded-2xl p-8 sm:p-10 text-center space-y-5 shadow-2xl">
          <div className="w-16 h-16 rounded-2xl bg-rose-500/15 border border-rose-500/30 text-rose-400 flex items-center justify-center mx-auto">
            {errorState.expired ? <Lock className="w-8 h-8" /> : <AlertTriangle className="w-8 h-8" />}
          </div>
          <div className="space-y-2">
            <h1 className="text-xl sm:text-2xl font-extrabold text-white">
              {errorState.expired ? 'Akses Pautan Permainan Telah Tamat Tempoh' : 'Pautan Akses Tidak Sah'}
            </h1>
            <p className="text-sm text-slate-300 max-w-md mx-auto leading-relaxed">
              {errorState.message}
            </p>
            {errorState.expiresAt && (
              <p className="text-xs text-rose-300 font-mono">
                Tamat pada: {formatMalaysiaDateTime(errorState.expiresAt)}
              </p>
            )}
          </div>
          <div className="pt-2">
            <button
              type="button"
              onClick={onBackToStore}
              className="px-5 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-bold transition"
            >
              Terokai Katalog Game
            </button>
          </div>
        </div>
      ) : passData ? (
        <div className="bg-slate-900 border border-slate-800 rounded-2xl overflow-hidden shadow-2xl">
          {/* Top Status Banner */}
          <div className="bg-gradient-to-r from-indigo-950/90 via-slate-900 to-emerald-950/70 border-b border-slate-800 p-5 sm:px-7 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex items-center gap-2.5 text-emerald-400 text-xs font-bold">
              <ShieldCheck className="w-4 h-4 shrink-0" />
              <span>Akses Khas Disahkan · Pesanan {passData.orderId}</span>
            </div>

            {remainingSeconds !== null && (
              <div className="inline-flex items-center gap-2 px-3 py-1.5 rounded-xl bg-amber-500/15 border border-amber-500/30 text-amber-300 text-xs font-mono font-bold tabular-nums">
                <Timer className="w-3.5 h-3.5" />
                <span>Baki Akses: {formatCountdownSeconds(remainingSeconds)}</span>
              </div>
            )}
          </div>

          <div className="p-6 sm:p-8 space-y-6">
            <div className="flex flex-col sm:flex-row gap-5 items-start">
              <div className="w-full sm:w-44 aspect-video sm:aspect-[4/3] rounded-xl overflow-hidden bg-slate-950 border border-slate-800 shrink-0">
                <GameCoverImage
                  src={passData.game.coverImage}
                  alt={passData.game.title}
                  icon={passData.game.icon}
                />
              </div>

              <div className="space-y-3 flex-1">
                <div>
                  <span className="inline-block px-2.5 py-0.5 rounded-md bg-indigo-500/15 text-indigo-300 border border-indigo-500/30 text-[11px] font-semibold">
                    {passData.game.category}
                  </span>
                  <h1 className="text-2xl font-black text-white mt-2">{passData.game.title}</h1>
                  <p className="text-xs text-slate-400 mt-1">
                    Disediakan khas untuk <strong className="text-slate-200">{passData.customerName}</strong> ({passData.customerEmail})
                  </p>
                </div>

                <p className="text-xs text-slate-300 leading-relaxed">{passData.game.description}</p>

                <div className="flex flex-wrap items-center gap-2.5 pt-1">
                  <div className="inline-flex items-center gap-2 px-3 py-1.5 rounded-lg bg-slate-950 border border-slate-700 text-xs font-mono text-emerald-300">
                    <span className="text-slate-500 text-[10px]">LESEN:</span>
                    <strong>{passData.licenseKey}</strong>
                    <button
                      type="button"
                      onClick={handleCopyLicense}
                      aria-label="Salin Kunci Lesen"
                      className="text-slate-400 hover:text-white transition"
                    >
                      {copiedLicense ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
                    </button>
                  </div>

                  {passData.expiresAt && (
                    <span className="text-[11px] text-amber-300">
                      Tamat tempoh pada: <strong>{formatMalaysiaDateTime(passData.expiresAt)}</strong>
                    </span>
                  )}
                </div>
              </div>
            </div>

            <div className="pt-4 border-t border-slate-800 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <p className="text-[11px] text-slate-400 leading-relaxed">
                Pautan ini akan kehilangan akses secara automatik apabila tempoh sah tamat.
              </p>

              <button
                type="button"
                onClick={() =>
                  onLaunchGame({
                    game: passData.game,
                    licenseKey: passData.licenseKey,
                    orderId: passData.orderId,
                    playSrc: passData.playSrc,
                    expiresAt: passData.expiresAt
                  })
                }
                className="px-6 py-3 rounded-xl bg-gradient-to-r from-emerald-600 to-teal-600 hover:from-emerald-500 hover:to-teal-500 text-white text-sm font-bold shadow-lg shadow-emerald-600/25 flex items-center justify-center gap-2 transition whitespace-nowrap shrink-0"
              >
                <Play className="w-4 h-4 fill-current" />
                Main Game PWA Sekarang
              </button>
            </div>
          </div>
        </div>
      ) : null}
    </div>
  );
};
