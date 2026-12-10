import { PWA_GAMES } from '../data/games';
import { Order } from '../types';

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
}

const ORDERS_INDEX_KEY = 'orders:index';
const ADMIN_PASSWORD_HASH_KEY = 'admin:password_hash';
const ADMIN_SESSION_SECRET_KEY = 'admin:session_secret';

const memoryFallbackOrders = new Map<string, Order>();
let memoryAdminPasswordHash: string | null = null;
let memorySessionSecret: string | null = null;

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

export function resetMemoryAdminForTest(): void {
  memoryAdminPasswordHash = null;
  memorySessionSecret = null;
}

