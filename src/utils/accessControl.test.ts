import test from 'node:test';
import assert from 'node:assert/strict';
import { PWA_GAMES } from '../data/games';
import { Order } from '../types';
import {
  formatAccessDurationLabel,
  normalizeAccessDurationMinutes,
  sanitizeOrderForClient,
  sanitizePublicGame,
  signGameAccessToken,
  verifyGameAccessToken
} from './accessControl';
import { validateEmailWebhookUrl } from './emailService';

test('normalizeAccessDurationMinutes accepts valid minutes and rejects out-of-range input', () => {
  assert.equal(normalizeAccessDurationMinutes(1), 1);
  assert.equal(normalizeAccessDurationMinutes('1440'), 1440);
  assert.equal(normalizeAccessDurationMinutes(525600), 525600);
  assert.equal(normalizeAccessDurationMinutes(0), null);
  assert.equal(normalizeAccessDurationMinutes(-10), null);
  assert.equal(normalizeAccessDurationMinutes(600000), null);
  assert.equal(normalizeAccessDurationMinutes('abc'), null);
});

test('formatAccessDurationLabel formats minutes, hours, and days cleanly', () => {
  assert.equal(formatAccessDurationLabel(45), '45 minit');
  assert.equal(formatAccessDurationLabel(120), '2 jam');
  assert.equal(formatAccessDurationLabel(90), '1 jam 30 minit');
  assert.equal(formatAccessDurationLabel(1440), '1 hari');
  assert.equal(formatAccessDurationLabel(4320), '3 hari');
});

test('signGameAccessToken and verifyGameAccessToken validate active, tampered, and expired tokens', async () => {
  const secret = 'test-signing-secret-123456';
  const nowMs = 1_760_000_000_000;
  const expiresAtMs = nowMs + 60 * 60 * 1000; // 1 jam

  const token = await signGameAccessToken({
    secret,
    orderId: 'JOM-TEST-01',
    gameId: 'cyber-runner-pwa',
    licenseKey: 'PWA-CYBE-TEST-1111',
    expiresAtMs,
    nowMs
  });

  const activeCheck = await verifyGameAccessToken(token, secret, nowMs + 30 * 60 * 1000);
  assert.equal(activeCheck.valid, true);
  assert.equal(activeCheck.payload?.orderId, 'JOM-TEST-01');
  assert.equal(activeCheck.payload?.gameId, 'cyber-runner-pwa');

  const tampered = `${token.slice(0, -4)}XXXX`;
  const tamperedCheck = await verifyGameAccessToken(tampered, secret, nowMs + 1000);
  assert.equal(tamperedCheck.valid, false);
  assert.equal(tamperedCheck.reason, 'INVALID');

  const expiredCheck = await verifyGameAccessToken(token, secret, expiresAtMs + 5000);
  assert.equal(expiredCheck.valid, false);
  assert.equal(expiredCheck.reason, 'EXPIRED');
});

test('sanitizePublicGame and sanitizeOrderForClient hide raw gameUrl and expired accessUrls', () => {
  const rawGame = {
    ...PWA_GAMES[0],
    gameUrl: 'https://private.example.com/secret-pwa-build'
  };

  const sanitizedGame = sanitizePublicGame(rawGame);
  assert.equal('gameUrl' in sanitizedGame, false);
  assert.equal(sanitizedGame.hasExternalUrl, true);

  const nowMs = 1_760_000_000_000;
  const activeOrder: Order = {
    orderId: 'JOM-ACTIVE-1',
    customerName: 'Aina',
    customerEmail: 'aina@example.com',
    customerPhone: '0123456789',
    items: [{ game: rawGame, quantity: 1 }],
    subtotal: 15,
    discount: 0,
    totalAmount: 15,
    status: 'PAID',
    createdAt: new Date(nowMs).toISOString(),
    licenseKeys: { [rawGame.id]: 'PWA-LIC-1' },
    accessUrls: { [rawGame.id]: 'https://jomgame.test/?access_token=abc' },
    accessTokens: { [rawGame.id]: 'abc' },
    accessExpiresAt: new Date(nowMs + 3600_000).toISOString()
  };

  const safeActive = sanitizeOrderForClient(activeOrder, nowMs);
  assert.equal('accessTokens' in safeActive, false);
  assert.equal('gameUrl' in safeActive.items[0].game, false);
  assert.equal(safeActive.isAccessExpired, false);
  assert.equal(safeActive.accessUrls[rawGame.id], 'https://jomgame.test/?access_token=abc');

  const safeExpired = sanitizeOrderForClient(activeOrder, nowMs + 7200_000);
  assert.equal(safeExpired.isAccessExpired, true);
  assert.deepEqual(safeExpired.accessUrls, {});
});

test('validateEmailWebhookUrl enforces https public endpoints and rejects local/private addresses', () => {
  assert.equal(validateEmailWebhookUrl('https://hooks.example.com/send-email'), 'https://hooks.example.com/send-email');
  assert.equal(validateEmailWebhookUrl('http://hooks.example.com/send-email'), null);
  assert.equal(validateEmailWebhookUrl('https://localhost/email'), null);
  assert.equal(validateEmailWebhookUrl('https://127.0.0.1/email'), null);
  assert.equal(validateEmailWebhookUrl('https://192.168.1.25/email'), null);
  assert.equal(validateEmailWebhookUrl('https://10.0.0.5/email'), null);
});
