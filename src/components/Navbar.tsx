import React, { useState } from 'react';
import { Gamepad2, ShoppingCart, BookOpen, Layers, Menu, X, Shield } from 'lucide-react';
import { CartItem } from '../types';

export type ActiveViewTab = 'catalog' | 'library' | 'admin';

interface NavbarProps {
  cartItems: CartItem[];
  onOpenCart: () => void;
  activeTab: ActiveViewTab;
  setActiveTab: (tab: ActiveViewTab) => void;
  isAdminAuthenticated: boolean;
}

export const Navbar: React.FC<NavbarProps> = ({
  cartItems,
  onOpenCart,
  activeTab,
  setActiveTab,
  isAdminAuthenticated
}) => {
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const totalCartCount = cartItems.reduce((acc, item) => acc + item.quantity, 0);

  return (
    <nav className="sticky top-0 z-40 bg-slate-900/95 backdrop-blur-md border-b border-slate-800 text-white">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="flex items-center justify-between gap-8 h-16">
          {/* Zone 1: Brand wordmark */}
          <button
            type="button"
            className="flex items-center gap-3 text-left whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500 rounded-lg"
            onClick={() => setActiveTab('catalog')}
          >
            <div className="w-9 h-9 rounded-xl bg-gradient-to-tr from-indigo-600 to-violet-500 flex items-center justify-center shadow-lg shadow-indigo-500/25">
              <Gamepad2 className="w-5 h-5 text-white" />
            </div>
            <span className="font-extrabold text-xl tracking-tight text-white">
              JomGame
            </span>
          </button>

          {/* Zone 2: Customer navigation links */}
          <div className="hidden md:flex items-center gap-6">
            <button
              type="button"
              onClick={() => setActiveTab('catalog')}
              className={`px-3 py-2 rounded-lg text-sm font-medium transition-colors whitespace-nowrap shrink-0 ${
                activeTab === 'catalog'
                  ? 'bg-indigo-600/25 text-indigo-300 border border-indigo-500/40'
                  : 'text-slate-300 hover:text-white hover:bg-slate-800/60'
              }`}
            >
              <span className="flex items-center gap-1.5">
                <Layers className="w-4 h-4" />
                Katalog Game
              </span>
            </button>

            <button
              type="button"
              onClick={() => setActiveTab('library')}
              className={`px-3 py-2 rounded-lg text-sm font-medium transition-colors whitespace-nowrap shrink-0 ${
                activeTab === 'library'
                  ? 'bg-indigo-600/25 text-indigo-300 border border-indigo-500/40'
                  : 'text-slate-300 hover:text-white hover:bg-slate-800/60'
              }`}
            >
              <span className="flex items-center gap-1.5">
                <BookOpen className="w-4 h-4" />
                Akses Game Saya
              </span>
            </button>

            {isAdminAuthenticated && (
              <button
                type="button"
                onClick={() => setActiveTab('admin')}
                className={`px-3 py-2 rounded-lg text-sm font-medium transition-colors whitespace-nowrap shrink-0 ${
                  activeTab === 'admin'
                    ? 'bg-emerald-600/25 text-emerald-300 border border-emerald-500/40'
                    : 'text-emerald-300/90 hover:text-emerald-200 hover:bg-slate-800/60'
                }`}
              >
                <span className="flex items-center gap-1.5">
                  <Shield className="w-4 h-4" />
                  Panel Admin
                </span>
              </button>
            )}
          </div>

          {/* Zone 3: Primary Cart action + Mobile menu toggle */}
          <div className="flex items-center gap-3 shrink-0">
            <button
              type="button"
              onClick={onOpenCart}
              aria-label="Buka Troli Beli-Belah"
              className="relative px-3.5 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-100 border border-slate-700 transition flex items-center gap-2 text-sm font-semibold whitespace-nowrap shrink-0"
            >
              <ShoppingCart className="w-4 h-4" />
              <span className="hidden sm:inline">Troli</span>
              {totalCartCount > 0 && (
                <span className="inline-flex h-5 min-w-5 px-1 items-center justify-center rounded-full bg-indigo-600 text-xs font-bold text-white tabular-nums">
                  {totalCartCount}
                </span>
              )}
            </button>

            <button
              type="button"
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
        <div className="md:hidden px-4 pt-2 pb-4 space-y-2 border-t border-slate-800 bg-slate-900/95">
          <button
            type="button"
            onClick={() => {
              setActiveTab('catalog');
              setMobileMenuOpen(false);
            }}
            className="w-full text-left px-3 py-2.5 rounded-lg text-sm font-medium text-slate-200 hover:bg-slate-800 flex items-center gap-2"
          >
            <Layers className="w-4 h-4 text-indigo-400" />
            Katalog Permainan
          </button>
          <button
            type="button"
            onClick={() => {
              setActiveTab('library');
              setMobileMenuOpen(false);
            }}
            className="w-full text-left px-3 py-2.5 rounded-lg text-sm font-medium text-slate-200 hover:bg-slate-800 flex items-center gap-2"
          >
            <BookOpen className="w-4 h-4 text-emerald-400" />
            Akses Game Saya
          </button>
          {isAdminAuthenticated && (
            <button
              type="button"
              onClick={() => {
                setActiveTab('admin');
                setMobileMenuOpen(false);
              }}
              className="w-full text-left px-3 py-2.5 rounded-lg text-sm font-medium text-emerald-300 hover:bg-slate-800 flex items-center gap-2"
            >
              <Shield className="w-4 h-4 text-emerald-400" />
              Panel Admin
            </button>
          )}
        </div>
      )}
    </nav>
  );
};

