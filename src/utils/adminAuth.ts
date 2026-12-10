const PBKDF2_ITERATIONS = 100_000;
const SALT_LENGTH_BYTES = 16;
const HASH_LENGTH_BITS = 256;
const DEFAULT_TOKEN_TTL_SECONDS = 30 * 24 * 60 * 60; // 30 hari
export const ADMIN_SESSION_COOKIE_NAME = 'jomgame_admin_session';

const textEncoder = new TextEncoder();
const textDecoder = new TextDecoder();

function bytesToHex(bytes: Uint8Array): string {
  return Array.from(bytes)
    .map(b => b.toString(16).padStart(2, '0'))
    .join('');
}

function hexToBytes(hex: string): Uint8Array {
  if (!/^[0-9a-fA-F]*$/.test(hex) || hex.length % 2 !== 0) {
    throw new Error('Format heksadesimal tidak sah');
  }
  const out = new Uint8Array(hex.length / 2);
  for (let i = 0; i < out.length; i++) {
    out[i] = parseInt(hex.slice(i * 2, i * 2 + 2), 16);
  }
  return out;
}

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

export function constantTimeEqual(a: Uint8Array, b: Uint8Array): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) {
    diff |= a[i] ^ b[i];
  }
  return diff === 0;
}

export async function verifyPlainPasswordConstantTime(
  candidate: string,
  expected: string
): Promise<boolean> {
  if (!candidate || !expected) return false;
  const [candidateDigest, expectedDigest] = await Promise.all([
    crypto.subtle.digest('SHA-256', textEncoder.encode(candidate)),
    crypto.subtle.digest('SHA-256', textEncoder.encode(expected))
  ]);
  return constantTimeEqual(new Uint8Array(candidateDigest), new Uint8Array(expectedDigest));
}

async function derivePbkdf2(password: string, salt: Uint8Array, iterations: number): Promise<Uint8Array> {
  const keyMaterial = await crypto.subtle.importKey(
    'raw',
    textEncoder.encode(password),
    'PBKDF2',
    false,
    ['deriveBits']
  );

  const saltCopy = new Uint8Array(salt);
  const derivedBits = await crypto.subtle.deriveBits(
    {
      name: 'PBKDF2',
      salt: saltCopy,
      iterations,
      hash: 'SHA-256'
    },
    keyMaterial,
    HASH_LENGTH_BITS
  );

  return new Uint8Array(derivedBits);
}

export async function hashPassword(password: string): Promise<string> {
  const salt = crypto.getRandomValues(new Uint8Array(SALT_LENGTH_BYTES));
  const derived = await derivePbkdf2(password, salt, PBKDF2_ITERATIONS);
  return `pbkdf2_sha256$${PBKDF2_ITERATIONS}$${bytesToHex(salt)}$${bytesToHex(derived)}`;
}

export async function verifyPassword(password: string, storedHash: string): Promise<boolean> {
  if (!password || !storedHash) return false;
  const parts = storedHash.split('$');
  if (parts.length !== 4 || parts[0] !== 'pbkdf2_sha256') {
    return false;
  }

  const iterations = Number.parseInt(parts[1], 10);
  if (!Number.isFinite(iterations) || iterations < 10_000 || iterations > 500_000) {
    return false;
  }

  try {
    const salt = hexToBytes(parts[2]);
    const expectedHash = hexToBytes(parts[3]);
    const actualHash = await derivePbkdf2(password, salt, iterations);
    return constantTimeEqual(actualHash, expectedHash);
  } catch {
    return false;
  }
}

export function generateRandomSecretHex(byteLength = 32): string {
  const bytes = crypto.getRandomValues(new Uint8Array(byteLength));
  return bytesToHex(bytes);
}

async function importHmacKey(secret: string): Promise<CryptoKey> {
  return crypto.subtle.importKey(
    'raw',
    textEncoder.encode(secret),
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign', 'verify']
  );
}

export interface AdminTokenPayload {
  role: 'admin';
  iat: number;
  exp: number;
}

