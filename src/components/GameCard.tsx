import React from 'react';
import { Star, Play, ShoppingCart, Check, HardDrive, WifiOff } from 'lucide-react';
import { Game } from '../types';
import { GameCoverImage } from './GameCoverImage';

interface GameCardProps {
  game: Game;
  isInCart: boolean;
  onAddToCart: (game: Game) => void;
  onOpenDemo: (game: Game) => void;
  onOpenDetails: (game: Game) => void;
  onBuyNow: (game: Game) => void;
}

export const GameCard: React.FC<GameCardProps> = ({
  game,
  isInCart,
  onAddToCart,
  onOpenDemo,
  onOpenDetails,
  onBuyNow
}) => {
  const discountPercent = game.originalPrice
    ? Math.round(((game.originalPrice - game.price) / game.originalPrice) * 100)
    : 0;

  return (
    <div className="group relative bg-slate-900/90 rounded-2xl border border-slate-800 hover:border-indigo-500/50 transition-all duration-300 overflow-hidden flex flex-col shadow-lg hover:shadow-indigo-500/10 hover:-translate-y-1">
      {/* Cover Image & Badges */}
      <div className="relative aspect-[16/9] w-full overflow-hidden bg-slate-950">
        <GameCoverImage
          src={game.coverImage}
          alt={game.title}
          icon={game.icon}
          className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-500"
        />
        <div className="absolute inset-0 bg-gradient-to-t from-slate-900 via-transparent to-transparent opacity-80 pointer-events-none" />

        {/* Top Badges */}
        <div className="absolute top-3 left-3 flex flex-wrap gap-1.5 items-center">
          <span className="px-2.5 py-1 rounded-md text-xs font-bold uppercase tracking-wider bg-indigo-600/90 text-white backdrop-blur shadow-sm">
            {game.category}
          </span>
          {discountPercent > 0 && (
            <span className="px-2 py-0.5 rounded-md text-xs font-black bg-rose-600 text-white shadow-sm">
              -{discountPercent}%
            </span>
          )}
          {game.badge && (
            <span className="px-2 py-0.5 rounded-md text-[11px] font-bold bg-amber-500/90 text-slate-950 shadow-sm">
              {game.badge}
            </span>
          )}
        </div>

        {/* Offline & File Size pill */}
        <div className="absolute bottom-2.5 right-3 flex items-center gap-2">
          <span className="px-2 py-0.5 rounded bg-slate-900/85 backdrop-blur text-[10px] font-mono text-emerald-400 border border-slate-700 flex items-center gap-1">
            <WifiOff className="w-3 h-3" />
            Offline OK
          </span>
          <span className="px-2 py-0.5 rounded bg-slate-900/85 backdrop-blur text-[10px] font-mono text-slate-300 border border-slate-700 flex items-center gap-1">
            <HardDrive className="w-3 h-3 text-indigo-400" />
            {game.fileSize}
          </span>
        </div>
      </div>

      {/* Body Content */}
      <div className="p-5 flex-1 flex flex-col justify-between">
        <div>
          {/* Rating & Review */}
          <div className="flex items-center justify-between mb-2">
            <div className="flex items-center space-x-1.5 text-amber-400">
              <Star className="w-4 h-4 fill-amber-400" />
              <span className="text-xs font-bold text-slate-200">{game.rating.toFixed(1)}</span>
              <span className="text-[11px] text-slate-400">({game.reviewsCount})</span>
            </div>
            <span className="text-[11px] text-slate-400 font-medium">{game.players}</span>
          </div>

          {/* Title */}
          <h3
            onClick={() => onOpenDetails(game)}
            className="text-base font-bold text-white group-hover:text-indigo-400 transition-colors line-clamp-1 cursor-pointer"
          >
            {game.title}
          </h3>

          {/* Short Description */}
          <p className="text-xs text-slate-400 mt-1 line-clamp-2 leading-relaxed">
            {game.description}
          </p>
        </div>

        {/* Pricing & Actions */}
        <div className="mt-5 pt-4 border-t border-slate-800">
          <div className="flex items-baseline justify-between mb-3">
            <div>
              <span className="text-[11px] text-slate-400 block font-medium">Harga Sekali Bayar</span>
              <div className="flex items-baseline gap-2">
                <span className="text-xl font-black text-white">
                  RM {game.price.toFixed(2)}
                </span>
                {game.originalPrice && (
                  <span className="text-xs text-slate-500 line-through">
                    RM {game.originalPrice.toFixed(2)}
                  </span>
                )}
              </div>
            </div>

            {/* Quick Demo Button */}
            {game.demoAvailable && (
              <button
                onClick={() => onOpenDemo(game)}
                className="px-3 py-1.5 rounded-lg bg-indigo-500/10 hover:bg-indigo-500/20 text-indigo-300 border border-indigo-500/30 text-xs font-semibold flex items-center gap-1 transition"
              >
                <Play className="w-3.5 h-3.5 fill-current" />
                Cuba Demo
              </button>
            )}
          </div>

          <div className="grid grid-cols-2 gap-2">
            <button
              onClick={() => onAddToCart(game)}
              className={`w-full py-2 px-3 rounded-xl text-xs font-bold flex items-center justify-center gap-1.5 border transition ${
                isInCart
                  ? 'bg-emerald-500/10 border-emerald-500/30 text-emerald-400'
                  : 'bg-slate-800 hover:bg-slate-700/80 border-slate-700 text-slate-200'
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
              onClick={() => onBuyNow(game)}
              className="w-full py-2 px-3 rounded-xl text-xs font-bold bg-indigo-600 hover:bg-indigo-500 text-white shadow-md shadow-indigo-600/20 transition flex items-center justify-center gap-1"
            >
              Beli Terus
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
