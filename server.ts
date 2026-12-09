import express from 'express';
import dotenv from 'dotenv';
import path from 'path';
import { fileURLToPath } from 'url';
import { PWA_GAMES } from './src/data/games';
import { Order, OrderStatus } from './src/types';
import {
  ringgitToSen,
  senToRinggit,
  sanitizeBillName,
  sanitizeBillDescription,
  formatMalaysianPhone,
  mapToyyibPayStatus,
  generateLicenseKey,
  buildToyyibPayFormData
} from './src/utils/toyyibpay';

dotenv.config();

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const app = express();
// Dev server in AI Studio must strictly run on port 3000.
// In production container (Google Cloud Run), use PORT injected by environment or 3000.
const PORT = process.env.NODE_ENV === 'production'
  ? parseInt(process.env.PORT || '3000', 10)
  : 3000;

// Middleware for parsing JSON and urlencoded payloads (ToyyibPay uses urlencoded for callbacks & createBill)
app.use(express.json());
app.use(express.urlencoded({ extended: true }));

// In-memory persistent order storage
const ordersMap = new Map<string, Order>();

// Seed a demo order so users can test "Akses Game / Library" immediately
const seedDemoOrder: Order = {
  orderId: 'JOM-DEMO-2026',
  customerName: 'Ahmad Faiz (Demo)',
  customerEmail: 'faiz.demo@example.com',
  customerPhone: '0123456789',
  items: [
    {
      game: PWA_GAMES[0], // Cyber Runner
      quantity: 1
    }
  ],
  subtotal: 15.00,
  discount: 0,
  totalAmount: 15.00,
  status: 'PAID',
  billCode: 'DEV-DEMO-001',
  paymentUrl: '#',
  toyyibRefNo: 'TYB-REF-998811',
  transactionTime: '2026-11-01 10:30:00',
  createdAt: new Date().toISOString(),
  licenseKeys: {
    'cyber-runner-pwa': 'PWA-CYBE-DEMO-8821'
  },
  accessUrls: {
    'cyber-runner-pwa': '/play/cyber-runner?license=PWA-CYBE-DEMO-8821'
  }
};
ordersMap.set(seedDemoOrder.orderId, seedDemoOrder);

// Helper to determine ToyyibPay configuration
function getToyyibPayConfig() {
  const isSandbox = process.env.TOYYIBPAY_SANDBOX !== 'false';
  const secretKey = process.env.TOYYIBPAY_SECRET_KEY || '';
  const categoryCode = process.env.TOYYIBPAY_CATEGORY_CODE || '';
  const appUrl = (process.env.APP_URL || `http://localhost:${PORT}`).replace(/\/$/, '');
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

// -------------------------------------------------------------
// API Endpoints
// -------------------------------------------------------------

// Health check endpoint (vital for Google Cloud Run container readiness)
app.get('/api/health', (req, res) => {
  res.json({
    status: 'healthy',
    timestamp: new Date().toISOString(),
    service: 'JomGame PWA Storefront & ToyyibPay Gateway',
    cloudRun: Boolean(process.env.K_SERVICE || process.env.CLOUD_RUN_JOB)
  });
});

// Configuration info for frontend status badges & Cloud Run deployment modal
app.get('/api/config', (req, res) => {
  const config = getToyyibPayConfig();
  res.json({
    isSandbox: config.isSandbox,
    isConfigured: config.isConfigured,
    appUrl: config.appUrl,
    baseUrl: config.baseUrl,
    hasSecretKey: Boolean(config.secretKey && config.secretKey !== 'your_toyyibpay_user_secret_key'),
    hasCategoryCode: Boolean(config.categoryCode && config.categoryCode !== 'your_toyyibpay_category_code')
  });
});

// Game catalog API
app.get('/api/games', (req, res) => {
  res.json(PWA_GAMES);
});

// Retrieve order details
app.get('/api/orders/:orderId', (req, res) => {
  const { orderId } = req.params;
  const order = ordersMap.get(orderId);
  if (!order) {
    return res.status(404).json({ error: 'Order tidak dijumpai' });
  }
  res.json(order);
});

// List all orders for the current session/history
app.get('/api/orders', (req, res) => {
  const list = Array.from(ordersMap.values()).reverse();
  res.json(list);
});

/**
 * POST /api/toyyibpay/create-bill
 * Creates a bill on ToyyibPay and sets up order tracking.
 */
app.post('/api/toyyibpay/create-bill', async (req, res) => {
  try {
    const {
      customerName,
      customerEmail,
      customerPhone,
      items,
      subtotal,
      discount = 0,
      discountCode,
      totalAmount,
      forceSimulator = false
    } = req.body;

    if (!items || !Array.isArray(items) || items.length === 0) {
      return res.status(400).json({ error: 'Troli kosong. Sila pilih sekurang-kurangnya 1 game.' });
    }

    if (!customerName || !customerEmail || !customerPhone) {
      return res.status(400).json({ error: 'Sila lengkapkan nama, emel, dan nombor telefon.' });
    }

    const config = getToyyibPayConfig();
    const orderId = `JOM-${Date.now().toString(36).toUpperCase()}-${Math.floor(100 + Math.random() * 900)}`;
    const billAmountInCents = ringgitToSen(totalAmount);

    // Initialise order state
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

    ordersMap.set(orderId, newOrder);

    const billReturnUrl = `${config.appUrl}/?order_id=${orderId}&view=order-status`;
    const billCallbackUrl = `${config.appUrl}/api/toyyibpay/callback`;

    // Check if real ToyyibPay credentials are provided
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
        billPaymentChannel: '0', // 0 = FPX and Card, 1 = FPX Only, 2 = Card Only
        billContentEmail: 'Terima kasih atas pembelian Game PWA daripada JomGame Malaysia! Akses segera di dalam portal anda.'
      };

      const formData = buildToyyibPayFormData(payload);

      console.log(`[ToyyibPay] Creating bill at ${config.apiUrl}createBill for order ${orderId} (${billAmountInCents} sen)...`);

      const response = await fetch(`${config.apiUrl}createBill`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/x-www-form-urlencoded'
        },
        body: formData.toString()
      });

      const rawText = await response.text();
      console.log(`[ToyyibPay Response]`, rawText);

      let parsedError = 'Gagal mencipta bil daripada pelayan ToyyibPay.';
      try {
        const json = JSON.parse(rawText);
        if (Array.isArray(json) && json[0]?.BillCode) {
          const billCode = json[0].BillCode;
          const paymentUrl = `${config.baseUrl}/${billCode}`;
          newOrder.billCode = billCode;
          newOrder.paymentUrl = paymentUrl;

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

    // Fallback: Sandbox Simulator mode (Runs when no real ToyyibPay keys yet or forced for easy preview)
    const simulatedBillCode = `SIM-${Date.now().toString(36).toUpperCase()}`;
    const simulatedPaymentUrl = `${config.appUrl}/?order_id=${orderId}&bill_code=${simulatedBillCode}&view=simulator`;
    newOrder.billCode = simulatedBillCode;
    newOrder.paymentUrl = simulatedPaymentUrl;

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
    console.error('[ToyyibPay Error]', error);
    res.status(500).json({
      error: error instanceof Error ? error.message : 'Ralat semasa menjana bil bayaran ToyyibPay'
    });
  }
});

