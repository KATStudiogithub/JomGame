import React, { useState, useEffect } from 'react';
import { Navbar } from './components/Navbar';
import { HeroSection } from './components/HeroSection';
import { GameCard } from './components/GameCard';
import { GameDetailsModal } from './components/GameDetailsModal';
import { PlayableDemoModal } from './components/PlayableDemoModal';
import { FullGamePlayerModal } from './components/FullGamePlayerModal';
import { CartDrawer } from './components/CartDrawer';
import { CheckoutModal } from './components/CheckoutModal';
import { ToyyibPaySimulatorModal } from './components/ToyyibPaySimulatorModal';
import { OrderLibraryView } from './components/OrderLibraryView';
import { CloudRunGuideModal } from './components/CloudRunGuideModal';
import { PWA_GAMES } from './data/games';
import { Game, CartItem, Order } from './types';
import { Search, SlidersHorizontal, Sparkles, ShieldCheck, Heart, Terminal, Check } from 'lucide-react';
import { playSound } from './utils/audio';

export default function App() {
  const [games, setGames] = useState<Game[]>(PWA_GAMES);
  const [cart, setCart] = useState<CartItem[]>(() => {
    try {
      const saved = localStorage.getItem('jomgame_cart');
      return saved ? JSON.parse(saved) : [];
    } catch {
      return [];
    }
  });

  const [orders, setOrders] = useState<Order[]>([]);
  const [activeTab, setActiveTab] = useState<'catalog' | 'library' | 'cloudrun' | 'simulator'>('catalog');
  const [selectedCategory, setSelectedCategory] = useState<string>('Semua');
  const [searchQuery, setSearchQuery] = useState('');
  const [sortBy, setSortBy] = useState<'popular' | 'price-asc' | 'price-desc' | 'rating'>('popular');

  // Modals state
  const [detailsGame, setDetailsGame] = useState<Game | null>(null);
  const [demoGame, setDemoGame] = useState<Game | null>(null);
  const [playingGame, setPlayingGame] = useState<{ game: Game; licenseKey: string } | null>(null);
  const [isCartOpen, setIsCartOpen] = useState(false);
  const [isCheckoutOpen, setIsCheckoutOpen] = useState(false);
  const [checkoutCoupon, setCheckoutCoupon] = useState<string | undefined>();
  const [simulatorState, setSimulatorState] = useState<{ orderId: string; billCode: string; totalAmount?: number } | null>(null);
  const [toastMessage, setToastMessage] = useState<string | null>(null);

  // Server & ToyyibPay configuration state
  const [serverConfig, setServerConfig] = useState({
    isSandbox: true,
    isConfigured: false,
    appUrl: ''
  });

  // Save cart to localStorage
  useEffect(() => {
    try {
      localStorage.setItem('jomgame_cart', JSON.stringify(cart));
    } catch {
      // ignore
    }
  }, [cart]);

  const showToast = (msg: string) => {
    setToastMessage(msg);
    setTimeout(() => setToastMessage(null), 3000);
  };

  // Fetch games, server config, and orders
  const loadOrders = async () => {
    try {
      const res = await fetch('/api/orders');
      if (res.ok) {
        const data = await res.json();
        setOrders(data);
      }
    } catch {
      // Server might still be booting
    }
  };

  useEffect(() => {
    fetch('/api/config')
      .then(res => res.json())
      .then(data => setServerConfig(data))
      .catch(() => {});

    fetch('/api/games')
      .then(res => res.json())
      .then(data => {
        if (Array.isArray(data) && data.length > 0) {
          setGames(data);
        }
      })
      .catch(() => {});

    loadOrders();

    // Check URL parameters for ToyyibPay return redirects
    const params = new URLSearchParams(window.location.search);
    const viewParam = params.get('view');
    const orderIdParam = params.get('order_id');
    const billCodeParam = params.get('bill_code') || params.get('billcode');

    if (viewParam === 'simulator' && orderIdParam && billCodeParam) {
      setSimulatorState({ orderId: orderIdParam, billCode: billCodeParam });
    } else if (viewParam === 'order-status' || orderIdParam) {
      setActiveTab('library');
      loadOrders();
    }
  }, []);

  // Cart operations
  const handleAddToCart = (game: Game) => {
    playSound.click();
    setCart(prev => {
      const exists = prev.find(item => item.game.id === game.id);
      if (exists) {
        return prev;
      }
      return [...prev, { game, quantity: 1 }];
    });
    showToast(`"${game.title}" telah ditambah ke troli!`);
  };

  const handleRemoveFromCart = (gameId: string) => {
    playSound.click();
    setCart(prev => prev.filter(item => item.game.id !== gameId));
  };

  const handleClearCart = () => {
    setCart([]);
  };

  const handleBuyNow = (game: Game) => {
    playSound.click();
    setCart(prev => {
      const exists = prev.find(item => item.game.id === game.id);
      if (exists) return prev;
      return [...prev, { game, quantity: 1 }];
    });
    setIsCheckoutOpen(true);
  };

  const handleOpenSimulator = (orderId: string, billCode: string) => {
    const targetOrder = orders.find(o => o.orderId === orderId);
    setSimulatorState({
      orderId,
      billCode,
      totalAmount: targetOrder?.totalAmount
    });
  };

  const handlePaymentCompleted = (orderId: string) => {
    setSimulatorState(null);
    setIsCheckoutOpen(false);
    setCart([]);
    loadOrders();
    setActiveTab('library');
    showToast('Tahniah! Bayaran FPX ToyyibPay anda berjaya disahkan.');
  };

  // Filter & sorting logic
  const categories = ['Semua', 'Aksi', 'Arcade', 'Teka-Teki', 'Retro', 'Kasual', 'RPG'];

  const filteredGames = games
    .filter(game => {
      const matchesCategory = selectedCategory === 'Semua' || game.category === selectedCategory;
      const matchesSearch =
        game.title.toLowerCase().includes(searchQuery.toLowerCase()) ||
        game.description.toLowerCase().includes(searchQuery.toLowerCase()) ||
        game.category.toLowerCase().includes(searchQuery.toLowerCase());
      return matchesCategory && matchesSearch;
    })
    .sort((a, b) => {
      if (sortBy === 'price-asc') return a.price - b.price;
      if (sortBy === 'price-desc') return b.price - a.price;
      if (sortBy === 'rating') return b.rating - a.rating;
      return b.reviewsCount - a.reviewsCount; // popular
    });

  return (
    <div className="min-h-screen bg-slate-950 text-slate-100 flex flex-col font-sans selection:bg-indigo-600 selection:text-white">
      {/* Toast Notification */}
      {toastMessage && (
        <div className="fixed bottom-5 right-5 z-50 px-4 py-3 rounded-xl bg-indigo-600 text-white font-medium text-xs shadow-2xl flex items-center gap-2 border border-indigo-400 animate-in slide-in-from-bottom-5">
          <Check className="w-4 h-4 text-emerald-300" />
          <span>{toastMessage}</span>
        </div>
      )}

      {/* Main Navigation Bar */}
      <Navbar
        cartItems={cart}
        onOpenCart={() => setIsCartOpen(true)}
        activeTab={activeTab}
        setActiveTab={setActiveTab}
        isSandbox={serverConfig.isSandbox}
        isConfigured={serverConfig.isConfigured}
      />

      {/* View routing */}
      <main className="flex-1">
        {activeTab === 'catalog' && (
          <div>
            {/* Hero Banner */}
            <HeroSection
              onExploreClick={() => {
                const el = document.getElementById('catalog-section');
                if (el) el.scrollIntoView({ behavior: 'smooth' });
              }}
              onOpenCloudRunGuide={() => setActiveTab('cloudrun')}
            />

            {/* Catalog Section */}
            <div id="catalog-section" className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-12 space-y-8">
              {/* Filter, Search & Sort Bar */}
              <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 p-4 rounded-2xl bg-slate-900/80 border border-slate-800 backdrop-blur-sm">
                {/* Categories */}
                <div className="flex items-center gap-1.5 overflow-x-auto pb-2 lg:pb-0 scrollbar-none">
                  {categories.map(cat => (
                    <button
                      key={cat}
                      onClick={() => setSelectedCategory(cat)}
                      className={`px-3.5 py-1.5 rounded-xl text-xs font-bold whitespace-nowrap transition ${
                        selectedCategory === cat
                          ? 'bg-indigo-600 text-white shadow-sm'
                          : 'bg-slate-800/80 text-slate-400 hover:text-white hover:bg-slate-800'
                      }`}
                    >
                      {cat}
                    </button>
                  ))}
                </div>

                {/* Search & Sort */}
                <div className="flex items-center gap-2.5">
                  <div className="relative flex-1 sm:w-64">
                    <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                    <input
                      type="text"
                      value={searchQuery}
                      onChange={e => setSearchQuery(e.target.value)}
                      placeholder="Cari game PWA..."
                      className="w-full pl-9 pr-3 py-1.5 text-xs rounded-xl bg-slate-950 border border-slate-700 text-white placeholder-slate-500 focus:outline-none focus:border-indigo-500"
                    />
                  </div>

                  <div className="flex items-center gap-1.5 shrink-0">
                    <SlidersHorizontal className="w-3.5 h-3.5 text-slate-400" />
                    <select
                      value={sortBy}
                      onChange={e => setSortBy(e.target.value as typeof sortBy)}
                      className="px-2.5 py-1.5 rounded-xl bg-slate-950 border border-slate-700 text-xs text-white focus:outline-none focus:border-indigo-500"
                    >
                      <option value="popular">Paling Popular</option>
                      <option value="rating">Rating Tertinggi</option>
                      <option value="price-asc">Harga: Rendah ke Tinggi</option>
                      <option value="price-desc">Harga: Tinggi ke Rendah</option>
                    </select>
                  </div>
                </div>
              </div>

              {/* Games Grid */}
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
                {filteredGames.map(game => (
                  <GameCard
                    key={game.id}
                    game={game}
                    isInCart={cart.some(item => item.game.id === game.id)}
                    onAddToCart={handleAddToCart}
                    onOpenDemo={g => setDemoGame(g)}
                    onOpenDetails={g => setDetailsGame(g)}
                    onBuyNow={handleBuyNow}
                  />
                ))}
              </div>

              {filteredGames.length === 0 && (
                <div className="text-center py-16 bg-slate-900/50 rounded-2xl border border-slate-800 p-8">
                  <p className="text-slate-400 text-sm">Tiada permainan ditemui untuk carian "{searchQuery}".</p>
                  <button
                    onClick={() => {
                      setSearchQuery('');
                      setSelectedCategory('Semua');
                    }}
                    className="mt-3 px-4 py-2 rounded-xl bg-slate-800 text-xs font-semibold text-indigo-400 hover:text-indigo-300"
                  >
                    Tetapkan Semula Penapis
                  </button>
                </div>
              )}
            </div>
          </div>
        )}

        {/* View: My Library & License Keys */}
        {activeTab === 'library' && (
          <OrderLibraryView
            orders={orders}
            onPlayGame={(game, key) => setPlayingGame({ game, licenseKey: key })}
            onOpenSimulator={handleOpenSimulator}
            onRefreshOrders={loadOrders}
          />
        )}

        {/* View: Cloud Run & ToyyibPay deployment hub */}
        {activeTab === 'cloudrun' && (
          <CloudRunGuideModal />
        )}
      </main>

      {/* Footer */}
      <footer className="bg-slate-950 border-t border-slate-900 text-slate-400 text-xs py-10 mt-16">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 space-y-6">
          <div className="flex flex-col md:flex-row items-center justify-between gap-4">
            <div className="flex items-center space-x-2">
              <span className="font-extrabold text-white text-base">JomGame PWA</span>
              <span className="text-slate-600">|</span>
              <span className="text-slate-400">Platform E-Dagang Permainan PWA & Gateway ToyyibPay Malaysia</span>
            </div>

            <div className="flex items-center gap-4 text-[11px]">
              <span className="px-2 py-1 rounded bg-slate-900 text-slate-300 border border-slate-800">
                FPX ToyyibPay Ready
              </span>
              <span className="px-2 py-1 rounded bg-slate-900 text-slate-300 border border-slate-800">
                Google Cloud Run Container
              </span>
              <span className="px-2 py-1 rounded bg-slate-900 text-slate-300 border border-slate-800">
                100% Offline PWA
              </span>
            </div>
          </div>

          <div className="pt-4 border-t border-slate-900 flex flex-col sm:flex-row items-center justify-between text-[11px] text-slate-500 gap-2">
            <p>© {new Date().getFullYear()} JomGame Store. Hak cipta terpelihara. Dibina dengan Vite, React, Node.js Express & ToyyibPay.</p>
            <div className="flex items-center gap-4">
              <button onClick={() => setActiveTab('cloudrun')} className="hover:text-slate-300 transition">
                Panduan Cloud Run
              </button>
              <button onClick={() => setActiveTab('library')} className="hover:text-slate-300 transition">
                Kunci Lesen Saya
              </button>
            </div>
          </div>
        </div>
      </footer>

      {/* Modals & Drawers */}
      <CartDrawer
        isOpen={isCartOpen}
        onClose={() => setIsCartOpen(false)}
        items={cart}
        onRemoveItem={handleRemoveFromCart}
        onClearCart={handleClearCart}
        onProceedToCheckout={coupon => {
          setCheckoutCoupon(coupon);
          setIsCheckoutOpen(true);
        }}
      />

      <CheckoutModal
        isOpen={isCheckoutOpen}
        onClose={() => setIsCheckoutOpen(false)}
        items={cart}
        couponCode={checkoutCoupon}
        onPaymentSuccess={handlePaymentCompleted}
        onOpenSimulator={handleOpenSimulator}
        isSandbox={serverConfig.isSandbox}
        isConfigured={serverConfig.isConfigured}
      />

      {simulatorState && (
        <ToyyibPaySimulatorModal
          orderId={simulatorState.orderId}
          billCode={simulatorState.billCode}
          totalAmount={simulatorState.totalAmount}
          onClose={() => setSimulatorState(null)}
          onPaymentCompleted={handlePaymentCompleted}
        />
      )}

      {detailsGame && (
        <GameDetailsModal
          game={detailsGame}
          isInCart={cart.some(item => item.game.id === detailsGame.id)}
          onClose={() => setDetailsGame(null)}
          onAddToCart={handleAddToCart}
          onOpenDemo={g => setDemoGame(g)}
          onBuyNow={handleBuyNow}
        />
      )}

      {demoGame && (
        <PlayableDemoModal
          game={demoGame}
          onClose={() => setDemoGame(null)}
          onAddToCart={handleAddToCart}
          onBuyNow={handleBuyNow}
        />
      )}

      {playingGame && (
        <FullGamePlayerModal
          game={playingGame.game}
          licenseKey={playingGame.licenseKey}
          onClose={() => setPlayingGame(null)}
        />
      )}
    </div>
  );
}
