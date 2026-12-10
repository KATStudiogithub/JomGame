import React, { useState, useEffect, useCallback } from 'react';
import { Navbar, ActiveViewTab } from './components/Navbar';
import { HeroSection } from './components/HeroSection';
import { GameCard } from './components/GameCard';
import { GameDetailsModal } from './components/GameDetailsModal';
import { PlayableDemoModal } from './components/PlayableDemoModal';
import { FullGamePlayerModal } from './components/FullGamePlayerModal';
import { CartDrawer } from './components/CartDrawer';
import { CheckoutModal } from './components/CheckoutModal';
import { ToyyibPaySimulatorModal } from './components/ToyyibPaySimulatorModal';
import { OrderLibraryView } from './components/OrderLibraryView';
import { AdminLoginView } from './components/AdminLoginView';
import { AdminDashboardView } from './components/AdminDashboardView';
import { ExclusiveAccessView } from './components/ExclusiveAccessView';
import { PWA_GAMES } from './data/games';
import { Game, CartItem, Order } from './types';
import { Search, SlidersHorizontal, Check, Lock } from 'lucide-react';
import { playSound } from './utils/audio';

const CUSTOMER_ORDERS_STORAGE_KEY = 'jomgame_my_orders';

function readStoredCustomerOrderIds(): string[] {
  try {
    const raw = localStorage.getItem(CUSTOMER_ORDERS_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed.filter((id): id is string => typeof id === 'string') : [];
  } catch {
    return [];
  }
}

function appendStoredCustomerOrderId(orderId: string): string[] {
  const existing = readStoredCustomerOrderIds();
  if (existing.includes(orderId)) return existing;
  const updated = [orderId, ...existing].slice(0, 50);
  try {
    localStorage.setItem(CUSTOMER_ORDERS_STORAGE_KEY, JSON.stringify(updated));
  } catch {
    // ignore
  }
  return updated;
}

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
  const [activeTab, setActiveTab] = useState<ActiveViewTab>('catalog');
  const [selectedCategory, setSelectedCategory] = useState<string>('Semua');
  const [searchQuery, setSearchQuery] = useState('');
  const [sortBy, setSortBy] = useState<'popular' | 'price-asc' | 'price-desc' | 'rating'>('popular');

  // Admin auth status verified via server HttpOnly cookie (persists across reloads until explicit logout)
  const [isAdminAuthenticated, setIsAdminAuthenticated] = useState(false);
  const [isCheckingAdminSession, setIsCheckingAdminSession] = useState(true);
  const [adminSessionNotice, setAdminSessionNotice] = useState<string | null>(null);

  // Modals & exclusive access link state
  const [detailsGame, setDetailsGame] = useState<Game | null>(null);
  const [demoGame, setDemoGame] = useState<Game | null>(null);
  const [accessTokenParam, setAccessTokenParam] = useState<string | null>(null);
  const [playingGame, setPlayingGame] = useState<{
    game: Game;
    licenseKey: string;
    orderId?: string;
    playSrc?: string | null;
    expiresAt?: string | null;
  } | null>(null);
  const [isCartOpen, setIsCartOpen] = useState(false);
  const [isCheckoutOpen, setIsCheckoutOpen] = useState(false);
  const [checkoutCoupon, setCheckoutCoupon] = useState<string | undefined>();
  const [simulatorState, setSimulatorState] = useState<{ orderId: string; billCode: string; totalAmount?: number } | null>(null);
  const [toastMessage, setToastMessage] = useState<string | null>(null);

  // Minimal public checkout mode flags
  const [serverConfig, setServerConfig] = useState({
    isSandbox: true,
    isConfigured: false
  });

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

  const loadOrders = useCallback(async (extraOrderId?: string) => {
    try {
      const ids = extraOrderId ? appendStoredCustomerOrderId(extraOrderId) : readStoredCustomerOrderIds();
      const query = ids.length > 0 ? `?ids=${encodeURIComponent(ids.join(','))}` : '';
      const res = await fetch(`/api/orders${query}`);
      if (res.ok) {
        const data = await res.json();
        setOrders(data);
      }
    } catch {
      // Server might still be booting
    }
  }, []);

  const loadGames = useCallback(async () => {
    try {
      const res = await fetch('/api/games');
      if (res.ok) {
        const data = await res.json();
        if (Array.isArray(data)) {
          setGames(data);
        }
      }
    } catch {
      // ignore
    }
  }, []);

  useEffect(() => {
    fetch('/api/config')
      .then(res => res.json())
      .then(data =>
        setServerConfig({
          isSandbox: Boolean(data.isSandbox),
          isConfigured: Boolean(data.isConfigured)
        })
      )
      .catch(() => {});

    loadGames();

    fetch('/api/admin/session', { credentials: 'include' })
      .then(res => (res.ok ? res.json() : { authenticated: false }))
      .then(data => {
        setIsAdminAuthenticated(Boolean(data?.authenticated));
      })
      .catch(() => {})
      .finally(() => {
        setIsCheckingAdminSession(false);
      });

    const params = new URLSearchParams(window.location.search);
    const viewParam = params.get('view');
    const orderIdParam = params.get('order_id');
    const billCodeParam = params.get('bill_code') || params.get('billcode');
    const adminParam = params.get('admin');
    const tokenParam = params.get('access_token');

    if (tokenParam) {
      setAccessTokenParam(tokenParam);
    }

    if (adminParam === '1' || window.location.hash === '#admin') {
      setActiveTab('admin');
    }

    if (orderIdParam) {
      appendStoredCustomerOrderId(orderIdParam);
    }

    loadOrders(orderIdParam || undefined);

    if (viewParam === 'simulator' && orderIdParam && billCodeParam) {
      setSimulatorState({ orderId: orderIdParam, billCode: billCodeParam });
    } else if (viewParam === 'order-status' || orderIdParam) {
      setActiveTab('library');
    }
  }, [loadOrders, loadGames]);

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
    appendStoredCustomerOrderId(orderId);
    const targetOrder = orders.find(o => o.orderId === orderId);
    setSimulatorState({
      orderId,
      billCode,
      totalAmount: targetOrder?.totalAmount
    });
  };

  const handlePaymentCompleted = (orderId: string) => {
    appendStoredCustomerOrderId(orderId);
    setSimulatorState(null);
    setIsCheckoutOpen(false);
    setCart([]);
    loadOrders(orderId);
    setActiveTab('library');
    showToast('Tahniah! Bayaran FPX anda berjaya disahkan.');
  };

  const handleAdminAuthenticated = () => {
    setIsAdminAuthenticated(true);
    setAdminSessionNotice(null);
    setActiveTab('admin');
    showToast('Log masuk pentadbir berjaya.');
  };

  useEffect(() => {
    if (isCheckingAdminSession) return;
    if (activeTab === 'admin' && isAdminAuthenticated) {
      if (window.location.hash !== '#admin') {
        window.history.replaceState(null, '', '#admin');
      }
    } else if (window.location.hash === '#admin' && activeTab !== 'admin') {
      window.history.replaceState(null, '', `${window.location.pathname}${window.location.search}`);
    }
  }, [activeTab, isAdminAuthenticated, isCheckingAdminSession]);

  const handleAdminLogout = async () => {
    try {
      await fetch('/api/admin/logout', {
        method: 'POST',
        credentials: 'include',
        headers: {
          'X-Requested-With': 'XMLHttpRequest'
        }
      });
    } catch {
      // ignore network error while clearing local UI state
    }
    setIsAdminAuthenticated(false);
    setAdminSessionNotice(null);
    setActiveTab('catalog');
    if (window.location.hash === '#admin') {
      window.history.replaceState(null, '', `${window.location.pathname}${window.location.search}`);
    }
    showToast('Anda telah log keluar daripada panel pentadbir.');
  };

  const handleAdminUnauthorized = () => {
    setIsAdminAuthenticated(false);
    setAdminSessionNotice('Sesi admin telah tamat tempoh. Sila log masuk semula.');
    setActiveTab('admin');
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
      return b.reviewsCount - a.reviewsCount;
    });

  const allowCustomerSimulator = !serverConfig.isConfigured || serverConfig.isSandbox;

  return (
    <div className="min-h-screen bg-slate-950 text-slate-100 flex flex-col font-sans selection:bg-indigo-600 selection:text-white">
      {/* Toast Notification */}
      {toastMessage && (
        <div className="fixed bottom-5 right-5 z-50 px-4 py-3 rounded-xl bg-indigo-600 text-white font-medium text-xs shadow-2xl flex items-center gap-2 border border-indigo-400">
          <Check className="w-4 h-4 text-emerald-300" />
          <span>{toastMessage}</span>
        </div>
      )}

      {/* Main Navigation Bar */}
      <Navbar
        cartItems={cart}
        onOpenCart={() => setIsCartOpen(true)}
        activeTab={activeTab}
        setActiveTab={tab => {
          if (accessTokenParam) {
            setAccessTokenParam(null);
            window.history.replaceState(null, '', window.location.pathname);
          }
          setActiveTab(tab);
        }}
        isAdminAuthenticated={isAdminAuthenticated}
      />

      {/* View routing */}
      <main className="flex-1">
        {accessTokenParam ? (
          <ExclusiveAccessView
            accessToken={accessTokenParam}
            onLaunchGame={launch => setPlayingGame(launch)}
            onBackToStore={() => {
              setAccessTokenParam(null);
              window.history.replaceState(null, '', window.location.pathname);
              setActiveTab('catalog');
            }}
          />
        ) : (
          <>
            {activeTab === 'catalog' && (
          <div>
            <HeroSection
              onExploreClick={() => {
                const el = document.getElementById('catalog-section');
                if (el) el.scrollIntoView({ behavior: 'smooth' });
              }}
            />

            <div id="catalog-section" className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-12 space-y-8">
              {/* Filter, Search & Sort Bar */}
              <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 p-4 rounded-2xl bg-slate-900/80 border border-slate-800 backdrop-blur-sm">
                <div className="flex items-center gap-1.5 overflow-x-auto pb-2 lg:pb-0 scrollbar-none">
                  {categories.map(cat => (
                    <button
                      type="button"
                      key={cat}
                      onClick={() => setSelectedCategory(cat)}
                      className={`px-3.5 py-1.5 rounded-xl text-xs font-bold whitespace-nowrap shrink-0 transition ${
                        selectedCategory === cat
                          ? 'bg-indigo-600 text-white shadow-sm'
                          : 'bg-slate-800/80 text-slate-400 hover:text-white hover:bg-slate-800'
                      }`}
                    >
                      {cat}
                    </button>
                  ))}
                </div>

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
                    type="button"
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

        {/* View: Customer Library & License Keys */}
        {activeTab === 'library' && (
          <OrderLibraryView
            orders={orders}
            onPlayGame={async (game, key, orderId) => {
              if (!orderId) {
                setPlayingGame({ game, licenseKey: key });
                return;
              }
              try {
                const res = await fetch(
                  `/api/access-pass?orderId=${encodeURIComponent(orderId)}&gameId=${encodeURIComponent(game.id)}&license=${encodeURIComponent(key)}`
                );
                const body = await res.json().catch(() => ({}));
                if (!res.ok || !body.valid) {
                  showToast(body.error || 'Tempoh akses permainan ini telah tamat.');
                  loadOrders();
                  return;
                }
                setPlayingGame({
                  game: body.game || game,
                  licenseKey: key,
                  orderId,
                  playSrc: body.playSrc ?? null,
                  expiresAt: body.expiresAt ?? null
                });
              } catch {
                showToast('Gagal mengesahkan akses permainan dengan pelayan.');
              }
            }}
            onOpenSimulator={handleOpenSimulator}
            onRefreshOrders={() => loadOrders()}
            allowSimulator={allowCustomerSimulator}
          />
        )}

        {/* View: Protected Admin Login / Admin Dashboard */}
        {activeTab === 'admin' && (
          isCheckingAdminSession ? (
            <div className="max-w-md mx-auto px-4 py-20 text-center space-y-3">
              <div className="w-8 h-8 border-2 border-indigo-500 border-t-transparent rounded-full animate-spin mx-auto" />
              <p className="text-xs text-slate-400">Menyemak sesi pentadbir...</p>
            </div>
          ) : isAdminAuthenticated ? (
            <AdminDashboardView
              onLogout={handleAdminLogout}
              onUnauthorized={handleAdminUnauthorized}
              onBackToStore={() => setActiveTab('catalog')}
              onCatalogUpdated={loadGames}
            />
          ) : (
            <AdminLoginView
              onAuthenticated={handleAdminAuthenticated}
              onBackToStore={() => setActiveTab('catalog')}
              sessionExpiredMessage={adminSessionNotice}
            />
          )
        )}
          </>
        )}
      </main>

      {/* Clean Customer Footer (no developer/admin guides exposed) */}
      <footer className="bg-slate-950 border-t border-slate-900 text-slate-400 text-xs py-10 mt-16">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 space-y-6">
          <div className="flex flex-col md:flex-row items-center justify-between gap-4">
            <div className="flex items-center space-x-2">
              <span className="font-extrabold text-white text-base">JomGame</span>
              <span className="text-slate-600">|</span>
              <span className="text-slate-400">Kedai Permainan Digital PWA Rasmi Malaysia</span>
            </div>

            <div className="flex items-center gap-3 text-[11px] text-slate-400">
              <span>Bayaran FPX Selamat</span>
              <span aria-hidden="true">·</span>
              <span>Main Luar Talian</span>
              <span aria-hidden="true">·</span>
              <span>Kunci Lesen Serta-Merta</span>
            </div>
          </div>

          <div className="pt-4 border-t border-slate-900 flex flex-col sm:flex-row items-center justify-between text-[11px] text-slate-500 gap-2">
            <p>© {new Date().getFullYear()} JomGame Store. Hak cipta terpelihara.</p>
            <div className="flex items-center gap-4">
              <button
                type="button"
                onClick={() => setActiveTab('library')}
                className="hover:text-slate-300 transition whitespace-nowrap shrink-0"
              >
                Kunci Lesen Saya
              </button>
              <button
                type="button"
                onClick={() => setActiveTab('admin')}
                className="inline-flex items-center gap-1 hover:text-slate-300 transition whitespace-nowrap shrink-0"
              >
                <Lock className="w-3 h-3" />
                {isAdminAuthenticated ? 'Panel Admin' : 'Log Masuk Admin'}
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
          orderId={playingGame.orderId}
          playSrc={playingGame.playSrc}
          expiresAt={playingGame.expiresAt}
          onClose={() => setPlayingGame(null)}
        />
      )}
    </div>
  );
}

