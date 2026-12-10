import test from 'node:test';
import assert from 'node:assert/strict';
import {
  saveOrder,
  getOrderById,
  getOrderByBillCode,
  listOrders,
  getOrdersByIds,
  getAdminPasswordHash,
  saveAdminPasswordHash,
  getOrCreateSessionSecret,
  listCatalogGames,
  upsertCatalogGame,
  getHostedGameHtml,
  deleteCatalogGame,
  verifyPaidOrderLicense,
  KVNamespace,
  CloudflareEnv
} from './store';
import { PWA_GAMES } from '../data/games';
import { Game, Order } from '../types';

function createMockKV(): KVNamespace {
  const store = new Map<string, string>();
  return {
    async get(key: string, type?: 'text' | 'json'): Promise<any> {
      const val = store.get(key) ?? null;
      if (val === null) return null;
      if (type === 'json') return JSON.parse(val);
      return val;
    },
    async put(key: string, value: string): Promise<void> {
      store.set(key, value);
    },
    async delete(key: string): Promise<void> {
      store.delete(key);
    }
  };
}

test('Cloudflare KV store saves, fetches by ID/BillCode, and lists orders', async () => {
  const env: CloudflareEnv = {
    ORDERS_KV: createMockKV()
  };

  const order: Order = {
    orderId: 'JOM-CF-101',
    customerName: 'Aina Test',
    customerEmail: 'aina@example.com',
    customerPhone: '0123456789',
    items: [{ game: PWA_GAMES[0], quantity: 1 }],
    subtotal: 15,
    discount: 0,
    totalAmount: 15,
    status: 'PENDING',
    billCode: 'CF-BILL-999',
    createdAt: new Date().toISOString(),
    licenseKeys: {},
    accessUrls: {}
  };

  await saveOrder(env, order);

  const byId = await getOrderById(env, 'JOM-CF-101');
  assert.equal(byId?.customerName, 'Aina Test');

  const byBill = await getOrderByBillCode(env, 'CF-BILL-999');
  assert.equal(byBill?.orderId, 'JOM-CF-101');

  const all = await listOrders(env);
  assert.equal(all.length, 1);
  assert.equal(all[0].orderId, 'JOM-CF-101');

  const scoped = await getOrdersByIds(env, ['JOM-CF-101']);
  assert.equal(scoped.some(o => o.orderId === 'JOM-CF-101'), true);
  assert.equal(scoped.some(o => o.orderId === 'JOM-DEMO-2026'), true);
});

test('Cloudflare store seeds demo order when KV is empty', async () => {
  const env: CloudflareEnv = {
    ORDERS_KV: createMockKV()
  };

  const orders = await listOrders(env);
  assert.equal(orders.length, 1);
  assert.equal(orders[0].orderId, 'JOM-DEMO-2026');
  assert.equal(orders[0].status, 'PAID');
});

test('Cloudflare KV admin password hash locks after first claim and persists session secret', async () => {
  const env: CloudflareEnv = {
    ORDERS_KV: createMockKV()
  };

  assert.equal(await getAdminPasswordHash(env), null);
  assert.equal(await saveAdminPasswordHash(env, 'pbkdf2_sha256$100000$aa$bb'), true);
  assert.equal(await saveAdminPasswordHash(env, 'pbkdf2_sha256$100000$cc$dd'), false);
  assert.equal(await getAdminPasswordHash(env), 'pbkdf2_sha256$100000$aa$bb');

  const secret1 = await getOrCreateSessionSecret(env);
  const secret2 = await getOrCreateSessionSecret(env);
  assert.equal(secret1.length, 64);
  assert.equal(secret1, secret2);
});

test('Cloudflare KV catalog CRUD saves custom game, hosted HTML, deletes cleanly, and verifies paid license', async () => {
  const env: CloudflareEnv = {
    ORDERS_KV: createMockKV()
  };

  const initial = await listCatalogGames(env);
  assert.equal(initial.length, PWA_GAMES.length);

  const customGame: Game = {
    id: 'silat-legend-pwa',
    title: 'Silat Legend PWA',
    slug: 'silat-legend',
    price: 20,
    category: 'Aksi',
    rating: 5,
    reviewsCount: 0,
    players: '1 Pemain',
    description: 'Game aksi silat Nusantara dalam format HTML5.',
    longDescription: 'Game aksi silat Nusantara dalam format HTML5.',
    features: ['Main Offline'],
    icon: '⚔️',
    coverImage: '',
    screenshots: [],
    fileSize: '1.2 MB',
    demoAvailable: false,
    demoType: 'external-url',
    hasHostedHtml: true,
    isCustom: true,
    published: true
  };

  const updated = await upsertCatalogGame(env, customGame, '<!doctype html><html><body>Silat</body></html>');
  assert.equal(updated[0].id, 'silat-legend-pwa');
  assert.equal(await getHostedGameHtml(env, 'silat-legend-pwa'), '<!doctype html><html><body>Silat</body></html>');

  await saveOrder(env, {
    orderId: 'JOM-SILAT-1',
    customerName: 'Zaki',
    customerEmail: 'zaki@example.com',
    customerPhone: '0123456789',
    items: [{ game: customGame, quantity: 1 }],
    subtotal: 20,
    discount: 0,
    totalAmount: 20,
    status: 'PAID',
    createdAt: new Date().toISOString(),
    licenseKeys: { 'silat-legend-pwa': 'PWA-SILA-1234-ABCD' },
    accessUrls: {}
  });

  assert.equal(await verifyPaidOrderLicense(env, 'JOM-SILAT-1', 'silat-legend-pwa', 'PWA-SILA-1234-ABCD'), true);
  assert.equal(await verifyPaidOrderLicense(env, 'JOM-SILAT-1', 'silat-legend-pwa', 'WRONG-KEY'), false);

  const del = await deleteCatalogGame(env, 'silat-legend-pwa');
  assert.equal(del.deleted, true);
  assert.equal(await getHostedGameHtml(env, 'silat-legend-pwa'), null);
});


