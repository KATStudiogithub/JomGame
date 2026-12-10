import React from 'react';
import { Zap, Shield, Smartphone, WifiOff, ChevronRight } from 'lucide-react';

interface HeroSectionProps {
  onExploreClick: () => void;
}

export const HeroSection: React.FC<HeroSectionProps> = ({
  onExploreClick
}) => {
  return (
    <div className="relative overflow-hidden bg-gradient-to-b from-indigo-950/40 via-slate-900 to-slate-950 border-b border-slate-800 py-12 md:py-16">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 relative z-10">
        <div className="text-center max-w-3xl mx-auto">
          <p className="text-xs font-semibold text-indigo-300 tracking-wide mb-4">
            Kedai Permainan Digital Malaysia · Pasang Terus di Peranti
          </p>

          <h1 className="text-3xl sm:text-5xl lg:text-6xl font-black text-white tracking-tight leading-tight text-balance">
            Main Serta-Merta.{' '}
            <span className="bg-gradient-to-r from-indigo-400 via-sky-300 to-violet-400 bg-clip-text text-transparent">
              Tanpa Had Storan.
            </span>
          </h1>

          <p className="mt-4 text-sm sm:text-base text-slate-300 leading-relaxed max-w-2xl mx-auto">
            Nikmati koleksi permainan <strong className="text-white">Progressive Web App (PWA)</strong> ringkas dan pantas. Pasang ke skrin utama telefon anda dalam 1 saat, main di luar talian, dan bayar selamat melalui FPX bank tempatan.
          </p>

          {/* Primary Customer CTA */}
          <div className="mt-8 flex items-center justify-center">
            <button
              type="button"
              onClick={onExploreClick}
              className="px-6 py-3.5 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white font-bold text-sm shadow-xl shadow-indigo-600/25 transition flex items-center gap-2 whitespace-nowrap shrink-0"
            >
              <span>Terokai Katalog Game</span>
              <ChevronRight className="w-4 h-4" />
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
