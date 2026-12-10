import { Game, Order } from '../types';
import {
  isOrderAccessExpired,
  sanitizePublicGame,
  verifyGameAccessToken
} from '../utils/accessControl';
import { sanitizeExternalHttpUrl } from '../utils/catalog';
import {
  CloudflareEnv,
  getCatalogGameById,
  getOrCreateSessionSecret,
  getOrderById,
  verifyPaidOrderAccess
} from './store';

export type AccessPassResolution =
  | {
      ok: true;
      status: 200;
      order: Order;
      game: Game;
      rawGame: Game;
      licenseKey: string;
      playSrc: string | null;
      expiresAt: string | null;
      durationMinutes: number | null;
      remainingSeconds: number | null;
    }
  | {
      ok: false;
      status: 403 | 404 | 410;
      expired: boolean;
      error: string;
      expiresAt?: string;
    };

export async function resolveGameAccessRequest(
  env: CloudflareEnv,
  params: {
    token?: string;
    orderId?: string;
    gameId?: string;
    licenseKey?: string;
  }
): Promise<AccessPassResolution> {
  const token = (params.token || '').trim();
  const orderId = (params.orderId || '').trim();
  const gameId = (params.gameId || '').trim();
  const licenseKey = (params.licenseKey || '').trim();
  const nowMs = Date.now();

  let verifiedOrder: Order | null = null;
  let targetGameId = gameId;
  let verifiedLicense = licenseKey;
  let activeToken = token;

  if (token) {
    const secret = await getOrCreateSessionSecret(env);
    const check = await verifyGameAccessToken(token, secret, nowMs);
    if (!check.valid || !check.payload) {
      if (check.reason === 'EXPIRED') {
        return {
          ok: false,
          status: 410,
          expired: true,
          error: 'Tempoh akses pautan permainan khas ini telah tamat.'
        };
      }
      return {
        ok: false,
        status: 403,
        expired: false,
        error: 'Pautan akses permainan ini tidak sah.'
      };
    }

    const order = await getOrderById(env, check.payload.orderId);
    if (
      !order ||
      order.status !== 'PAID' ||
      order.licenseKeys[check.payload.gameId] !== check.payload.licenseKey
    ) {
      return {
        ok: false,
        status: 403,
        expired: false,
        error: 'Lesen pesanan ini tidak aktif atau tidak sah.'
      };
    }

    if (
      order.accessTokens?.[check.payload.gameId] &&
      order.accessTokens[check.payload.gameId] !== token
    ) {
      return {
        ok: false,
        status: 403,
        expired: false,
        error: 'Pautan lama ini telah digantikan dengan pautan akses baharu oleh pentadbir.'
      };
    }

    if (isOrderAccessExpired(order, nowMs)) {
      return {
        ok: false,
        status: 410,
        expired: true,
        error: 'Tempoh akses pautan permainan khas ini telah tamat.',
        expiresAt: order.accessExpiresAt
      };
    }

    verifiedOrder = order;
    targetGameId = check.payload.gameId;
    verifiedLicense = check.payload.licenseKey;
  } else {
    if (!orderId || !targetGameId || !verifiedLicense) {
      return {
        ok: false,
        status: 403,
        expired: false,
        error: 'Pautan akses atau kunci lesen sah diperlukan.'
      };
    }

    const check = await verifyPaidOrderAccess(env, orderId, targetGameId, verifiedLicense, nowMs);
    if (!check.valid || !check.order) {
      if (check.reason === 'EXPIRED') {
        return {
          ok: false,
          status: 410,
          expired: true,
          error: 'Tempoh akses permainan untuk pesanan ini telah tamat.',
          expiresAt: check.order?.accessExpiresAt
        };
      }
      return {
        ok: false,
        status: 403,
        expired: false,
        error: 'Kunci lesen sah diperlukan untuk mengakses permainan ini.'
      };
    }

    verifiedOrder = check.order;
    activeToken = verifiedOrder.accessTokens?.[targetGameId] || '';
  }

  const orderItem = verifiedOrder.items.find(i => i.game.id === targetGameId);
  if (!orderItem) {
    return {
      ok: false,
      status: 404,
      expired: false,
      error: 'Permainan tidak ditemui dalam rekod pesanan ini.'
    };
  }

  const latestCatalogGame = await getCatalogGameById(env, targetGameId);
  const rawGame = latestCatalogGame || orderItem.game;

  const playSrc = rawGame.hasHostedHtml
    ? activeToken
      ? `/api/hosted-games/${encodeURIComponent(rawGame.id)}?access_token=${encodeURIComponent(activeToken)}`
      : `/api/hosted-games/${encodeURIComponent(rawGame.id)}?orderId=${encodeURIComponent(verifiedOrder.orderId)}&license=${encodeURIComponent(verifiedLicense)}`
    : sanitizeExternalHttpUrl(rawGame.gameUrl);

  const expiresAt = verifiedOrder.accessExpiresAt || null;
  const remainingSeconds = expiresAt
    ? Math.max(0, Math.floor((Date.parse(expiresAt) - nowMs) / 1000))
    : null;

  return {
    ok: true,
    status: 200,
    order: verifiedOrder,
    game: sanitizePublicGame(rawGame),
    rawGame,
    licenseKey: verifiedLicense,
    playSrc,
    expiresAt,
    durationMinutes: verifiedOrder.accessDurationMinutes ?? null,
    remainingSeconds
  };
}
