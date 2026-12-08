import test from 'node:test';
import assert from 'node:assert/strict';
import { calculateSubtotal, calculateDiscount, calculateCartSummary } from './cart';
import { CartItem, Game } from '../types';

const mockGame1: Game = {
  id: 'game-1',
  title: 'Pixel Cyber Runner',
  slug: 'cyber-runner',
  price: 15.00,
  category: 'Aksi',
  rating: 4.8,
  reviewsCount: 120,
  players: '1 Pemain',
  description: 'Game lari laju berlatarbelakangkan futuristik cyberpunk.',
  longDescription: '',
  features: ['PWA Offline'],
  icon: '🚀',
  coverImage: '',
  screenshots: [],
  fileSize: '3.5 MB',
  demoAvailable: true,
  demoType: 'cyber-runner'
};

const mockGame2: Game = {
  id: 'game-2',
  title: 'Galactic Defender 2D',
  slug: 'space-defender',
  price: 10.00,
  category: 'Arcade',
  rating: 4.9,
  reviewsCount: 88,
  players: '1-2 Pemain',
  description: 'Tembak musuh di angkasa lepas.',
  longDescription: '',
  features: ['PWA Offline'],
  icon: '👾',
  coverImage: '',
  screenshots: [],
  fileSize: '4.2 MB',
  demoAvailable: true,
  demoType: 'space-defender'
};

test('calculateSubtotal sums up items accurately', () => {
  const items: CartItem[] = [
    { game: mockGame1, quantity: 1 },
    { game: mockGame2, quantity: 2 }
  ];
  assert.equal(calculateSubtotal(items), 35.00);
});

test('calculateDiscount applies 10% coupon correctly', () => {
  const res = calculateDiscount(100, 'JOMPWA10');
  assert.equal(res.discountAmount, 10.00);
  assert.equal(res.discountPercent, 10);
  assert.equal(res.codeApplied, 'JOMPWA10');
  assert.equal(res.error, undefined);
});

test('calculateDiscount checks minSpend requirement', () => {
  const res = calculateDiscount(10, 'PWADEAL'); // needs min 15
  assert.equal(res.discountAmount, 0);
  assert.ok(res.error && res.error.includes('Belian minimum'));
});

test('calculateCartSummary produces final total with discount', () => {
  const items: CartItem[] = [{ game: mockGame1, quantity: 1 }]; // RM 15.00
  const summary = calculateCartSummary(items, 'JOMPWA10');
  assert.equal(summary.subtotal, 15.00);
  assert.equal(summary.discountAmount, 1.50);
  assert.equal(summary.total, 13.50);
});
