import express from 'express';
import dotenv from 'dotenv';
import path from 'path';
import { fileURLToPath } from 'url';
import { Order, OrderStatus } from './src/types';
import {
  ringgitToSen,
  formatMalaysianPhone,
  mapToyyibPayStatus,
  buildToyyibPayFormData
} from './src/utils/toyyibpay';
import { calculateCartSummary } from './src/utils/cart';
import { CatalogGameInput, validateAndNormalizeGameInput } from './src/utils/catalog';
import {
  normalizeAccessDurationMinutes,
  sanitizeOrderForClient,
  sanitizePublicGame
} from './src/utils/accessControl';
import { getConfiguredEmailProvider } from './src/utils/emailService';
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
} from './src/utils/adminAuth';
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
} from './src/cloudflare/store';
import { fulfillPaidOrder } from './src/cloudflare/orderFulfillment';
import { resolveGameAccessRequest } from './src/cloudflare/accessPass';

dotenv.config();

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const app = express();
app.set('trust proxy', 1);
// Dev server in AI Studio must strictly run on port 3000.
// In production container (Google Cloud Run), use PORT injected by environment or 3000.
const PORT = process.env.NODE_ENV === 'production'
  ? parseInt(process.env.PORT || '3000', 10)
  : 3000;

app.use(express.json({ limit: '3mb' }));
app.use(express.urlencoded({ extended: true, limit: '3mb' }));

function getServerEnv(): CloudflareEnv {
  return {
    TOYYIBPAY_SECRET_KEY: process.env.TOYYIBPAY_SECRET_KEY,
    TOYYIBPAY_CATEGORY_CODE: process.env.TOYYIBPAY_CATEGORY_CODE,
    TOYYIBPAY_SANDBOX: process.env.TOYYIBPAY_SANDBOX,
    APP_URL: process.env.APP_URL,
    ADMIN_PASSWORD: process.env.ADMIN_PASSWORD,
    SESSION_SECRET: process.env.SESSION_SECRET,
    RESEND_API_KEY: process.env.RESEND_API_KEY,
    EMAIL_FROM: process.env.EMAIL_FROM,
    EMAIL_WEBHOOK_URL: process.env.EMAIL_WEBHOOK_URL,
    EMAIL_WEBHOOK_SECRET: process.env.EMAIL_WEBHOOK_SECRET,
    ACCESS_EXPIRY_MINUTES: process.env.ACCESS_EXPIRY_MINUTES
  };
}

