import { PWA_GAMES } from '../data/games';
import { Order, OrderStatus } from '../types';
import {
  ringgitToSen,
  formatMalaysianPhone,
  mapToyyibPayStatus,
  generateLicenseKey,
  buildToyyibPayFormData
} from '../utils/toyyibpay';
import {
  CloudflareEnv,
  saveOrder,
  getOrderById,
  getOrderByBillCode,
  listOrders
} from './store';

function jsonResponse(data: unknown, status = 200): Response {
  return new Response(JSON.stringify(data), {
    status,
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      'Cache-Control': 'no-store'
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
    // 1. Health Check
    if (path === '/api/health' && method === 'GET') {
      return jsonResponse({
        status: 'healthy',
        timestamp: new Date().toISOString(),
        service: 'JomGame PWA Storefront & ToyyibPay Gateway',
        platform: 'cloudflare-workers',
        kvBound: Boolean(env.ORDERS_KV)
      });
    }

    // 2. Runtime Config
    if (path === '/api/config' && method === 'GET') {
      const config = getToyyibPayConfig(env, request.url);
      return jsonResponse({
        isSandbox: config.isSandbox,
        isConfigured: config.isConfigured,
        appUrl: config.appUrl,
        baseUrl: config.baseUrl,
        hasSecretKey: Boolean(config.secretKey && config.secretKey !== 'your_toyyibpay_user_secret_key'),
        hasCategoryCode: Boolean(config.categoryCode && config.categoryCode !== 'your_toyyibpay_category_code'),
        platform: 'cloudflare-workers',
        kvBound: Boolean(env.ORDERS_KV)
      });
    }

    // 3. Game Catalog
    if (path === '/api/games' && method === 'GET') {
      return jsonResponse(PWA_GAMES);
    }

    // 4. List Orders
    if (path === '/api/orders' && method === 'GET') {
      const orders = await listOrders(env);
      return jsonResponse(orders);
    }

    // 5. Get Single Order
    if (path.startsWith('/api/orders/') && method === 'GET') {
      const orderId = decodeURIComponent(path.slice('/api/orders/'.length));
      const order = await getOrderById(env, orderId);
      if (!order) {
        return jsonResponse({ error: 'Order tidak dijumpai' }, 404);
      }
      return jsonResponse(order);
    }

    // 6. ToyyibPay Create Bill
    if (path === '/api/toyyibpay/create-bill' && method === 'POST') {
      const body = await parseRequestBody(request);
      const customerName = String(body.customerName || '');
      const customerEmail = String(body.customerEmail || '');
      const customerPhone = String(body.customerPhone || '');
      const items = Array.isArray(body.items) ? (body.items as Order['items']) : [];
      const subtotal = Number(body.subtotal || 0);
      const discount = Number(body.discount || 0);
      const discountCode = body.discountCode ? String(body.discountCode) : undefined;
      const totalAmount = Number(body.totalAmount || 0);
      const forceSimulator = Boolean(body.forceSimulator);

      if (items.length === 0) {
        return jsonResponse({ error: 'Troli kosong. Sila pilih sekurang-kurangnya 1 game.' }, 400);
      }

      if (!customerName.trim() || !customerEmail.trim() || !customerPhone.trim()) {
        return jsonResponse({ error: 'Sila lengkapkan nama, emel, dan nombor telefon.' }, 400);
      }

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

    // 7. ToyyibPay Webhook Callback (POST)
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
          order.items.forEach(item => {
            const gameId = item.game.id;
            if (!order!.licenseKeys[gameId]) {
              const key = generateLicenseKey(item.game.slug, order!.orderId);
              order!.licenseKeys[gameId] = key;
              order!.accessUrls[gameId] = `/play/${item.game.slug}?license=${key}`;
            }
          });
        }

        await saveOrder(env, order);
      }

      return new Response('OK', { status: 200 });
    }

    // 8. ToyyibPay Return Redirect (GET)
    if (path === '/api/toyyibpay/callback' && method === 'GET') {
      const statusId = url.searchParams.get('status_id') || url.searchParams.get('status') || '';
      const billcode = url.searchParams.get('billcode') || '';
      const orderId = url.searchParams.get('order_id') || '';
      const targetUrl = `${url.origin}/?billcode=${encodeURIComponent(billcode)}&order_id=${encodeURIComponent(orderId)}&status=${encodeURIComponent(statusId)}&view=order-status`;
      return Response.redirect(targetUrl, 302);
    }

    // 9. Simulate Callback (Sandbox Testing)
    if (path === '/api/toyyibpay/simulate-callback' && method === 'POST') {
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
        order.items.forEach(item => {
          const gameId = item.game.id;
          if (!order.licenseKeys[gameId]) {
            const key = generateLicenseKey(item.game.slug, order.orderId);
            order.licenseKeys[gameId] = key;
            order.accessUrls[gameId] = `/play/${item.game.slug}?license=${key}`;
          }
        });
      }

      await saveOrder(env, order);

      return jsonResponse({
        success: true,
        message: `Simulasi bayaran ${orderStatus === 'PAID' ? 'Berjaya' : 'Gagal'} menggunakan ${bank}`,
        order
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
