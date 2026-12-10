import React, { useState, useEffect, useCallback } from 'react';
import {
  Plus,
  Pencil,
  Trash2,
  Upload,
  Globe,
  FileCode2,
  RotateCcw,
  AlertCircle,
  CheckCircle2,
  ExternalLink,
  Image as ImageIcon,
  Search,
  Eye,
  EyeOff,
  Loader2,
  Info
} from 'lucide-react';
import { Game } from '../types';
import { GAME_CATEGORIES, MAX_HOSTED_HTML_BYTES } from '../utils/catalog';
import { GameCoverImage } from './GameCoverImage';

interface AdminCatalogTabProps {
  onUnauthorized: () => void;
  onCatalogUpdated: () => void;
}

type SourceMode = 'external-url' | 'hosted-html' | 'builtin';

interface FormState {
  id?: string;
  title: string;
  category: Game['category'];
  price: string;
  originalPrice: string;
  players: string;
  fileSize: string;
  badge: string;
  icon: string;
  coverImage: string;
  description: string;
  longDescription: string;
  featuresText: string;
  sourceMode: SourceMode;
  gameUrl: string;
  demoUrl: string;
  demoAvailable: boolean;
  demoType: Game['demoType'];
  hostedHtml: string;
  hostedFileName: string;
  keepExistingHostedHtml: boolean;
  published: boolean;
}

const EMPTY_FORM: FormState = {
  title: '',
  category: 'Aksi',
  price: '15.00',
  originalPrice: '',
  players: '1 Pemain',
  fileSize: '3.0 MB',
  badge: '',
  icon: '🎮',
  coverImage: '',
  description: '',
  longDescription: '',
  featuresText: '100% Main di Pelayar & Sokong PWA\nPasang Terus ke Skrin Utama Peranti\nKunci Lesen Automatik Selepas Bayaran FPX',
  sourceMode: 'external-url',
  gameUrl: '',
  demoUrl: '',
  demoAvailable: false,
  demoType: 'external-url',
  hostedHtml: '',
  hostedFileName: '',
  keepExistingHostedHtml: false,
  published: true
};

function formStateFromGame(game: Game): FormState {
  const sourceMode: SourceMode = game.hasHostedHtml
    ? 'hosted-html'
    : game.gameUrl
    ? 'external-url'
    : 'builtin';

  return {
    id: game.id,
    title: game.title,
    category: game.category,
    price: game.price.toFixed(2),
    originalPrice: game.originalPrice ? game.originalPrice.toFixed(2) : '',
    players: game.players,
    fileSize: game.fileSize,
    badge: game.badge || '',
    icon: game.icon || '🎮',
    coverImage: game.coverImage || '',
    description: game.description,
    longDescription: game.longDescription || '',
    featuresText: (game.features || []).join('\n'),
    sourceMode,
    gameUrl: game.gameUrl || '',
    demoUrl: game.demoUrl || '',
    demoAvailable: Boolean(game.demoAvailable),
    demoType: game.demoType,
    hostedHtml: '',
    hostedFileName: game.hasHostedHtml ? 'Fail HTML5 sedia ada dalam storan' : '',
    keepExistingHostedHtml: Boolean(game.hasHostedHtml),
    published: game.published !== false
  };
}

