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
  KVNamespace,
  CloudflareEnv
} from './store';
import { PWA_GAMES } from '../data/games';
import { Order } from '../types';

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