export async function signAdminToken(
  secret: string,
  ttlSeconds = DEFAULT_TOKEN_TTL_SECONDS
): Promise<{ token: string; expiresAt: number }> {
  const nowSeconds = Math.floor(Date.now() / 1000);
  const expSeconds = nowSeconds + ttlSeconds;
  const payload: AdminTokenPayload = {
    role: 'admin',
    iat: nowSeconds,
    exp: expSeconds
  };

  const payloadBytes = textEncoder.encode(JSON.stringify(payload));
  const payloadB64 = bytesToBase64Url(payloadBytes);

  const key = await importHmacKey(secret);
  const signature = await crypto.subtle.sign('HMAC', key, textEncoder.encode(payloadB64));
  const sigB64 = bytesToBase64Url(new Uint8Array(signature));

  return {
    token: `${payloadB64}.${sigB64}`,
    expiresAt: expSeconds * 1000
  };
}

export async function verifyAdminToken(
  token: string,
  secret: string
): Promise<{ valid: boolean; expiresAt?: number }> {
  if (!token || !secret) return { valid: false };

  const dotIndex = token.indexOf('.');
  if (dotIndex <= 0 || dotIndex === token.length - 1) {
    return { valid: false };
  }

  const payloadB64 = token.slice(0, dotIndex);
  const sigB64 = token.slice(dotIndex + 1);

  try {
    const key = await importHmacKey(secret);
    const expectedSig = new Uint8Array(
      await crypto.subtle.sign('HMAC', key, textEncoder.encode(payloadB64))
    );
    const providedSig = base64UrlToBytes(sigB64);

    if (!constantTimeEqual(expectedSig, providedSig)) {
      return { valid: false };
    }

    const payloadJson = textDecoder.decode(base64UrlToBytes(payloadB64));
    const payload = JSON.parse(payloadJson) as Partial<AdminTokenPayload>;
    const nowSeconds = Math.floor(Date.now() / 1000);

    if (
      payload.role !== 'admin' ||
      typeof payload.exp !== 'number' ||
      payload.exp <= nowSeconds
    ) {
      return { valid: false };
    }

    return {
      valid: true,
      expiresAt: payload.exp * 1000
    };
  } catch {
    return { valid: false };
  }
}

export function extractBearerToken(authorizationHeader: string | null | undefined): string | null {
  if (!authorizationHeader) return null;
  const match = authorizationHeader.match(/^Bearer\s+(.+)$/i);
  return match ? match[1].trim() : null;
}

export function extractCookieToken(
  cookieHeader: string | null | undefined,
  cookieName = ADMIN_SESSION_COOKIE_NAME
): string | null {
  if (!cookieHeader) return null;
  const pairs = cookieHeader.split(';');
  for (const pair of pairs) {
    const eqIndex = pair.indexOf('=');
    if (eqIndex <= 0) continue;
    const key = pair.slice(0, eqIndex).trim();
    if (key === cookieName) {
      const rawVal = pair.slice(eqIndex + 1).trim();
      try {
        return decodeURIComponent(rawVal);
      } catch {
        return rawVal;
      }
    }
  }
  return null;
}

export function buildAdminSessionCookie(
  token: string,
  maxAgeSeconds = DEFAULT_TOKEN_TTL_SECONDS
): string {
  return `${ADMIN_SESSION_COOKIE_NAME}=${encodeURIComponent(token)}; Path=/; Max-Age=${maxAgeSeconds}; HttpOnly; Secure; SameSite=None; Partitioned`;
}

export function buildClearAdminSessionCookie(): string {
  return `${ADMIN_SESSION_COOKIE_NAME}=; Path=/; Max-Age=0; HttpOnly; Secure; SameSite=None; Partitioned`;
}

export function verifyCsrfHeaders(params: {
  origin?: string | null;
  host?: string | null;
  forwardedHost?: string | null;
  xRequestedWith?: string | null;
}): boolean {
  const origin = params.origin?.trim();
  const expectedHost = (params.forwardedHost || params.host || '').split(',')[0]?.trim().toLowerCase();
  const hasCustomHeader = params.xRequestedWith?.trim().toLowerCase() === 'xmlhttprequest';

  if (origin) {
    try {
      const originHost = new URL(origin).host.toLowerCase();
      if (expectedHost && originHost === expectedHost) {
        return true;
      }
      return false;
    } catch {
      return false;
    }
  }

  return hasCustomHeader;
}

