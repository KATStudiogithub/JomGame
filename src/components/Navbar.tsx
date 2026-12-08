import React, { useState } from 'react';
import { Gamepad2, ShoppingCart, Cloud, BookOpen, Layers, Menu, X, CheckCircle, AlertTriangle } from 'lucide-react';
import { CartItem } from '../types';

interface NavbarProps {
  cartItems: CartItem[];
  onOpenCart: () => void;
  activeTab: 'catalog' | 'library' | 'cloudrun' | 'simulator';
  setActiveTab: (tab: 'catalog' | 'library' | 'cloudrun' | 'simulator') => void;
  isSandbox: boolean;
  isConfigured: boolean;
}

export const Navbar: React.FC<NavbarProps> = ({
  cartItems,
  onOpenCart,
  activeTab,
  setActiveTab,
  isSandbox,
  isConfigured
}) => {
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const totalCartCount = cartItems.reduce((acc, item) => acc + item.quantity, 0);

  return (
    <nav className="sticky top-0 z-40 bg-slate-900/90 backdrop-blur-md border-b border-slate-800 text-white">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="flex items-center justify-between h-16">
          {/* Logo */}
          <div
            className="flex items-center space-x-3 cursor-pointer select-none"
            onClick={() => setActiveTab('catalog')}
          >
            <div className="w-10 h-10 rounded-xl bg-gradient-to-tr from-indigo-600 to-violet-500 flex items-center justify-center shadow-lg shadow-indigo-500/30">
              <Gamepad2 className="w-6 h-6 text-white" />
            </div>
            <div>
              <div className="flex items-center space-x-2">
                <span className="font-extrabold text-xl tracking-tight bg-gradient-to-r from-white via-indigo-200 to-indigo-400 bg-clip-text text-transparent">
                  JomGame
                </span>
                <span className="text-xs px-2 py-0.5 rounded-full font-bold bg-indigo-500/20 text-indigo-300 border border-indigo-500/30 uppercase tracking-wider">
                  PWA
                </span>
              </div>
              <p className="text-[10px] text-slate-400 -mt-0.5 hidden sm:block">
                Kedai Game PWA & Gerbang ToyyibPay Malaysia
              </p>
            </div>
          </div>

          {/* Desktop Nav Links */}
          <div className="hidden md:flex items-center space-x-1 lg:space-x-2">
            <button
              onClick={() => setActiveTab('catalog')}
              className={`px-3 py-2 rounded-lg text-sm font-medium transition-colors ${
                activeTab === 'catalog'
                  ? 'bg-indigo-600/30 text-indigo-300 border border-indigo-500/40'
                  : 'text-slate-300 hover:text-white hover:bg-slate-800/60'
              }`}
            >
              <span className="flex items-center gap-1.5">
                <Layers className="w-4 h-4" />
                Katalog Game
              </span>
            </button>

            <button
              onClick={() => setActiveTab('library')}
              className={`px-3 py-2 rounded-lg text-sm font-medium transition-colors ${
                activeTab === 'library'
                  ? 'bg-indigo-600/30 text-indigo-300 border border-indigo-500/40'
                  : 'text-slate-300 hover:text-white hover:bg-slate-800/60'
              }`}
            >
              <span className="flex items-center gap-1.5">
                <BookOpen className="w-4 h-4" />
                Akses Game Saya
              </span>
            </button>

            <button
              onClick={() => setActiveTab('cloudrun')}
              className={`px-3 py-2 rounded-lg text-sm font-medium transition-colors ${
                activeTab === 'cloudrun'
                  ? 'bg-indigo-600/30 text-indigo-300 border border-indigo-500/40'
                  : 'text-slate-300 hover:text-white hover:bg-slate-800/60'
              }`}
            >
              <span className="flex items-center gap-1.5">
                <Cloud className="w-4 h-4 text-sky-400" />
                Cloudflare &amp; ToyyibPay
              </span>
            </button>
          </div>

          {/* Right actions: ToyyibPay badge & Cart */}
          <div className="flex items-center space-x-3">
            {/* ToyyibPay Gateway Status Badge */}
            <div
              onClick={() => setActiveTab('cloudrun')}
              title={isConfigured ? 'ToyyibPay Dikonfigurasi' : 'ToyyibPay Mod Ujian Sandbox Aktif'}
              className="cursor-pointer hidden sm:flex items-center gap-1.5 px-2.5 py-1 rounded-md text-xs font-medium bg-slate-800/80 border border-slate-700 hover:border-slate-600 transition"
            >
              <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse" />
              <span className="text-slate-300">ToyyibPay:</span>
              <span className={isSandbox ? 'text-amber-400 font-semibold' : 'text-emerald-400 font-semibold'}>
                {isSandbox ? 'Sandbox Ujian' : 'Live FPX'}
              </span>
            </div>

            {/* Shopping Cart Button */}
            <button
              onClick={onOpenCart}
              aria-label="Buka Troli Beli-Belah"
              className="relative p-2.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 hover:text-white border border-slate-700 transition shadow-sm active:scale-95"
            >
              <ShoppingCart className="w-5 h-5" />
              {totalCartCount > 0 && (
                <span className="absolute -top-1 -right-1 flex h-5 w-5 items-center justify-center rounded-full bg-indigo-600 text-xs font-bold text-white shadow-md animate-in zoom-in">
                  {totalCartCount}
                </span>
              )}
            </button>

            {/* Mobile Menu Toggle */}
            <button
              onClick={() => setMobileMenuOpen(!mobileMenuOpen)}
              className="md:hidden p-2 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800"
              aria-label="Menu"
            >
              {mobileMenuOpen ? <X className="w-6 h-6" /> : <Menu className="w-6 h-6" />}
            </button>
          </div>
        </div>
      </div>

      {/* Mobile Menu Dropdown */}
      {mobileMenuOpen && (
        <div className="md:hidden px-4 pt-2 pb-4 space-y-2 border-t border-slate-800 bg-slate-900/95 animate-in slide-in-from-top-2 duration-200">
          <button
            onClick={() => {
              setActiveTab('catalog');
              setMobileMenuOpen(false);
            }}
            className="w-full text-left px-3 py-2.5 rounded-lg text-sm font-medium text-slate-200 hover:bg-slate-800 flex items-center gap-2"
          >
            <Layers className="w-4 h-4 text-indigo-400" />
            Katalog Permainan PWA
          </button>
          <button
            onClick={() => {
              setActiveTab('library');
              setMobileMenuOpen(false);
            }}
            className="w-full text-left px-3 py-2.5 rounded-lg text-sm font-medium text-slate-200 hover:bg-slate-800 flex items-center gap-2"
          >
            <BookOpen className="w-4 h-4 text-emerald-400" />
            Akses Game Saya & Lesen
          </button>
          <button
            onClick={() => {
              setActiveTab('cloudrun');
              setMobileMenuOpen(false);
            }}
            className="w-full text-left px-3 py-2.5 rounded-lg text-sm font-medium text-slate-200 hover:bg-slate-800 flex items-center gap-2"
          >
            <Cloud className="w-4 h-4 text-sky-400" />
            Panduan Cloudflare &amp; ToyyibPay
          </button>
        </div>
      )}
    </nav>
  );
};
