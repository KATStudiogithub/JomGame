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

  // 3. Unauthenticated admin dashboard is rejected; session probe reports false cleanly
  const unauthSessionRes = await handleApiRequest(new Request('https://jomgame.test/api/admin/session'), env);
  assert.equal(unauthSessionRes.status, 200);
  assert.deepEqual(await unauthSessionRes.json(), { authenticated: false });

  const unauthDashRes = await handleApiRequest(new Request('https://jomgame.test/api/admin/dashboard'), env);
  assert.equal(unauthDashRes.status, 401);

  // 4. First-run admin status requires setup
  const statusRes1 = await handleApiRequest(new Request('https://jomgame.test/api/admin/status'), env);
  assert.deepEqual(await statusRes1.json(), {
    configured: false,
    setupRequired: true,
    authSource: 'unclaimed'
  });

  // 5. Setup claims admin password once and emits persistent HttpOnly cookie
  const setupRes = await handleApiRequest(
    new Request('https://jomgame.test/api/admin/setup', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Origin: 'https://jomgame.test',
        Host: 'jomgame.test'
      },
      body: JSON.stringify({ password: 'AdminPassword!2026', confirmPassword: 'AdminPassword!2026' })
    }),
    env
  );
  assert.equal(setupRes.status, 200);
  const setCookie = setupRes.headers.get('set-cookie') || '';
  assert.ok(setCookie.includes('jomgame_admin_session='));
  assert.ok(setCookie.includes('HttpOnly'));
  const setupData = (await setupRes.json()) as { token: string };
  assert.ok(setupData.token);

  // 6. Second setup attempt is blocked
  const setupRes2 = await handleApiRequest(
    new Request('https://jomgame.test/api/admin/setup', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Origin: 'https://jomgame.test',
        Host: 'jomgame.test'
      },
      body: JSON.stringify({ password: 'HijackPassword!99', confirmPassword: 'HijackPassword!99' })
    }),
    env
  );
  assert.equal(setupRes2.status, 403);

  // 7. Wrong password login fails; valid password login succeeds and sets cookie
  const badLogin = await handleApiRequest(
    new Request('https://jomgame.test/api/admin/login', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Origin: 'https://jomgame.test',
        Host: 'jomgame.test'
      },
      body: JSON.stringify({ password: 'WrongPassword!' })
    }),
    env
  );
  assert.equal(badLogin.status, 401);

  const goodLogin = await handleApiRequest(
    new Request('https://jomgame.test/api/admin/login', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Origin: 'https://jomgame.test',
        Host: 'jomgame.test'
      },
      body: JSON.stringify({ password: 'AdminPassword!2026' })
    }),
    env
  );
  assert.equal(goodLogin.status, 200);
  const loginCookie = (goodLogin.headers.get('set-cookie') || '').split(';')[0];
  const loginData = (await goodLogin.json()) as { token: string };

  // 8. Authenticated admin session & dashboard work purely via persistent Cookie
  const sessionRes = await handleApiRequest(
    new Request('https://jomgame.test/api/admin/session', {
      headers: { Cookie: loginCookie }
    }),
    env
  );
  assert.equal(sessionRes.status, 200);

  const dashRes = await handleApiRequest(
    new Request('https://jomgame.test/api/admin/dashboard', {
      headers: { Cookie: loginCookie }
    }),
    env
  );
  assert.equal(dashRes.status, 200);
  const dashData = (await dashRes.json()) as { orders: Array<{ orderId: string }>; config: { kvBound: boolean } };
  assert.equal(dashData.config.kvBound, true);
  assert.equal(dashData.orders.some(o => o.orderId === 'JOM-PRIV-100'), true);

  // 9. Cross-origin CSRF attempt using cookie is rejected
  const csrfSim = await handleApiRequest(
    new Request('https://jomgame.test/api/toyyibpay/simulate-callback', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Cookie: loginCookie,
        Origin: 'https://attacker.example',
        Host: 'jomgame.test'
      },
      body: JSON.stringify({ orderId: 'JOM-PRIV-100', status: '1' })
    }),
    env
  );
  assert.equal(csrfSim.status, 403);

  // 10. Live mode simulate-callback rejects unauthenticated callers, allows same-origin cookie / Bearer admin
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

  // 11. Admin change password updates stored hash and invalidates old password
  const changeRes = await handleApiRequest(
    new Request('https://jomgame.test/api/admin/change-password', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Cookie: loginCookie,
        Origin: 'https://jomgame.test',
        Host: 'jomgame.test'
      },
      body: JSON.stringify({
        currentPassword: 'AdminPassword!2026',
        newPassword: 'NewAdminPassword!2026',
        confirmPassword: 'NewAdminPassword!2026'
      })
    }),
    env
  );
  assert.equal(changeRes.status, 200);

  const oldPwLogin = await handleApiRequest(
    new Request('https://jomgame.test/api/admin/login', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Origin: 'https://jomgame.test',
        Host: 'jomgame.test'
      },
      body: JSON.stringify({ password: 'AdminPassword!2026' })
    }),
    env
  );
  assert.equal(oldPwLogin.status, 401);

  // 12. Admin catalog management: create hosted HTML5 game, update, verify customer visibility & licensed playback
  const createGameRes = await handleApiRequest(
    new Request('https://jomgame.test/api/admin/games', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Cookie: loginCookie,
        Origin: 'https://jomgame.test',
        Host: 'jomgame.test'
      },
      body: JSON.stringify({
        title: 'Benteng Melaka PWA',
        category: 'RPG',
        price: 14.5,
        description: 'Permainan strategi mempertahankan kota Melaka dalam HTML5.',
        hostedHtml: '<!doctype html><html><body><canvas id="g"></canvas></body></html>',
        fileSize: '0.8 MB'
      })
    }),
    env
  );
  assert.equal(createGameRes.status, 201);
  const createdBody = (await createGameRes.json()) as { game: { id: string; title: string } };
  const newGameId = createdBody.game.id;

  const publicGamesRes = await handleApiRequest(new Request('https://jomgame.test/api/games'), env);
  const publicGames = (await publicGamesRes.json()) as Array<{ id: string }>;
  assert.equal(publicGames.some(g => g.id === newGameId), true);

  // Unauthenticated access to hosted game HTML is blocked
  const blockedHosted = await handleApiRequest(
    new Request(`https://jomgame.test/api/hosted-games/${encodeURIComponent(newGameId)}`),
    env
  );
  assert.equal(blockedHosted.status, 403);

  // Admin session can preview hosted HTML with sandbox CSP header
  const adminHosted = await handleApiRequest(
    new Request(`https://jomgame.test/api/hosted-games/${encodeURIComponent(newGameId)}`, {
      headers: { Cookie: loginCookie }
    }),
    env
  );
  assert.equal(adminHosted.status, 200);
  assert.ok((adminHosted.headers.get('content-security-policy') || '').includes('sandbox allow-scripts'));

  // Delete custom game cleanly
  const deleteGameRes = await handleApiRequest(
    new Request(`https://jomgame.test/api/admin/games/${encodeURIComponent(newGameId)}`, {
      method: 'DELETE',
      headers: {
        Cookie: loginCookie,
        Origin: 'https://jomgame.test',
        Host: 'jomgame.test'
      }
    }),
    env
  );
  assert.equal(deleteGameRes.status, 200);

  // 13. Logout clears persistent cookie
  const logoutRes = await handleApiRequest(
    new Request('https://jomgame.test/api/admin/logout', {
      method: 'POST',
      headers: {
        Cookie: loginCookie,
        Origin: 'https://jomgame.test',
        Host: 'jomgame.test'
      }
    }),
    env
  );
  assert.equal(logoutRes.status, 200);
  assert.ok((logoutRes.headers.get('set-cookie') || '').includes('Max-Age=0'));
});
