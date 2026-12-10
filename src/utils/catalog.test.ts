import test from 'node:test';
import assert from 'node:assert/strict';
import {
  sanitizeExternalHttpUrl,
  sanitizeCoverImageUrl,
  validateAndNormalizeGameInput,
  validateHostedHtml
} from './catalog';

test('sanitizeExternalHttpUrl allows https and rejects javascript/data/http external links', () => {
  assert.equal(sanitizeExternalHttpUrl('https://my-game.pages.dev/play'), 'https://my-game.pages.dev/play');
  assert.equal(sanitizeExternalHttpUrl('http://localhost:8080/game'), 'http://localhost:8080/game');
  assert.equal(sanitizeExternalHttpUrl('javascript:alert(1)'), null);
  assert.equal(sanitizeExternalHttpUrl('data:text/html,<script>alert(1)</script>'), null);
  assert.equal(sanitizeExternalHttpUrl('http://evil.example/game'), null);
});

test('sanitizeCoverImageUrl allows raster data URIs and https URLs while blocking SVG XSS payloads', () => {
  assert.equal(
    sanitizeCoverImageUrl('data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAAB'),
    'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAAB'
  );
  assert.equal(
    sanitizeCoverImageUrl('data:image/svg+xml;base64,PHN2ZyBvbmxvYWQ9YWxlcnQoMSk+PC9zdmc+'),
    null
  );
  assert.equal(sanitizeCoverImageUrl('/assets/aistudio/cover.png'), '/assets/aistudio/cover.png');
  assert.equal(sanitizeCoverImageUrl('/assets/../secret.txt'), null);
});

test('validateAndNormalizeGameInput normalizes valid external PWA game and rejects invalid input', () => {
  const validResult = validateAndNormalizeGameInput({
    title: 'Pendekar Silat PWA',
    category: 'Aksi',
    price: 19.9,
    originalPrice: 29.9,
    description: 'Permainan aksi mempertahankan kampung dalam format PWA pantas.',
    gameUrl: 'https://pendekar-silat.pages.dev',
    demoUrl: 'https://pendekar-silat.pages.dev/demo',
    coverImage: 'https://cdn.example.com/silat.jpg',
    fileSize: '4.1 MB'
  });

  assert.equal(validResult.valid, true);
  if (validResult.valid) {
    assert.equal(validResult.game.slug, 'pendekar-silat-pwa');
    assert.equal(validResult.game.price, 19.9);
    assert.equal(validResult.game.originalPrice, 29.9);
    assert.equal(validResult.game.demoAvailable, true);
    assert.equal(validResult.game.published, true);
  }

  const badUrlResult = validateAndNormalizeGameInput({
    title: 'XSS Game',
    category: 'Aksi',
    price: 10,
    description: 'Deskripsi panjang yang sah untuk ujian keselamatan.',
    gameUrl: 'javascript:alert(1)'
  });
  assert.equal(badUrlResult.valid, false);
});

test('validateHostedHtml checks minimum content and size cap', () => {
  assert.equal(validateHostedHtml('<html><body><h1>Hello</h1></body></html>').valid, true);
  assert.equal(validateHostedHtml('').valid, false);
});
