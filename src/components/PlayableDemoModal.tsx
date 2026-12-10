import React, { useEffect, useRef, useState } from 'react';
import { X, RotateCcw, Volume2, VolumeX, ShieldCheck, Zap, ExternalLink } from 'lucide-react';
import { Game } from '../types';
import { playSound } from '../utils/audio';
import { sanitizeExternalHttpUrl } from '../utils/catalog';

interface PlayableDemoModalProps {
  game: Game | null;
  onClose: () => void;
  onAddToCart: (game: Game) => void;
  onBuyNow: (game: Game) => void;
}

export const PlayableDemoModal: React.FC<PlayableDemoModalProps> = ({
  game,
  onClose,
  onAddToCart,
  onBuyNow
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [gameState, setGameState] = useState<'ready' | 'playing' | 'gameover'>('ready');
  const [score, setScore] = useState(0);
  const [soundEnabled, setSoundEnabled] = useState(true);

  const safeDemoUrl = sanitizeExternalHttpUrl(game?.demoUrl);

  useEffect(() => {
    if (!game || safeDemoUrl || game.demoType === 'external-url') return;
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let animationFrameId: number;
    let isRunning = false;

    // Dimensions
    const width = 640;
    const height = 400;
    canvas.width = width;
    canvas.height = height;

    // Game variables based on demoType
    if (game.demoType === 'space-defender') {
      let playerX = width / 2;
      const playerY = height - 40;
      const playerWidth = 36;
      const playerHeight = 24;

      interface Bullet {
        x: number;
        y: number;
        vy: number;
      }
      interface Enemy {
        x: number;
        y: number;
        vx: number;
        vy: number;
        hp: number;
        color: string;
      }
      interface Particle {
        x: number;
        y: number;
        vx: number;
        vy: number;
        life: number;
        color: string;
      }

      let bullets: Bullet[] = [];
      let enemies: Enemy[] = [];
      let particles: Particle[] = [];
      let localScore = 0;
      let lastShot = 0;
      let enemySpawnTimer = 0;
      let keys: Record<string, boolean> = {};

      const handleKeyDown = (e: KeyboardEvent) => {
        keys[e.code] = true;
        if (e.code === 'Space' && isRunning) {
          e.preventDefault();
        }
      };
      const handleKeyUp = (e: KeyboardEvent) => {
        keys[e.code] = false;
      };

      const handleCanvasMouseMove = (e: MouseEvent) => {
        const rect = canvas.getBoundingClientRect();
        const scaleX = canvas.width / rect.width;
        playerX = (e.clientX - rect.left) * scaleX;
        playerX = Math.max(playerWidth / 2, Math.min(width - playerWidth / 2, playerX));
      };

      const handleCanvasClick = () => {
        if (!isRunning) {
          isRunning = true;
          setGameState('playing');
        } else {
          // shoot
          bullets.push({ x: playerX, y: playerY - 10, vy: -7 });
          if (soundEnabled) playSound.laser();
        }
      };

      window.addEventListener('keydown', handleKeyDown);
      window.addEventListener('keyup', handleKeyUp);
      canvas.addEventListener('mousemove', handleCanvasMouseMove);
      canvas.addEventListener('click', handleCanvasClick);

      // Starfield background
      const stars = Array.from({ length: 60 }).map(() => ({
        x: Math.random() * width,
        y: Math.random() * height,
        speed: 0.5 + Math.random() * 2,
        size: Math.random() * 2
      }));

      const loop = () => {
        // Draw background
        ctx.fillStyle = '#090d16';
        ctx.fillRect(0, 0, width, height);

        // Draw stars
        ctx.fillStyle = '#94a3b8';
        stars.forEach(star => {
          star.y += star.speed;
          if (star.y > height) star.y = 0;
          ctx.fillRect(star.x, star.y, star.size, star.size);
        });

        if (isRunning) {
          // Player movement with keys
          if (keys['ArrowLeft'] || keys['KeyA']) playerX -= 6;
          if (keys['ArrowRight'] || keys['KeyD']) playerX += 6;
          if (keys['Space']) {
            const now = Date.now();
            if (now - lastShot > 180) {
              bullets.push({ x: playerX, y: playerY - 10, vy: -7 });
              if (soundEnabled) playSound.laser();
              lastShot = now;
            }
          }
          playerX = Math.max(playerWidth / 2, Math.min(width - playerWidth / 2, playerX));

          // Spawn enemies
          enemySpawnTimer++;
          if (enemySpawnTimer > 45) {
            enemySpawnTimer = 0;
            enemies.push({
              x: 30 + Math.random() * (width - 60),
              y: -20,
              vx: (Math.random() - 0.5) * 2,
              vy: 1.5 + Math.random() * 1.5,
              hp: 1,
              color: Math.random() > 0.5 ? '#f43f5e' : '#a855f7'
            });
          }

          // Update bullets
          for (let i = bullets.length - 1; i >= 0; i--) {
            const b = bullets[i];
            b.y += b.vy;
            ctx.fillStyle = '#38bdf8';
            ctx.shadowBlur = 8;
            ctx.shadowColor = '#38bdf8';
            ctx.fillRect(b.x - 2, b.y, 4, 10);
            ctx.shadowBlur = 0;

            if (b.y < -10) {
              bullets.splice(i, 1);
            }
          }

          // Update enemies
          for (let i = enemies.length - 1; i >= 0; i--) {
            const en = enemies[i];
            en.x += en.vx;
            en.y += en.vy;
            if (en.x < 20 || en.x > width - 20) en.vx *= -1;

            // Draw Alien Ship
            ctx.fillStyle = en.color;
            ctx.beginPath();
            ctx.moveTo(en.x, en.y + 12);
            ctx.lineTo(en.x - 14, en.y - 10);
            ctx.lineTo(en.x, en.y - 5);
            ctx.lineTo(en.x + 14, en.y - 10);
            ctx.closePath();
            ctx.fill();

            // Collision with bullets
            for (let j = bullets.length - 1; j >= 0; j--) {
              const b = bullets[j];
              const dist = Math.hypot(b.x - en.x, b.y - en.y);
              if (dist < 18) {
                // Enemy destroyed
                if (soundEnabled) playSound.explosion();
                for (let p = 0; p < 8; p++) {
                  particles.push({
                    x: en.x,
                    y: en.y,
                    vx: (Math.random() - 0.5) * 5,
                    vy: (Math.random() - 0.5) * 5,
                    life: 20,
                    color: en.color
                  });
                }
                enemies.splice(i, 1);
                bullets.splice(j, 1);
                localScore += 100;
                setScore(localScore);
                break;
              }
            }

            // Check Game Over
            if (en && en.y > height - 30) {
              isRunning = false;
              setGameState('gameover');
              if (soundEnabled) playSound.explosion();
            }
          }

          // Update particles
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

        // Draw Player Ship
        ctx.fillStyle = '#6366f1';
        ctx.shadowBlur = 12;
        ctx.shadowColor = '#6366f1';
        ctx.beginPath();
        ctx.moveTo(playerX, playerY - 14);
        ctx.lineTo(playerX - 18, playerY + 12);
        ctx.lineTo(playerX, playerY + 6);
        ctx.lineTo(playerX + 18, playerY + 12);
        ctx.closePath();
        ctx.fill();
        ctx.shadowBlur = 0;

        // Thrust flame
        ctx.fillStyle = '#f59e0b';
        ctx.beginPath();
        ctx.moveTo(playerX - 6, playerY + 8);
        ctx.lineTo(playerX + 6, playerY + 8);
        ctx.lineTo(playerX, playerY + 16 + Math.random() * 6);
        ctx.fill();

        // Overlay text if not running
        if (!isRunning) {
          ctx.fillStyle = 'rgba(15, 23, 42, 0.75)';
          ctx.fillRect(0, 0, width, height);

          ctx.fillStyle = '#ffffff';
          ctx.font = 'bold 22px system-ui, sans-serif';
          ctx.textAlign = 'center';
          ctx.fillText('Klik Skrin atau Tekan Mula untuk Cuba Main!', width / 2, height / 2 - 10);

          ctx.fillStyle = '#94a3b8';
          ctx.font = '14px system-ui, sans-serif';
          ctx.fillText('Kawalan: Gerakkan Tetikus / Panah Kiri-Kanan & Tekan Space / Klik untuk Menembak', width / 2, height / 2 + 25);
        }

        animationFrameId = requestAnimationFrame(loop);
      };

      animationFrameId = requestAnimationFrame(loop);

      return () => {
        cancelAnimationFrame(animationFrameId);
        window.removeEventListener('keydown', handleKeyDown);
        window.removeEventListener('keyup', handleKeyUp);
        canvas.removeEventListener('mousemove', handleCanvasMouseMove);
        canvas.removeEventListener('click', handleCanvasClick);
      };
    } else {
      // Cyber runner / default mini-game runner
      let runnerY = height - 80;
      let runnerVy = 0;
      let isGrounded = true;
      let obstacles: { x: number; width: number; height: number }[] = [];
      let localScore = 0;
      let obstacleTimer = 0;

      const jump = () => {
        if (!isRunning) {
          isRunning = true;
          setGameState('playing');
        } else if (isGrounded) {
          runnerVy = -13;
          isGrounded = false;
          if (soundEnabled) playSound.jump();
        }
      };

      const handleKey = (e: KeyboardEvent) => {
        if (e.code === 'Space' || e.code === 'ArrowUp') {
          e.preventDefault();
          jump();
        }
      };

      window.addEventListener('keydown', handleKey);
      canvas.addEventListener('click', jump);

      const loop = () => {
        ctx.fillStyle = '#0a0f1d';
        ctx.fillRect(0, 0, width, height);

        // Ground neon line
        ctx.strokeStyle = '#ec4899';
        ctx.lineWidth = 3;
        ctx.shadowBlur = 10;
        ctx.shadowColor = '#ec4899';
        ctx.beginPath();
        ctx.moveTo(0, height - 60);
        ctx.lineTo(width, height - 60);
        ctx.stroke();
        ctx.shadowBlur = 0;

        if (isRunning) {
          localScore += 1;
          setScore(localScore);

          // Runner physics
          runnerVy += 0.7;
          runnerY += runnerVy;
          if (runnerY >= height - 85) {
            runnerY = height - 85;
            runnerVy = 0;
            isGrounded = true;
          }

          // Obstacles
          obstacleTimer++;
          if (obstacleTimer > 75) {
            obstacleTimer = 0;
            obstacles.push({
              x: width,
              width: 20 + Math.random() * 15,
              height: 25 + Math.random() * 20
            });
          }

          for (let i = obstacles.length - 1; i >= 0; i--) {
            const ob = obstacles[i];
            ob.x -= 6;
            ctx.fillStyle = '#06b6d4';
            ctx.fillRect(ob.x, height - 60 - ob.height, ob.width, ob.height);

            // Collision check
            const runnerX = 80;
            if (
              runnerX + 25 > ob.x &&
              runnerX < ob.x + ob.width &&
              runnerY + 25 > height - 60 - ob.height
            ) {
              isRunning = false;
              setGameState('gameover');
              if (soundEnabled) playSound.explosion();
            }

            if (ob.x < -30) obstacles.splice(i, 1);
          }
        }

        // Draw Cyber Runner character
        ctx.fillStyle = '#a855f7';
        ctx.fillRect(80, runnerY, 25, 25);
        ctx.fillStyle = '#38bdf8';
        ctx.fillRect(95, runnerY + 4, 8, 5); // Visor

        if (!isRunning) {
          ctx.fillStyle = 'rgba(15, 23, 42, 0.75)';
          ctx.fillRect(0, 0, width, height);

          ctx.fillStyle = '#ffffff';
          ctx.font = 'bold 22px system-ui, sans-serif';
          ctx.textAlign = 'center';
          ctx.fillText('Klik atau Tekan SPACE untuk Lompat!', width / 2, height / 2 - 10);

          ctx.fillStyle = '#94a3b8';
          ctx.font = '14px system-ui, sans-serif';
          ctx.fillText('Elak halangan siber & kumpul markah tertinggi', width / 2, height / 2 + 25);
        }

        animationFrameId = requestAnimationFrame(loop);
      };

      animationFrameId = requestAnimationFrame(loop);

      return () => {
        cancelAnimationFrame(animationFrameId);
        window.removeEventListener('keydown', handleKey);
        canvas.removeEventListener('click', jump);
      };
    }
  }, [game, soundEnabled, safeDemoUrl]);

  if (!game) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-sm animate-in fade-in duration-200">
      <div className="bg-slate-900 border border-slate-700 rounded-2xl w-full max-w-3xl overflow-hidden shadow-2xl flex flex-col">
        {/* Header */}
        <div className="flex items-center justify-between px-6 py-4 border-b border-slate-800 bg-slate-900/80">
          <div className="flex items-center space-x-3">
            <span className="text-2xl">{game.icon}</span>
            <div>
              <div className="flex items-center gap-2">
                <h3 className="text-lg font-bold text-white">{game.title}</h3>
                <span className="px-2 py-0.5 text-xs font-semibold rounded bg-indigo-500/20 text-indigo-300 border border-indigo-500/30">
                  Demo Percuma PWA
                </span>
              </div>
              <p className="text-xs text-slate-400">Main serta-merta tanpa muat turun Play Store</p>
            </div>
          </div>

          <div className="flex items-center space-x-2">
            {safeDemoUrl && (
              <a
                href={safeDemoUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="px-3 py-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-semibold flex items-center gap-1 transition whitespace-nowrap shrink-0"
              >
                Buka Demo
                <ExternalLink className="w-3.5 h-3.5" />
              </a>
            )}
            {!safeDemoUrl && (
              <button
                onClick={() => setSoundEnabled(!soundEnabled)}
                aria-label="Bunyi"
                className="p-2 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 transition"
              >
                {soundEnabled ? <Volume2 className="w-5 h-5 text-indigo-400" /> : <VolumeX className="w-5 h-5 text-slate-500" />}
              </button>
            )}
            <button
              onClick={onClose}
              aria-label="Tutup Demo"
              className="p-2 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 transition"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Game Container */}
        <div className="relative bg-slate-950 flex items-center justify-center aspect-[16/10] overflow-hidden">
          {safeDemoUrl ? (
            <iframe
              title={`Demo ${game.title}`}
              src={safeDemoUrl}
              sandbox="allow-scripts allow-same-origin allow-pointer-lock allow-forms"
              className="w-full h-full border-0 bg-black"
            />
          ) : (
            <>
              <canvas
                ref={canvasRef}
                className="w-full h-full object-contain cursor-crosshair"
              />

              {/* Floating Score Badge */}
              <div className="absolute top-3 left-4 px-3 py-1.5 rounded-lg bg-slate-900/80 backdrop-blur border border-slate-700 text-xs font-mono text-white flex items-center gap-2">
                <Zap className="w-3.5 h-3.5 text-amber-400" />
                <span>Markah: <strong className="text-amber-300 text-sm">{score}</strong></span>
              </div>

              {/* Game Over Banner */}
              {gameState === 'gameover' && (
                <div className="absolute inset-0 bg-slate-950/85 backdrop-blur-sm flex flex-col items-center justify-center p-6 text-center animate-in zoom-in-95">
                  <span className="text-4xl mb-2">💥</span>
                  <h4 className="text-2xl font-black text-rose-500">Tamat Sesi Permainan!</h4>
                  <p className="text-sm text-slate-300 mt-1 mb-4">
                    Markah Akhir: <strong className="text-white text-lg">{score}</strong>
                  </p>
                  <div className="flex flex-wrap gap-3 justify-center">
                    <button
                      onClick={() => {
                        setGameState('ready');
                        setScore(0);
                      }}
                      className="px-4 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-white text-sm font-semibold flex items-center gap-2 transition"
                    >
                      <RotateCcw className="w-4 h-4" />
                      Cuba Lagi
                    </button>
                    <button
                      onClick={() => {
                        onClose();
                        onBuyNow(game);
                      }}
                      className="px-5 py-2 rounded-xl bg-gradient-to-r from-indigo-600 to-violet-600 hover:from-indigo-500 hover:to-violet-500 text-white text-sm font-bold shadow-lg shadow-indigo-500/25 transition"
                    >
                      Beli Versi Penuh (RM {game.price.toFixed(2)})
                    </button>
                  </div>
                </div>
              )}
            </>
          )}
        </div>

        {/* Footer actions & ToyyibPay notice */}
        <div className="p-4 sm:p-5 bg-slate-900 border-t border-slate-800 flex flex-col sm:flex-row items-center justify-between gap-4">
          <div className="flex items-center gap-2 text-xs text-slate-400 text-center sm:text-left">
            <ShieldCheck className="w-4 h-4 text-emerald-400 shrink-0" />
            <span>Versi penuh membuka semua 50+ peringkat, audio penuh & simpanan automatik.</span>
          </div>

          <div className="flex items-center gap-3 w-full sm:w-auto">
            <button
              onClick={() => {
                onAddToCart(game);
                onClose();
              }}
              className="flex-1 sm:flex-none px-4 py-2.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 text-sm font-semibold border border-slate-700 transition"
            >
              Tambah ke Troli
            </button>
            <button
              onClick={() => {
                onClose();
                onBuyNow(game);
              }}
              className="flex-1 sm:flex-none px-5 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white text-sm font-bold shadow-md shadow-indigo-600/30 transition flex items-center justify-center gap-1.5"
            >
              <span>Beli Sekarang</span>
              <span className="font-extrabold text-amber-300">RM {game.price.toFixed(2)}</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
