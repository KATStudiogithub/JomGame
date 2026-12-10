import { Order, OrderStatus } from '../types';
import {
  ringgitToSen,
  formatMalaysianPhone,
  mapToyyibPayStatus,
  buildToyyibPayFormData
} from '../utils/toyyibpay';
import { calculateCartSummary } from '../utils/cart';
import { CatalogGameInput, validateAndNormalizeGameInput } from '../utils/catalog';
import {
  normalizeAccessDurationMinutes,
  sanitizeOrderForClient,
  sanitizePublicGame
} from '../utils/accessControl';
import { getConfiguredEmailProvider } from '../utils/emailService';
import {
  hashPassword,
  verifyPassword,
  verifyPlainPasswordConstantTime,
  signAdminToken,
  verifyAdminToken,
  extractBearerToken,
  extractCookieToken,
  buildAdminSessionCookie,
  buildClearAdminSessionCookie,
  verifyCsrfHeaders
} from '../utils/adminAuth';
import {
  CloudflareEnv,
  saveOrder,
  getOrderById,
  getOrderByBillCode,
  listOrders,
  getOrdersByIds,
  getAdminPasswordHash,
  saveAdminPasswordHash,
  updateAdminPasswordHash,
  getOrCreateSessionSecret,
  listCatalogGames,
  getCatalogGameById,
  upsertCatalogGame,
  deleteCatalogGame,
  resetCatalogToDefaults,
  getHostedGameHtml,
  getStoreAccessSettings,
  saveStoreAccessSettings,
  getOrderEmailLog
} from './store';
import { fulfillPaidOrder } from './orderFulfillment';
import { resolveGameAccessRequest } from './accessPass';

function jsonResponse(data: unknown, status = 200, extraHeaders?: Record<string, string>): Response {
  return new Response(JSON.stringify(data), {
    status,
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      'Cache-Control': 'no-store',
      ...(extraHeaders || {})
    }
  });
}

function getToyyibPayConfig(env: CloudflareEnv, requestUrl: string) {
  const isSandbox = env.TOYYIBPAY_SANDBOX !== 'false';
  const secretKey = env.TOYYIBPAY_SECRET_KEY || '';
  const categoryCode = env.TOYYIBPAY_CATEGORY_CODE || '';
  const origin = new URL(requestUrl).origin;
  const appUrl = (env.APP_URL || origin).replace(/\/$/, '');

  const isConfigured = Boolean(
    secretKey &&
    secretKey !== 'your_toyyibpay_user_secret_key' &&
    categoryCode &&
    categoryCode !== 'your_toyyibpay_category_code'
  );

  const baseUrl = isSandbox ? 'https://dev.toyyibpay.com' : 'https://toyyibpay.com';

  return {
    isSandbox,
    secretKey,
    categoryCode,
    appUrl,
    isConfigured,
    baseUrl,
    apiUrl: `${baseUrl}/index.php/api/`
  };
}

interface AdminAuthCheckResult {
  authenticated: boolean;
  viaCookie: boolean;
  expiresAt?: number;
}

async function authenticateAdminRequest(request: Request, env: CloudflareEnv): Promise<AdminAuthCheckResult> {
  const bearerToken = extractBearerToken(request.headers.get('authorization'));
  const cookieToken = extractCookieToken(request.headers.get('cookie'));
  const token = bearerToken || cookieToken;
  if (!token) {
    return { authenticated: false, viaCookie: false };
  }
  const secret = await getOrCreateSessionSecret(env);
  const result = await verifyAdminToken(token, secret);
  return {
    authenticated: result.valid,
    viaCookie: !bearerToken && Boolean(cookieToken),
    expiresAt: result.expiresAt
  };
}

function checkRequestCsrf(request: Request): boolean {
  return verifyCsrfHeaders({
    origin: request.headers.get('origin'),
    host: request.headers.get('host'),
    forwardedHost: request.headers.get('x-forwarded-host'),
    xRequestedWith: request.headers.get('x-requested-with')
  });
}

