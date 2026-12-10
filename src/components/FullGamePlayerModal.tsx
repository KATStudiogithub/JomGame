import React, { useEffect, useRef, useState } from 'react';
import { X, Volume2, VolumeX, Maximize, RotateCcw, ShieldCheck, Wifi, Award, ArrowLeft, ExternalLink, Timer, Lock } from 'lucide-react';
import { Game } from '../types';
import { playSound } from '../utils/audio';
import { sanitizeExternalHttpUrl } from '../utils/catalog';

interface FullGamePlayerModalProps {
  game: Game | null;
  licenseKey: string;
  orderId?: string;
  playSrc?: string | null;
  expiresAt?: string | null;
  onClose: () => void;
}

function formatRemainingShort(seconds: number): string {
  const s = Math.max(0, Math.floor(seconds));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const sec = s % 60;
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}:${String(sec).padStart(2, '0')}`;
}

export const FullGamePlayerModal: React.FC<FullGamePlayerModalProps> = ({
  game,
  licenseKey,
  orderId,
  playSrc,
  expiresAt,
  onClose
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const containerRef = useRef<HTMLDivElement | null>(null);
  const [score, setScore] = useState(0);
  const [highScore, setHighScore] = useState(0);
  const [isGameOver, setIsGameOver] = useState(false);
  const [soundOn, setSoundOn] = useState(true);
  const [remainingSeconds, setRemainingSeconds] = useState<number | null>(() => {
    if (!expiresAt) return null;
    const ms = Date.parse(expiresAt);
    return Number.isNaN(ms) ? null : Math.max(0, Math.floor((ms - Date.now()) / 1000));
  });
  const [isExpiredLock, setIsExpiredLock] = useState<boolean>(() => {
    if (!expiresAt) return false;
    const ms = Date.parse(expiresAt);
    return !Number.isNaN(ms) && Date.now() >= ms;
  });

  useEffect(() => {
    if (!expiresAt) {
      setRemainingSeconds(null);
      setIsExpiredLock(false);
      return;
    }
    const expiresMs = Date.parse(expiresAt);
    if (Number.isNaN(expiresMs)) return;

    const updateTimer = () => {
      const secs = Math.max(0, Math.floor((expiresMs - Date.now()) / 1000));
      setRemainingSeconds(secs);
      setIsExpiredLock(secs <= 0);
    };
    updateTimer();
    const timer = window.setInterval(updateTimer, 1000);
    return () => window.clearInterval(timer);
  }, [expiresAt]);

  const resolvedPlayExternalUrl =
    playSrc && playSrc.startsWith('http') ? sanitizeExternalHttpUrl(playSrc) : sanitizeExternalHttpUrl(game?.gameUrl);
  const hostedGameSrc =
    playSrc && playSrc.startsWith('/api/hosted-games/')
      ? playSrc
      : game?.hasHostedHtml
      ? `/api/hosted-games/${encodeURIComponent(game.id)}?orderId=${encodeURIComponent(orderId || '')}&license=${encodeURIComponent(licenseKey)}`
      : null;
  const usesIframePlayer = Boolean(hostedGameSrc || resolvedPlayExternalUrl);

  useEffect(() => {
    if (!game || usesIframePlayer) return;
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let animId: number;
    const width = 800;
    const height = 480;
    canvas.width = width;
    canvas.height = height;

    let isRunning = true;
    let localScore = 0;
    let localHighScore = 0;

    // Game loop setup for unlocked space defender with multiple wave stages!
    let playerX = width / 2;
    const playerY = height - 50;
    let bullets: { x: number; y: number; vy: number }[] = [];
    let enemies: { x: number; y: number; vx: number; vy: number; hp: number; maxHp: number; type: number }[] = [];
    let particles: { x: number; y: number; vx: number; vy: number; life: number; color: string }[] = [];
    let keys: Record<string, boolean> = {};
    let lastShot = 0;
    let spawnTimer = 0;

    const stars = Array.from({ length: 80 }).map(() => ({
      x: Math.random() * width,
      y: Math.random() * height,
      speed: 0.8 + Math.random() * 2.5,
      size: 1 + Math.random() * 2
    }));

    const onKeyDown = (e: KeyboardEvent) => {
      keys[e.code] = true;
      if (e.code === 'Space') e.preventDefault();
    };
    const onKeyUp = (e: KeyboardEvent) => {
      keys[e.code] = false;
    };

    const onMouseMove = (e: MouseEvent) => {
      const rect = canvas.getBoundingClientRect();
      const scaleX = canvas.width / rect.width;
      playerX = (e.clientX - rect.left) * scaleX;
      playerX = Math.max(25, Math.min(width - 25, playerX));
    };

    const onClick = () => {
      if (!isRunning) {
        isRunning = true;
        setIsGameOver(false);
        enemies = [];
        bullets = [];
        localScore = 0;
        setScore(0);
      } else {
        bullets.push({ x: playerX - 10, y: playerY - 10, vy: -9 });
        bullets.push({ x: playerX + 10, y: playerY - 10, vy: -9 });
        if (soundOn) playSound.laser();
      }
    };

    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    canvas.addEventListener('mousemove', onMouseMove);
    canvas.addEventListener('click', onClick);

    const loop = () => {
      ctx.fillStyle = '#060913';
      ctx.fillRect(0, 0, width, height);

      // Starfield
      ctx.fillStyle = '#64748b';
      stars.forEach(s => {
        s.y += s.speed;
        if (s.y > height) s.y = 0;
        ctx.fillRect(s.x, s.y, s.size, s.size);
      });

      if (isRunning) {
        if (keys['ArrowLeft'] || keys['KeyA']) playerX -= 7;
        if (keys['ArrowRight'] || keys['KeyD']) playerX += 7;
        if (keys['Space']) {
          const now = Date.now();
          if (now - lastShot > 160) {
            bullets.push({ x: playerX - 10, y: playerY - 10, vy: -9 });
            bullets.push({ x: playerX + 10, y: playerY - 10, vy: -9 });
            if (soundOn) playSound.laser();
            lastShot = now;
          }
        }
        playerX = Math.max(25, Math.min(width - 25, playerX));

        // Spawning
        spawnTimer++;
        if (spawnTimer > 35) {
          spawnTimer = 0;
          const isBoss = Math.random() < 0.15;
          enemies.push({
            x: 40 + Math.random() * (width - 80),
            y: -30,
            vx: (Math.random() - 0.5) * 3,
            vy: isBoss ? 1 : 2 + Math.random() * 1.5,
            hp: isBoss ? 5 : 1,
            maxHp: isBoss ? 5 : 1,
            type: isBoss ? 2 : 1
          });
        }

        // Bullets
        for (let i = bullets.length - 1; i >= 0; i--) {
          const b = bullets[i];
          b.y += b.vy;
          ctx.fillStyle = '#38bdf8';
          ctx.fillRect(b.x - 2, b.y, 4, 12);
          if (b.y < -20) bullets.splice(i, 1);
        }

        // Enemies
        for (let i = enemies.length - 1; i >= 0; i--) {
          const en = enemies[i];
          en.x += en.vx;
          en.y += en.vy;
          if (en.x < 30 || en.x > width - 30) en.vx *= -1;

          // Draw Enemy
          ctx.fillStyle = en.type === 2 ? '#e11d48' : '#8b5cf6';
          const size = en.type === 2 ? 24 : 14;
          ctx.beginPath();
          ctx.arc(en.x, en.y, size, 0, Math.PI * 2);
          ctx.fill();

          // Health bar for boss
          if (en.type === 2) {
            ctx.fillStyle = '#334155';
            ctx.fillRect(en.x - 20, en.y - 32, 40, 5);
            ctx.fillStyle = '#22c55e';
            ctx.fillRect(en.x - 20, en.y - 32, (en.hp / en.maxHp) * 40, 5);
          }

          // Bullet hits
          for (let j = bullets.length - 1; j >= 0; j--) {
            const b = bullets[j];
            if (Math.hypot(b.x - en.x, b.y - en.y) < size + 5) {
              en.hp--;
              bullets.splice(j, 1);
              if (soundOn) playSound.explosion();

              for (let p = 0; p < 6; p++) {
                particles.push({
                  x: en.x,
                  y: en.y,
                  vx: (Math.random() - 0.5) * 6,
                  vy: (Math.random() - 0.5) * 6,
                  life: 15,
                  color: en.type === 2 ? '#fb7185' : '#c084fc'
                });
              }

              if (en.hp <= 0) {
                localScore += en.type === 2 ? 500 : 150;
                setScore(localScore);
                if (localScore > localHighScore) {
                  localHighScore = localScore;
                  setHighScore(localHighScore);
                }
                enemies.splice(i, 1);
                break;
              }
            }
          }

          // Game over condition
          if (en && en.y > height - 40) {
            isRunning = false;
            setIsGameOver(true);
            if (soundOn) playSound.explosion();
          }
        }

        // Particles
        for (let i = particles.length - 1; i >= 0; i--) {
          const p = particles[i];
          p.x += p.vx;
          p.y += p.vy;
          p.life--;
          ctx.fillStyle = p.color;
          ctx.fillRect(p.x, p.y, 3, 3);
          if (p.life <= 0) particles.splice(i, 1);
        }
      }

      // Draw Player Ship (Upgraded Full Edition with dual cannons)
      ctx.fillStyle = '#4f46e5';
      ctx.beginPath();
      ctx.moveTo(playerX, playerY - 18);
      ctx.lineTo(playerX - 22, playerY + 14);
      ctx.lineTo(playerX, playerY + 8);
      ctx.lineTo(playerX + 22, playerY + 14);
      ctx.closePath();
      ctx.fill();

      // Dual cannons
      ctx.fillStyle = '#06b6d4';
      ctx.fillRect(playerX - 14, playerY - 10, 4, 16);
      ctx.fillRect(playerX + 10, playerY - 10, 4, 16);

      // Jet exhaust
      ctx.fillStyle = '#f59e0b';
      ctx.beginPath();
      ctx.moveTo(playerX - 8, playerY + 12);
      ctx.lineTo(playerX + 8, playerY + 12);
      ctx.lineTo(playerX, playerY + 24 + Math.random() * 8);
      ctx.fill();

      animId = requestAnimationFrame(loop);
    };

    animId = requestAnimationFrame(loop);

    return () => {
      cancelAnimationFrame(animId);
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
      canvas.removeEventListener('mousemove', onMouseMove);
      canvas.removeEventListener('click', onClick);
    };
  }, [game, soundOn, usesIframePlayer]);

  if (!game) return null;

  const toggleFullscreen = () => {
    if (!containerRef.current) return;
    if (!document.fullscreenElement) {
      containerRef.current.requestFullscreen().catch(() => {});
    } else {
      document.exitFullscreen().catch(() => {});
    }
  };

  return (
    <div
      ref={containerRef}
      className="fixed inset-0 z-50 bg-black flex flex-col justify-between overflow-hidden animate-in fade-in select-none"
    >
      {/* Top HUD */}
      <div className="bg-slate-900/90 border-b border-slate-800 px-4 py-3 flex items-center justify-between text-white backdrop-blur">
        <div className="flex items-center space-x-3">
          <button
            onClick={onClose}
            aria-label="Kembali ke Kedai"
            className="p-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300 hover:text-white flex items-center gap-1 text-xs font-semibold transition"
          >
            <ArrowLeft className="w-4 h-4" />
            <span>Kembali</span>
          </button>

          <div className="flex items-center gap-2">
            <span className="text-xl">{game.icon}</span>
            <div>
              <h3 className="text-sm font-bold leading-none">{game.title}</h3>
              <div className="flex items-center gap-2 text-[10px] text-emerald-400 mt-1">
                <ShieldCheck className="w-3 h-3" />
                <span>Lesen Disahkan: {licenseKey}</span>
              </div>
            </div>
          </div>
        </div>

        {/* Center Score (built-in player only) */}
        {!usesIframePlayer && (
          <div className="hidden sm:flex items-center gap-4 text-xs font-mono">
            <div className="px-3 py-1 rounded bg-slate-800 border border-slate-700">
              MARKAH: <strong className="text-amber-400 text-sm ml-1">{score}</strong>
            </div>
            <div className="px-3 py-1 rounded bg-slate-800 border border-slate-700 text-slate-400">
              REKOD: <strong className="text-slate-200 text-sm ml-1">{highScore}</strong>
            </div>
          </div>
        )}

        {/* Right Tools */}
        <div className="flex items-center space-x-2">
          {remainingSeconds !== null && (
            <span
              className={`hidden sm:flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-mono font-bold tabular-nums border ${
                isExpiredLock
                  ? 'bg-rose-500/20 text-rose-300 border-rose-500/40'
                  : 'bg-amber-500/20 text-amber-300 border-amber-500/30'
              }`}
            >
              <Timer className="w-3 h-3" />
              {isExpiredLock ? 'Tamat Tempoh' : formatRemainingShort(remainingSeconds)}
            </span>
          )}

          {resolvedPlayExternalUrl && !isExpiredLock && (
            <a
              href={resolvedPlayExternalUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="px-3 py-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-semibold flex items-center gap-1.5 transition whitespace-nowrap shrink-0"
            >
              <span>Buka Tab Penuh / Pasang PWA</span>
              <ExternalLink className="w-3.5 h-3.5" />
            </a>
          )}

          <span className="hidden md:flex items-center gap-1 px-2.5 py-1 rounded-full text-[10px] font-mono bg-emerald-500/20 text-emerald-300 border border-emerald-500/30">
            <Wifi className="w-3 h-3" />
            PWA Offline Aktif
          </span>

          {!usesIframePlayer && (
            <button
              onClick={() => setSoundOn(!soundOn)}
              aria-label="Audio"
              className="p-2 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300 hover:text-white transition"
            >
              {soundOn ? <Volume2 className="w-4 h-4 text-indigo-400" /> : <VolumeX className="w-4 h-4 text-slate-500" />}
            </button>
          )}

          <button
            onClick={toggleFullscreen}
            aria-label="Skrin Penuh"
            className="p-2 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300 hover:text-white transition"
          >
            <Maximize className="w-4 h-4" />
          </button>

          <button
            onClick={onClose}
            aria-label="Tutup Game"
            className="p-2 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300 hover:text-white transition"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* Main Viewport: Expiry Lock / Hosted HTML5 / External PWA URL / Built-in Canvas */}
      <div className="relative flex-1 bg-slate-950 flex items-center justify-center overflow-hidden">
        {isExpiredLock ? (
          <div className="max-w-md mx-auto p-8 text-center space-y-4 bg-slate-900 border border-rose-500/30 rounded-2xl">
            <div className="w-14 h-14 rounded-2xl bg-rose-500/15 border border-rose-500/30 text-rose-400 flex items-center justify-center mx-auto">
              <Lock className="w-7 h-7" />
            </div>
            <h4 className="text-lg font-extrabold text-white">Tempoh Akses Tamat</h4>
            <p className="text-xs text-slate-300 leading-relaxed">
              Pautan permainan khas anda telah mencapai had tempoh yang ditetapkan oleh pentadbir dan telah dikunci secara automatik.
            </p>
            <button
              type="button"
              onClick={onClose}
              className="px-5 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-bold"
            >
              Tutup Pemain
            </button>
          </div>
        ) : hostedGameSrc ? (
          <iframe
            title={game.title}
            src={hostedGameSrc}
            sandbox="allow-scripts allow-pointer-lock allow-forms"
            className="w-full h-full border-0 bg-black"
          />
        ) : resolvedPlayExternalUrl ? (
          <iframe
            title={game.title}
            src={resolvedPlayExternalUrl}
            sandbox="allow-scripts allow-same-origin allow-pointer-lock allow-forms allow-popups"
            className="w-full h-full border-0 bg-black"
          />
        ) : (
          <>
            <canvas
              ref={canvasRef}
              className="w-full h-full max-h-[85vh] object-contain cursor-crosshair"
            />

            {isGameOver && (
              <div className="absolute inset-0 bg-black/80 backdrop-blur-sm flex flex-col items-center justify-center p-6 text-center animate-in zoom-in-95">
                <Award className="w-12 h-12 text-amber-400 mb-2 animate-bounce" />
                <h4 className="text-3xl font-black text-rose-500">Misi Selesai</h4>
                <p className="text-sm text-slate-300 mt-1 mb-4">
                  Markah Anda: <strong className="text-white text-xl">{score}</strong>
                </p>
                <div className="flex gap-3">
                  <button
                    onClick={() => {
                      setIsGameOver(false);
                      setScore(0);
                    }}
                    className="px-6 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white font-bold text-sm shadow-lg shadow-indigo-600/30 flex items-center gap-2 transition"
                  >
                    <RotateCcw className="w-4 h-4" />
                    Main Semula
                  </button>
                </div>
              </div>
            )}
          </>
        )}
      </div>

      {/* Footer controls tip */}
      <div className="bg-slate-900 border-t border-slate-800 px-4 py-2 text-center text-[11px] text-slate-400">
        {resolvedPlayExternalUrl
          ? 'Jika game meminta pemasangan ke Skrin Utama atau tidak dipaparkan di dalam bingkai, klik "Buka Tab Penuh / Pasang PWA".'
          : hostedGameSrc
          ? 'Permainan HTML5 berlesen dimuatkan terus daripada storan selamat JomGame.'
          : 'Kawalan: Tetikus atau Papan Kekunci (A/D/Panah untuk bergerak, Spacebar/Klik untuk tembak meriam berkembar).'}
      </div>
    </div>
  );
};
