import { PWA_GAMES } from '../data/games';
import { Game, Order, OrderEmailLog, StoreAccessSettings } from '../types';
import {
  DEFAULT_ACCESS_DURATION_MINUTES,
  isOrderAccessExpired,
  normalizeAccessDurationMinutes
} from '../utils/accessControl';

export interface KVNamespace {
  get(key: string, type?: 'text'): Promise<string | null>;
  get<T = unknown>(key: string, type: 'json'): Promise<T | null>;
  put(key: string, value: string, options?: { expirationTtl?: number }): Promise<void>;
  delete(key: string): Promise<void>;
}

export interface CloudflareEnv {
  ORDERS_KV?: KVNamespace;
  TOYYIBPAY_SECRET_KEY?: string;
  TOYYIBPAY_CATEGORY_CODE?: string;
  TOYYIBPAY_SANDBOX?: string;
  APP_URL?: string;
  ADMIN_PASSWORD?: string;
  SESSION_SECRET?: string;
  RESEND_API_KEY?: string;
  EMAIL_FROM?: string;
  EMAIL_WEBHOOK_URL?: string;
  EMAIL_WEBHOOK_SECRET?: string;
  ACCESS_EXPIRY_MINUTES?: string;
}

const ORDERS_INDEX_KEY = 'orders:index';
const ADMIN_PASSWORD_HASH_KEY = 'admin:password_hash';
const ADMIN_SESSION_SECRET_KEY = 'admin:session_secret';
const CATALOG_GAMES_KEY = 'catalog:games';
const CATALOG_HOSTED_PREFIX = 'catalog:hosted:';
const ACCESS_SETTINGS_KEY = 'settings:access_policy';
const ORDER_EMAIL_PREFIX = 'order:email:';

const memoryFallbackOrders = new Map<string, Order>();
let memoryCatalogGames: Game[] | null = null;
const memoryHostedHtmlGames = new Map<string, string>();
let memoryAdminPasswordHash: string | null = null;
let memorySessionSecret: string | null = null;
let memoryAccessSettings: StoreAccessSettings | null = null;
const memoryOrderEmailLogs = new Map<string, OrderEmailLog>();

function generateRandomHex(byteLength = 32): string {
  const bytes = crypto.getRandomValues(new Uint8Array(byteLength));
  return Array.from(bytes)
    .map(b => b.toString(16).padStart(2, '0'))
    .join('');
}

export function createSeedDemoOrder(): Order {
  return {
    orderId: 'JOM-DEMO-2026',
    customerName: 'Ahmad Faiz (Demo)',
    customerEmail: 'faiz.demo@example.com',
    customerPhone: '0123456789',
    items: [
      {
        game: PWA_GAMES[0],
        quantity: 1
      }
    ],
    subtotal: 15.0,
    discount: 0,
    totalAmount: 15.0,
    status: 'PAID',
    billCode: 'DEV-DEMO-001',
    paymentUrl: '#',
    toyyibRefNo: 'TYB-REF-998811',
    transactionTime: '2026-11-01 10:30:00',
    createdAt: '2026-11-01T02:30:00.000Z',
    licenseKeys: {
      'cyber-runner-pwa': 'PWA-CYBE-DEMO-8821'
    },
    accessUrls: {
      'cyber-runner-pwa': '/play/cyber-runner?license=PWA-CYBE-DEMO-8821'
    }
  };
}

function ensureMemorySeed() {
  if (!memoryFallbackOrders.has('JOM-DEMO-2026')) {
    memoryFallbackOrders.set('JOM-DEMO-2026', createSeedDemoOrder());
  }
}

