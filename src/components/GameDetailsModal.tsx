import React from 'react';
import { X, Play, ShoppingCart, Check, Star, HardDrive, WifiOff, ShieldCheck, Zap } from 'lucide-react';
import { Game } from '../types';
import { GameCoverImage } from './GameCoverImage';

interface GameDetailsModalProps {
  game: Game | null;
  isInCart: boolean;
  onClose: () => void;
  onAddToCart: (game: Game) => void;
  onOpenDemo: (game: Game) => void;
  onBuyNow: (game: Game) => void;
}

export const GameDetailsModal: React.FC<GameDetailsModalProps> = ({
  game,
  isInCart,
  onClose,
  onAddToCart,
  onOpenDemo,
  onBuyNow
}) => {
  if (!game) return null;

  const discountPercent = game.originalPrice
    ? Math.round(((game.originalPrice - game.price) / game.originalPrice) * 100)
    : 0;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-sm animate-in fade-in">
      <div className="bg-slate-900 border border-slate-700 rounded-2xl w-full max-w-2xl overflow-hidden shadow-2xl flex flex-col max-h-[92vh]">
        {/* Banner with cover */}
        <div className="relative aspect-[16/8] w-full bg-slate-950 overflow-hidden">
          <GameCoverImage
            src={game.coverImage}
            alt={game.title}
            icon={game.icon}
            className="w-full h-full object-cover"
          />
          <div className="absolute inset-0 bg-gradient-to-t from-slate-900 via-slate-900/40 to-transparent pointer-events-none" />

          {/* Close Button */}
          <button
            onClick={onClose}
            aria-label="Tutup"
            className="absolute top-3 right-3 p-2 rounded-full bg-slate-900/80 hover:bg-slate-900 text-slate-300 hover:text-white transition"
          >
            <X className="w-5 h-5" />
          </button>

          {/* Badges in header */}
          <div className="absolute bottom-4 left-6 right-6 flex items-end justify-between">
            <div>
              <div className="flex items-center gap-2 mb-1.5">
                <span className="px-2.5 py-0.5 rounded text-xs font-bold uppercase tracking-wider bg-indigo-600 text-white">
                  {game.category}
                </span>
                {discountPercent > 0 && (
                  <span className="px-2 py-0.5 rounded text-xs font-black bg-rose-600 text-white">
                    -{discountPercent}%
                  </span>
                )}
                <span className="px-2 py-0.5 rounded bg-emerald-500/20 text-emerald-400 text-xs font-semibold border border-emerald-500/30 flex items-center gap-1">
                  <WifiOff className="w-3 h-3" />
                  PWA Offline Ready
                </span>
              </div>
              <h2 className="text-2xl font-black text-white">{game.title}</h2>
            </div>
          </div>
        </div>

        {/* Content Body */}
        <div className="overflow-y-auto p-6 space-y-5">
          {/* Rating, Players, File size row */}
          <div className="flex flex-wrap items-center justify-between gap-4 p-3.5 rounded-xl bg-slate-800/60 border border-slate-800 text-xs">
            <div className="flex items-center gap-1.5 text-amber-400">
              <Star className="w-4 h-4 fill-amber-400" />
              <span className="font-bold text-white text-sm">{game.rating.toFixed(1)}</span>
              <span className="text-slate-400">({game.reviewsCount} Ulasan)</span>
            </div>

            <div className="flex items-center gap-1.5 text-slate-300">
              <HardDrive className="w-4 h-4 text-indigo-400" />
              <span>Saiz Simpanan: <strong>{game.fileSize}</strong></span>
            </div>

            <div className="text-slate-300">
              <span>Sokongan: <strong>{game.players}</strong></span>
            </div>
          </div>

          {/* Detailed Descriptions */}
          <div className="space-y-2">
            <h4 className="text-xs font-bold uppercase tracking-wider text-indigo-300">
              Tentang Permainan
            </h4>
            <p className="text-xs sm:text-sm text-slate-300 leading-relaxed">
              {game.longDescription || game.description}
            </p>
          </div>

          {/* Key PWA Features */}
          <div className="space-y-2">
            <h4 className="text-xs font-bold uppercase tracking-wider text-indigo-300">
              Kelebihan Format PWA
            </h4>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs">
              {game.features.map((feature, idx) => (
                <div
                  key={idx}
                  className="p-2.5 rounded-lg bg-slate-800/40 border border-slate-800 flex items-center gap-2 text-slate-200"
                >
                  <Zap className="w-3.5 h-3.5 text-amber-400 shrink-0" />
                  <span>{feature}</span>
                </div>
              ))}
            </div>
          </div>

          {/* Screenshots */}
          {game.screenshots && game.screenshots.length > 0 && (
            <div className="space-y-2">
              <h4 className="text-xs font-bold uppercase tracking-wider text-indigo-300">
                Tangkapan Skrin (Gameplay)
              </h4>
              <div className="grid grid-cols-2 gap-3">
                {game.screenshots.map((src, i) => (
                  <img
                    key={i}
                    src={src}
                    alt={`Screenshot ${i + 1}`}
                    referrerPolicy="no-referrer"
                    className="rounded-xl border border-slate-800 object-cover w-full h-32"
                  />
                ))}
              </div>
            </div>
          )}
        </div>

        {/* Footer Actions */}
        <div className="p-5 bg-slate-950 border-t border-slate-800 flex flex-col sm:flex-row items-center justify-between gap-4">
          <div className="flex items-baseline gap-2">
            <span className="text-2xl font-black text-white">RM {game.price.toFixed(2)}</span>
            {game.originalPrice && (
              <span className="text-xs text-slate-500 line-through">
                RM {game.originalPrice.toFixed(2)}
              </span>
            )}
            <span className="text-[11px] text-slate-400 ml-1">Bayaran sekali sahaja</span>
          </div>

          <div className="flex items-center gap-2.5 w-full sm:w-auto">
            {game.demoAvailable && (
              <button
                onClick={() => {
                  onClose();
                  onOpenDemo(game);
                }}
                className="flex-1 sm:flex-none px-4 py-2.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-indigo-300 text-xs font-bold border border-slate-700 flex items-center justify-center gap-1.5 transition"
              >
                <Play className="w-3.5 h-3.5 fill-current" />
                Cuba Demo
              </button>
            )}

            <button
              onClick={() => onAddToCart(game)}
              className={`flex-1 sm:flex-none px-4 py-2.5 rounded-xl text-xs font-bold border transition flex items-center justify-center gap-1.5 ${
                isInCart
                  ? 'bg-emerald-500/10 border-emerald-500/30 text-emerald-400'
                  : 'bg-slate-800 hover:bg-slate-700 border-slate-700 text-slate-200'
              }`}
            >
              {isInCart ? (
                <>
                  <Check className="w-3.5 h-3.5" />
                  Dalam Troli
                </>
              ) : (
                <>
                  <ShoppingCart className="w-3.5 h-3.5" />
                  + Troli
                </>
              )}
            </button>

            <button
              onClick={() => {
                onClose();
                onBuyNow(game);
              }}
              className="flex-1 sm:flex-none px-5 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-bold shadow-md shadow-indigo-600/30 transition flex items-center justify-center gap-1.5"
            >
              Beli Sekarang (ToyyibPay)
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
