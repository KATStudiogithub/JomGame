import test from 'node:test';
import assert from 'node:assert/strict';
import {
  ringgitToSen,
  senToRinggit,
  sanitizeBillName,
  sanitizeBillDescription,
  formatMalaysianPhone,
  mapToyyibPayStatus,
  generateLicenseKey,
  buildToyyibPayFormData
} from './toyyibpay';

test('ringgitToSen converts RM properly to cents/sen', () => {
  assert.equal(ringgitToSen(15.00), 1500);
  assert.equal(ringgitToSen(9.90), 990);
  assert.equal(ringgitToSen(0.50), 50);
  assert.equal(ringgitToSen(0), 0);
  assert.equal(ringgitToSen(-5), 0);
});

test('senToRinggit converts cents to RM format correctly', () => {
  assert.equal(senToRinggit(1500), 15.00);
  assert.equal(senToRinggit(990), 9.90);
  assert.equal(senToRinggit(0), 0);
});

test('sanitizeBillName truncates to 30 chars and removes special symbols', () => {
  const result = sanitizeBillName('Order #12345: Super Cyber PWA Game Edition 2026!');
  assert.ok(result.length <= 30);
  assert.equal(result, 'Order 12345 Super Cyber PWA Ga');
});

test('sanitizeBillDescription truncates to 100 characters', () => {
  const longDesc = 'A'.repeat(150);
  const result = sanitizeBillDescription(longDesc);
  assert.equal(result.length, 100);
});

test('formatMalaysianPhone cleans phone numbers', () => {
  assert.equal(formatMalaysianPhone('012-345 6789'), '0123456789');
  assert.equal(formatMalaysianPhone('+60134567890'), '0134567890');
});

test('mapToyyibPayStatus maps status codes to OrderStatus', () => {
  assert.equal(mapToyyibPayStatus('1'), 'PAID');
  assert.equal(mapToyyibPayStatus(1), 'PAID');
  assert.equal(mapToyyibPayStatus('2'), 'PENDING');
  assert.equal(mapToyyibPayStatus('3'), 'FAILED');
  assert.equal(mapToyyibPayStatus('unknown'), 'PENDING');
});

test('generateLicenseKey produces formatted license key', () => {
  const key = generateLicenseKey('cyber-runner', 'ORD-9876');
  assert.ok(key.startsWith('PWA-CYBE-9876-'));
  assert.equal(key.split('-').length, 4);
});

test('buildToyyibPayFormData creates valid form parameters', () => {
  const params = buildToyyibPayFormData({
    userSecretKey: 'sec_test_123',
    categoryCode: 'cat_test_456',
    billName: 'Game Order 1',
    billDescription: 'Beli game',
    billPriceSetting: 1,
    billPayorInfo: 1,
    billAmount: 1500,
    billReturnUrl: 'https://example.com/return',
    billCallbackUrl: 'https://example.com/callback',
    billExternalReferenceNo: 'ORD-123',
    billTo: 'Ahmad Albab',
    billEmail: 'ahmad@example.com',
    billPhone: '0123456789',
    billSplitPayment: 0
  });

  assert.equal(params.get('userSecretKey'), 'sec_test_123');
  assert.equal(params.get('billAmount'), '1500');
  assert.equal(params.get('billExternalReferenceNo'), 'ORD-123');
  assert.equal(params.get('billTo'), 'Ahmad Albab');
});