export const AdminCatalogTab: React.FC<AdminCatalogTabProps> = ({
  onUnauthorized,
  onCatalogUpdated
}) => {
  const [games, setGames] = useState<Game[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [showForm, setShowForm] = useState(false);
  const [form, setForm] = useState<FormState>(EMPTY_FORM);
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; text: string } | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [confirmReset, setConfirmReset] = useState(false);

  const loadCatalog = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch('/api/admin/games', { credentials: 'include' });
      if (res.status === 401 || res.status === 403) {
        onUnauthorized();
        return;
      }
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || 'Gagal memuatkan senarai katalog game.');
      }
      setGames(Array.isArray(data.games) ? data.games : []);
    } catch (err) {
      setFeedback({
        type: 'error',
        text: err instanceof Error ? err.message : 'Ralat memuatkan katalog game.'
      });
    } finally {
      setLoading(false);
    }
  }, [onUnauthorized]);

  useEffect(() => {
    loadCatalog();
  }, [loadCatalog]);

  const handleOpenCreate = () => {
    setFeedback(null);
    setForm(EMPTY_FORM);
    setShowForm(true);
  };

  const handleOpenEdit = (game: Game) => {
    setFeedback(null);
    setForm(formStateFromGame(game));
    setShowForm(true);
  };

  const handleHtmlFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setFeedback(null);

    if (file.size > MAX_HOSTED_HTML_BYTES) {
      setFeedback({
        type: 'error',
        text: `Saiz fail "${file.name}" (${(file.size / 1024 / 1024).toFixed(2)} MB) melebihi had 1.5 MB. Host di Cloudflare Pages dan masukkan URL.`
      });
      return;
    }

    const content = await file.text();
    const sizeLabel =
      file.size >= 1024 * 1024
        ? `${(file.size / 1024 / 1024).toFixed(1)} MB`
        : `${Math.max(1, Math.round(file.size / 1024))} KB`;

    setForm(prev => ({
      ...prev,
      sourceMode: 'hosted-html',
      hostedHtml: content,
      hostedFileName: file.name,
      keepExistingHostedHtml: false,
      fileSize: sizeLabel
    }));
  };

  const handleCoverUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setFeedback(null);

    if (!['image/png', 'image/jpeg', 'image/webp'].includes(file.type)) {
      setFeedback({
        type: 'error',
        text: 'Format gambar tidak disokong. Sila pilih fail PNG, JPG, atau WEBP sahaja.'
      });
      return;
    }

    if (file.size > 500 * 1024) {
      setFeedback({
        type: 'error',
        text: 'Saiz gambar kulit melebihi 500 KB. Kecilkan gambar atau gunakan pautan URL gambar (https://...).'
      });
      return;
    }

    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        setForm(prev => ({ ...prev, coverImage: reader.result as string }));
      }
    };
    reader.readAsDataURL(file);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setFeedback(null);
    setSaving(true);

    try {
      const payload: Record<string, unknown> = {
        title: form.title,
        category: form.category,
        price: Number(form.price),
        originalPrice: form.originalPrice ? Number(form.originalPrice) : undefined,
        players: form.players,
        fileSize: form.fileSize,
        badge: form.badge,
        icon: form.icon,
        coverImage: form.coverImage,
        description: form.description,
        longDescription: form.longDescription,
        features: form.featuresText,
        published: form.published,
        demoAvailable:
          form.sourceMode === 'external-url'
            ? form.demoAvailable && Boolean(form.demoUrl.trim())
            : form.sourceMode === 'builtin'
            ? form.demoAvailable
            : false,
        demoType: form.sourceMode === 'builtin' ? form.demoType : 'external-url'
      };

      if (form.sourceMode === 'external-url') {
        payload.gameUrl = form.gameUrl;
        payload.demoUrl = form.demoUrl;
      } else if (form.sourceMode === 'hosted-html') {
        if (form.hostedHtml) {
          payload.hostedHtml = form.hostedHtml;
        } else if (form.keepExistingHostedHtml) {
          payload.keepExistingHostedHtml = true;
        }
      }

      const isEdit = Boolean(form.id);
      const endpoint = isEdit
        ? `/api/admin/games/${encodeURIComponent(form.id!)}`
        : '/api/admin/games';

      const res = await fetch(endpoint, {
        method: isEdit ? 'PUT' : 'POST',
        credentials: 'include',
        headers: {
          'Content-Type': 'application/json',
          'X-Requested-With': 'XMLHttpRequest'
        },
        body: JSON.stringify(payload)
      });

      if (res.status === 401 || res.status === 403) {
        onUnauthorized();
        return;
      }

      const data = await res.json();
      if (!res.ok || !data.success) {
        throw new Error(data.error || 'Gagal menyimpan maklumat permainan.');
      }

      setGames(Array.isArray(data.games) ? data.games : games);
      setShowForm(false);
      setForm(EMPTY_FORM);
      setFeedback({
        type: 'success',
        text: isEdit
          ? `Maklumat "${data.game.title}" berjaya dikemaskini.`
          : `Game baharu "${data.game.title}" berjaya ditambah ke katalog!`
      });
      onCatalogUpdated();
    } catch (err) {
      setFeedback({
        type: 'error',
        text: err instanceof Error ? err.message : 'Ralat menyimpan game.'
      });
    } finally {
      setSaving(false);
    }
  };

  const handleTogglePublished = async (game: Game) => {
    setFeedback(null);
    try {
      const res = await fetch(`/api/admin/games/${encodeURIComponent(game.id)}`, {
        method: 'PUT',
        credentials: 'include',
        headers: {
          'Content-Type': 'application/json',
          'X-Requested-With': 'XMLHttpRequest'
        },
        body: JSON.stringify({
          ...game,
          keepExistingHostedHtml: Boolean(game.hasHostedHtml),
          published: game.published === false
        })
      });

      if (res.status === 401 || res.status === 403) {
        onUnauthorized();
        return;
      }

      const data = await res.json();
      if (!res.ok || !data.success) {
        throw new Error(data.error || 'Gagal menukar status paparan.');
      }
      setGames(data.games);
      onCatalogUpdated();
    } catch (err) {
      setFeedback({
        type: 'error',
        text: err instanceof Error ? err.message : 'Ralat menukar status paparan.'
      });
    }
  };

  const handleDelete = async (gameId: string) => {
    setFeedback(null);
    try {
      const res = await fetch(`/api/admin/games/${encodeURIComponent(gameId)}`, {
        method: 'DELETE',
        credentials: 'include',
        headers: {
          'X-Requested-With': 'XMLHttpRequest'
        }
      });

      if (res.status === 401 || res.status === 403) {
        onUnauthorized();
        return;
      }

      const data = await res.json();
      if (!res.ok || !data.success) {
        throw new Error(data.error || 'Gagal memadam game daripada katalog.');
      }

      setGames(data.games);
      setConfirmDeleteId(null);
      setFeedback({ type: 'success', text: 'Game berjaya dipadam daripada katalog kedai.' });
      onCatalogUpdated();
    } catch (err) {
      setFeedback({
        type: 'error',
        text: err instanceof Error ? err.message : 'Ralat memadam game.'
      });
    }
  };

  const handleResetDefaults = async () => {
    setFeedback(null);
    try {
      const res = await fetch('/api/admin/games/reset', {
        method: 'POST',
        credentials: 'include',
        headers: {
          'X-Requested-With': 'XMLHttpRequest'
        }
      });

      if (res.status === 401 || res.status === 403) {
        onUnauthorized();
        return;
      }

      const data = await res.json();
      if (!res.ok || !data.success) {
        throw new Error(data.error || 'Gagal memulihkan katalog asal.');
      }
      setGames(data.games);
      setConfirmReset(false);
      setFeedback({ type: 'success', text: '6 game asal berjaya dipulihkan ke katalog.' });
      onCatalogUpdated();
    } catch (err) {
      setFeedback({
        type: 'error',
        text: err instanceof Error ? err.message : 'Ralat memulihkan katalog.'
      });
    }
  };

  const filteredGames = games.filter(g => {
    const q = searchQuery.trim().toLowerCase();
    return (
      !q ||
      g.title.toLowerCase().includes(q) ||
      g.category.toLowerCase().includes(q)
    );
  });

  return (
    <div className="space-y-6">
      {/* Helpful Quick Explanation Banner */}
      <div className="p-5 rounded-2xl bg-slate-900 border border-slate-800 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="space-y-1.5 max-w-3xl">
          <div className="flex items-center gap-2 text-indigo-300 text-xs font-bold">
            <Info className="w-4 h-4 shrink-0" />
            <span>Panduan Ringkas Tambah Game PWA Baharu</span>
          </div>
          <p className="text-xs text-slate-300 leading-relaxed">
            Alamat <code className="font-mono text-indigo-300">https://jomgame.kedaiatastalianon9.workers.dev/</code> ialah{' '}
            <strong className="text-white">laman kedai anda</strong>. Untuk menjual game baharu, pilih salah satu cara:
            (1) tampal <strong className="text-white">URL game PWA</strong> anda (contohnya daripada Cloudflare Pages / itch.io), atau
            (2) <strong className="text-white">muat naik fail HTML5 (.html)</strong> terus ke storan kedai ini.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 shrink-0">
          <button
            type="button"
            onClick={handleOpenCreate}
            className="px-4 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-bold transition flex items-center gap-1.5 whitespace-nowrap shrink-0"
          >
            <Plus className="w-4 h-4" />
            Tambah Game Baru
          </button>

          {confirmReset ? (
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={handleResetDefaults}
                className="px-3 py-2 rounded-xl bg-amber-600 hover:bg-amber-500 text-white text-xs font-semibold whitespace-nowrap shrink-0"
              >
                Sahkan Pulih
              </button>
              <button
                type="button"
                onClick={() => setConfirmReset(false)}
                className="px-3 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300 text-xs font-semibold whitespace-nowrap shrink-0"
              >
                Batal
              </button>
            </div>
          ) : (
            <button
              type="button"
              onClick={() => setConfirmReset(true)}
              className="px-3.5 py-2.5 rounded-xl bg-slate-950 hover:bg-slate-800 text-slate-300 border border-slate-700 text-xs font-semibold transition flex items-center gap-1.5 whitespace-nowrap shrink-0"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              Pulihkan 6 Game Asal
            </button>
          )}
        </div>
      </div>

      {feedback && (
        <div
          role="alert"
          className={`p-4 rounded-xl border text-xs flex items-center gap-2 ${
            feedback.type === 'success'
              ? 'bg-emerald-500/10 border-emerald-500/30 text-emerald-300'
              : 'bg-rose-500/10 border-rose-500/30 text-rose-300'
          }`}
        >
          {feedback.type === 'success' ? (
            <CheckCircle2 className="w-4 h-4 shrink-0" />
          ) : (
            <AlertCircle className="w-4 h-4 shrink-0" />
          )}
          <span>{feedback.text}</span>
        </div>
      )}

      {/* Add / Edit Game Form */}
      {showForm && (
        <form
          onSubmit={handleSubmit}
          className="bg-slate-900 border border-slate-700 rounded-2xl p-6 space-y-6"
        >
          <div className="flex items-center justify-between border-b border-slate-800 pb-4">
            <div>
              <h2 className="text-base font-bold text-white">
                {form.id ? `Edit Game: ${form.title}` : 'Tambah Game PWA Baharu ke Katalog'}
              </h2>
              <p className="text-xs text-slate-400 mt-0.5">
                Lengkapkan butiran produk dan sumber game untuk dipaparkan di kedai pelanggan.
              </p>
            </div>
            <button
              type="button"
              onClick={() => {
                setShowForm(false);
                setForm(EMPTY_FORM);
              }}
              className="px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300 text-xs font-semibold"
            >
              Tutup Borang
            </button>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4 text-xs">
            <div className="md:col-span-2">
              <label htmlFor="cat-title" className="block font-semibold text-slate-300 mb-1.5">
                Tajuk Game *
              </label>
              <input
                id="cat-title"
                type="text"
                required
                value={form.title}
                onChange={e => setForm(prev => ({ ...prev, title: e.target.value }))}
                placeholder="cth: Pendekar Silat: Kota Melaka"
                className="w-full px-3.5 py-2.5 rounded-xl bg-slate-950 border border-slate-700 text-white placeholder-slate-500 focus:outline-none focus:border-indigo-500"
              />
            </div>

            <div>
              <label htmlFor="cat-category" className="block font-semibold text-slate-300 mb-1.5">
                Kategori *
              </label>
              <select
                id="cat-category"
                value={form.category}
                onChange={e =>
                  setForm(prev => ({ ...prev, category: e.target.value as Game['category'] }))
                }
                className="w-full px-3.5 py-2.5 rounded-xl bg-slate-950 border border-slate-700 text-white focus:outline-none focus:border-indigo-500"
              >
                {GAME_CATEGORIES.map(cat => (
                  <option key={cat} value={cat}>
                    {cat}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label htmlFor="cat-price" className="block font-semibold text-slate-300 mb-1.5">
                Harga Jualan (RM) *
              </label>
              <input
                id="cat-price"
                type="number"
                step="0.10"
                min="1.00"
                required
                value={form.price}
                onChange={e => setForm(prev => ({ ...prev, price: e.target.value }))}
                className="w-full px-3.5 py-2.5 rounded-xl bg-slate-950 border border-slate-700 text-white tabular-nums focus:outline-none focus:border-indigo-500"
              />
            </div>

            <div>
              <label htmlFor="cat-orig-price" className="block font-semibold text-slate-300 mb-1.5">
                Harga Asal Sebelum Diskaun (Pilihan)
              </label>
              <input
                id="cat-orig-price"
                type="number"
                step="0.10"
                min="0"
                value={form.originalPrice}
                onChange={e => setForm(prev => ({ ...prev, originalPrice: e.target.value }))}
                placeholder="cth: 25.00"
                className="w-full px-3.5 py-2.5 rounded-xl bg-slate-950 border border-slate-700 text-white placeholder-slate-500 tabular-nums focus:outline-none focus:border-indigo-500"
              />
            </div>

            <div>
              <label htmlFor="cat-size" className="block font-semibold text-slate-300 mb-1.5">
                Saiz Fail
              </label>
              <input
                id="cat-size"
                type="text"
                value={form.fileSize}
                onChange={e => setForm(prev => ({ ...prev, fileSize: e.target.value }))}
                placeholder="cth: 3.4 MB"
                className="w-full px-3.5 py-2.5 rounded-xl bg-slate-950 border border-slate-700 text-white placeholder-slate-500 focus:outline-none focus:border-indigo-500"
              />
            </div>

            <div>
              <label htmlFor="cat-players" className="block font-semibold text-slate-300 mb-1.5">
                Pemain
              </label>
              <input
                id="cat-players"
                type="text"
                value={form.players}
                onChange={e => setForm(prev => ({ ...prev, players: e.target.value }))}
                placeholder="cth: 1 Pemain"
                className="w-full px-3.5 py-2.5 rounded-xl bg-slate-950 border border-slate-700 text-white placeholder-slate-500 focus:outline-none focus:border-indigo-500"
              />
            </div>

            <div>
              <label htmlFor="cat-badge" className="block font-semibold text-slate-300 mb-1.5">
                Label Promosi (Pilihan)
              </label>
              <input
                id="cat-badge"
                type="text"
                value={form.badge}
                onChange={e => setForm(prev => ({ ...prev, badge: e.target.value }))}
                placeholder="cth: Baharu"
                className="w-full px-3.5 py-2.5 rounded-xl bg-slate-950 border border-slate-700 text-white placeholder-slate-500 focus:outline-none focus:border-indigo-500"
              />
            </div>

            <div>
              <label htmlFor="cat-icon" className="block font-semibold text-slate-300 mb-1.5">
                Ikon Game
              </label>
              <input
                id="cat-icon"
                type="text"
                value={form.icon}
                onChange={e => setForm(prev => ({ ...prev, icon: e.target.value }))}
                placeholder="🎮"
                className="w-full px-3.5 py-2.5 rounded-xl bg-slate-950 border border-slate-700 text-white focus:outline-none focus:border-indigo-500"
              />
            </div>
          </div>

          {/* Game Source Switcher */}
          <div className="p-4 rounded-xl bg-slate-950/70 border border-slate-800 space-y-4 text-xs">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <p className="font-bold text-white">Sumber Permainan PWA Penuh *</p>
                <p className="text-slate-400">Pilih cara game dimainkan oleh pelanggan selepas bayaran disahkan.</p>
              </div>

              <div className="flex flex-wrap items-center gap-1 p-1 bg-slate-900 border border-slate-800 rounded-xl w-fit">
                <button
                  type="button"
                  onClick={() => setForm(prev => ({ ...prev, sourceMode: 'external-url' }))}
                  className={`px-3 py-1.5 rounded-lg font-semibold flex items-center gap-1.5 transition whitespace-nowrap shrink-0 ${
                    form.sourceMode === 'external-url'
                      ? 'bg-indigo-600 text-white'
                      : 'text-slate-400 hover:text-white'
                  }`}
                >
                  <Globe className="w-3.5 h-3.5" />
                  Pautan URL PWA
                </button>
                <button
                  type="button"
                  onClick={() => setForm(prev => ({ ...prev, sourceMode: 'hosted-html' }))}
                  className={`px-3 py-1.5 rounded-lg font-semibold flex items-center gap-1.5 transition whitespace-nowrap shrink-0 ${
                    form.sourceMode === 'hosted-html'
                      ? 'bg-indigo-600 text-white'
                      : 'text-slate-400 hover:text-white'
                  }`}
                >
                  <FileCode2 className="w-3.5 h-3.5" />
                  Muat Naik Fail HTML5
                </button>
                {form.id && !form.gameUrl && !form.keepExistingHostedHtml && !form.hostedHtml && (
                  <button
                    type="button"
                    onClick={() => setForm(prev => ({ ...prev, sourceMode: 'builtin' }))}
                    className={`px-3 py-1.5 rounded-lg font-semibold transition whitespace-nowrap shrink-0 ${
                      form.sourceMode === 'builtin'
                        ? 'bg-indigo-600 text-white'
                        : 'text-slate-400 hover:text-white'
                    }`}
                  >
                    Pemain Bawaan
                  </button>
                )}
              </div>
            </div>

            {form.sourceMode === 'external-url' && (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div>
                  <label htmlFor="cat-game-url" className="block font-semibold text-slate-300 mb-1.5">
                    URL Game PWA Penuh (https://...) *
                  </label>
                  <input
                    id="cat-game-url"
                    type="url"
                    required
                    value={form.gameUrl}
                    onChange={e => setForm(prev => ({ ...prev, gameUrl: e.target.value }))}
                    placeholder="https://game-anda.pages.dev"
                    className="w-full px-3.5 py-2.5 rounded-xl bg-slate-900 border border-slate-700 text-white placeholder-slate-500 font-mono focus:outline-none focus:border-indigo-500"
                  />
                </div>

                <div>
                  <label htmlFor="cat-demo-url" className="block font-semibold text-slate-300 mb-1.5">
                    URL Demo Percuma (Pilihan)
                  </label>
                  <input
                    id="cat-demo-url"
                    type="url"
                    value={form.demoUrl}
                    onChange={e =>
                      setForm(prev => ({
                        ...prev,
                        demoUrl: e.target.value,
                        demoAvailable: Boolean(e.target.value.trim())
                      }))
                    }
                    placeholder="https://game-anda.pages.dev/demo"
                    className="w-full px-3.5 py-2.5 rounded-xl bg-slate-900 border border-slate-700 text-white placeholder-slate-500 font-mono focus:outline-none focus:border-indigo-500"
                  />
                </div>
              </div>
            )}

            {form.sourceMode === 'hosted-html' && (
              <div className="space-y-2.5">
                <label className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 p-4 rounded-xl border border-dashed border-slate-700 bg-slate-900/70 hover:border-indigo-500/60 cursor-pointer transition">
                  <div className="flex items-center gap-3">
                    <div className="w-9 h-9 rounded-lg bg-indigo-500/15 text-indigo-400 flex items-center justify-center shrink-0">
                      <Upload className="w-4 h-4" />
                    </div>
                    <div>
                      <p className="font-semibold text-white">
                        {form.hostedFileName || 'Pilih fail permainan HTML5 kendiri (.html)'}
                      </p>
                      <p className="text-[11px] text-slate-400">
                        Had maksimum 1.5 MB. Sesuai untuk game HTML5/Canvas tunggal yang dibina sendiri.
                      </p>
                    </div>
                  </div>
                  <span className="px-3 py-1.5 rounded-lg bg-slate-800 text-slate-200 font-semibold whitespace-nowrap shrink-0">
                    Pilih Fail .html
                  </span>
                  <input
                    type="file"
                    accept=".html,.htm,text/html"
                    onChange={handleHtmlFileChange}
                    className="hidden"
                  />
                </label>
              </div>
            )}
          </div>

          {/* Cover Image */}
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-4 items-start text-xs">
            <div className="lg:col-span-2 space-y-2">
              <label htmlFor="cat-cover-url" className="block font-semibold text-slate-300">
                Gambar Kulit Game (URL atau Muat Naik PNG/JPG/WEBP)
              </label>
              <div className="flex flex-col sm:flex-row gap-2">
                <input
                  id="cat-cover-url"
                  type="text"
                  value={form.coverImage}
                  onChange={e => setForm(prev => ({ ...prev, coverImage: e.target.value }))}
                  placeholder="https://... atau muat naik gambar daripada peranti"
                  className="flex-1 px-3.5 py-2.5 rounded-xl bg-slate-950 border border-slate-700 text-white placeholder-slate-500 focus:outline-none focus:border-indigo-500"
                />
                <label className="px-3.5 py-2.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 font-semibold border border-slate-700 cursor-pointer flex items-center justify-center gap-1.5 whitespace-nowrap shrink-0 transition">
                  <ImageIcon className="w-3.5 h-3.5" />
                  Muat Naik Gambar
                  <input
                    type="file"
                    accept="image/png,image/jpeg,image/webp"
                    onChange={handleCoverUpload}
                    className="hidden"
                  />
                </label>
              </div>
              <p className="text-[11px] text-slate-500">
                Jika dikosongkan, kad game akan memaparkan ikon dan tajuk secara automatik.
              </p>
            </div>

            <div className="aspect-[16/9] rounded-xl overflow-hidden border border-slate-800 bg-slate-950">
              <GameCoverImage src={form.coverImage} alt={form.title || 'Pratonton Kulit'} icon={form.icon} />
            </div>
          </div>

          {/* Descriptions & Features */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 text-xs">
            <div className="space-y-3">
              <div>
                <label htmlFor="cat-desc" className="block font-semibold text-slate-300 mb-1.5">
                  Penerangan Ringkas (Min. 10 aksara) *
                </label>
                <textarea
                  id="cat-desc"
                  required
                  rows={3}
                  value={form.description}
                  onChange={e => setForm(prev => ({ ...prev, description: e.target.value }))}
                  placeholder="Terangkan permainan ini dalam 1-2 ayat untuk kad katalog..."
                  className="w-full px-3.5 py-2.5 rounded-xl bg-slate-950 border border-slate-700 text-white placeholder-slate-500 focus:outline-none focus:border-indigo-500"
                />
              </div>

              <div>
                <label htmlFor="cat-long-desc" className="block font-semibold text-slate-300 mb-1.5">
                  Penerangan Penuh (Pilihan)
                </label>
                <textarea
                  id="cat-long-desc"
                  rows={3}
                  value={form.longDescription}
                  onChange={e => setForm(prev => ({ ...prev, longDescription: e.target.value }))}
                  placeholder="Butiran tambahan untuk halaman maklumat permainan..."
                  className="w-full px-3.5 py-2.5 rounded-xl bg-slate-950 border border-slate-700 text-white placeholder-slate-500 focus:outline-none focus:border-indigo-500"
                />
              </div>
            </div>

            <div className="space-y-3">
              <div>
                <label htmlFor="cat-features" className="block font-semibold text-slate-300 mb-1.5">
                  Ciri Utama PWA (Satu baris setiap ciri)
                </label>
                <textarea
                  id="cat-features"
                  rows={5}
                  value={form.featuresText}
                  onChange={e => setForm(prev => ({ ...prev, featuresText: e.target.value }))}
                  className="w-full px-3.5 py-2.5 rounded-xl bg-slate-950 border border-slate-700 text-white focus:outline-none focus:border-indigo-500"
                />
              </div>

              <label className="flex items-center gap-2.5 p-3 rounded-xl bg-slate-950 border border-slate-800 cursor-pointer">
                <input
                  type="checkbox"
                  checked={form.published}
                  onChange={e => setForm(prev => ({ ...prev, published: e.target.checked }))}
                  className="rounded bg-slate-800 text-indigo-600 focus:ring-0"
                />
                <span className="text-slate-200 font-semibold">
                  Papar di Katalog Kedai Pelanggan
                </span>
              </label>
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-end gap-2.5 pt-4 border-t border-slate-800">
            <button
              type="button"
              onClick={() => {
                setShowForm(false);
                setForm(EMPTY_FORM);
              }}
              className="px-4 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300 text-xs font-semibold"
            >
              Batal
            </button>
            <button
              type="submit"
              disabled={saving}
              className="px-5 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-500 disabled:opacity-50 text-white text-xs font-bold flex items-center gap-1.5 whitespace-nowrap shrink-0"
            >
              {saving ? (
                <>
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  Menyimpan...
                </>
              ) : form.id ? (
                'Simpan Perubahan'
              ) : (
                'Terbitkan ke Katalog'
              )}
            </button>
          </div>
        </form>
      )}

      {/* Search & Table */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <p className="text-xs text-slate-400">
          Jumlah Game dalam Katalog: <strong className="text-white tabular-nums">{games.length}</strong>
        </p>

        <div className="relative w-full sm:w-80">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={searchQuery}
            onChange={e => setSearchQuery(e.target.value)}
            placeholder="Cari tajuk atau kategori game..."
            className="w-full pl-9 pr-3 py-2 text-xs rounded-xl bg-slate-900 border border-slate-700 text-white placeholder-slate-500 focus:outline-none focus:border-indigo-500"
          />
        </div>
      </div>

      {loading ? (
        <div className="py-12 flex items-center justify-center gap-2 text-xs text-slate-400 bg-slate-900 border border-slate-800 rounded-2xl">
          <Loader2 className="w-4 h-4 animate-spin text-indigo-400" />
          <span>Memuatkan katalog game...</span>
        </div>
      ) : filteredGames.length === 0 ? (
        <div className="py-12 text-center bg-slate-900 border border-slate-800 rounded-2xl p-6 space-y-3">
          <p className="text-xs text-slate-400">Tiada permainan ditemui dalam katalog.</p>
          <button
            type="button"
            onClick={handleOpenCreate}
            className="px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-bold"
          >
            Tambah Game Pertama
          </button>
        </div>
      ) : (
        <div className="bg-slate-900 border border-slate-800 rounded-2xl overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="border-b border-slate-800 bg-slate-950/60 text-slate-400">
                  <th className="py-3 px-4 font-semibold">Permainan</th>
                  <th className="py-3 px-4 font-semibold">Sumber PWA</th>
                  <th className="py-3 px-4 font-semibold text-right">Harga</th>
                  <th className="py-3 px-4 font-semibold">Status</th>
                  <th className="py-3 px-4 font-semibold text-right">Tindakan</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800">
                {filteredGames.map(game => {
                  const isPublished = game.published !== false;
                  return (
                    <tr key={game.id} className="hover:bg-slate-800/30 transition-colors">
                      <td className="py-3 px-4">
                        <div className="flex items-center gap-3">
                          <div className="w-16 h-10 rounded-lg overflow-hidden border border-slate-800 shrink-0">
                            <GameCoverImage src={game.coverImage} alt={game.title} icon={game.icon} />
                          </div>
                          <div className="min-w-0">
                            <div className="font-semibold text-white truncate max-w-[240px]">
                              {game.title}
                            </div>
                            <div className="text-[11px] text-slate-400">
                              {game.category} · {game.fileSize}
                            </div>
                          </div>
                        </div>
                      </td>

                      <td className="py-3 px-4">
                        {game.hasHostedHtml ? (
                          <div className="space-y-1">
                            <span className="text-emerald-400 font-semibold">Fail HTML5 Terhos</span>
                            <div>
                              <a
                                href={`/api/hosted-games/${encodeURIComponent(game.id)}`}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="inline-flex items-center gap-1 text-[11px] text-indigo-300 hover:underline"
                              >
                                Pratonton
                                <ExternalLink className="w-3 h-3" />
                              </a>
                            </div>
                          </div>
                        ) : game.gameUrl ? (
                          <div className="space-y-0.5 max-w-[240px]">
                            <span className="text-indigo-300 font-semibold block">Pautan URL PWA</span>
                            <a
                              href={game.gameUrl}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="text-[11px] text-slate-400 hover:text-indigo-300 truncate block font-mono"
                            >
                              {game.gameUrl}
                            </a>
                          </div>
                        ) : (
                          <span className="text-slate-400">Pemain Bawaan Kedai</span>
                        )}
                      </td>

                      <td className="py-3 px-4 text-right font-mono font-bold text-white tabular-nums">
                        RM {game.price.toFixed(2)}
                        {game.originalPrice && (
                          <span className="block text-[11px] font-normal text-slate-500 line-through">
                            RM {game.originalPrice.toFixed(2)}
                          </span>
                        )}
                      </td>

                      <td className="py-3 px-4">
                        <button
                          type="button"
                          onClick={() => handleTogglePublished(game)}
                          className={`inline-flex items-center gap-1.5 text-xs font-semibold transition ${
                            isPublished ? 'text-emerald-400 hover:text-emerald-300' : 'text-slate-400 hover:text-slate-200'
                          }`}
                        >
                          {isPublished ? <Eye className="w-3.5 h-3.5" /> : <EyeOff className="w-3.5 h-3.5" />}
                          {isPublished ? 'Aktif di Kedai' : 'Disembunyikan'}
                        </button>
                      </td>

                      <td className="py-3 px-4 text-right">
                        <div className="inline-flex items-center justify-end gap-1.5">
                          <button
                            type="button"
                            onClick={() => handleOpenEdit(game)}
                            className="px-2.5 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 font-semibold inline-flex items-center gap-1 whitespace-nowrap shrink-0"
                          >
                            <Pencil className="w-3 h-3" />
                            Edit
                          </button>

                          {confirmDeleteId === game.id ? (
                            <>
                              <button
                                type="button"
                                onClick={() => handleDelete(game.id)}
                                className="px-2.5 py-1.5 rounded-lg bg-rose-600 hover:bg-rose-500 text-white font-semibold whitespace-nowrap shrink-0"
                              >
                                Sahkan Padam
                              </button>
                              <button
                                type="button"
                                onClick={() => setConfirmDeleteId(null)}
                                className="px-2.5 py-1.5 rounded-lg bg-slate-800 text-slate-300 font-semibold whitespace-nowrap shrink-0"
                              >
                                Batal
                              </button>
                            </>
                          ) : (
                            <button
                              type="button"
                              onClick={() => setConfirmDeleteId(game.id)}
                              className="px-2.5 py-1.5 rounded-lg bg-rose-600/15 hover:bg-rose-600/25 text-rose-300 border border-rose-500/25 font-semibold inline-flex items-center gap-1 whitespace-nowrap shrink-0"
                            >
                              <Trash2 className="w-3 h-3" />
                              Padam
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
};