export async function saveOrder(env: CloudflareEnv, order: Order): Promise<void> {
  if (!env.ORDERS_KV) {
    ensureMemorySeed();
    memoryFallbackOrders.set(order.orderId, order);
    return;
  }

  await env.ORDERS_KV.put(`order:${order.orderId}`, JSON.stringify(order));

  if (order.billCode) {
    await env.ORDERS_KV.put(`bill:${order.billCode}`, order.orderId);
  }

  const existingIds = (await env.ORDERS_KV.get<string[]>(ORDERS_INDEX_KEY, 'json')) || [];
  if (!existingIds.includes(order.orderId)) {
    const updatedIds = [order.orderId, ...existingIds].slice(0, 200);
    await env.ORDERS_KV.put(ORDERS_INDEX_KEY, JSON.stringify(updatedIds));
  }
}

export async function getOrderById(env: CloudflareEnv, orderId: string): Promise<Order | null> {
  if (!env.ORDERS_KV) {
    ensureMemorySeed();
    return memoryFallbackOrders.get(orderId) || null;
  }

  const stored = await env.ORDERS_KV.get<Order>(`order:${orderId}`, 'json');
  if (stored) return stored;

  if (orderId === 'JOM-DEMO-2026') {
    const demo = createSeedDemoOrder();
    await saveOrder(env, demo);
    return demo;
  }

  return null;
}

export async function getOrderByBillCode(env: CloudflareEnv, billCode: string): Promise<Order | null> {
  if (!env.ORDERS_KV) {
    ensureMemorySeed();
    for (const order of memoryFallbackOrders.values()) {
      if (order.billCode === billCode) return order;
    }
    return null;
  }

  const orderId = await env.ORDERS_KV.get(`bill:${billCode}`, 'text');
  if (!orderId) return null;
  return getOrderById(env, orderId);
}

export async function listOrders(env: CloudflareEnv): Promise<Order[]> {
  if (!env.ORDERS_KV) {
    ensureMemorySeed();
    return Array.from(memoryFallbackOrders.values()).reverse();
  }

  let ids = await env.ORDERS_KV.get<string[]>(ORDERS_INDEX_KEY, 'json');
  if (!ids || ids.length === 0) {
    const demo = createSeedDemoOrder();
    await saveOrder(env, demo);
    ids = [demo.orderId];
  }

  const fetched = await Promise.all(ids.map(id => env.ORDERS_KV!.get<Order>(`order:${id}`, 'json')));
  return fetched.filter((o): o is Order => Boolean(o));
}

export async function getOrdersByIds(env: CloudflareEnv, orderIds: string[]): Promise<Order[]> {
  const uniqueIds = Array.from(new Set(['JOM-DEMO-2026', ...orderIds.filter(Boolean)])).slice(0, 50);
  const fetched = await Promise.all(uniqueIds.map(id => getOrderById(env, id)));
  return fetched
    .filter((o): o is Order => Boolean(o))
    .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
}

export async function getAdminPasswordHash(env: CloudflareEnv): Promise<string | null> {
  if (!env.ORDERS_KV) {
    return memoryAdminPasswordHash;
  }
  const stored = await env.ORDERS_KV.get(ADMIN_PASSWORD_HASH_KEY, 'text');
  return stored || null;
}

export async function saveAdminPasswordHash(env: CloudflareEnv, hash: string): Promise<boolean> {
  if (!env.ORDERS_KV) {
    if (memoryAdminPasswordHash) return false;
    memoryAdminPasswordHash = hash;
    return true;
  }
  const existing = await env.ORDERS_KV.get(ADMIN_PASSWORD_HASH_KEY, 'text');
  if (existing) return false;
  await env.ORDERS_KV.put(ADMIN_PASSWORD_HASH_KEY, hash);
  return true;
}

export async function updateAdminPasswordHash(env: CloudflareEnv, hash: string): Promise<void> {
  if (!env.ORDERS_KV) {
    memoryAdminPasswordHash = hash;
    return;
  }
  await env.ORDERS_KV.put(ADMIN_PASSWORD_HASH_KEY, hash);
}

