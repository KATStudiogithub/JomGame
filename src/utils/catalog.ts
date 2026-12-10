import { Game } from '../types';

export const GAME_CATEGORIES: Game['category'][] = [
  'Aksi',
  'Arcade',
  'Teka-Teki',
  'Retro',
  'Kasual',
  'RPG'
];

export const MAX_HOSTED_HTML_BYTES = 1_500_000; // 1.5 MB
export const MAX_COVER_IMAGE_DATA_URL_CHARS = 750_000; // ~550 KB raster binary

export function slugifyGameTitle(title: string): string {
  const base = title
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 48);
  return base || `game-${Date.now().toString(36)}`;
}

export function sanitizeExternalHttpUrl(rawUrl: string | undefined | null): string | null {
  if (!rawUrl || typeof rawUrl !== 'string') return null;
  const trimmed = rawUrl.trim();
  if (!trimmed) return null;

  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol === 'https:') {
      return parsed.toString();
    }
    if (
      parsed.protocol === 'http:' &&
      (parsed.hostname === 'localhost' || parsed.hostname === '127.0.0.1')
    ) {
      return parsed.toString();
    }
    return null;
  } catch {
    return null;
  }
}

export function sanitizeCoverImageUrl(rawUrl: string | undefined | null): string | null {
  if (!rawUrl || typeof rawUrl !== 'string') return null;
  const trimmed = rawUrl.trim();
  if (!trimmed) return null;

  if (
    (trimmed.startsWith('/assets/') || trimmed.startsWith('/src/assets/')) &&
    !trimmed.includes('..') &&
    !/[\s"'<>]/.test(trimmed)
  ) {
    return trimmed;
  }

  if (/^data:image\/(png|jpeg|jpg|webp);base64,[A-Za-z0-9+/=]+$/.test(trimmed)) {
    if (trimmed.length <= MAX_COVER_IMAGE_DATA_URL_CHARS) {
      return trimmed;
    }
    return null;
  }

  return sanitizeExternalHttpUrl(trimmed);
}

export function validateHostedHtml(rawHtml: unknown): { valid: boolean; html?: string; error?: string } {
  if (typeof rawHtml !== 'string') {
    return { valid: false, error: 'Fail HTML game tidak sah.' };
  }
  const trimmed = rawHtml.trim();
  if (trimmed.length < 20) {
    return { valid: false, error: 'Kandungan fail HTML game terlalu pendek atau kosong.' };
  }
  const byteLength = new TextEncoder().encode(trimmed).byteLength;
  if (byteLength > MAX_HOSTED_HTML_BYTES) {
    return {
      valid: false,
      error: 'Saiz fail HTML melebihi had maksimum 1.5 MB. Untuk game besar, host di Cloudflare Pages dan masukkan URL.'
    };
  }
  return { valid: true, html: trimmed };
}

export interface CatalogGameInput {
  id?: string;
  title?: unknown;
  slug?: unknown;
  price?: unknown;
  originalPrice?: unknown;
  category?: unknown;
  players?: unknown;
  description?: unknown;
  longDescription?: unknown;
  features?: unknown;
  badge?: unknown;
  icon?: unknown;
  coverImage?: unknown;
  screenshots?: unknown;
  fileSize?: unknown;
  demoAvailable?: unknown;
  demoType?: unknown;
  gameUrl?: unknown;
  demoUrl?: unknown;
  hostedHtml?: unknown;
  keepExistingHostedHtml?: unknown;
  published?: unknown;
}

export function validateAndNormalizeGameInput(
  input: CatalogGameInput,
  existingGame?: Game
): { valid: true; game: Game; hostedHtml?: string } | { valid: false; error: string } {
  const title = typeof input.title === 'string' ? input.title.trim() : '';
  if (title.length < 2 || title.length > 100) {
    return { valid: false, error: 'Tajuk game mestilah antara 2 hingga 100 aksara.' };
  }

  const categoryRaw = typeof input.category === 'string' ? input.category.trim() : 'Aksi';
  if (!GAME_CATEGORIES.includes(categoryRaw as Game['category'])) {
    return { valid: false, error: 'Kategori game tidak sah.' };
  }
  const category = categoryRaw as Game['category'];

  const price = Number(input.price);
  if (!Number.isFinite(price) || price < 1 || price > 10000) {
    return { valid: false, error: 'Harga jualan mestilah sekurang-kurangnya RM 1.00 (had minimum bil ToyyibPay).' };
  }

  let originalPrice: number | undefined;
  if (input.originalPrice !== undefined && input.originalPrice !== '' && input.originalPrice !== null) {
    const parsedOrig = Number(input.originalPrice);
    if (!Number.isFinite(parsedOrig) || parsedOrig <= price) {
      return { valid: false, error: 'Harga asal (diskaun) mestilah lebih tinggi daripada harga jualan.' };
    }
    originalPrice = Number(parsedOrig.toFixed(2));
  }

  const description = typeof input.description === 'string' ? input.description.trim() : '';
  if (description.length < 10 || description.length > 400) {
    return { valid: false, error: 'Penerangan ringkas mestilah antara 10 hingga 400 aksara.' };
  }

  const longDescription =
    typeof input.longDescription === 'string' && input.longDescription.trim().length >= 10
      ? input.longDescription.trim().slice(0, 2000)
      : description;

  const players =
    typeof input.players === 'string' && input.players.trim()
      ? input.players.trim().slice(0, 60)
      : '1 Pemain';

  const fileSize =
    typeof input.fileSize === 'string' && input.fileSize.trim()
      ? input.fileSize.trim().slice(0, 24)
      : '3.0 MB';

  const icon =
    typeof input.icon === 'string' && input.icon.trim()
      ? input.icon.trim().slice(0, 8)
      : '🎮';

  const badge =
    typeof input.badge === 'string' && input.badge.trim()
      ? input.badge.trim().slice(0, 32)
      : undefined;

  let coverImage = '';
  if (typeof input.coverImage === 'string' && input.coverImage.trim()) {
    const safeCover = sanitizeCoverImageUrl(input.coverImage);
    if (!safeCover) {
      return {
        valid: false,
        error: 'URL atau fail gambar kulit tidak sah. Gunakan pautan https:// atau muat naik PNG/JPG/WEBP (maksimum 500 KB).'
      };
    }
    coverImage = safeCover;
  }

  let screenshots: string[] = [];
  if (Array.isArray(input.screenshots)) {
    screenshots = input.screenshots
      .map(s => (typeof s === 'string' ? sanitizeCoverImageUrl(s) : null))
      .filter((s): s is string => Boolean(s))
      .slice(0, 4);
  } else if (coverImage) {
    screenshots = [coverImage];
  }

  let features: string[] = [];
  if (Array.isArray(input.features)) {
    features = input.features
      .map(f => String(f || '').trim())
      .filter(Boolean)
      .slice(0, 8);
  } else if (typeof input.features === 'string') {
    features = input.features
      .split(/\r?\n|,/)
      .map(f => f.trim())
      .filter(Boolean)
      .slice(0, 8);
  }
  if (features.length === 0) {
    features = [
      '100% Main di Pelayar & Sokong PWA',
      'Pasang Terus ke Skrin Utama Peranti',
      'Kunci Lesen Automatik Selepas Bayaran FPX'
    ];
  }

  let hostedHtml: string | undefined;
  let hasHostedHtml = false;
  let gameUrl: string | undefined;

  if (typeof input.hostedHtml === 'string' && input.hostedHtml.trim().length > 0) {
    const htmlCheck = validateHostedHtml(input.hostedHtml);
    if (!htmlCheck.valid || !htmlCheck.html) {
      return { valid: false, error: htmlCheck.error || 'Fail HTML tidak sah.' };
    }
    hostedHtml = htmlCheck.html;
    hasHostedHtml = true;
  } else if (input.keepExistingHostedHtml && existingGame?.hasHostedHtml) {
    hasHostedHtml = true;
  } else if (typeof input.gameUrl === 'string' && input.gameUrl.trim()) {
    const safeGameUrl = sanitizeExternalHttpUrl(input.gameUrl);
    if (!safeGameUrl) {
      return {
        valid: false,
        error: 'URL Game PWA mestilah bermula dengan https:// (contoh: https://game-anda.pages.dev).'
      };
    }
    gameUrl = safeGameUrl;
  } else if (!existingGame) {
    return {
      valid: false,
      error: 'Sila masukkan URL Game PWA (https://...) atau muat naik fail HTML5 (.html).'
    };
  }

  let demoUrl: string | undefined;
  if (typeof input.demoUrl === 'string' && input.demoUrl.trim()) {
    const safeDemoUrl = sanitizeExternalHttpUrl(input.demoUrl);
    if (!safeDemoUrl) {
      return {
        valid: false,
        error: 'URL Demo mestilah bermula dengan https:// (contoh: https://demo-game-anda.pages.dev).'
      };
    }
    demoUrl = safeDemoUrl;
  }

  const allowedDemoTypes: Game['demoType'][] = [
    'space-defender',
    'cyber-runner',
    'memory-puzzle',
    'external-url'
  ];
  const requestedDemoType =
    typeof input.demoType === 'string' && allowedDemoTypes.includes(input.demoType as Game['demoType'])
      ? (input.demoType as Game['demoType'])
      : demoUrl
      ? 'external-url'
      : existingGame?.demoType || 'external-url';

  const demoAvailable =
    input.demoAvailable !== undefined
      ? Boolean(input.demoAvailable)
      : Boolean(demoUrl || (requestedDemoType !== 'external-url'));

  const slugBase =
    typeof input.slug === 'string' && input.slug.trim()
      ? slugifyGameTitle(input.slug)
      : existingGame?.slug || slugifyGameTitle(title);

  const id =
    existingGame?.id ||
    (typeof input.id === 'string' && /^[a-z0-9-]{3,60}$/.test(input.id.trim())
      ? input.id.trim()
      : `${slugBase}-${Date.now().toString(36)}`);

  const game: Game = {
    id,
    title,
    slug: slugBase,
    price: Number(price.toFixed(2)),
    ...(originalPrice !== undefined ? { originalPrice } : {}),
    category,
    rating: existingGame?.rating ?? 5.0,
    reviewsCount: existingGame?.reviewsCount ?? 0,
    players,
    description,
    longDescription,
    features,
    ...(badge ? { badge } : {}),
    icon,
    coverImage,
    screenshots,
    fileSize,
    demoAvailable,
    demoType: requestedDemoType,
    ...(gameUrl ? { gameUrl } : {}),
    ...(demoUrl ? { demoUrl } : {}),
    ...(hasHostedHtml ? { hasHostedHtml: true } : {}),
    isCustom: existingGame ? existingGame.isCustom : true,
    published: input.published !== undefined ? Boolean(input.published) : existingGame?.published ?? true
  };

  return {
    valid: true,
    game,
    hostedHtml
  };
}