function getToyyibPayConfig(env: CloudflareEnv, req?: express.Request) {
  const isSandbox = env.TOYYIBPAY_SANDBOX !== 'false';
  const secretKey = env.TOYYIBPAY_SECRET_KEY || '';
  const categoryCode = env.TOYYIBPAY_CATEGORY_CODE || '';
  const inferredOrigin = req?.get('host')
    ? `${req.protocol}://${req.get('host')}`
    : `http://localhost:${PORT}`;
  const appUrl = (env.APP_URL || inferredOrigin).replace(/\/$/, '');
  const isConfigured = Boolean(
    secretKey &&
    secretKey !== 'your_toyyibpay_user_secret_key' &&
    categoryCode &&
    categoryCode !== 'your_toyyibpay_category_code'
  );

  const baseUrl = isSandbox
    ? 'https://dev.toyyibpay.com'
    : 'https://toyyibpay.com';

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

async function authenticateAdminExpress(
  req: express.Request,
  env: CloudflareEnv
): Promise<AdminAuthCheckResult> {
  const bearerToken = extractBearerToken(req.headers.authorization);
  const cookieToken = extractCookieToken(req.headers.cookie);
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

function checkExpressCsrf(req: express.Request): boolean {
  return verifyCsrfHeaders({
    origin: typeof req.headers.origin === 'string' ? req.headers.origin : null,
    host: typeof req.headers.host === 'string' ? req.headers.host : null,
    forwardedHost:
      typeof req.headers['x-forwarded-host'] === 'string'
        ? req.headers['x-forwarded-host']
        : null,
    xRequestedWith:
      typeof req.headers['x-requested-with'] === 'string'
        ? req.headers['x-requested-with']
        : null
  });
}

// -------------------------------------------------------------
// API Endpoints
// -------------------------------------------------------------

// Health check endpoint
app.get('/api/health', (_req, res) => {
  res.json({
    status: 'healthy',
    timestamp: new Date().toISOString()
  });
});

// Public minimal checkout mode flags (no admin/deployment diagnostics exposed)
app.get('/api/config', (_req, res) => {
  const config = getToyyibPayConfig(getServerEnv());
  res.json({
    isSandbox: config.isSandbox,
    isConfigured: config.isConfigured
  });
});

// Admin auth status
app.get('/api/admin/status', async (_req, res) => {
  const env = getServerEnv();
  const envPassword = (env.ADMIN_PASSWORD || '').trim();
  const storedHash = await getAdminPasswordHash(env);
  const authSource = envPassword ? 'env' : storedHash ? 'stored' : 'unclaimed';

  res.json({
    configured: Boolean(envPassword || storedHash),
    setupRequired: !envPassword && !storedHash,
    authSource
  });
});

// One-time first-run admin setup
app.post('/api/admin/setup', async (req, res) => {
  if (!checkExpressCsrf(req)) {
    return res.status(403).json({ error: 'Permintaan tidak sah.' });
  }

  const env = getServerEnv();
  const envPassword = (env.ADMIN_PASSWORD || '').trim();
  const existingHash = await getAdminPasswordHash(env);

  if (envPassword || existingHash) {
    return res.status(403).json({
      error: 'Akaun admin telah dikonfigurasi. Sila log masuk menggunakan kata laluan anda.'
    });
  }

  const password = String(req.body?.password || '');
  const confirmPassword =
    req.body?.confirmPassword !== undefined ? String(req.body.confirmPassword) : password;

  if (password.length < 8) {
    return res.status(400).json({
      error: 'Kata laluan admin mestilah sekurang-kurangnya 8 aksara.'
    });
  }

  if (password !== confirmPassword) {
    return res.status(400).json({
      error: 'Pengesahan kata laluan tidak sepadan.'
    });
  }

  const passwordHash = await hashPassword(password);
  const saved = await saveAdminPasswordHash(env, passwordHash);
  if (!saved) {
    return res.status(409).json({
      error: 'Akaun admin telah pun didaftarkan oleh sesi lain.'
    });
  }

  const secret = await getOrCreateSessionSecret(env);
  const session = await signAdminToken(secret);

  res.setHeader('Set-Cookie', buildAdminSessionCookie(session.token));
  return res.json({
    success: true,
    token: session.token,
    expiresAt: session.expiresAt,
    message: 'Kata laluan admin berjaya didaftarkan.'
  });
});

// Admin login
app.post('/api/admin/login', async (req, res) => {
  if (!checkExpressCsrf(req)) {
    return res.status(403).json({ error: 'Permintaan tidak sah.' });
  }

  const env = getServerEnv();
  const envPassword = (env.ADMIN_PASSWORD || '').trim();
  const storedHash = await getAdminPasswordHash(env);

  if (!envPassword && !storedHash) {
    return res.status(409).json({
      error: 'Kata laluan admin belum ditetapkan. Sila lengkapkan tetapan awal terlebih dahulu.',
      setupRequired: true
    });
  }

  const password = String(req.body?.password || '');
  let verified = false;

  if (envPassword) {
    verified = await verifyPlainPasswordConstantTime(password, envPassword);
  } else if (storedHash) {
    verified = await verifyPassword(password, storedHash);
  }

  if (!verified) {
    return res.status(401).json({ error: 'Kata laluan admin tidak sah.' });
  }

  const secret = await getOrCreateSessionSecret(env);
  const session = await signAdminToken(secret);

  res.setHeader('Set-Cookie', buildAdminSessionCookie(session.token));
  return res.json({
    success: true,
    token: session.token,
    expiresAt: session.expiresAt
  });
});

// Admin logout
app.post('/api/admin/logout', (req, res) => {
  if (!checkExpressCsrf(req)) {
    return res.status(403).json({ error: 'Permintaan tidak sah.' });
  }
  res.setHeader('Set-Cookie', buildClearAdminSessionCookie());
  return res.json({ success: true });
});

// Admin session verification
app.get('/api/admin/session', async (req, res) => {
  const env = getServerEnv();
  const auth = await authenticateAdminExpress(req, env);
  if (!auth.authenticated) {
    return res.json({ authenticated: false });
  }
  return res.json({ authenticated: true, expiresAt: auth.expiresAt });
});

// Admin change password (stored hash mode)
app.post('/api/admin/change-password', async (req, res) => {
  const env = getServerEnv();
  const auth = await authenticateAdminExpress(req, env);
  if (!auth.authenticated) {
    return res.status(401).json({ error: 'Akses admin diperlukan.' });
  }
  if (auth.viaCookie && !checkExpressCsrf(req)) {
    return res.status(403).json({ error: 'Pengesahan keselamatan permintaan gagal.' });
  }

  const envPassword = (env.ADMIN_PASSWORD || '').trim();
  if (envPassword) {
    return res.status(400).json({
      error: 'Kata laluan dikawal oleh Secret ADMIN_PASSWORD pada tetapan pelayan.'
    });
  }

  const storedHash = await getAdminPasswordHash(env);
  if (!storedHash) {
    return res.status(400).json({ error: 'Akaun admin belum didaftarkan.' });
  }

  const currentPassword = String(req.body?.currentPassword || '');
  const newPassword = String(req.body?.newPassword || '');
  const confirmPassword =
    req.body?.confirmPassword !== undefined ? String(req.body.confirmPassword) : newPassword;

  if (!(await verifyPassword(currentPassword, storedHash))) {
    return res.status(401).json({ error: 'Kata laluan semasa tidak tepat.' });
  }

  if (newPassword.length < 8) {
    return res.status(400).json({ error: 'Kata laluan baharu mestilah sekurang-kurangnya 8 aksara.' });
  }

  if (newPassword !== confirmPassword) {
    return res.status(400).json({ error: 'Pengesahan kata laluan baharu tidak sepadan.' });
  }

  const newHash = await hashPassword(newPassword);
  await updateAdminPasswordHash(env, newHash);

  const secret = await getOrCreateSessionSecret(env);
  const session = await signAdminToken(secret);

  res.setHeader('Set-Cookie', buildAdminSessionCookie(session.token));
  return res.json({
    success: true,
    token: session.token,
    expiresAt: session.expiresAt,
    message: 'Kata laluan admin berjaya dikemaskini.'
  });
});

// Protected admin dashboard data
app.get('/api/admin/dashboard', async (req, res) => {
  const env = getServerEnv();
  const auth = await authenticateAdminExpress(req, env);
  if (!auth.authenticated) {
    return res.status(401).json({ error: 'Akses admin diperlukan.' });
  }

  const config = getToyyibPayConfig(env, req);
  const orders = await listOrders(env);
  const envPassword = (env.ADMIN_PASSWORD || '').trim();
  const storedHash = await getAdminPasswordHash(env);
  const accessSettings = await getStoreAccessSettings(env);
  const emailConfig = getConfiguredEmailProvider(env);

  const paidOrders = orders.filter(o => o.status === 'PAID');
  const pendingOrders = orders.filter(o => o.status === 'PENDING');
  const failedOrders = orders.filter(o => o.status === 'FAILED');
  const totalRevenue = paidOrders.reduce((sum, o) => sum + Number(o.totalAmount || 0), 0);

  return res.json({
    config: {
      isSandbox: config.isSandbox,
      isConfigured: config.isConfigured,
      appUrl: config.appUrl,
      baseUrl: config.baseUrl,
      hasSecretKey: Boolean(config.secretKey && config.secretKey !== 'your_toyyibpay_user_secret_key'),
      hasCategoryCode: Boolean(config.categoryCode && config.categoryCode !== 'your_toyyibpay_category_code'),
      platform: process.env.K_SERVICE || process.env.CLOUD_RUN_JOB ? 'cloud-run' : 'node-express',
      kvBound: false,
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
});

// Admin expiring access duration settings
app.put('/api/admin/access-settings', async (req, res) => {
  const env = getServerEnv();
  const auth = await authenticateAdminExpress(req, env);
  if (!auth.authenticated) {
    return res.status(401).json({ error: 'Akses admin diperlukan.' });
  }
  if (auth.viaCookie && !checkExpressCsrf(req)) {
    return res.status(403).json({ error: 'Pengesahan keselamatan permintaan gagal.' });
  }

  const durationMinutes = normalizeAccessDurationMinutes(req.body?.accessDurationMinutes);
  if (durationMinutes === null) {
    return res.status(400).json({
      error: 'Tempoh akses mestilah antara 1 minit hingga 365 hari (525,600 minit).'
    });
  }

  const accessSettings = await saveStoreAccessSettings(env, durationMinutes);
  return res.json({ success: true, accessSettings });
});

// Admin preview rendered/sent email log for an order
app.get('/api/admin/orders/:orderId/email', async (req, res) => {
  const env = getServerEnv();
  const auth = await authenticateAdminExpress(req, env);
  if (!auth.authenticated) {
    return res.status(401).json({ error: 'Akses admin diperlukan.' });
  }

  const emailLog = await getOrderEmailLog(env, req.params.orderId);
  if (!emailLog) {
    return res.status(404).json({ error: 'Rekod emel untuk pesanan ini belum dijana.' });
  }
  return res.json({ emailLog });
});

// Admin resend expiring access link email (optionally resetting expiry timer)
app.post('/api/admin/orders/:orderId/resend-email', async (req, res) => {
  const env = getServerEnv();
  const auth = await authenticateAdminExpress(req, env);
  if (!auth.authenticated) {
    return res.status(401).json({ error: 'Akses admin diperlukan.' });
  }
  if (auth.viaCookie && !checkExpressCsrf(req)) {
    return res.status(403).json({ error: 'Pengesahan keselamatan permintaan gagal.' });
  }

  const order = await getOrderById(env, req.params.orderId);
  if (!order) {
    return res.status(404).json({ error: 'Pesanan tidak ditemui.' });
  }
  if (order.status !== 'PAID') {
    return res.status(400).json({ error: 'Hanya pesanan yang telah dibayar boleh menghantar pautan khas.' });
  }

  const resetExpiry = Boolean(req.body?.resetExpiry);
  const config = getToyyibPayConfig(env, req);

  const fulfilled = await fulfillPaidOrder({
    env,
    order,
    appUrl: config.appUrl,
    forceResendEmail: true,
    resetExpiry
  });

  return res.json({
    success: true,
    order: fulfilled.order,
    emailLog: fulfilled.emailLog
  });
});

// Admin catalog management routes
app.get('/api/admin/games', async (req, res) => {
  const env = getServerEnv();
  const auth = await authenticateAdminExpress(req, env);
  if (!auth.authenticated) {
    return res.status(401).json({ error: 'Akses admin diperlukan.' });
  }
  const games = await listCatalogGames(env);
  return res.json({ games });
});

app.post('/api/admin/games', async (req, res) => {
  const env = getServerEnv();
  const auth = await authenticateAdminExpress(req, env);
  if (!auth.authenticated) {
    return res.status(401).json({ error: 'Akses admin diperlukan.' });
  }
  if (auth.viaCookie && !checkExpressCsrf(req)) {
    return res.status(403).json({ error: 'Pengesahan keselamatan permintaan gagal.' });
  }

  const result = validateAndNormalizeGameInput((req.body || {}) as CatalogGameInput);
  if (!result.valid) {
    return res.status(400).json({ error: result.error });
  }

  const games = await upsertCatalogGame(env, result.game, result.hostedHtml);
  return res.status(201).json({ success: true, game: result.game, games });
});

app.post('/api/admin/games/reset', async (req, res) => {
  const env = getServerEnv();
  const auth = await authenticateAdminExpress(req, env);
  if (!auth.authenticated) {
    return res.status(401).json({ error: 'Akses admin diperlukan.' });
  }
  if (auth.viaCookie && !checkExpressCsrf(req)) {
    return res.status(403).json({ error: 'Pengesahan keselamatan permintaan gagal.' });
  }
  const games = await resetCatalogToDefaults(env);
  return res.json({ success: true, games });
});

app.put('/api/admin/games/:id', async (req, res) => {
  const env = getServerEnv();
  const auth = await authenticateAdminExpress(req, env);
  if (!auth.authenticated) {
    return res.status(401).json({ error: 'Akses admin diperlukan.' });
  }
  if (auth.viaCookie && !checkExpressCsrf(req)) {
    return res.status(403).json({ error: 'Pengesahan keselamatan permintaan gagal.' });
  }

  const existing = await getCatalogGameById(env, req.params.id);
  if (!existing) {
    return res.status(404).json({ error: 'Permainan tidak dijumpai dalam katalog.' });
  }

  const result = validateAndNormalizeGameInput((req.body || {}) as CatalogGameInput, existing);
  if (!result.valid) {
    return res.status(400).json({ error: result.error });
  }

  const games = await upsertCatalogGame(env, result.game, result.hostedHtml);
  return res.json({ success: true, game: result.game, games });
});

app.delete('/api/admin/games/:id', async (req, res) => {
  const env = getServerEnv();
  const auth = await authenticateAdminExpress(req, env);
  if (!auth.authenticated) {
    return res.status(401).json({ error: 'Akses admin diperlukan.' });
  }
  if (auth.viaCookie && !checkExpressCsrf(req)) {
    return res.status(403).json({ error: 'Pengesahan keselamatan permintaan gagal.' });
  }

  const deletedResult = await deleteCatalogGame(env, req.params.id);
  if (!deletedResult.deleted) {
    return res.status(404).json({ error: 'Permainan tidak dijumpai dalam katalog.' });
  }
  return res.json({ success: true, games: deletedResult.games });
});

// Hosted HTML5 game endpoint (verified non-expired license, access token, or authenticated admin)
app.get('/api/hosted-games/:id', async (req, res) => {
  const env = getServerEnv();
  const gameId = req.params.id;
  const accessToken = typeof req.query.access_token === 'string' ? req.query.access_token : '';
  const orderId = typeof req.query.orderId === 'string' ? req.query.orderId : '';
  const licenseKey = typeof req.query.license === 'string' ? req.query.license : '';

  const auth = await authenticateAdminExpress(req, env);
  if (!auth.authenticated) {
    const resolved = await resolveGameAccessRequest(env, {
      token: accessToken,
      orderId,
      gameId,
      licenseKey
    });
    if (!resolved.ok) {
      return res.status(resolved.status).json({ error: resolved.error, expired: resolved.expired });
    }
    if (resolved.rawGame.id !== gameId) {
      return res.status(403).json({ error: 'Pautan akses tidak sepadan dengan permainan ini.' });
    }
  }

  const html = await getHostedGameHtml(env, gameId);
  if (!html) {
    return res.status(404).json({ error: 'Fail permainan HTML5 tidak dijumpai.' });
  }

  res.setHeader('Content-Type', 'text/html; charset=utf-8');
  res.setHeader('Cache-Control', 'no-store');
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader(
    'Content-Security-Policy',
    "sandbox allow-scripts allow-pointer-lock allow-forms; default-src 'self' 'unsafe-inline' 'unsafe-eval' data: blob: https:;"
  );
  return res.send(html);
});

// Buyer expiring access-pass verification endpoint
app.get('/api/access-pass', async (req, res) => {
  const env = getServerEnv();
  const token = typeof req.query.token === 'string' ? req.query.token : '';
  const orderId = typeof req.query.orderId === 'string' ? req.query.orderId : '';
  const gameId = typeof req.query.gameId === 'string' ? req.query.gameId : '';
  const licenseKey = typeof req.query.license === 'string' ? req.query.license : '';

  const resolved = await resolveGameAccessRequest(env, {
    token,
    orderId,
    gameId,
    licenseKey
  });

  if (!resolved.ok) {
    return res.status(resolved.status).json({
      valid: false,
      expired: resolved.expired,
      error: resolved.error,
      expiresAt: resolved.expiresAt
    });
  }

  return res.json({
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
});

// Game catalog API (published games only, raw paid gameUrl stripped)
app.get('/api/games', async (_req, res) => {
  const env = getServerEnv();
  const catalog = await listCatalogGames(env);
  res.json(catalog.filter(g => g.published !== false).map(sanitizePublicGame));
});

// Scoped customer orders (only customer's own session IDs + public demo order)
app.get('/api/orders', async (req, res) => {
  const env = getServerEnv();
  const idsParam = typeof req.query.ids === 'string' ? req.query.ids : '';
  const requestedIds = idsParam
    .split(',')
    .map(s => s.trim())
    .filter(Boolean);
  const list = await getOrdersByIds(env, requestedIds);
  res.json(list.map(o => sanitizeOrderForClient(o)));
});

// Retrieve single order details (e.g. return redirect by orderId)
app.get('/api/orders/:orderId', async (req, res) => {
  const env = getServerEnv();
  const order = await getOrderById(env, req.params.orderId);
  if (!order) {
    return res.status(404).json({ error: 'Order tidak dijumpai' });
  }
  res.json(sanitizeOrderForClient(order));
});

/**
 * POST /api/toyyibpay/create-bill
 */
app.post('/api/toyyibpay/create-bill', async (req, res) => {
  try {
    const {
      customerName,
      customerEmail,
      customerPhone,
      items: rawItems,
      discountCode,
      forceSimulator = false
    } = req.body;

    if (!rawItems || !Array.isArray(rawItems) || rawItems.length === 0) {
      return res.status(400).json({ error: 'Troli kosong. Sila pilih sekurang-kurangnya 1 game.' });
    }

    if (!customerName || !customerEmail || !customerPhone) {
      return res.status(400).json({ error: 'Sila lengkapkan nama, emel, dan nombor telefon.' });
    }

    const env = getServerEnv();
    const catalog = await listCatalogGames(env);
    const catalogById = new Map(catalog.map(g => [g.id, g]));
    const items: Order['items'] = [];

    for (const rawItem of rawItems) {
      const gameId = rawItem?.game?.id;
      if (!gameId) continue;
      const authoritativeGame = catalogById.get(gameId);
      if (!authoritativeGame || authoritativeGame.published === false) {
        return res.status(400).json({
          error: 'Satu atau lebih permainan dalam troli sudah tiada di katalog.'
        });
      }
      items.push({
        game: authoritativeGame,
        quantity: Math.max(1, Math.min(10, Number(rawItem.quantity || 1)))
      });
    }

    if (items.length === 0) {
      return res.status(400).json({ error: 'Troli tidak sah. Sila pilih permainan daripada katalog.' });
    }

    const cartSummary = calculateCartSummary(items, discountCode);
    const subtotal = cartSummary.subtotal;
    const discount = cartSummary.discountAmount;
    const totalAmount = cartSummary.total;

    const config = getToyyibPayConfig(env, req);
    const orderId = `JOM-${Date.now().toString(36).toUpperCase()}-${Math.floor(100 + Math.random() * 900)}`;
    const billAmountInCents = ringgitToSen(totalAmount);

    const newOrder: Order = {
      orderId,
      customerName,
      customerEmail,
      customerPhone: formatMalaysianPhone(customerPhone),
      items,
      subtotal: Number(subtotal),
      discount: Number(discount),
      discountCode,
      totalAmount: Number(totalAmount),
      status: 'PENDING',
      createdAt: new Date().toISOString(),
      licenseKeys: {},
      accessUrls: {}
    };

    await saveOrder(env, newOrder);

    const billReturnUrl = `${config.appUrl}/?order_id=${orderId}&view=order-status`;
    const billCallbackUrl = `${config.appUrl}/api/toyyibpay/callback`;

    if (config.isConfigured && !forceSimulator) {
      const payload = {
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
        billContentEmail: 'Terima kasih atas pembelian Game PWA daripada JomGame Malaysia! Akses segera di dalam portal anda.'
      };

      const formData = buildToyyibPayFormData(payload);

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

          return res.json({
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

      return res.status(502).json({ error: parsedError });
    }

    const simulatedBillCode = `SIM-${Date.now().toString(36).toUpperCase()}`;
    const simulatedPaymentUrl = `${config.appUrl}/?order_id=${orderId}&bill_code=${simulatedBillCode}&view=simulator`;
    newOrder.billCode = simulatedBillCode;
    newOrder.paymentUrl = simulatedPaymentUrl;
    await saveOrder(env, newOrder);

    return res.json({
      success: true,
      orderId,
      billCode: simulatedBillCode,
      paymentUrl: simulatedPaymentUrl,
      mode: 'sandbox-simulator',
      isSandbox: true,
      message: 'Bil ToyyibPay Simulator sedia untuk diuji tanpa memerlukan akaun pedagang sebenar.'
    });
  } catch (error) {
    res.status(500).json({
      error: error instanceof Error ? error.message : 'Ralat semasa menjana bil bayaran ToyyibPay'
    });
  }
});

/**
 * POST /api/toyyibpay/callback
 */
app.post('/api/toyyibpay/callback', async (req, res) => {
  const env = getServerEnv();
  const data = req.body;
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
      const config = getToyyibPayConfig(env, req);
      await fulfillPaidOrder({ env, order, appUrl: config.appUrl });
    } else {
      await saveOrder(env, order);
    }
  }

  res.status(200).send('OK');
});

app.get('/api/toyyibpay/callback', (req, res) => {
  const statusId = String(req.query.status_id || req.query.status || '');
  const billcode = String(req.query.billcode || '');
  const orderId = String(req.query.order_id || '');

  const targetUrl = `/?billcode=${encodeURIComponent(billcode)}&order_id=${encodeURIComponent(orderId)}&status=${encodeURIComponent(statusId)}&view=order-status`;
  res.redirect(targetUrl);
});

/**
 * POST /api/toyyibpay/simulate-callback
 */
app.post('/api/toyyibpay/simulate-callback', async (req, res) => {
  const env = getServerEnv();
  const config = getToyyibPayConfig(env, req);

  if (config.isConfigured && !config.isSandbox) {
    const auth = await authenticateAdminExpress(req, env);
    if (!auth.authenticated) {
      return res.status(403).json({
        error: 'Simulasi manual tidak dibenarkan dalam mod Live FPX tanpa pengesahan Admin.'
      });
    }
    if (auth.viaCookie && !checkExpressCsrf(req)) {
      return res.status(403).json({ error: 'Pengesahan keselamatan permintaan gagal.' });
    }
  }

  const { orderId, status = '1', bank = 'Maybank2u', refNo } = req.body;
  const order = await getOrderById(env, String(orderId || ''));

  if (!order) {
    return res.status(404).json({ error: 'Order tidak dijumpai' });
  }

  const generatedRef =
    refNo || `FPX-${String(bank).toUpperCase().replace(/[^A-Z0-9]/g, '')}-${Math.floor(100000 + Math.random() * 900000)}`;
  const orderStatus = mapToyyibPayStatus(status);

  order.status = orderStatus;
  order.toyyibRefNo = generatedRef;
  order.transactionTime = new Date().toLocaleString('ms-MY', { timeZone: 'Asia/Kuala_Lumpur' });

  if (orderStatus === 'PAID') {
    const fulfilled = await fulfillPaidOrder({ env, order, appUrl: config.appUrl });
    return res.json({
      success: true,
      message: `Simulasi bayaran Berjaya menggunakan ${bank}`,
      order: sanitizeOrderForClient(fulfilled.order)
    });
  }

  await saveOrder(env, order);

  res.json({
    success: true,
    message: 'Simulasi bayaran Gagal',
    order: sanitizeOrderForClient(order)
  });
});

// -------------------------------------------------------------
// Vite Middleware / Static Files Serving
// -------------------------------------------------------------
async function startServer() {
  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: {
        middlewareMode: true,
        hmr: false,
        watch: null
      },
      appType: 'spa'
    });
    app.use(vite.middlewares);
  } else {
    // Serve static files from Vite build output
    const distPath = path.resolve(__dirname, 'dist');
    app.use(express.static(distPath));
    app.get('*', (req, res) => {
      res.sendFile(path.resolve(distPath, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`🚀 JomGame PWA Store Server running on http://0.0.0.0:${PORT}`);
    console.log(`💳 ToyyibPay Gateway Mode: ${process.env.TOYYIBPAY_SANDBOX === 'false' ? 'Production' : 'Sandbox'}`);
  });
}

startServer().catch(err => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