async function parseRequestBody(request: Request): Promise<Record<string, unknown>> {
  const contentType = request.headers.get('content-type') || '';

  if (contentType.includes('application/json')) {
    return (await request.json()) as Record<string, unknown>;
  }

  if (contentType.includes('application/x-www-form-urlencoded') || contentType.includes('multipart/form-data')) {
    const formData = await request.formData();
    const obj: Record<string, unknown> = {};
    formData.forEach((value, key) => {
      obj[key] = typeof value === 'string' ? value : value.name;
    });
    return obj;
  }

  const text = await request.text();
  if (!text) return {};
  try {
    return JSON.parse(text) as Record<string, unknown>;
  } catch {
    const params = new URLSearchParams(text);
    const obj: Record<string, unknown> = {};
    params.forEach((value, key) => {
      obj[key] = value;
    });
    return obj;
  }
}

export async function handleApiRequest(request: Request, env: CloudflareEnv): Promise<Response> {
  const url = new URL(request.url);
  const path = url.pathname.replace(/\/+$/, '');
  const method = request.method.toUpperCase();

  try {
    // 1. Minimal Health Check
    if (path === '/api/health' && method === 'GET') {
      return jsonResponse({
        status: 'healthy',
        timestamp: new Date().toISOString()
      });
    }

    // 2. Public Runtime Config (minimal checkout flags only — no admin diagnostics)
    if (path === '/api/config' && method === 'GET') {
      const config = getToyyibPayConfig(env, request.url);
      return jsonResponse({
        isSandbox: config.isSandbox,
        isConfigured: config.isConfigured
      });
    }

    // 3. Admin Auth Status
    if (path === '/api/admin/status' && method === 'GET') {
      const envPassword = (env.ADMIN_PASSWORD || '').trim();
      const storedHash = await getAdminPasswordHash(env);
      const authSource = envPassword ? 'env' : storedHash ? 'stored' : 'unclaimed';

      return jsonResponse({
        configured: Boolean(envPassword || storedHash),
        setupRequired: !envPassword && !storedHash,
        authSource
      });
    }

    // 4. First-Run One-Time Admin Setup
    if (path === '/api/admin/setup' && method === 'POST') {
      if (!checkRequestCsrf(request)) {
        return jsonResponse({ error: 'Permintaan tidak sah.' }, 403);
      }

      const envPassword = (env.ADMIN_PASSWORD || '').trim();
      const existingHash = await getAdminPasswordHash(env);

      if (envPassword || existingHash) {
        return jsonResponse(
          { error: 'Akaun admin telah dikonfigurasi. Sila log masuk menggunakan kata laluan anda.' },
          403
        );
      }

      const body = await parseRequestBody(request);
      const password = String(body.password || '');
      const confirmPassword = body.confirmPassword !== undefined ? String(body.confirmPassword) : password;

      if (password.length < 8) {
        return jsonResponse(
          { error: 'Kata laluan admin mestilah sekurang-kurangnya 8 aksara.' },
          400
        );
      }

      if (password !== confirmPassword) {
        return jsonResponse(
          { error: 'Pengesahan kata laluan tidak sepadan.' },
          400
        );
      }

      const passwordHash = await hashPassword(password);
      const saved = await saveAdminPasswordHash(env, passwordHash);
      if (!saved) {
        return jsonResponse(
          { error: 'Akaun admin telah pun didaftarkan oleh sesi lain.' },
          409
        );
      }

      const secret = await getOrCreateSessionSecret(env);
      const session = await signAdminToken(secret);

      return jsonResponse(
        {
          success: true,
          token: session.token,
          expiresAt: session.expiresAt,
          message: 'Kata laluan admin berjaya didaftarkan.'
        },
        200,
        { 'Set-Cookie': buildAdminSessionCookie(session.token) }
      );
    }

    // 5. Admin Login
    if (path === '/api/admin/login' && method === 'POST') {
      if (!checkRequestCsrf(request)) {
        return jsonResponse({ error: 'Permintaan tidak sah.' }, 403);
      }

      const envPassword = (env.ADMIN_PASSWORD || '').trim();
      const storedHash = await getAdminPasswordHash(env);

      if (!envPassword && !storedHash) {
        return jsonResponse(
          {
            error: 'Kata laluan admin belum ditetapkan. Sila lengkapkan tetapan awal terlebih dahulu.',
            setupRequired: true
          },
          409
        );
      }

      const body = await parseRequestBody(request);
      const password = String(body.password || '');

      let verified = false;
      if (envPassword) {
        verified = await verifyPlainPasswordConstantTime(password, envPassword);
      } else if (storedHash) {
        verified = await verifyPassword(password, storedHash);
      }

      if (!verified) {
        return jsonResponse({ error: 'Kata laluan admin tidak sah.' }, 401);
      }

      const secret = await getOrCreateSessionSecret(env);
      const session = await signAdminToken(secret);

      return jsonResponse(
        {
          success: true,
          token: session.token,
          expiresAt: session.expiresAt
        },
        200,
        { 'Set-Cookie': buildAdminSessionCookie(session.token) }
      );
    }

    // 6. Admin Logout (Clears persistent HttpOnly session cookie)
    if (path === '/api/admin/logout' && method === 'POST') {
      if (!checkRequestCsrf(request)) {
        return jsonResponse({ error: 'Permintaan tidak sah.' }, 403);
      }
      return jsonResponse(
        { success: true },
        200,
        { 'Set-Cookie': buildClearAdminSessionCookie() }
      );
    }

    // 7. Admin Session Check
    if (path === '/api/admin/session' && method === 'GET') {
      const auth = await authenticateAdminRequest(request, env);
      if (!auth.authenticated) {
        return jsonResponse({ authenticated: false }, 200);
      }
      return jsonResponse({ authenticated: true, expiresAt: auth.expiresAt });
    }

    // 8. Admin Change Password (for stored hash accounts)
    if (path === '/api/admin/change-password' && method === 'POST') {
      const auth = await authenticateAdminRequest(request, env);
      if (!auth.authenticated) {
        return jsonResponse({ error: 'Akses admin diperlukan.' }, 401);
      }
      if (auth.viaCookie && !checkRequestCsrf(request)) {
        return jsonResponse({ error: 'Pengesahan keselamatan permintaan gagal.' }, 403);
      }

      const envPassword = (env.ADMIN_PASSWORD || '').trim();
      if (envPassword) {
        return jsonResponse(
          { error: 'Kata laluan dikawal oleh Secret ADMIN_PASSWORD pada tetapan pelayan.' },
          400
        );
      }

      const storedHash = await getAdminPasswordHash(env);
      if (!storedHash) {
        return jsonResponse({ error: 'Akaun admin belum didaftarkan.' }, 400);
      }

      const body = await parseRequestBody(request);
      const currentPassword = String(body.currentPassword || '');
      const newPassword = String(body.newPassword || '');
      const confirmPassword = body.confirmPassword !== undefined ? String(body.confirmPassword) : newPassword;

      if (!(await verifyPassword(currentPassword, storedHash))) {
        return jsonResponse({ error: 'Kata laluan semasa tidak tepat.' }, 401);
      }

      if (newPassword.length < 8) {
        return jsonResponse({ error: 'Kata laluan baharu mestilah sekurang-kurangnya 8 aksara.' }, 400);
      }

      if (newPassword !== confirmPassword) {
        return jsonResponse({ error: 'Pengesahan kata laluan baharu tidak sepadan.' }, 400);
      }

      const newHash = await hashPassword(newPassword);
      await updateAdminPasswordHash(env, newHash);

      const secret = await getOrCreateSessionSecret(env);
      const session = await signAdminToken(secret);

      return jsonResponse(
        {
          success: true,
          token: session.token,
          expiresAt: session.expiresAt,
          message: 'Kata laluan admin berjaya dikemaskini.'
        },
        200,
        { 'Set-Cookie': buildAdminSessionCookie(session.token) }
      );
    }

    // 9. Protected Admin Dashboard Data (Full Orders + System Diagnostics)
    if (path === '/api/admin/dashboard' && method === 'GET') {
      const auth = await authenticateAdminRequest(request, env);
      if (!auth.authenticated) {
        return jsonResponse({ error: 'Akses admin diperlukan.' }, 401);
      }

      const config = getToyyibPayConfig(env, request.url);
      const orders = await listOrders(env);
      const envPassword = (env.ADMIN_PASSWORD || '').trim();
      const storedHash = await getAdminPasswordHash(env);
      const accessSettings = await getStoreAccessSettings(env);
      const emailConfig = getConfiguredEmailProvider(env);

      const paidOrders = orders.filter(o => o.status === 'PAID');
      const pendingOrders = orders.filter(o => o.status === 'PENDING');
      const failedOrders = orders.filter(o => o.status === 'FAILED');
      const totalRevenue = paidOrders.reduce((sum, o) => sum + Number(o.totalAmount || 0), 0);

      return jsonResponse({
        config: {
          isSandbox: config.isSandbox,
          isConfigured: config.isConfigured,
          appUrl: config.appUrl,
          baseUrl: config.baseUrl,
          hasSecretKey: Boolean(config.secretKey && config.secretKey !== 'your_toyyibpay_user_secret_key'),
          hasCategoryCode: Boolean(config.categoryCode && config.categoryCode !== 'your_toyyibpay_category_code'),
          platform: 'cloudflare-workers',
          kvBound: Boolean(env.ORDERS_KV),
          authSource: envPassword ? 'env' : storedHash ? 'stored' : 'unclaimed',
          emailConfigured: emailConfig.configured,
          emailProvider: emailConfig.provider,
          emailFrom: emailConfig.emailFrom
        },
        accessSettings,
        summary: {
          totalOrders: orders.length,
          paidOrders: paidOrders.length,
          pendingOrders: pendingOrders.length,
          failedOrders: failedOrders.length,
          totalRevenue
        },
        orders
      });
    }

    // 9B. Admin Expiring Access Duration Settings
    if (path === '/api/admin/access-settings' && method === 'PUT') {
      const auth = await authenticateAdminRequest(request, env);
      if (!auth.authenticated) {
        return jsonResponse({ error: 'Akses admin diperlukan.' }, 401);
      }
      if (auth.viaCookie && !checkRequestCsrf(request)) {
        return jsonResponse({ error: 'Pengesahan keselamatan permintaan gagal.' }, 403);
      }

      const body = await parseRequestBody(request);
      const durationMinutes = normalizeAccessDurationMinutes(body.accessDurationMinutes);
      if (durationMinutes === null) {
        return jsonResponse(
          { error: 'Tempoh akses mestilah antara 1 minit hingga 365 hari (525,600 minit).' },
          400
        );
      }

      const accessSettings = await saveStoreAccessSettings(env, durationMinutes);
      return jsonResponse({ success: true, accessSettings });
    }

    // 9C. Admin Order Email Log Preview
    if (path.startsWith('/api/admin/orders/') && path.endsWith('/email') && method === 'GET') {
      const auth = await authenticateAdminRequest(request, env);
      if (!auth.authenticated) {
        return jsonResponse({ error: 'Akses admin diperlukan.' }, 401);
      }
      const orderId = decodeURIComponent(
        path.slice('/api/admin/orders/'.length, path.length - '/email'.length)
      );
      const emailLog = await getOrderEmailLog(env, orderId);
      if (!emailLog) {
        return jsonResponse({ error: 'Rekod emel untuk pesanan ini belum dijana.' }, 404);
      }
      return jsonResponse({ emailLog });
    }

    // 9D. Admin Resend Expiring Access Link Email (optionally resetting expiry timer)
    if (path.startsWith('/api/admin/orders/') && path.endsWith('/resend-email') && method === 'POST') {
      const auth = await authenticateAdminRequest(request, env);
      if (!auth.authenticated) {
        return jsonResponse({ error: 'Akses admin diperlukan.' }, 401);
      }
      if (auth.viaCookie && !checkRequestCsrf(request)) {
        return jsonResponse({ error: 'Pengesahan keselamatan permintaan gagal.' }, 403);
      }

      const orderId = decodeURIComponent(
        path.slice('/api/admin/orders/'.length, path.length - '/resend-email'.length)
      );
      const order = await getOrderById(env, orderId);
      if (!order) {
        return jsonResponse({ error: 'Pesanan tidak ditemui.' }, 404);
      }
      if (order.status !== 'PAID') {
        return jsonResponse({ error: 'Hanya pesanan yang telah dibayar boleh menghantar pautan khas.' }, 400);
      }

      const body = await parseRequestBody(request);
      const resetExpiry = Boolean(body.resetExpiry);
      const config = getToyyibPayConfig(env, request.url);

      const fulfilled = await fulfillPaidOrder({
        env,
        order,
        appUrl: config.appUrl,
        forceResendEmail: true,
        resetExpiry
      });

      return jsonResponse({
        success: true,
        order: fulfilled.order,
        emailLog: fulfilled.emailLog
      });
    }

    // 10. Admin Catalog Management Routes
    if (path === '/api/admin/games' && method === 'GET') {
      const auth = await authenticateAdminRequest(request, env);
      if (!auth.authenticated) {
        return jsonResponse({ error: 'Akses admin diperlukan.' }, 401);
      }
      const games = await listCatalogGames(env);
      return jsonResponse({ games });
    }

    if (path === '/api/admin/games' && method === 'POST') {
      const auth = await authenticateAdminRequest(request, env);
      if (!auth.authenticated) {
        return jsonResponse({ error: 'Akses admin diperlukan.' }, 401);
      }
      if (auth.viaCookie && !checkRequestCsrf(request)) {
        return jsonResponse({ error: 'Pengesahan keselamatan permintaan gagal.' }, 403);
      }

      const body = (await parseRequestBody(request)) as CatalogGameInput;
      const result = validateAndNormalizeGameInput(body);
      if (!result.valid) {
        return jsonResponse({ error: result.error }, 400);
      }

      const games = await upsertCatalogGame(env, result.game, result.hostedHtml);
      return jsonResponse({ success: true, game: result.game, games }, 201);
    }

    if (path === '/api/admin/games/reset' && method === 'POST') {
      const auth = await authenticateAdminRequest(request, env);
      if (!auth.authenticated) {
        return jsonResponse({ error: 'Akses admin diperlukan.' }, 401);
      }
      if (auth.viaCookie && !checkRequestCsrf(request)) {
        return jsonResponse({ error: 'Pengesahan keselamatan permintaan gagal.' }, 403);
      }
      const games = await resetCatalogToDefaults(env);
      return jsonResponse({ success: true, games });
    }

    if (path.startsWith('/api/admin/games/') && method === 'PUT') {
      const auth = await authenticateAdminRequest(request, env);
      if (!auth.authenticated) {
        return jsonResponse({ error: 'Akses admin diperlukan.' }, 401);
      }
      if (auth.viaCookie && !checkRequestCsrf(request)) {
        return jsonResponse({ error: 'Pengesahan keselamatan permintaan gagal.' }, 403);
      }

      const gameId = decodeURIComponent(path.slice('/api/admin/games/'.length));
      const existing = await getCatalogGameById(env, gameId);
      if (!existing) {
        return jsonResponse({ error: 'Permainan tidak dijumpai dalam katalog.' }, 404);
      }

      const body = (await parseRequestBody(request)) as CatalogGameInput;
      const result = validateAndNormalizeGameInput(body, existing);
      if (!result.valid) {
        return jsonResponse({ error: result.error }, 400);
      }

      const games = await upsertCatalogGame(env, result.game, result.hostedHtml);
      return jsonResponse({ success: true, game: result.game, games });
    }

    if (path.startsWith('/api/admin/games/') && method === 'DELETE') {
      const auth = await authenticateAdminRequest(request, env);
      if (!auth.authenticated) {
        return jsonResponse({ error: 'Akses admin diperlukan.' }, 401);
      }
      if (auth.viaCookie && !checkRequestCsrf(request)) {
        return jsonResponse({ error: 'Pengesahan keselamatan permintaan gagal.' }, 403);
      }

      const gameId = decodeURIComponent(path.slice('/api/admin/games/'.length));
      const deletedResult = await deleteCatalogGame(env, gameId);
      if (!deletedResult.deleted) {
        return jsonResponse({ error: 'Permainan tidak dijumpai dalam katalog.' }, 404);
      }
      return jsonResponse({ success: true, games: deletedResult.games });
    }

    // 11. Sandboxed Hosted HTML5 Game Player (Verified Paid/Non-Expired License, Access Token, or Admin)
    if (path.startsWith('/api/hosted-games/') && method === 'GET') {
      const gameId = decodeURIComponent(path.slice('/api/hosted-games/'.length));
      const accessToken = url.searchParams.get('access_token') || '';
      const orderId = url.searchParams.get('orderId') || '';
      const licenseKey = url.searchParams.get('license') || '';

      const auth = await authenticateAdminRequest(request, env);
      if (!auth.authenticated) {
        const resolved = await resolveGameAccessRequest(env, {
          token: accessToken,
          orderId,
          gameId,
          licenseKey
        });
        if (!resolved.ok) {
          return jsonResponse(
            { error: resolved.error, expired: resolved.expired },
            resolved.status
          );
        }
        if (resolved.rawGame.id !== gameId) {
          return jsonResponse({ error: 'Pautan akses tidak sepadan dengan permainan ini.' }, 403);
        }
      }

      const html = await getHostedGameHtml(env, gameId);
      if (!html) {
        return jsonResponse({ error: 'Fail permainan HTML5 tidak dijumpai.' }, 404);
      }

      return new Response(html, {
        status: 200,
        headers: {
          'Content-Type': 'text/html; charset=utf-8',
          'Cache-Control': 'no-store',
          'X-Content-Type-Options': 'nosniff',
          'Content-Security-Policy':
            "sandbox allow-scripts allow-pointer-lock allow-forms; default-src 'self' 'unsafe-inline' 'unsafe-eval' data: blob: https:;"
        }
      });
    }

    // 11B. Buyer Expiring Access-Pass Verification Endpoint
    if (path === '/api/access-pass' && method === 'GET') {
      const token = url.searchParams.get('token') || '';
      const orderId = url.searchParams.get('orderId') || '';
      const gameId = url.searchParams.get('gameId') || '';
      const licenseKey = url.searchParams.get('license') || '';

      const resolved = await resolveGameAccessRequest(env, {
        token,
        orderId,
        gameId,
        licenseKey
      });

      if (!resolved.ok) {
        return jsonResponse(
          {
            valid: false,
            expired: resolved.expired,
            error: resolved.error,
            expiresAt: resolved.expiresAt
          },
          resolved.status
        );
      }

      return jsonResponse({
        valid: true,
        orderId: resolved.order.orderId,
        customerName: resolved.order.customerName,
        customerEmail: resolved.order.customerEmail,
        game: resolved.game,
        licenseKey: resolved.licenseKey,
        playSrc: resolved.playSrc,
        expiresAt: resolved.expiresAt,
        durationMinutes: resolved.durationMinutes,
        remainingSeconds: resolved.remainingSeconds
      });
    }

    // 12. Public Game Catalog (published games only, raw paid gameUrl stripped)
    if (path === '/api/games' && method === 'GET') {
      const catalog = await listCatalogGames(env);
      return jsonResponse(catalog.filter(g => g.published !== false).map(sanitizePublicGame));
    }

    // 13. Scoped Customer Orders (only customer's own session IDs + public demo order)
    if (path === '/api/orders' && method === 'GET') {
      const idsParam = url.searchParams.get('ids') || '';
      const requestedIds = idsParam
        .split(',')
        .map(s => s.trim())
        .filter(Boolean);
      const orders = await getOrdersByIds(env, requestedIds);
      return jsonResponse(orders.map(o => sanitizeOrderForClient(o)));
    }

    // 14. Get Single Order (used after payment redirect)
    if (path.startsWith('/api/orders/') && method === 'GET') {
      const orderId = decodeURIComponent(path.slice('/api/orders/'.length));
      const order = await getOrderById(env, orderId);
      if (!order) {
        return jsonResponse({ error: 'Order tidak dijumpai' }, 404);
      }
      return jsonResponse(sanitizeOrderForClient(order));
    }

    // 15. ToyyibPay Create Bill (authoritative catalog pricing)
    if (path === '/api/toyyibpay/create-bill' && method === 'POST') {
      const body = await parseRequestBody(request);
      const customerName = String(body.customerName || '');
      const customerEmail = String(body.customerEmail || '');
      const customerPhone = String(body.customerPhone || '');
      const rawItems = Array.isArray(body.items) ? (body.items as Order['items']) : [];
      const discountCode = body.discountCode ? String(body.discountCode) : undefined;
      const forceSimulator = Boolean(body.forceSimulator);

      if (rawItems.length === 0) {
        return jsonResponse({ error: 'Troli kosong. Sila pilih sekurang-kurangnya 1 game.' }, 400);
      }

      if (!customerName.trim() || !customerEmail.trim() || !customerPhone.trim()) {
        return jsonResponse({ error: 'Sila lengkapkan nama, emel, dan nombor telefon.' }, 400);
      }

      const catalog = await listCatalogGames(env);
      const catalogById = new Map(catalog.map(g => [g.id, g]));
      const items: Order['items'] = [];

      for (const rawItem of rawItems) {
        const gameId = rawItem?.game?.id;
        if (!gameId) continue;
        const authoritativeGame = catalogById.get(gameId);
        if (!authoritativeGame || authoritativeGame.published === false) {
          return jsonResponse({ error: 'Satu atau lebih permainan dalam troli sudah tiada di katalog.' }, 400);
        }
        items.push({
          game: authoritativeGame,
          quantity: Math.max(1, Math.min(10, Number(rawItem.quantity || 1)))
        });
      }

      if (items.length === 0) {
        return jsonResponse({ error: 'Troli tidak sah. Sila pilih permainan daripada katalog.' }, 400);
      }

      const cartSummary = calculateCartSummary(items, discountCode);
      const subtotal = cartSummary.subtotal;
      const discount = cartSummary.discountAmount;
      const totalAmount = cartSummary.total;

      const config = getToyyibPayConfig(env, request.url);
      const orderId = `JOM-${Date.now().toString(36).toUpperCase()}-${Math.floor(100 + Math.random() * 900)}`;
      const billAmountInCents = ringgitToSen(totalAmount);

      const newOrder: Order = {
        orderId,
        customerName,
        customerEmail,
        customerPhone: formatMalaysianPhone(customerPhone),
        items,
        subtotal,
        discount,
        discountCode,
        totalAmount,
        status: 'PENDING',
        createdAt: new Date().toISOString(),
        licenseKeys: {},
        accessUrls: {}
      };

      await saveOrder(env, newOrder);

      const billReturnUrl = `${config.appUrl}/?order_id=${orderId}&view=order-status`;
      const billCallbackUrl = `${config.appUrl}/api/toyyibpay/callback`;

      if (config.isConfigured && !forceSimulator) {
        const formData = buildToyyibPayFormData({
          userSecretKey: config.secretKey,
          categoryCode: config.categoryCode,
          billName: `JomGame ${orderId}`,
          billDescription: `Bayaran Pesanan Game PWA #${orderId}`,
          billPriceSetting: 1,
          billPayorInfo: 1,
          billAmount: billAmountInCents,
          billReturnUrl,
          billCallbackUrl,
          billExternalReferenceNo: orderId,
          billTo: customerName,
          billEmail: customerEmail,
          billPhone: formatMalaysianPhone(customerPhone),
          billSplitPayment: 0,
          billPaymentChannel: '0',
          billContentEmail:
            'Terima kasih atas pembelian Game PWA daripada JomGame Malaysia! Akses segera di dalam portal anda.'
        });

        const response = await fetch(`${config.apiUrl}createBill`, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/x-www-form-urlencoded'
          },
          body: formData.toString()
        });

        const rawText = await response.text();
        let parsedError = 'Gagal mencipta bil daripada pelayan ToyyibPay.';
        try {
          const json = JSON.parse(rawText);
          if (Array.isArray(json) && json[0]?.BillCode) {
            const billCode = String(json[0].BillCode);
            const paymentUrl = `${config.baseUrl}/${billCode}`;
            newOrder.billCode = billCode;
            newOrder.paymentUrl = paymentUrl;
            await saveOrder(env, newOrder);

            return jsonResponse({
              success: true,
              orderId,
              billCode,
              paymentUrl,
              mode: 'live-toyyibpay',
              isSandbox: config.isSandbox,
              message: 'Bil ToyyibPay berjaya dicipta.'
            });
          }
          if (json && typeof json === 'object' && 'msg' in json) {
            parsedError = `ToyyibPay Error: ${String((json as { msg?: unknown }).msg)}`;
          } else if (rawText) {
            parsedError = `ToyyibPay Error: ${rawText.slice(0, 160)}`;
          }
        } catch {
          if (rawText) {
            parsedError = `ToyyibPay Error: ${rawText.slice(0, 160)}`;
          }
        }

        return jsonResponse({ error: parsedError }, 502);
      }

      const simulatedBillCode = `SIM-${Date.now().toString(36).toUpperCase()}`;
      const simulatedPaymentUrl = `${config.appUrl}/?order_id=${orderId}&bill_code=${simulatedBillCode}&view=simulator`;
      newOrder.billCode = simulatedBillCode;
      newOrder.paymentUrl = simulatedPaymentUrl;
      await saveOrder(env, newOrder);

      return jsonResponse({
        success: true,
        orderId,
        billCode: simulatedBillCode,
        paymentUrl: simulatedPaymentUrl,
        mode: 'sandbox-simulator',
        isSandbox: true,
        message: 'Bil ToyyibPay Simulator sedia untuk diuji tanpa memerlukan akaun pedagang sebenar.'
      });
    }

    // 12. ToyyibPay Webhook Callback (POST)
    if (path === '/api/toyyibpay/callback' && method === 'POST') {
      const data = await parseRequestBody(request);
      const orderId = String(data.order_id || data.billExternalReferenceNo || '');
      const billCode = String(data.billcode || data.billCode || '');
      const refNo = String(data.refno || data.refNo || `TYB-${Date.now()}`);
      const status = String(data.status || '2');

      let order: Order | null = null;
      if (orderId) {
        order = await getOrderById(env, orderId);
      }
      if (!order && billCode) {
        order = await getOrderByBillCode(env, billCode);
      }

      if (order) {
        const orderStatus: OrderStatus = mapToyyibPayStatus(status);
        order.status = orderStatus;
        order.toyyibRefNo = refNo;
        order.transactionTime = String(data.transaction_time || new Date().toISOString());

        if (orderStatus === 'PAID') {
          const config = getToyyibPayConfig(env, request.url);
          await fulfillPaidOrder({ env, order, appUrl: config.appUrl });
        } else {
          await saveOrder(env, order);
        }
      }

      return new Response('OK', { status: 200 });
    }

    // 13. ToyyibPay Return Redirect (GET)
    if (path === '/api/toyyibpay/callback' && method === 'GET') {
      const statusId = url.searchParams.get('status_id') || url.searchParams.get('status') || '';
      const billcode = url.searchParams.get('billcode') || '';
      const orderId = url.searchParams.get('order_id') || '';
      const targetUrl = `${url.origin}/?billcode=${encodeURIComponent(billcode)}&order_id=${encodeURIComponent(orderId)}&status=${encodeURIComponent(statusId)}&view=order-status`;
      return Response.redirect(targetUrl, 302);
    }

    // 14. Simulate Callback (Restricted to Admin when Live Production is active)
    if (path === '/api/toyyibpay/simulate-callback' && method === 'POST') {
      const config = getToyyibPayConfig(env, request.url);
      if (config.isConfigured && !config.isSandbox) {
        const auth = await authenticateAdminRequest(request, env);
        if (!auth.authenticated) {
          return jsonResponse(
            { error: 'Simulasi manual tidak dibenarkan dalam mod Live FPX tanpa pengesahan Admin.' },
            403
          );
        }
        if (auth.viaCookie && !checkRequestCsrf(request)) {
          return jsonResponse({ error: 'Pengesahan keselamatan permintaan gagal.' }, 403);
        }
      }

      const body = await parseRequestBody(request);
      const orderId = String(body.orderId || '');
      const status = String(body.status || '1');
      const bank = String(body.bank || 'Maybank2u');
      const refNo = body.refNo ? String(body.refNo) : undefined;

      const order = await getOrderById(env, orderId);
      if (!order) {
        return jsonResponse({ error: 'Order tidak dijumpai' }, 404);
      }

      const generatedRef =
        refNo || `FPX-${bank.toUpperCase().replace(/[^A-Z0-9]/g, '')}-${Math.floor(100000 + Math.random() * 900000)}`;
      const orderStatus = mapToyyibPayStatus(status);

      order.status = orderStatus;
      order.toyyibRefNo = generatedRef;
      order.transactionTime = new Date().toLocaleString('ms-MY', { timeZone: 'Asia/Kuala_Lumpur' });

      if (orderStatus === 'PAID') {
        const fulfilled = await fulfillPaidOrder({ env, order, appUrl: config.appUrl });
        return jsonResponse({
          success: true,
          message: `Simulasi bayaran Berjaya menggunakan ${bank}`,
          order: sanitizeOrderForClient(fulfilled.order)
        });
      }

      await saveOrder(env, order);

      return jsonResponse({
        success: true,
        message: 'Simulasi bayaran Gagal',
        order: sanitizeOrderForClient(order)
      });
    }

    return jsonResponse({ error: 'Endpoint API tidak ditemui' }, 404);
  } catch (error) {
    return jsonResponse(
      {
        error: error instanceof Error ? error.message : 'Ralat pelayan Cloudflare'
      },
      500
    );
  }
}

