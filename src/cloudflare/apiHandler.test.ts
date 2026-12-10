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

test('Admin access duration, expiring buyer links, email dispatch, and lockout enforcement', async () => {
  const sentRequests: Array<{ url: string; body: Record<string, unknown> }> = [];
  const originalFetch = globalThis.fetch;

  globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = String(input);
    if (url === 'https://api.resend.com/emails') {
      const parsed = JSON.parse(String(init?.body || '{}')) as Record<string, unknown>;
      sentRequests.push({ url, body: parsed });
      return new Response(JSON.stringify({ id: 'resend-msg-001' }), {
        status: 200,
        headers: { 'Content-Type': 'application/json' }
      });
    }
    return originalFetch(input, init);
  }) as typeof fetch;

  try {
    const env: CloudflareEnv = {
      ORDERS_KV: createMockKV(),
      TOYYIBPAY_SANDBOX: 'true',
      RESEND_API_KEY: 're_test_mock_key',
      EMAIL_FROM: 'JomGame <no-reply@jomgame.test>',
      APP_URL: 'https://jomgame.test'
    };

    // 1. Admin claims account and sets custom expiry duration (e.g., 120 minutes)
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
    const adminCookie = (setupRes.headers.get('set-cookie') || '').split(';')[0];

    const settingsRes = await handleApiRequest(
      new Request('https://jomgame.test/api/admin/access-settings', {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          Cookie: adminCookie,
          Origin: 'https://jomgame.test',
          Host: 'jomgame.test'
        },
        body: JSON.stringify({ accessDurationMinutes: 120 })
      }),
      env
    );
    assert.equal(settingsRes.status, 200);

    // 2. Admin uploads a hosted HTML5 game with private URL stripped from public endpoints
    const hostedHtml = '<!doctype html><html><body><h1>Game Khas</h1></body></html>';
    const createGameRes = await handleApiRequest(
      new Request('https://jomgame.test/api/admin/games', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Cookie: adminCookie,
          Origin: 'https://jomgame.test',
          Host: 'jomgame.test'
        },
        body: JSON.stringify({
          title: 'Lagenda Khas PWA',
          category: 'Aksi',
          price: 12,
          description: 'Permainan eksklusif berhad masa.',
          hostedHtml
        })
      }),
      env
    );
    assert.equal(createGameRes.status, 201);
    const createdGame = ((await createGameRes.json()) as { game: { id: string } }).game;

    // 3. Buyer creates order and completes payment
    const billRes = await handleApiRequest(
      new Request('https://jomgame.test/api/toyyibpay/create-bill', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          customerName: 'Nadia Zahra',
          customerEmail: 'nadia@example.com',
          customerPhone: '0198887766',
          items: [{ game: createdGame, quantity: 1 }],
          forceSimulator: true
        })
      }),
      env
    );
    assert.equal(billRes.status, 200);
    const billBody = (await billRes.json()) as { orderId: string };

    const payRes = await handleApiRequest(
      new Request('https://jomgame.test/api/toyyibpay/simulate-callback', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ orderId: billBody.orderId, status: '1', bank: 'Maybank2u' })
      }),
      env
    );
    assert.equal(payRes.status, 200);
    const paidOrder = ((await payRes.json()) as { order: { accessDurationMinutes?: number; accessExpiresAt?: string; emailStatus?: string; accessUrls: Record<string, string> } }).order;

    assert.equal(paidOrder.accessDurationMinutes, 120);
    assert.ok(paidOrder.accessExpiresAt);
    assert.equal(paidOrder.emailStatus, 'SENT');

    // Verify automatic email dispatch included buyer email and special ?access_token= link
    assert.equal(sentRequests.length, 1);
    assert.deepEqual(sentRequests[0].body.to, ['nadia@example.com']);
    const specialUrl = paidOrder.accessUrls[createdGame.id];
    assert.ok(specialUrl.includes('?access_token='));
    const token = new URL(specialUrl).searchParams.get('access_token') || '';
    assert.ok(String(sentRequests[0].body.html || '').includes(token));

    // 4. Buyer accesses /api/access-pass and /api/hosted-games/:id with valid special token
    const passRes = await handleApiRequest(
      new Request(`https://jomgame.test/api/access-pass?token=${encodeURIComponent(token)}`),
      env
    );
    assert.equal(passRes.status, 200);
    const passData = (await passRes.json()) as { valid: boolean; playSrc: string; durationMinutes: number };
    assert.equal(passData.valid, true);
    assert.equal(passData.durationMinutes, 120);
    assert.ok(passData.playSrc.includes('access_token='));

    const hostedRes = await handleApiRequest(
      new Request(`https://jomgame.test${passData.playSrc}`),
      env
    );
    assert.equal(hostedRes.status, 200);

    // 5. Admin inspects email preview log and rotates/extends expiry via resend-email
    const emailLogRes = await handleApiRequest(
      new Request(`https://jomgame.test/api/admin/orders/${encodeURIComponent(billBody.orderId)}/email`, {
        headers: { Cookie: adminCookie }
      }),
      env
    );
    assert.equal(emailLogRes.status, 200);

    const resendRes = await handleApiRequest(
      new Request(`https://jomgame.test/api/admin/orders/${encodeURIComponent(billBody.orderId)}/resend-email`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Cookie: adminCookie,
          Origin: 'https://jomgame.test',
          Host: 'jomgame.test'
        },
        body: JSON.stringify({ resetExpiry: true })
      }),
      env
    );
    assert.equal(resendRes.status, 200);
    assert.equal(sentRequests.length, 2);

    const refreshedOrder = ((await resendRes.json()) as { order: { accessUrls: Record<string, string> } }).order;
    const newToken = new URL(refreshedOrder.accessUrls[createdGame.id]).searchParams.get('access_token') || '';
    assert.notEqual(newToken, token);

    // Old superseded token is rejected immediately
    const oldTokenRes = await handleApiRequest(
      new Request(`https://jomgame.test/api/access-pass?token=${encodeURIComponent(token)}`),
      env
    );
    assert.equal(oldTokenRes.status, 403);

    // 6. Simulate expired order in KV and confirm 410 Gone across access-pass, hosted game, and /api/orders
    const storedOrder = await env.ORDERS_KV!.get<Record<string, unknown>>(`order:${billBody.orderId}`, 'json');
    assert.ok(storedOrder);
    storedOrder.accessExpiresAt = new Date(Date.now() - 60_000).toISOString();
    await env.ORDERS_KV!.put(`order:${billBody.orderId}`, JSON.stringify(storedOrder));

    const expiredPassRes = await handleApiRequest(
      new Request(`https://jomgame.test/api/access-pass?token=${encodeURIComponent(newToken)}`),
      env
    );
    assert.equal(expiredPassRes.status, 410);
    const expiredPassJson = (await expiredPassRes.json()) as { expired: boolean };
    assert.equal(expiredPassJson.expired, true);

    const expiredHostedRes = await handleApiRequest(
      new Request(`https://jomgame.test/api/hosted-games/${encodeURIComponent(createdGame.id)}?access_token=${encodeURIComponent(newToken)}`),
      env
    );
    assert.equal(expiredHostedRes.status, 410);

    const publicOrderRes = await handleApiRequest(
      new Request(`https://jomgame.test/api/orders/${encodeURIComponent(billBody.orderId)}`),
      env
    );
    const publicOrderJson = (await publicOrderRes.json()) as { isAccessExpired: boolean; accessUrls: Record<string, string> };
    assert.equal(publicOrderJson.isAccessExpired, true);
    assert.deepEqual(publicOrderJson.accessUrls, {});
  } finally {
    globalThis.fetch = originalFetch;
  }
});