export async function getOrCreateSessionSecret(env: CloudflareEnv): Promise<string> {
  const envSecret = (env.SESSION_SECRET || '').trim();
  if (envSecret) {
    return envSecret;
  }

  if (!env.ORDERS_KV) {
    if (!memorySessionSecret) {
      memorySessionSecret = generateRandomHex(32);
    }
    return memorySessionSecret;
  }

  const stored = await env.ORDERS_KV.get(ADMIN_SESSION_SECRET_KEY, 'text');
  if (stored) return stored;

  const created = generateRandomHex(32);
  await env.ORDERS_KV.put(ADMIN_SESSION_SECRET_KEY, created);
  return created;
}

export async function listCatalogGames(env: CloudflareEnv): Promise<Game[]> {
  if (!env.ORDERS_KV) {
    if (!memoryCatalogGames) {
      return PWA_GAMES.map(g => ({ ...g }));
    }
    return memoryCatalogGames.map(g => ({ ...g }));
  }

  const stored = await env.ORDERS_KV.get<Game[]>(CATALOG_GAMES_KEY, 'json');
  if (Array.isArray(stored)) {
    return stored;
  }
  return PWA_GAMES.map(g => ({ ...g }));
}

export async function getCatalogGameById(env: CloudflareEnv, gameId: string): Promise<Game | null> {
  const games = await listCatalogGames(env);
  return games.find(g => g.id === gameId) || null;
}

export async function saveCatalogGames(env: CloudflareEnv, games: Game[]): Promise<void> {
  if (!env.ORDERS_KV) {
    memoryCatalogGames = games.map(g => ({ ...g }));
    return;
  }
  await env.ORDERS_KV.put(CATALOG_GAMES_KEY, JSON.stringify(games));
}

export async function upsertCatalogGame(
  env: CloudflareEnv,
  game: Game,
  hostedHtml?: string
): Promise<Game[]> {
  const current = await listCatalogGames(env);
  const existingIdx = current.findIndex(g => g.id === game.id);

  if (hostedHtml) {
    if (!env.ORDERS_KV) {
      memoryHostedHtmlGames.set(game.id, hostedHtml);
    } else {
      await env.ORDERS_KV.put(`${CATALOG_HOSTED_PREFIX}${game.id}`, hostedHtml);
    }
  } else if (!game.hasHostedHtml) {
    if (!env.ORDERS_KV) {
      memoryHostedHtmlGames.delete(game.id);
    } else {
      await env.ORDERS_KV.delete(`${CATALOG_HOSTED_PREFIX}${game.id}`);
    }
  }

  const next =
    existingIdx >= 0
      ? current.map((item, idx) => (idx === existingIdx ? game : item))
      : [game, ...current];

  await saveCatalogGames(env, next);
  return next;
}

export async function deleteCatalogGame(env: CloudflareEnv, gameId: string): Promise<{ deleted: boolean; games: Game[] }> {
  const current = await listCatalogGames(env);
  const next = current.filter(g => g.id !== gameId);
  if (next.length === current.length) {
    return { deleted: false, games: current };
  }

  if (!env.ORDERS_KV) {
    memoryHostedHtmlGames.delete(gameId);
  } else {
    await env.ORDERS_KV.delete(`${CATALOG_HOSTED_PREFIX}${gameId}`);
  }

  await saveCatalogGames(env, next);
  return { deleted: true, games: next };
}

export async function resetCatalogToDefaults(env: CloudflareEnv): Promise<Game[]> {
  const defaults = PWA_GAMES.map(g => ({ ...g }));
  await saveCatalogGames(env, defaults);
  return defaults;
}

export async function getHostedGameHtml(env: CloudflareEnv, gameId: string): Promise<string | null> {
  if (!env.ORDERS_KV) {
    return memoryHostedHtmlGames.get(gameId) || null;
  }
  return (await env.ORDERS_KV.get(`${CATALOG_HOSTED_PREFIX}${gameId}`, 'text')) || null;
}

