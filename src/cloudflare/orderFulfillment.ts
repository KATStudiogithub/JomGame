import { Order, OrderEmailLinkItem, OrderEmailLog } from '../types';
import { generateLicenseKey } from '../utils/toyyibpay';
import { signGameAccessToken } from '../utils/accessControl';
import { dispatchPurchaseEmail } from '../utils/emailService';
import {
  CloudflareEnv,
  getOrCreateSessionSecret,
  getOrderEmailLog,
  getStoreAccessSettings,
  saveOrder,
  saveOrderEmailLog
} from './store';

export async function fulfillPaidOrder(params: {
  env: CloudflareEnv;
  order: Order;
  appUrl: string;
  forceResendEmail?: boolean;
  resetExpiry?: boolean;
}): Promise<{ order: Order; emailLog: OrderEmailLog | null }> {
  const { env, order, appUrl, forceResendEmail = false, resetExpiry = false } = params;

  if (order.status !== 'PAID') {
    await saveOrder(env, order);
    return { order, emailLog: null };
  }

  const baseAppUrl = appUrl.replace(/\/$/, '');
  const settings = await getStoreAccessSettings(env);
  const nowMs = Date.now();

  let expiresAtIso = order.accessExpiresAt;
  let durationMinutes = order.accessDurationMinutes || settings.accessDurationMinutes;

  if (!expiresAtIso || resetExpiry) {
    durationMinutes = settings.accessDurationMinutes;
    expiresAtIso = new Date(nowMs + durationMinutes * 60_000).toISOString();
    order.accessDurationMinutes = durationMinutes;
    order.accessExpiresAt = expiresAtIso;
  }

  const expiresAtMs = Date.parse(expiresAtIso);
  const sessionSecret = await getOrCreateSessionSecret(env);

  if (!order.accessTokens) {
    order.accessTokens = {};
  }

  const emailLinks: OrderEmailLinkItem[] = [];

  for (const item of order.items) {
    const gameId = item.game.id;
    let licenseKey = order.licenseKeys[gameId];
    if (!licenseKey) {
      licenseKey = generateLicenseKey(item.game.slug, order.orderId);
      order.licenseKeys[gameId] = licenseKey;
    }

    let token = order.accessTokens[gameId];
    if (!token || resetExpiry) {
      token = await signGameAccessToken({
        secret: sessionSecret,
        orderId: order.orderId,
        gameId,
        licenseKey,
        expiresAtMs,
        nowMs
      });
      order.accessTokens[gameId] = token;
    }

    const exclusiveUrl = `${baseAppUrl}/?access_token=${encodeURIComponent(token)}`;
    order.accessUrls[gameId] = exclusiveUrl;

    emailLinks.push({
      gameId,
      gameTitle: item.game.title,
      url: exclusiveUrl,
      licenseKey
    });
  }

  let emailLog: OrderEmailLog | null = await getOrderEmailLog(env, order.orderId);
  const shouldSendEmail =
    forceResendEmail ||
    !emailLog ||
    order.emailStatus !== 'SENT';

  if (shouldSendEmail) {
    emailLog = await dispatchPurchaseEmail({
      env,
      order,
      links: emailLinks,
      expiresAt: expiresAtIso,
      durationMinutes
    });

    await saveOrderEmailLog(env, emailLog);
    order.emailStatus = emailLog.status;
    order.emailProvider = emailLog.provider;
    order.emailError = emailLog.errorMessage;
    if (emailLog.status === 'SENT') {
      order.emailSentAt = emailLog.updatedAt;
    }
  }

  await saveOrder(env, order);
  return { order, emailLog };
}