/**
 * POST /api/toyyibpay/callback
 * Official ToyyibPay Webhook Callback endpoint.
 * ToyyibPay sends HTTP POST data when payment completes.
 */
app.post('/api/toyyibpay/callback', (req, res) => {
  const data = req.body;
  console.log('[ToyyibPay Webhook Callback Received]', data);

  const orderId = data.order_id || data.billExternalReferenceNo;
  const billCode = data.billcode || data.billCode;
  const refNo = data.refno || data.refNo || `TYB-${Date.now()}`;
  const status = data.status; // 1 = success, 2 = pending, 3 = fail

  // Match order by orderId or billCode
  let order: Order | undefined;
  if (orderId && ordersMap.has(orderId)) {
    order = ordersMap.get(orderId);
  } else if (billCode) {
    order = Array.from(ordersMap.values()).find(o => o.billCode === billCode);
  }

  if (order) {
    const orderStatus: OrderStatus = mapToyyibPayStatus(status);
    order.status = orderStatus;
    order.toyyibRefNo = refNo;
    order.transactionTime = data.transaction_time || new Date().toISOString();

    // If payment is successful, generate license keys & game access URLs
    if (orderStatus === 'PAID') {
      order.items.forEach(item => {
        const gameId = item.game.id;
        if (!order.licenseKeys[gameId]) {
          const key = generateLicenseKey(item.game.slug, order.orderId);
          order.licenseKeys[gameId] = key;
          order.accessUrls[gameId] = `/play/${item.game.slug}?license=${key}`;
        }
      });
      console.log(`[ToyyibPay] Order ${order.orderId} successfully marked as PAID! Generated ${Object.keys(order.licenseKeys).length} license keys.`);
    } else {
      console.log(`[ToyyibPay] Order ${order.orderId} status updated to ${orderStatus}`);
    }
  } else {
    console.warn(`[ToyyibPay Webhook] Order not found for orderId: ${orderId}, billCode: ${billCode}`);
  }

  // ToyyibPay requires an HTTP 200 response (commonly text "OK")
  res.status(200).send('OK');
});

// Also support GET callback for user redirects / return URLs
app.get('/api/toyyibpay/callback', (req, res) => {
  console.log('[ToyyibPay GET Return Callback]', req.query);
  const statusId = req.query.status_id || req.query.status;
  const billcode = req.query.billcode;
  const orderId = req.query.order_id;

  const targetUrl = `/?billcode=${billcode || ''}&order_id=${orderId || ''}&status=${statusId || ''}&view=order-status`;
  res.redirect(targetUrl);
});

/**
 * POST /api/toyyibpay/simulate-callback
 * Diagnostic & Developer tool to simulate instant ToyyibPay FPX payment response
 */
app.post('/api/toyyibpay/simulate-callback', (req, res) => {
  const { orderId, status = '1', bank = 'Maybank2u', refNo } = req.body;
  const order = ordersMap.get(orderId);

  if (!order) {
    return res.status(404).json({ error: 'Order tidak dijumpai' });
  }

  const generatedRef = refNo || `FPX-${bank.toUpperCase()}-${Math.floor(100000 + Math.random() * 900000)}`;
  const orderStatus = mapToyyibPayStatus(status);

  order.status = orderStatus;
  order.toyyibRefNo = generatedRef;
  order.transactionTime = new Date().toLocaleString('ms-MY', { timeZone: 'Asia/Kuala_Lumpur' });

  if (orderStatus === 'PAID') {
    order.items.forEach(item => {
      const gameId = item.game.id;
      if (!order.licenseKeys[gameId]) {
        const key = generateLicenseKey(item.game.slug, order.orderId);
        order.licenseKeys[gameId] = key;
        order.accessUrls[gameId] = `/play/${item.game.slug}?license=${key}`;
      }
    });
  }

  res.json({
    success: true,
    message: `Simulasi bayaran ${orderStatus === 'PAID' ? 'Berjaya' : 'Gagal'} menggunakan ${bank}`,
    order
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