export async function verifyPaidOrderAccess(
  env: CloudflareEnv,
  orderId: string,
  gameId: string,
  licenseKey: string,
  nowMs = Date.now()
): Promise<{ valid: boolean; reason?: 'INVALID' | 'EXPIRED'; order?: Order }> {
  if (!orderId || !gameId || !licenseKey) {
    return { valid: false, reason: 'INVALID' };
  }
  const order = await getOrderById(env, orderId);
  if (!order || order.status !== 'PAID' || order.licenseKeys[gameId] !== licenseKey) {
    return { valid: false, reason: 'INVALID' };
  }
  if (isOrderAccessExpired(order, nowMs)) {
    return { valid: false, reason: 'EXPIRED', order };
  }
  return { valid: true, order };
}

export async function verifyPaidOrderLicense(
  env: CloudflareEnv,
  orderId: string,
  gameId: string,
  licenseKey: string
): Promise<boolean> {
  const result = await verifyPaidOrderAccess(env, orderId, gameId, licenseKey);
  return result.valid;
}

export async function getStoreAccessSettings(env: CloudflareEnv): Promise<StoreAccessSettings> {
  const envDefault = normalizeAccessDurationMinutes(env.ACCESS_EXPIRY_MINUTES) ?? DEFAULT_ACCESS_DURATION_MINUTES;

  if (!env.ORDERS_KV) {
    if (memoryAccessSettings) {
      return memoryAccessSettings;
    }
    return {
      accessDurationMinutes: envDefault,
      updatedAt: new Date(0).toISOString()
    };
  }

  const stored = await env.ORDERS_KV.get<StoreAccessSettings>(ACCESS_SETTINGS_KEY, 'json');
  const validMinutes = normalizeAccessDurationMinutes(stored?.accessDurationMinutes);
  if (stored && validMinutes !== null) {
    return {
      accessDurationMinutes: validMinutes,
      updatedAt: stored.updatedAt || new Date().toISOString()
    };
  }

  return {
    accessDurationMinutes: envDefault,
    updatedAt: new Date(0).toISOString()
  };
}

export async function saveStoreAccessSettings(
  env: CloudflareEnv,
  accessDurationMinutes: number
): Promise<StoreAccessSettings> {
  const normalized = normalizeAccessDurationMinutes(accessDurationMinutes);
  if (normalized === null) {
    throw new Error('Tempoh akses mestilah antara 1 minit hingga 365 hari.');
  }

  const settings: StoreAccessSettings = {
    accessDurationMinutes: normalized,
    updatedAt: new Date().toISOString()
  };

  if (!env.ORDERS_KV) {
    memoryAccessSettings = settings;
    return settings;
  }

  await env.ORDERS_KV.put(ACCESS_SETTINGS_KEY, JSON.stringify(settings));
  return settings;
}

export async function saveOrderEmailLog(env: CloudflareEnv, log: OrderEmailLog): Promise<void> {
  if (!env.ORDERS_KV) {
    memoryOrderEmailLogs.set(log.orderId, log);
    return;
  }
  await env.ORDERS_KV.put(`${ORDER_EMAIL_PREFIX}${log.orderId}`, JSON.stringify(log));
}

export async function getOrderEmailLog(env: CloudflareEnv, orderId: string): Promise<OrderEmailLog | null> {
  if (!orderId) return null;
  if (!env.ORDERS_KV) {
    return memoryOrderEmailLogs.get(orderId) || null;
  }
  return (await env.ORDERS_KV.get<OrderEmailLog>(`${ORDER_EMAIL_PREFIX}${orderId}`, 'json')) || null;
}

export function resetMemoryAdminForTest(): void {
  memoryAdminPasswordHash = null;
  memorySessionSecret = null;
  memoryCatalogGames = null;
  memoryHostedHtmlGames.clear();
  memoryAccessSettings = null;
  memoryOrderEmailLogs.clear();
}
