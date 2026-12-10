import React, { useState, useEffect } from 'react';
import { Gamepad2 } from 'lucide-react';

interface GameCoverImageProps {
  src?: string;
  alt: string;
  icon?: string;
  className?: string;
}

export const GameCoverImage: React.FC<GameCoverImageProps> = ({
  src,
  alt,
  icon = '🎮',
  className = 'w-full h-full object-cover'
}) => {
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    setFailed(false);
  }, [src]);

  if (!src || failed) {
    return (
      <div
        aria-label={alt}
        className="w-full h-full bg-gradient-to-br from-slate-800 via-slate-900 to-indigo-950 flex flex-col items-center justify-center gap-2 text-slate-300 p-4 select-none"
      >
        <span className="text-3xl leading-none" aria-hidden="true">
          {icon || <Gamepad2 className="w-8 h-8 text-indigo-400" />}
        </span>
        <span className="text-[11px] font-semibold text-slate-400 text-center line-clamp-1 max-w-[90%]">
          {alt}
        </span>
      </div>
    );
  }

  return (
    <img
      src={src}
      alt={alt}
      loading="lazy"
      referrerPolicy="no-referrer"
      onError={() => setFailed(true)}
      className={className}
    />
  );
};
