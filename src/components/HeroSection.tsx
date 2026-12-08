import React from 'react';
import { Sparkles, Zap, Shield, Smartphone, WifiOff, Download, ChevronRight } from 'lucide-react';

interface HeroSectionProps {
  onExploreClick: () => void;
  onOpenCloudRunGuide: () => void;
}

export const HeroSection: React.FC<HeroSectionProps> = ({
  onExploreClick,
  onOpenCloudRunGuide
}) => {
  return (
    <div className="relative overflow-hidden bg-gradient-to-b from-indigo-950/40 via-slate-900 to-slate-950 border-b border-slate-800 py-12 md:py-16">
      {/* Background neon glows */}
      <div className="absolute top-0 left-1/4 w-96 h-96 bg-indigo-600/15 rounded-full blur-3xl pointer-events-none" />
      <div className="absolute top-1/2 right-1/4 w-96 h-96 bg-violet-600/15 rounded-full blur-3xl pointer-events-none" />

      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 relative z-10">
        <div className="text-center max-w-3xl mx-auto">
          {/* Top pill */}
          <div className="inline-flex items-center gap-2 px-3 py-1.5 rounded-full bg-indigo-500/10 border border-indigo-500/30 text-indigo-300 text-xs font-semibold mb-6 animate-pulse">
            <Sparkles className="w-3.5 h-3.5 text-amber-400" />
            <span>Platform E-Dagang Permainan PWA & Gateway ToyyibPay</span>
          </div>

          <h1 className="text-3xl sm:text-5xl lg:text-6xl font-black text-white tracking-tight leading-tight">
            Main Serta-Merta.{' '}
            <span className="bg-gradient-to-r from-indigo-400 via-sky-300 to-violet-400 bg-clip-text text-transparent">
              Tanpa Had Storan.
            </span>
          </h1>

          <p className="mt-4 text-sm sm:text-base text-slate-300 leading-relaxed max-w-2xl mx-auto">
            Kedai permainan <strong className="text-white">Progressive Web App (PWA)</strong> pertama di Malaysia. Pasang ke skrin utama telefon anda dalam 1 saat, main di luar talian (offline), dan bayar selamat melalui FPX bank tempatan dengan ToyyibPay.
          </p>

          {/* CTA Buttons */}
          <div className="mt-8 flex flex-wrap items-center justify-center gap-3 sm:gap-4">
            <button
              onClick={onExploreClick}
              className="px-6 py-3.5 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white font-bold text-sm shadow-xl shadow-indigo-600/30 transition transform hover:-translate-y-0.5 flex items-center gap-2"
            >
              <span>Terokai Katalog Game</span>
              <ChevronRight className="w-4 h-4" />
            </button>

            <button
              onClick={onOpenCloudRunGuide}
              className="px-6 py-3.5 rounded-xl bg-slate-800/90 hover:bg-slate-700/90 text-slate-200 hover:text-white font-semibold text-sm border border-slate-700 shadow-md transition"
            >
              Panduan Cloudflare Pages &amp; ToyyibPay
            </button>
          </div>
        </div>

        {/* 4 Feature Value Props */}
        <div className="mt-14 grid grid-cols-2 md:grid-cols-4 gap-4 max-w-5xl mx-auto">
          <div className="p-4 rounded-xl bg-slate-900/60 border border-slate-800 backdrop-blur-sm">
            <div className="w-9 h-9 rounded-lg bg-indigo-500/20 text-indigo-400 flex items-center justify-center mb-3">
              <WifiOff className="w-5 h-5" />
            </div>
            <h4 className="text-sm font-bold text-white">100% Main Luar Talian</h4>
            <p className="text-xs text-slate-400 mt-1">Service Worker menyimpan game pada telefon, main bila-bila masa tanpa internet.</p>
          </div>

          <div className="p-4 rounded-xl bg-slate-900/60 border border-slate-800 backdrop-blur-sm">
            <div className="w-9 h-9 rounded-lg bg-emerald-500/20 text-emerald-400 flex items-center justify-center mb-3">
              <Zap className="w-5 h-5" />
            </div>
            <h4 className="text-sm font-bold text-white">Saiz Ultra Ringan (&lt;5MB)</h4>
            <p className="text-xs text-slate-400 mt-1">Jimat 95% kuota dan storan peranti berbanding game Play Store / App Store.</p>
          </div>

          <div className="p-4 rounded-xl bg-slate-900/60 border border-slate-800 backdrop-blur-sm">
            <div className="w-9 h-9 rounded-lg bg-sky-500/20 text-sky-400 flex items-center justify-center mb-3">
              <Shield className="w-5 h-5" />
            </div>
            <h4 className="text-sm font-bold text-white">Bayaran ToyyibPay FPX</h4>
            <p className="text-xs text-slate-400 mt-1">Sokongan Maybank, CIMB, Bank Islam, RHB & DuitNow secara selamat.</p>
          </div>

          <div className="p-4 rounded-xl bg-slate-900/60 border border-slate-800 backdrop-blur-sm">
            <div className="w-9 h-9 rounded-lg bg-violet-500/20 text-violet-400 flex items-center justify-center mb-3">
              <Smartphone className="w-5 h-5" />
            </div>
            <h4 className="text-sm font-bold text-white">Sokong Semua Peranti</h4>
            <p className="text-xs text-slate-400 mt-1">Android, iPhone, iPad, PC & Mac tanpa sekatan sistem tertutup.</p>
          </div>
        </div>
      </div>
    </div>
  );
};
