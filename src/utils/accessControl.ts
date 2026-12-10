import { Game, Order } from '../types';
import { constantTimeEqual } from './adminAuth';

export const DEFAULT_ACCESS_DURATION_MINUTES = 1440; // 24 jam
export const MIN_ACCESS_DURATION_MINUTES = 1;
export const MAX_ACCESS_DURATION_MINUTES = 525600; // 365 hari

const textEncoder = new TextEncoder();
const textDecoder = new TextDecoder();

function bytesToBase64Url(bytes: Uint8Array): string {
  let binary = '';
  for (let i = 0; i < bytes.length; i++) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/g, '');
}

function base64UrlToBytes(input: string): Uint8Array {
  const padded = input.replace(/-/g, '+').replace(/_/g, '/') + '==='.slice((input.length + 3) % 4);
  const binary = atob(padded);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

async function importAccessHmacKey(secret: string): Promise<CryptoKey> {
  return crypto.subtle.importKey(
    'raw',
    textEncoder.encode(secret),
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign', 'verify']
  );
}

export function normalizeAccessDurationMinutes(rawValue: unknown): number | null {
  const parsed = typeof rawValue === 'number' ? rawValue : Number(String(rawValue ?? '').trim());
  if (!Number.isFinite(parsed)) return null;
  const rounded = Math.round(parsed);
  if (rounded < MIN_ACCESS_DURATION_MINUTES || rounded > MAX_ACCESS_DURATION_MINUTES) {
    return null;
  }
  return rounded;
}

export function formatAccessDurationLabel(minutesInput: number): string {
  const total = Math.max(1, Math.round(minutesInput));
  if (total < 60) {
    return `${total} minit`;
  }
  if (total % 1440 === 0) {
    const days = total / 1440;
    return `${days} hari`;
  }
  if (total >= 1440) {
    const days = Math.floor(total / 1440);
    const remHours = Math.floor((total % 1440) / 60);
    const remMins = total % 60;
    const parts = [`${days} hari`];
    if (remHours > 0) parts.push(`${remHours} jam`);
    if (remMins > 0) parts.push(`${remMins} minit`);
    return parts.join(' ');
  }
  const hours = Math.floor(total / 60);
  const remMins = total % 60;
  return remMins > 0 ? `${hours} jam ${remMins} minit` : `${hours} jam`;
}

export function formatMalaysiaDateTime(isoOrTimestamp: string | number): string {
  const date = typeof isoOrTimestamp === 'number' ? new Date(isoOrTimestamp) : new Date(isoOrTimestamp);
  if (Number.isNaN(date.getTime())) return '-';
  return date.toLocaleString('ms-MY', {
    timeZone: 'Asia/Kuala_Lumpur',
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit'
  });
}

export function isOrderAccessExpired(
  order: Pick<Order, 'accessExpiresAt'>,
  nowMs = Date.now()
): boolean {
  if (!order.accessExpiresAt) return false;
  const expiresMs = Date.parse(order.accessExpiresAt);
  if (Number.isNaN(expiresMs)) return false;
  return nowMs >= expiresMs;
}

export interface GameAccessTokenPayload {
  type: 'game-access';
  orderId: string;
  gameId: string;
  licenseKey: string;
  iat: number;
  exp: number;
  jti: string;
}

export async function signGameAccessToken(params: {
  secret: string;
  orderId: string;
  gameId: string;
  licenseKey: string;
  expiresAtMs: number;
  nowMs?: number;
}): Promise<string> {
  const nowSeconds = Math.floor((params.nowMs ?? Date.now()) / 1000);
  const expSeconds = Math.max(nowSeconds + 1, Math.floor(params.expiresAtMs / 1000));
  const nonceBytes = crypto.getRandomValues(new Uint8Array(8));
  const nonce = Array.from(nonceBytes)
    .map(b => b.toString(16).padStart(2, '0'))
    .join('');

  const payload: GameAccessTokenPayload = {
    type: 'game-access',
    orderId: params.orderId,
    gameId: params.gameId,
    licenseKey: params.licenseKey,
    iat: nowSeconds,
    exp: expSeconds,
    jti: nonce
  };

  const payloadB64 = bytesToBase64Url(textEncoder.encode(JSON.stringify(payload)));
  const key = await importAccessHmacKey(params.secret);
  const signature = await crypto.subtle.sign('HMAC', key, textEncoder.encode(payloadB64));
  const sigB64 = bytesToBase64Url(new Uint8Array(signature));
  return `${payloadB64}.${sigB64}`;
}

export async function verifyGameAccessToken(
  token: string,
  secret: string,
  nowMs = Date.now()
): Promise<{ valid: boolean; reason?: 'INVALID' | 'EXPIRED'; payload?: GameAccessTokenPayload }> {
  if (!token || !secret) {
    return { valid: false, reason: 'INVALID' };
  }

  const dotIdx = token.indexOf('.');
  if (dotIdx <= 0 || dotIdx === token.length - 1) {
    return { valid: false, reason: 'INVALID' };
  }

  const payloadB64 = token.slice(0, dotIdx);
  const sigB64 = token.slice(dotIdx + 1);

  try {
    const key = await importAccessHmacKey(secret);
    const expectedSig = new Uint8Array(
      await crypto.subtle.sign('HMAC', key, textEncoder.encode(payloadB64))
    );
    const providedSig = base64UrlToBytes(sigB64);

    if (!constantTimeEqual(expectedSig, providedSig)) {
      return { valid: false, reason: 'INVALID' };
    }

    const parsed = JSON.parse(
      textDecoder.decode(base64UrlToBytes(payloadB64))
    ) as Partial<GameAccessTokenPayload>;

    if (
      parsed.type !== 'game-access' ||
      typeof parsed.orderId !== 'string' ||
      typeof parsed.gameId !== 'string' ||
      typeof parsed.licenseKey !== 'string' ||
      typeof parsed.exp !== 'number'
    ) {
      return { valid: false, reason: 'INVALID' };
    }

    const nowSeconds = Math.floor(nowMs / 1000);
    if (nowSeconds >= parsed.exp) {
      return {
        valid: false,
        reason: 'EXPIRED',
        payload: parsed as GameAccessTokenPayload
      };
    }

    return {
      valid: true,
      payload: parsed as GameAccessTokenPayload
    };
  } catch {
    return { valid: false, reason: 'INVALID' };
  }
}

export function sanitizePublicGame(game: Game): Game {
  const { gameUrl, ...rest } = game;
  return {
    ...rest,
    hasExternalUrl: Boolean(gameUrl || game.hasExternalUrl)
  };
}

export function sanitizeOrderForClient(order: Order, nowMs = Date.now()): Order {
  const expired = isOrderAccessExpired(order, nowMs);
  const isPaid = order.status === 'PAID';

  const sanitizedItems = order.items.map(item => ({
    ...item,
    game: sanitizePublicGame(item.game)
  }));

  const { accessTokens: _omittedTokens, ...restOrder } = order;

  return {
    ...restOrder,
    items: sanitizedItems,
    isAccessExpired: expired,
    accessUrls: isPaid && !expired ? { ...(order.accessUrls || {}) } : {}
  };
}
