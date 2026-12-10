import test from 'node:test';
import assert from 'node:assert/strict';
import { handleApiRequest } from './apiHandler';
import { CloudflareEnv, KVNamespace, saveOrder } from './store';
import { PWA_GAMES } from '../data/games';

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

test('Admin setup, login, dashboard authorization, and public endpoint isolation', async () => {
  const env: CloudflareEnv = {
    ORDERS_KV: createMockKV(),
    TOYYIBPAY_SECRET_KEY: 'test-secret',
    TOYYIBPAY_CATEGORY_CODE: 'test-cat',
    TOYYIBPAY_SANDBOX: 'false'
  };

  await saveOrder(env, {
    orderId: 'JOM-PRIV-100',
    customerName: 'Customer Rahsia',
    customerEmail: 'rahsia@example.com',
    customerPhone: '0129998888',
    items: [{ game: PWA_GAMES[0], quantity: 1 }],
    subtotal: 15,
    discount: 0,
    totalAmount: 15,
    status: 'PENDING',
    billCode: 'BILL-PRIV-100',
    createdAt: new Date().toISOString(),
    licenseKeys: {},
    accessUrls: {}
  });

  // 1. Public /api/config exposes only minimal checkout flags
  const configRes = await handleApiRequest(new Request('https://jomgame.test/api/config'), env);
  assert.equal(configRes.status, 200);
  const configData = (await configRes.json()) as Record<string, unknown>;
  assert.deepEqual(Object.keys(configData).sort(), ['isConfigured', 'isSandbox']);

  // 2. Public /api/orders without ?ids does NOT dump private customer orders
  const publicOrdersRes = await handleApiRequest(new Request('https://jomgame.test/api/orders'), env);
  const publicOrders = (await publicOrdersRes.json()) as Array<{ orderId: string }>;
  assert.equal(publicOrders.some(o => o.orderId === 'JOM-PRIV-100'), false);
  assert.equal(publicOrders.some(o => o.orderId === 'JOM-DEMO-2026'), true);

  // 3. Unauthenticated admin dashboard is rejected
  const unauthDashRes = await handleApiRequest(new Request('https://jomgame.test/api/admin/dashboard'), env);
  assert.equal(unauthDashRes.status, 401);

  // 4. First-run admin status requires setup
  const statusRes1 = await handleApiRequest(new Request('https://jomgame.test/api/admin/status'), env);
  assert.deepEqual(await statusRes1.json(), {
    configured: false,
    setupRequired: true,
    authSource: 'unclaimed'
  });

  // 5. Setup claims admin password once and returns Bearer token
  const setupRes = await handleApiRequest(
    new Request('https://jomgame.test/api/admin/setup', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ password: 'AdminPassword!2026', confirmPassword: 'AdminPassword!2026' })
    }),
    env
  );
  assert.equal(setupRes.status, 200);
  const setupData = (await setupRes.json()) as { token: string };
  assert.ok(setupData.token);

  // 6. Second setup attempt is blocked
  const setupRes2 = await handleApiRequest(
    new Request('https://jomgame.test/api/admin/setup', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ password: 'HijackPassword!99', confirmPassword: 'HijackPassword!99' })
    }),
    env
  );
  assert.equal(setupRes2.status, 403);

  // 7. Wrong password login fails; valid password login succeeds
  const badLogin = await handleApiRequest(
    new Request('https://jomgame.test/api/admin/login', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ password: 'WrongPassword!' })
    }),
    env
  );
  assert.equal(badLogin.status, 401);

  const goodLogin = await handleApiRequest(
    new Request('https://jomgame.test/api/admin/login', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ password: 'AdminPassword!2026' })
    }),
    env
  );
  assert.equal(goodLogin.status, 200);
  const loginData = (await goodLogin.json()) as { token: string };

  // 8. Authenticated admin dashboard returns all orders + diagnostics
  const dashRes = await handleApiRequest(
    new Request('https://jomgame.test/api/admin/dashboard', {
      headers: { Authorization: `Bearer ${loginData.token}` }
    }),
    env
  );
  assert.equal(dashRes.status, 200);
  const dashData = (await dashRes.json()) as { orders: Array<{ orderId: string }>; config: { kvBound: boolean } };
  assert.equal(dashData.config.kvBound, true);
  assert.equal(dashData.orders.some(o => o.orderId === 'JOM-PRIV-100'), true);

  // 9. Live mode simulate-callback rejects unauthenticated callers, allows authenticated admin
  const unauthSim = await handleApiRequest(
    new Request('https://jomgame.test/api/toyyibpay/simulate-callback', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ orderId: 'JOM-PRIV-100', status: '1' })
    }),
    env
  );
  assert.equal(unauthSim.status, 403);

  const authSim = await handleApiRequest(
    new Request('https://jomgame.test/api/toyyibpay/simulate-callback', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${loginData.token}`
      },
      body: JSON.stringify({ orderId: 'JOM-PRIV-100', status: '1' })
    }),
    env
  );
  assert.equal(authSim.status, 200);
});
